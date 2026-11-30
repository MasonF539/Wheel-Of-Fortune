import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type { GameCompletion, GameEvent, GameMember, GameSessionContext } from "@masonf539/game-sdk";
import { validateGamePluginManifest } from "@masonf539/game-sdk";
import { packageVersion, wheelOfFortuneManifest } from "./definition.js";
import { WheelOfFortuneSession } from "./session.js";

const initial: GameMember[] = [
  { id: "a", name: "Ada", avatar: "🦊", role: "player", isConnected: true },
  { id: "b", name: "Bo", avatar: "🐼", role: "player", isConnected: true },
  { id: "c", name: "Cy", avatar: "🐨", role: "player", isConnected: true },
  { id: "s", name: "Sam", avatar: "🐸", role: "spectator", isConnected: true }
];

type Harness = ReturnType<typeof harness>;
function harness() {
  const members = initial.map(member => ({ ...member }));
  const events: GameEvent[] = [];
  const finishes: GameCompletion[] = [];
  const randomBounds: number[] = [];
  const timeline: string[] = [];
  let broadcasts = 0;
  let now = 0;
  const context: GameSessionContext = {
    roomCode: "ABC123",
    members: () => members,
    broadcastState: () => { broadcasts++; timeline.push("state"); },
    emitEvent: event => { events.push(event); timeline.push(`event:${event.type}`); },
    finish: completion => finishes.push(completion),
    now: () => now,
    randomInteger: max => { randomBounds.push(max); return max === 22 ? 0 : 1; }
  };
  return {
    session: new WheelOfFortuneSession(context, {}),
    members,
    events,
    finishes,
    randomBounds,
    timeline,
    broadcasts: () => broadcasts,
    advance: (milliseconds: number) => { now += milliseconds; }
  };
}
const publicState = (h: Harness, memberId = "a", role: "player" | "spectator" = "player") =>
  h.session.getPublicState({ memberId, role }) as {
    category: string; maskedPhrase: string; phase: string; pendingSpin: number | null;
    spin: {id:string;sequence:number;value:number;wheelIndex:number;elapsedMs:number;stage:string}|null; spinSequence:number; canGuess:boolean;
    currentPlayerId: string | null; isPaused: boolean; players: { id: string; score: number; isConnected: boolean; hasLeft: boolean }[];
    result: { winnerIds: string[]; reason: string } | null;
  };
const gameState = (h: Harness) => {
  const state = publicState(h);
  return JSON.stringify({
    category: state.category, maskedPhrase: state.maskedPhrase, phase: state.phase,
    pendingSpin: state.pendingSpin, currentPlayerId: state.currentPlayerId,
    players: state.players.map(({ id, score, hasLeft }) => ({ id, score, hasLeft })),
    result: state.result
  });
};

 test("package identity and manifest satisfy the pinned SDK", () => {
  const pkg = JSON.parse(readFileSync(path.join(__dirname, "..", "package.json"), "utf8")) as { version: string };
  assert.equal(packageVersion, pkg.version);
  assert.equal(wheelOfFortuneManifest.packageVersion, pkg.version);
  assert.equal(wheelOfFortuneManifest.definition.id, "wheel-of-fortune");
  assert.equal(wheelOfFortuneManifest.definition.minPlayers, 2);
  assert.equal(wheelOfFortuneManifest.definition.maxPlayers, 8);
  assert.equal(wheelOfFortuneManifest.definition.chatEnabled, true);
  assert.doesNotThrow(() => validateGamePluginManifest(wheelOfFortuneManifest));
});

test("session uses server randomness, orders event before state, and gates guesses through the landing", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.start();
  assert.deepEqual(h.randomBounds, [22]);
  assert.equal(publicState(h).maskedPhrase, "______ ____ ______");
  assert.equal("phrase" in (h.session.getPublicState({ memberId: "a", role: "player" }) as object), false);
  assert.equal(h.session.handleAction("a", { type: "spin", payload: 999 }).success, true);
  assert.equal(publicState(h).pendingSpin, 500);
  assert.equal(publicState(h).canGuess, false);
  assert.equal(publicState(h).spin?.stage, "spinning");
  assert.deepEqual(h.randomBounds, [22, 4]);
  assert.deepEqual(h.timeline.slice(-2), ["event:spin-result", "state"]);
  const eventSpin = h.events[0]?.payload as {id:string;value:number;wheelIndex:number};
  assert.equal(eventSpin.id, publicState(h).spin?.id);
  assert.equal(eventSpin.value, publicState(h).pendingSpin);
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "g" }).success, false);
  h.advance(4_000);
  t.mock.timers.tick(4_000);
  assert.equal(publicState(h).spin?.stage, "landing");
  assert.equal(publicState(h).canGuess, false);
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "g" }).success, false);
  h.advance(1_000);
  t.mock.timers.tick(1_000);
  assert.equal(publicState(h).spin?.stage, "complete");
  assert.equal(publicState(h).canGuess, true);
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "g" }).success, true);
  assert.equal(h.events[0]?.type, "spin-result");
  assert.equal(h.events.some(event => JSON.stringify(event).includes("Golden Gate Bridge")), false);
});

