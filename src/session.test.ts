import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import type {
  GameCompletion,
  GameEvent,
  GameMember,
  GameSessionContext,
} from "@masonf539/game-sdk";
import { validateGamePluginManifest } from "@masonf539/game-sdk";
import {
  DEFAULT_PHRASE_COUNT,
  MAX_PHRASE_COUNT,
  MIN_PHRASE_COUNT,
  PHRASE_COUNT_SETTING,
  packageVersion,
  validatedPhraseCount,
  wheelOfFortuneManifest,
} from "./definition.js";
import {
  PHRASE_RESULT_HOLD_MS,
  PHRASES,
  REVEAL_HOLD_MS,
  REVEAL_STEP_MS,
  SPIN_TOTAL_MS,
} from "./engine.js";
import { WheelOfFortuneSession } from "./session.js";
const initial: GameMember[] = [
  { id: "a", name: "Ada", avatar: "a", role: "player", isConnected: true },
  { id: "b", name: "Bo", avatar: "b", role: "player", isConnected: true },
  { id: "c", name: "Cy", avatar: "c", role: "player", isConnected: true },
  { id: "s", name: "Sam", avatar: "s", role: "spectator", isConnected: true },
];
function harness(
  index = 1,
  settings: Readonly<Record<string, number | boolean>> = { phraseCount: 1 },
  phraseIndex = 0,
) {
  const members = initial.map((m) => ({ ...m })),
    events: GameEvent[] = [],
    finishes: GameCompletion[] = [],
    bounds: number[] = [],
    timeline: string[] = [];
  let now = 0,
    broadcasts = 0,
    phraseDraws = 0;
  const context: GameSessionContext = {
    roomCode: "ABC",
    members: () => members,
    broadcastState: () => {
      broadcasts++;
      timeline.push("state");
    },
    emitEvent: (e) => {
      events.push(e);
      timeline.push(`event:${e.type}`);
    },
    finish: (c) => finishes.push(c),
    now: () => now,
    randomInteger: (max) => {
      bounds.push(max);
      if (phraseDraws < validatedPhraseCount(settings.phraseCount)) {
        phraseDraws++;
        return phraseDraws === 1 ? phraseIndex : 0;
      }
      return index;
    },
  };
  const session = new WheelOfFortuneSession(context, settings);
  return {
    members,
    events,
    finishes,
    bounds,
    timeline,
    session,
    setIndex: (value: number) => {
      index = value;
    },
    broadcasts: () => broadcasts,
    advance: (
      ms: number,
      t: { mock: { timers: { tick: (n: number) => void } } },
    ) => {
      now += ms;
      t.mock.timers.tick(ms);
    },
  };
}
type H = ReturnType<typeof harness>;
const state = (h: H, id = "a", role: "player" | "spectator" = "player") =>
  h.session.getPublicState({ memberId: id, role });
const action = (
  h: H,
  id: string,
  type: string,
  extra: Record<string, unknown> = {},
) =>
  h.session.handleAction(id, {
    type,
    payload: { revision: state(h, id).revision, ...extra },
  });

