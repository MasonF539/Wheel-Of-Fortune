import type {
  GameActionEnvelope,
  GameActionResult,
  GameLifecycleState,
  GameSession,
  GameSessionContext,
  GameSettingValue,
  GameViewer,
} from "@masonf539/game-sdk";
import { randomUUID } from "node:crypto";
import {
  PHRASE_RESULT_HOLD_MS,
  REVEAL_HOLD_MS,
  REVEAL_STEP_MS,
  SPIN_TOTAL_MS,
  WHEEL,
  WheelEngine,
  type PublicState,
} from "./engine.js";
import {
  PHRASE_COUNT_SETTING,
  validatedPhraseCount,
} from "./definition.js";

export class WheelOfFortuneSession implements GameSession {
  readonly #context: GameSessionContext;
  readonly #engine: WheelEngine;
  #paused = false;
  #disposed = false;
  #finishCalled = false;
  #finishTimer: ReturnType<typeof setTimeout> | undefined;
  #finishAt = 0;
  #remaining = 15_000;
  #finishing = false;
  #presentationTimer: ReturnType<typeof setTimeout> | undefined;
  constructor(
    context: GameSessionContext,
    settings: Readonly<Record<string, GameSettingValue>>,
  ) {
    this.#context = context;
    this.#engine = new WheelEngine(
      context.members(),
      validatedPhraseCount(settings[PHRASE_COUNT_SETTING]),
      (max) => context.randomInteger(max),
    );
  }
  start() {
    this.#engine.syncMembers(this.#context.members());
    this.#context.broadcastState();
  }
  getPublicState(viewer: GameViewer): PublicState {
    return this.#engine.publicState(
      viewer.memberId,
      viewer.role,
      this.#paused,
      this.#context.now(),
    );
  }
  getLifecycleState(): GameLifecycleState {
    return { isPaused: this.#paused, isBusy: false };
  }
  handleAction(memberId: string, action: GameActionEnvelope): GameActionResult {
    if (this.#disposed || this.#finishing)
      return { success: false, message: "This game has finished." };
    if (this.#paused) return { success: false, message: "The game is paused." };
    if (
      !action ||
      typeof action !== "object" ||
      typeof action.type !== "string"
    )
      return { success: false, message: "Malformed action." };
    const member = this.#context.members().find((m) => m.id === memberId);
    if (!member || member.role !== "player" || !member.isConnected)
      return { success: false, message: "Only connected players can play." };
    const result = this.#engine.action(memberId, action.type, action.payload, {
      now: this.#context.now(),
      spinId: randomUUID(),
      chooseWheelIndex: () => this.#context.randomInteger(WHEEL.length),
    });
    if (!result.success) return { success: false, message: result.message };
    if (result.event) this.#context.emitEvent(result.event);
    this.#syncTimer();
    this.#context.broadcastState();
    if (result.completed) this.#beginFinish();
    return { success: true };
  }
  #clearTimer() {
    if (this.#presentationTimer) {
      clearTimeout(this.#presentationTimer);
      this.#presentationTimer = undefined;
    }
  }
  #syncTimer() {
    this.#clearTimer();
    if (this.#paused || this.#disposed) return;
    const s = this.#engine.state.spin,
      r = this.#engine.state.reveal,
      completedPhrase = this.#engine.state.completedPhrase;
    const deadline = completedPhrase && this.#engine.state.phase === "playing"
      ? completedPhrase.startedAt + PHRASE_RESULT_HOLD_MS
      : r
        ? r.startedAt + r.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS
        : s && this.#engine.state.choice === null
          ? s.startedAt + SPIN_TOTAL_MS
          : null;
    if (deadline === null) return;
    this.#presentationTimer = setTimeout(
      () => {
        this.#presentationTimer = undefined;
        if (this.#disposed || this.#paused) return;
        const result = this.#engine.transition(this.#context.now());
        if (!result.success) {
          this.#syncTimer();
          return;
        }
        if (result.event) this.#context.emitEvent(result.event);
        this.#context.broadcastState();
        if (result.completed) this.#beginFinish();
        this.#syncTimer();
      },
      Math.max(0, deadline - this.#context.now()),
    );
    this.#presentationTimer.unref?.();
  }
  #beginFinish() {
    if (this.#finishing || this.#disposed) return;
    this.#finishing = true;
    if (this.#engine.state.result?.winnerIds.length === 0) {
      this.#finishCalled = true;
      this.#context.finish({
        winnerId: null,
        reason: `${this.#engine.state.result.reason}. No winner.`,
      });
      return;
    }
    this.#remaining = 15_000;
    if (!this.#paused) this.#scheduleFinish();
  }
  #scheduleFinish() {
    if (this.#disposed || this.#finishCalled || this.#paused) return;
    this.#finishAt = this.#context.now() + this.#remaining;
    this.#finishTimer = setTimeout(() => {
      this.#finishTimer = undefined;
      if (this.#disposed || this.#finishCalled || this.#paused) return;
      const state = this.#engine.state,
        winners = state.result?.winnerIds ?? [];
      const name = winners
        .map((id) => state.players.find((p) => p.id === id)?.name)
        .join(", ");
      const outcome =
        winners.length === 0
          ? "No winner."
          : winners.length === 1
            ? `${name} wins.`
            : `${name} tie.`;
      this.#finishCalled = true;
      this.#context.finish({
        winnerId: winners.length === 1 ? winners[0]! : null,
        reason: `${state.result?.reason}. ${outcome}`,
      });
    }, this.#remaining);
    this.#finishTimer.unref?.();
  }
  pause(): GameActionResult {
    if (this.#disposed || this.#finishCalled)
      return { success: false, message: "This game has finished." };
    if (this.#paused) return { success: true };
    this.#paused = true;
    this.#engine.pauseSpin(this.#context.now());
    this.#clearTimer();
    if (this.#finishTimer) {
      clearTimeout(this.#finishTimer);
      this.#finishTimer = undefined;
      this.#remaining = Math.max(0, this.#finishAt - this.#context.now());
    }
    this.#context.broadcastState();
    return { success: true };
  }
  resume(): GameActionResult {
    if (this.#disposed || this.#finishCalled)
      return { success: false, message: "This game has finished." };
    if (!this.#paused) return { success: true };
    this.#paused = false;
    this.#engine.resumeSpin(this.#context.now());
    this.#syncTimer();
    if (this.#finishing) this.#scheduleFinish();
    this.#context.broadcastState();
    return { success: true };
  }
  memberDisconnected(id: string) {
    if (this.#disposed || this.#finishCalled) return;
    this.#engine.disconnected(id);
    this.#syncTimer();
    this.#context.broadcastState();
  }
  memberReconnected(id: string, previous = id) {
    if (this.#disposed || this.#finishCalled) return;
    this.#engine.reconnected(id, previous);
    this.#engine.syncMembers(this.#context.members());
    this.#syncTimer();
    this.#context.broadcastState();
  }
  memberRemoved(id: string): GameActionResult {
    if (this.#disposed || this.#finishCalled)
      return { success: false, message: "This game has finished." };
    this.#engine.removed(id);
    this.#syncTimer();
    this.#context.broadcastState();
    if (this.#engine.state.phase === "complete") this.#beginFinish();
    return { success: true };
  }
  dispose() {
    this.#disposed = true;
    this.#clearTimer();
    if (this.#finishTimer) clearTimeout(this.#finishTimer);
    this.#finishTimer = undefined;
  }
}