test("a pending spin requires a letter and rejects solve without changing state", () => {
  const h = harness();
  assert.equal(h.session.handleAction("a", { type: "spin" }).success, true);
  const before = JSON.stringify(publicState(h));
  const eventCount = h.events.length;
  assert.equal(h.session.handleAction("a", { type: "solve", payload: "Golden Gate Bridge" }).success, false);
  assert.equal(JSON.stringify(publicState(h)), before);
  assert.equal(h.events.length, eventCount);
});

test("current room membership and player role are revalidated on every action", () => {
  const h = harness();
  const before = gameState(h);
  assert.equal(h.session.handleAction("missing", { type: "spin" }).success, false);
  assert.equal(gameState(h), before);
  h.members.find(member => member.id === "a")!.role = "spectator";
  assert.equal(h.session.handleAction("a", { type: "spin" }).success, false);
  assert.equal(gameState(h), before);
  h.members.find(member => member.id === "a")!.role = "player";
  h.members.find(member => member.id === "a")!.isConnected = false;
  assert.equal(h.session.handleAction("a", { type: "spin" }).success, false);
  assert.equal(gameState(h), before);
});

test("spectator, out-of-turn, paused, malformed, and duplicate actions do not mutate game state", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  const before = gameState(h);
  assert.equal(h.session.handleAction("s", { type: "spin" }).success, false);
  assert.equal(h.session.handleAction("b", { type: "spin" }).success, false);
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "g" }).success, false);
  assert.equal(gameState(h), before);
  h.session.pause();
  assert.equal(h.session.handleAction("a", { type: "spin" }).success, false);
  assert.equal(gameState(h), before);
  h.session.resume();
  const eventsBeforeUnsupported = h.events.length;
  const broadcastsBeforeUnsupported = h.broadcasts();
  assert.equal(h.session.handleAction("a", { type: "buy-vowel" }).success, false);
  assert.equal(gameState(h), before);
  assert.equal(h.events.length, eventsBeforeUnsupported);
  assert.equal(h.broadcasts(), broadcastsBeforeUnsupported);
  assert.equal(h.session.handleAction("a", { type: "spin", payload: -1 }).success, true);
  assert.equal(publicState(h).pendingSpin, 500);
  const pendingSpinState = gameState(h);
  const eventsBeforeMalformed = h.events.length;
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "gg" }).success, false);
  assert.equal(gameState(h), pendingSpinState);
  assert.equal(h.events.length, eventsBeforeMalformed);
  h.advance(5_000);
  t.mock.timers.tick(5_000);
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "g" }).success, true);
  const afterGuess = gameState(h);
  assert.equal(h.session.handleAction("a", { type: "spin" }).success, true);
  const beforeDuplicate = gameState(h);
  assert.equal(h.session.handleAction("a", { type: "guess-letter", payload: "G" }).success, false);
  assert.equal(gameState(h), beforeDuplicate);
  assert.notEqual(afterGuess, beforeDuplicate);
});

test("active disconnect cancels the spin timer, passes the turn, and reconnect preserves player identity", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.handleAction("a", { type: "spin" });
  const beforeDisconnect = h.broadcasts();
  h.members[0]!.isConnected = false;
  h.session.memberDisconnected("a");
  const afterDisconnect = h.broadcasts();
  t.mock.timers.tick(5_000);
  assert.equal(h.broadcasts(), afterDisconnect);
  assert.ok(afterDisconnect > beforeDisconnect);
  assert.equal(publicState(h, "b").currentPlayerId, "b");
  assert.equal(publicState(h, "b").pendingSpin, null);
  h.members[0]!.id = "a2";
  h.members[0]!.isConnected = true;
  h.session.memberReconnected("a2", "a");
  assert.equal(publicState(h, "a2").players[0]!.id, "a2");
  assert.equal(publicState(h, "a2").currentPlayerId, "b");
});