test("package identity and manifest satisfy pinned SDK", () => {
  const pkg = JSON.parse(
    readFileSync(path.join(__dirname, "..", "package.json"), "utf8"),
  ) as { version: string };
  assert.equal(packageVersion, pkg.version);
  assert.equal(wheelOfFortuneManifest.packageVersion, pkg.version);
  assert.equal(wheelOfFortuneManifest.definition.id, "wheel-of-fortune");
  assert.equal(wheelOfFortuneManifest.definition.minPlayers, 2);
  assert.equal(wheelOfFortuneManifest.definition.maxPlayers, 8);
  assert.equal(wheelOfFortuneManifest.definition.chatEnabled, true);
  const setting = wheelOfFortuneManifest.definition.settings[0]!;
  assert.equal(setting.key, PHRASE_COUNT_SETTING);
  assert.equal(setting.type, "number");
  if (setting.type === "number" && "options" in setting) {
    assert.equal(setting.defaultValue, DEFAULT_PHRASE_COUNT);
    assert.deepEqual(setting.options, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  }
  assert.equal(validatedPhraseCount(undefined), DEFAULT_PHRASE_COUNT);
  assert.equal(validatedPhraseCount(0), DEFAULT_PHRASE_COUNT);
  assert.equal(validatedPhraseCount(2.5), DEFAULT_PHRASE_COUNT);
  assert.equal(validatedPhraseCount(11), DEFAULT_PHRASE_COUNT);
  assert.equal(validatedPhraseCount(true), DEFAULT_PHRASE_COUNT);
  assert.equal(validatedPhraseCount(MIN_PHRASE_COUNT), MIN_PHRASE_COUNT);
  assert.equal(validatedPhraseCount(MAX_PHRASE_COUNT), MAX_PHRASE_COUNT);
  assert.doesNotThrow(() => validateGamePluginManifest(wheelOfFortuneManifest));
});
test("server selects a wedge, event precedes state, and mid-spin actions are gated", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  h.session.start();
  assert.deepEqual(h.bounds, [22]);
  assert.equal(action(h, "a", "spin").success, true);
  assert.deepEqual(h.bounds, [22, 12]);
  assert.deepEqual(h.timeline.slice(-2), ["event:spin-result", "state"]);
  assert.equal(state(h).spin?.stage, "spinning");
  assert.equal(action(h, "a", "guess-letter", { letter: "g" }).success, false);
  assert.equal(
    action(h, "a", "solve", { phrase: "Golden Gate Bridge" }).success,
    false,
  );
  h.advance(7000, t);
  assert.equal(state(h).spin?.stage, "landing");
  assert.equal(action(h, "a", "guess-letter", { letter: "g" }).success, false);
  h.advance(1000, t);
  assert.equal(state(h).choice, "cash");
  assert.equal(state(h).canGuess, true);
  assert.equal(action(h, "a", "guess-letter", { letter: "g" }).success, true);
  assert.equal(state(h).players[0]!.score, 1500);
});
test("state and events keep the answer and unguessed letters private through synchronized reveals", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "spin");
  h.advance(SPIN_TOTAL_MS, t);
  action(h, "a", "guess-letter", { letter: "g" });
  const view = state(h, "s", "spectator");
  assert.equal("phrase" in view, false);
  assert.equal(view.maskedPhrase, "______ ____ ______");
  assert.deepEqual(view.reveal?.positions, [0, 7, 16]);
  assert.equal(JSON.stringify(h.events).includes("Golden Gate Bridge"), false);
  h.advance(1000, t);
  assert.equal(state(h).maskedPhrase, "G_____ ____ ______");
  h.advance(1000, t);
  assert.equal(state(h).maskedPhrase, "G_____ G___ ______");
  assert.equal(state(h).reveal?.elapsedMs, 2000);
  h.advance(1000, t);
  assert.notEqual(state(h).reveal, null);
  h.advance(1000, t);
  assert.equal(state(h).reveal, null);
  assert.equal(state(h).maskedPhrase, "G_____ G___ ____g_");
});
test("same-revision competing actions, retries, malformed, role and turn failures do not mutate or consume randomness", () => {
  const h = harness(),
    rev = state(h).revision;
  const invalid = [
    { type: "spin", payload: null },
    { type: "spin", payload: { revision: rev, wedge: 8 } },
    { type: "spin", payload: { revision: rev, dragDistanceDegrees: 5 } },
    { type: "guess-letter", payload: { revision: rev, letter: "g" } },
  ];
  for (const a of invalid)
    assert.equal(h.session.handleAction("a", a).success, false);
  assert.equal(action(h, "s", "spin").success, false);
  assert.equal(action(h, "b", "spin").success, false);
  h.members[0]!.role = "spectator";
  assert.equal(action(h, "a", "spin").success, false);
  h.members[0]!.role = "player";
  h.members[0]!.isConnected = false;
  assert.equal(action(h, "a", "spin").success, false);
  h.members[0]!.isConnected = true;
  assert.deepEqual(h.bounds, [22]);
  const first = { type: "spin", payload: { revision: rev } };
  assert.equal(h.session.handleAction("a", first).success, true);
  const before = JSON.stringify(state(h)),
    events = h.events.length,
    broadcasts = h.broadcasts();
  assert.equal(h.session.handleAction("a", first).success, false);
  assert.equal(
    h.session.handleAction("a", {
      type: "solve",
      payload: { revision: rev, phrase: "Golden Gate Bridge" },
    }).success,
    false,
  );
  assert.equal(JSON.stringify(state(h)), before);
  assert.equal(h.events.length, events);
  assert.equal(h.broadcasts(), broadcasts);
  assert.deepEqual(h.bounds, [22, 12]);
});
test("pause delays landing and reveal, rejects actions, and resumes remaining time", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "spin");
  h.advance(2000, t);
  h.session.pause();
  const rev = state(h).revision;
  assert.equal(action(h, "a", "spin").success, false);
  h.advance(30000, t);
  assert.equal(state(h).spin?.elapsedMs, 2000);
  h.session.resume();
  assert.ok(state(h).revision > rev);
  h.advance(5999, t);
  assert.equal(state(h).choice, null);
  h.advance(1, t);
  assert.equal(state(h).choice, "cash");
  action(h, "a", "guess-letter", { letter: "g" });
  h.advance(1000, t);
  h.session.pause();
  h.advance(10000, t);
  assert.equal(state(h).reveal?.elapsedMs, 1000);
  h.session.resume();
  h.advance(3000, t);
  assert.equal(state(h).reveal, null);
});
test("disconnect cancels unapplied special effects and reconnect never revives spin", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness(2);
  action(h, "a", "spin");
  h.members[0]!.isConnected = false;
  h.session.memberDisconnected("a");
  const count = h.broadcasts();
  h.advance(8000, t);
  assert.equal(h.broadcasts(), count);
  assert.equal(state(h, "b").currentPlayerId, "b");
  assert.equal(state(h).spin, null);
  h.members[0]!.id = "a2";
  h.members[0]!.isConnected = true;
  h.session.memberReconnected("a2", "a");
  assert.equal(state(h, "a2").players[0]!.id, "a2");
  assert.equal(state(h).currentPlayerId, "b");
});
test("all disconnected players retain the game and a returning player gets a fresh turn", () => {
  const h = harness();
  action(h, "a", "spin");
  for (const m of h.members.filter((m) => m.role === "player")) {
    m.isConnected = false;
    h.session.memberDisconnected(m.id);
  }
  assert.equal(state(h).currentPlayerId, null);
  assert.equal(state(h).phase, "playing");
  h.members[1]!.isConnected = true;
  h.session.memberReconnected("b");
  assert.equal(state(h, "b").currentPlayerId, "b");
  assert.equal(
    action(h, "b", "solve", { phrase: "Golden Gate Bridge" }).success,
    true,
  );
});
test("wrong solve passes the turn; result survives disconnect and removal", () => {
  const h = harness();
  assert.equal(action(h, "a", "solve", { phrase: "wrong" }).success, true);
  assert.equal(state(h).currentPlayerId, "b");
  assert.equal(
    action(h, "b", "solve", { phrase: "Golden Gate Bridge" }).success,
    true,
  );
  const result = state(h).result;
  h.members[1]!.isConnected = false;
  h.session.memberDisconnected("b");
  h.session.memberRemoved("b");
  assert.deepEqual(state(h).result, result);
  assert.equal(state(h).players[1]!.hasLeft, false);
});
test("host session validates phrase count, carries phrase scores, finishes a solve once, and starts new games clean", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const defaults = harness(1, {}),
    invalid = harness(1, { phraseCount: 11 });
  assert.equal(state(defaults).phraseCount, DEFAULT_PHRASE_COUNT);
  assert.equal(state(invalid).phraseCount, DEFAULT_PHRASE_COUNT);
  defaults.session.dispose();
  invalid.session.dispose();

  const h = harness(1, { phraseCount: 2 });
  h.session.start();
  const firstPhrase = PHRASES[0]!.phrase;
  assert.equal(state(h).phraseNumber, 1);
  assert.equal(action(h, "a", "solve", { phrase: firstPhrase }).success, true);
  assert.equal(state(h).completedPhrase?.phrase, firstPhrase);
  assert.equal(state(h).phase, "playing");
  assert.equal(state(h).players[0]!.score, 1000);
  assert.equal(action(h, "a", "spin").success, false);
  h.advance(2000, t);
  h.session.pause();
  h.advance(10_000, t);
  assert.equal(state(h).phraseNumber, 1);
  h.session.resume();
  h.advance(PHRASE_RESULT_HOLD_MS - 2000 - 1, t);
  assert.equal(state(h).phraseNumber, 1);
  h.advance(1, t);
  assert.equal(state(h).phraseNumber, 2);
  assert.notEqual(state(h).maskedPhrase, firstPhrase);
  assert.equal(state(h).currentPlayerId, "b");
  assert.equal(state(h).players[0]!.score, 1000);
  assert.equal(state(h).guesses.length, 0);
  const secondPhrase = PHRASES[1]!.phrase;
  assert.equal(action(h, "b", "solve", { phrase: secondPhrase }).success, true);
  assert.equal(state(h).phase, "complete");
  assert.deepEqual(state(h).result?.winnerIds, ["a", "b"]);
  assert.equal(h.finishes.length, 0);
  h.advance(14_999, t);
  assert.equal(h.finishes.length, 0);
  h.advance(1, t);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.finishes[0]?.winnerId, null);
  h.advance(30_000, t);
  h.session.memberRemoved("c");
  assert.equal(h.finishes.length, 1);

  const fresh = harness(1, { phraseCount: 2 });
  assert.equal(state(fresh).players.every((player) => player.score === 0), true);
  assert.equal(state(fresh).phraseNumber, 1);
  fresh.session.dispose();
});
test("host session completes through legal final-letter reveals and finishes once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness(1, { phraseCount: 1 }, 15);
  h.session.start();
  assert.equal(state(h).maskedPhrase, "____ ___");
  const spinAndGuess = (letter: string) => {
    assert.equal(action(h, "a", "spin").success, true);
    h.advance(SPIN_TOTAL_MS, t);
    assert.equal(state(h).choice, "cash");
    assert.equal(action(h, "a", "guess-letter", { letter }).success, true);
    const reveal = state(h).reveal!;
    assert.ok(reveal);
    h.advance(reveal.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS, t);
  };
  spinAndGuess("b");
  spinAndGuess("s");
  spinAndGuess("y");
  assert.equal(action(h, "a", "buy-vowel").success, true);
  assert.equal(action(h, "a", "choose-vowel", { letter: "e" }).success, true);
  let reveal = state(h).reveal!;
  h.advance(reveal.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS, t);
  assert.equal(action(h, "a", "buy-vowel").success, true);
  assert.equal(action(h, "a", "choose-vowel", { letter: "u" }).success, true);
  reveal = state(h).reveal!;
  const finalDelay = reveal.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS;
  h.advance(finalDelay - 1, t);
  assert.equal(state(h).phase, "playing");
  h.advance(1, t);
  assert.equal(state(h).phase, "complete");
  assert.equal(state(h).maskedPhrase, "Busy Bee");
  assert.equal(state(h).completedPhrase?.reason, "All letters revealed");
  assert.equal(h.finishes.length, 0);
  h.advance(14_999, t);
  assert.equal(h.finishes.length, 0);
  h.advance(1, t);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.finishes[0]?.winnerId, "a");
  h.advance(30_000, t);
  assert.equal(h.finishes.length, 1);
});
test("all removed completes once without winner, including while paused", () => {
  const h = harness();
  h.session.pause();
  h.session.memberRemoved("a");
  h.session.memberRemoved("b");
  h.session.memberRemoved("c");
  assert.deepEqual(state(h).result?.winnerIds, []);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.finishes[0]?.reason, "All players left. No winner.");
  assert.equal(h.session.resume().success, false);
});
test("result countdown pauses, resumes and disposal clears timers", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "solve", { phrase: "Golden Gate Bridge" });
  h.advance(6000, t);
  h.session.pause();
  h.advance(30000, t);
  assert.equal(h.finishes.length, 0);
  h.session.resume();
  h.advance(8999, t);
  assert.equal(h.finishes.length, 0);
  h.advance(1, t);
  assert.equal(h.finishes.length, 1);
  assert.equal(h.finishes[0]?.winnerId, "a");
  const d = harness();
  action(d, "a", "solve", { phrase: "Golden Gate Bridge" });
  d.session.dispose();
  d.advance(15000, t);
  assert.equal(d.finishes.length, 0);
  assert.equal(action(d, "b", "solve", { phrase: "x" }).success, false);
  const spin = harness();
  action(spin, "a", "spin");
  const broadcasts = spin.broadcasts();
  spin.session.dispose();
  spin.advance(8000, t);
  assert.equal(spin.broadcasts(), broadcasts);
});

test("same-revision simultaneous purchase and solve attempts accept only one action, including after a full turn cycle", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "spin");
  h.advance(8000, t);
  action(h, "a", "guess-letter", { letter: "g" });
  h.advance(4000, t);
  const revision = state(h).revision,
    events = h.events.length,
    broadcasts = h.broadcasts();
  const attempts = await Promise.all([
    Promise.resolve().then(() =>
      h.session.handleAction("a", { type: "buy-vowel", payload: { revision } }),
    ),
    Promise.resolve().then(() =>
      h.session.handleAction("a", {
        type: "solve",
        payload: { revision, phrase: "Golden Gate Bridge" },
      }),
    ),
    Promise.resolve().then(() =>
      h.session.handleAction("a", { type: "spin", payload: { revision } }),
    ),
  ]);
  assert.deepEqual(
    attempts.map((r) => r.success),
    [true, false, false],
  );
  assert.equal(h.events.length, events + 1);
  assert.equal(h.broadcasts(), broadcasts + 1);
  assert.equal(state(h).choice, "vowel");
  assert.equal(state(h).players[0]!.score, 1500);
  const select = {
    type: "choose-vowel",
    payload: { revision: state(h).revision, letter: "u" },
  };
  assert.equal(h.session.handleAction("a", select).success, true);
  assert.equal(state(h).players[0]!.score, 1250);
  action(h, "b", "solve", { phrase: "wrong" });
  action(h, "c", "solve", { phrase: "wrong" });
  assert.equal(state(h).currentPlayerId, "a");
  const before = JSON.stringify(state(h)),
    count = h.events.length;
  assert.equal(h.session.handleAction("a", select).success, false);
  assert.equal(JSON.stringify(state(h)), before);
  assert.equal(h.events.length, count);
});