test("pause freezes both wheel stages and resume schedules only the remaining landing time", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.handleAction("a", { type: "spin" });
  h.advance(2_000);
  t.mock.timers.tick(2_000);
  assert.equal(h.session.pause().success, true);
  const paused = publicState(h);
  assert.equal(paused.isPaused, true);
  assert.equal(paused.spin?.elapsedMs, 2_000);
  t.mock.timers.tick(30_000);
  h.advance(30_000);
  assert.equal(publicState(h).spin?.elapsedMs, 2_000);
  assert.equal(publicState(h).canGuess, false);
  assert.equal(h.session.resume().success, true);
  h.advance(2_999);
  t.mock.timers.tick(2_999);
  assert.equal(publicState(h).spin?.elapsedMs, 4_999);
  assert.equal(publicState(h).canGuess, false);
  h.advance(1);
  t.mock.timers.tick(1);
  assert.equal(publicState(h).spin?.elapsedMs, 5_000);
  assert.equal(publicState(h).canGuess, true);
});

test("all disconnected players retain the game and a returning player starts a fresh turn", () => {
  const h = harness();
  h.session.handleAction("a", { type: "spin" });
  for (const member of h.members.filter(item => item.role === "player")) {
    member.isConnected = false;
    h.session.memberDisconnected(member.id);
  }
  assert.equal(publicState(h).currentPlayerId, null);
  assert.equal(publicState(h).phase, "playing");
  h.members[1]!.isConnected = true;
  h.session.memberReconnected("b");
  assert.equal(publicState(h, "b").currentPlayerId, "b");
  assert.equal(publicState(h, "b").pendingSpin, null);
  assert.equal(h.session.handleAction("b", { type: "solve", payload: "Golden Gate Bridge" }).success, true);
});

test("permanent removal retains score, skips the player, and completes without winners when all leave", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.handleAction("a", { type: "spin" });
  h.session.memberRemoved("a");
  assert.equal(publicState(h, "b").currentPlayerId, "b");
  assert.equal(publicState(h, "b").pendingSpin, null);
  assert.equal(publicState(h, "b").players[0]!.hasLeft, true);
  h.session.memberRemoved("b");
  h.session.memberRemoved("c");
  assert.equal(publicState(h, "s", "spectator").phase, "complete");
  assert.deepEqual(publicState(h, "s", "spectator").result?.winnerIds, []);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.finishes[0]?.winnerId, null);
  assert.equal(h.finishes[0]?.reason, "All players left. No winner.");
  const paused = harness();
  paused.session.pause();
  paused.session.memberRemoved("a");
  paused.session.memberRemoved("b");
  paused.session.memberRemoved("c");
  assert.equal(paused.finishes.length, 1);
  assert.equal(paused.session.resume().success, false);
  t.mock.timers.tick(15_000);
  assert.equal(paused.finishes.length, 1);
});

test("disconnects and removals during the result display do not rewrite the completed result", () => {
  const h = harness();
  assert.equal(h.session.handleAction("a", { type: "solve", payload: "Golden Gate Bridge" }).success, true);
  const before = gameState(h);
  h.members[0]!.isConnected = false;
  h.session.memberDisconnected("a");
  h.session.memberRemoved("a");
  assert.equal(gameState(h), before);
  assert.equal(publicState(h).result?.winnerIds[0], "a");
  assert.equal(publicState(h).players[0]?.hasLeft, false);
});

test("the completed result stays public until the actual 15-second timer expires", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.handleAction("a", { type: "solve", payload: "Golden Gate Bridge" });
  assert.equal(publicState(h).phase, "complete");
  assert.equal(publicState(h).maskedPhrase, "Golden Gate Bridge");
  t.mock.timers.tick(14_999);
  h.advance(14_999);
  assert.equal(h.finishes.length, 0);
  t.mock.timers.tick(1);
  h.advance(1);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.finishes[0]?.winnerId, "a");
});

test("pause freezes and resume continues the remaining result countdown", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.handleAction("a", { type: "solve", payload: "Golden Gate Bridge" });
  t.mock.timers.tick(6_000);
  h.advance(6_000);
  h.session.pause();
  t.mock.timers.tick(30_000);
  h.advance(30_000);
  assert.equal(h.finishes.length, 0);
  assert.equal(publicState(h).isPaused, true);
  h.session.resume();
  t.mock.timers.tick(8_999);
  h.advance(8_999);
  assert.equal(h.finishes.length, 0);
  t.mock.timers.tick(1);
  h.advance(1);
  assert.equal(h.finishes.length, 1);
});

test("disposal clears the completion timer and rejects later actions", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.handleAction("a", { type: "solve", payload: "Golden Gate Bridge" });
  const broadcastsBeforeDispose = h.broadcasts();
  h.session.dispose();
  h.session.memberDisconnected("a");
  h.session.memberReconnected("a");
  assert.equal(h.session.memberRemoved("a").success, false);
  assert.equal(h.broadcasts(), broadcastsBeforeDispose);
  t.mock.timers.tick(15_000);
  assert.equal(h.finishes.length, 0);
  assert.equal(h.session.handleAction("b", { type: "solve", payload: "anything" }).success, false);
});