test("session applies every special outcome once after landing and preserves shared orientation for the next spin", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const index of [2, 5, 8]) {
    const h = harness();
    action(h, "a", "spin");
    h.advance(8000, t);
    action(h, "a", "guess-letter", { letter: "g" });
    h.advance(4000, t);
    h.setIndex(index);
    const landedBefore = h.events.filter(
      (e) => e.type === "spin-landed",
    ).length;
    const start = state(h).wheelAngle;
    assert.equal(action(h, "a", "spin").success, true);
    const spin = state(h).spin!;
    assert.equal(spin.startAngle, start);
    assert.equal(spin.wheelIndex, index);
    h.advance(7999, t);
    assert.equal(state(h).currentPlayerId, "a");
    assert.equal(state(h).choice, null);
    h.session.pause();
    h.advance(30000, t);
    assert.equal(state(h).spin?.elapsedMs, 7999);
    h.session.resume();
    h.advance(1, t);
    assert.equal(state(h).wheelAngle, spin.endAngle);
    assert.equal(
      h.events.filter((e) => e.type === "spin-landed").length,
      landedBefore + 1,
    );
    assert.equal(state(h).players[0]!.score, index === 2 ? 0 : 1500);
    if (index === 8) {
      assert.equal(state(h).choice, "free-play");
      action(h, "a", "solve", { phrase: "wrong" });
      assert.equal(state(h).currentPlayerId, "a");
    } else assert.equal(state(h).currentPlayerId, "b");
    h.advance(10000, t);
    assert.equal(
      h.events.filter((e) => e.type === "spin-landed").length,
      landedBefore + 1,
    );
    const actor = state(h).currentPlayerId!;
    action(h, actor, "spin");
    assert.equal(state(h).spin?.startAngle, spin.endAngle);
    const spectator = state(h, "s", "spectator");
    assert.equal(spectator.spin?.id, state(h).spin?.id);
    assert.equal(spectator.spin?.startAngle, spin.endAngle);
    assert.equal(spectator.canAct, false);
    h.session.dispose();
  }
});

test("late spectators and reconnects reconstruct spin and reveal clocks without replay or extra scores", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "spin", { dragDistanceDegrees: 40, dragDurationMs: 400 });
  h.advance(3200, t);
  const before = state(h, "s", "spectator"),
    events = h.events.length;
  h.members[1]!.isConnected = false;
  h.session.memberDisconnected("b");
  h.members[1]!.isConnected = true;
  h.session.memberReconnected("b");
  assert.equal(state(h, "b").spin?.elapsedMs, 3200);
  assert.equal(state(h, "b").spin?.id, before.spin?.id);
  assert.equal(h.events.length, events);
  h.advance(4800, t);
  action(h, "a", "guess-letter", { letter: "g" });
  h.advance(1500, t);
  const reveal = state(h, "s", "spectator");
  assert.equal(reveal.reveal?.elapsedMs, 1500);
  assert.equal(reveal.maskedPhrase, "G_____ ____ ______");
  assert.equal(reveal.players[0]!.score, 1500);
  h.members[1]!.id = "b2";
  h.session.memberReconnected("b2", "b");
  assert.equal(state(h, "b2").reveal?.id, reveal.reveal?.id);
  assert.equal(state(h, "b2").reveal?.elapsedMs, 1500);
  h.advance(2500, t);
  assert.equal(state(h).reveal, null);
  assert.equal(h.events.filter((e) => e.type === "reveal-complete").length, 1);
  assert.equal(state(h).players[0]!.score, 1500);
  h.advance(10000, t);
  assert.equal(h.events.filter((e) => e.type === "reveal-complete").length, 1);
});

test("all special spins are cancelled by active disconnect or removal before landing; reconnect never applies an effect", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const index of [2, 5, 8])
    for (const removal of [false, true]) {
      const h = harness(index);
      action(h, "a", "spin");
      h.advance(7500, t);
      if (removal) h.session.memberRemoved("a");
      else {
        h.members[0]!.isConnected = false;
        h.session.memberDisconnected("a");
      }
      assert.equal(state(h).spin, null);
      assert.equal(state(h).currentPlayerId, "b");
      const count = h.broadcasts(),
        events = h.events.length;
      h.advance(20000, t);
      assert.equal(h.broadcasts(), count);
      assert.equal(h.events.length, events);
      assert.equal(state(h).wheelAngle, 0);
      h.members[0]!.isConnected = true;
      h.session.memberReconnected("a");
      assert.equal(state(h).spin, null);
      assert.equal(state(h).choice, null);
      assert.equal(state(h).currentPlayerId, "b");
      h.session.dispose();
    }
});

test("announced purchase is public, a selected vowel charges exactly once, and invalid repetitions preserve state", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "spin");
  h.advance(8000, t);
  action(h, "a", "guess-letter", { letter: "g" });
  h.advance(4000, t);
  assert.equal(action(h, "a", "buy-vowel").success, true);
  assert.equal(state(h, "s", "spectator").choice, "vowel");
  assert.deepEqual(h.events.at(-1), {
    type: "vowel-purchase",
    payload: { playerId: "a" },
  });
  const selection = {
    type: "choose-vowel",
    payload: { revision: state(h).revision, letter: "a" },
  };
  const before = JSON.stringify(state(h)),
    events = h.events.length;
  for (const letter of ["g", "aa", "", null, 42])
    assert.equal(action(h, "a", "choose-vowel", { letter }).success, false);
  assert.equal(JSON.stringify(state(h)), before);
  assert.equal(h.events.length, events);
  assert.equal(h.session.handleAction("a", selection).success, true);
  assert.equal(state(h).players[0]!.score, 1250);
  const charged = JSON.stringify(state(h));
  assert.equal(h.session.handleAction("a", selection).success, false);
  assert.equal(JSON.stringify(state(h)), charged);
  h.advance(2000, t);
  assert.equal(action(h, "a", "buy-vowel").success, true);
  const repeat = JSON.stringify(state(h));
  assert.equal(action(h, "a", "choose-vowel", { letter: "A" }).success, false);
  assert.equal(JSON.stringify(state(h)), repeat);
});

test("stale revisions across pause, landing, reveal and reconnect reject without mutation, events or random draws", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  const reject = (revision: number) => {
    const before = JSON.stringify(state(h)),
      events = h.events.length,
      broadcasts = h.broadcasts(),
      random = h.bounds.length;
    assert.equal(
      h.session.handleAction("a", { type: "spin", payload: { revision } })
        .success,
      false,
    );
    assert.equal(JSON.stringify(state(h)), before);
    assert.equal(h.events.length, events);
    assert.equal(h.broadcasts(), broadcasts);
    assert.equal(h.bounds.length, random);
  };
  let revision = state(h).revision;
  h.session.pause();
  reject(revision);
  h.session.resume();
  reject(revision);
  action(h, "a", "spin");
  revision = state(h).revision;
  h.advance(8000, t);
  reject(revision);
  action(h, "a", "guess-letter", { letter: "g" });
  revision = state(h).revision;
  h.advance(4000, t);
  reject(revision);
  revision = state(h).revision;
  h.session.memberReconnected("b");
  reject(revision);
  const before = JSON.stringify(state(h));
  for (const payload of [
    undefined,
    null,
    {},
    [],
    { revision: "5" },
    { revision: NaN },
  ])
    assert.equal(
      h.session.handleAction("a", { type: "spin", payload }).success,
      false,
    );
  assert.equal(JSON.stringify(state(h)), before);
});

test("disposal during reveal cancels broadcasts and every lifecycle callback stays inert afterward", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  action(h, "a", "spin");
  h.advance(8000, t);
  action(h, "a", "guess-letter", { letter: "g" });
  const count = h.broadcasts(),
    events = h.events.length;
  h.session.dispose();
  h.advance(20000, t);
  h.session.memberDisconnected("a");
  h.session.memberReconnected("a");
  assert.equal(h.session.memberRemoved("a").success, false);
  assert.equal(h.session.pause().success, false);
  assert.equal(h.session.resume().success, false);
  assert.equal(h.broadcasts(), count);
  assert.equal(h.events.length, events);
  assert.equal(h.finishes.length, 0);
});

test("wrong solutions are never echoed and reveal metadata contains only the chosen letter", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = harness();
  const secretAttempt = "a private mistaken answer";
  action(h, "a", "solve", { phrase: secretAttempt });
  assert.deepEqual(h.events.at(-1), {
    type: "solution-attempted",
    payload: { playerId: "a", correct: false },
  });
  action(h, "b", "spin");
  h.advance(8000, t);
  action(h, "b", "guess-letter", { letter: "g" });
  for (const [id, role] of [
    ["a", "player"],
    ["b", "player"],
    ["s", "spectator"],
  ] as const) {
    const view = state(h, id, role);
    assert.equal("phrase" in view, false);
    assert.equal("completeGame" in view.reveal!, false);
    assert.equal(view.reveal?.letter, "g");
    assert.deepEqual(view.guesses, ["g"]);
    assert.deepEqual(view.revealedLetters, []);
    assert.equal(view.maskedPhrase, "______ ____ ______");
    assert.deepEqual(Object.keys(view.reveal!).sort(), [
      "elapsedMs",
      "id",
      "letter",
      "pausedAt",
      "playerId",
      "positions",
      "sequence",
      "startedAt",
      "stepDurationMs",
    ]);
  }
  assert.equal(JSON.stringify(h.events).includes(secretAttempt), false);
  assert.equal(JSON.stringify(h.events).includes("Golden Gate Bridge"), false);
});

test("simultaneous drag and automatic spins consume one random index and emit one spin", async () => {
  const h = harness(),
    revision = state(h).revision;
  const results = await Promise.all([
    Promise.resolve().then(() =>
      h.session.handleAction("a", {
        type: "spin",
        payload: { revision, dragDistanceDegrees: 30, dragDurationMs: 300 },
      }),
    ),
    Promise.resolve().then(() =>
      h.session.handleAction("a", { type: "spin", payload: { revision } }),
    ),
  ]);
  assert.deepEqual(
    results.map((r) => r.success),
    [true, false],
  );
  assert.deepEqual(h.bounds, [22, 12]);
  assert.equal(h.events.length, 1);
  assert.equal(state(h).spinSequence, 1);
  assert.equal(state(h).spin?.dragDistanceDegrees, 30);
  h.session.dispose();
});
