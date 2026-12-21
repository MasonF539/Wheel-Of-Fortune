import assert from "node:assert/strict";
import test from "node:test";
import type { GameMember } from "@masonf539/game-sdk";
import {
  CONSONANTS,
  PHRASE_RESULT_HOLD_MS,
  PHRASES,
  REVEAL_HOLD_MS,
  REVEAL_STEP_MS,
  SPIN_TOTAL_MS,
  WHEEL,
  WheelEngine,
} from "./engine.js";
const members: GameMember[] = [
  { id: "a", name: "Ada", avatar: "a", role: "player", isConnected: true },
  { id: "b", name: "Bo", avatar: "b", role: "player", isConnected: true },
  { id: "s", name: "Sam", avatar: "s", role: "spectator", isConnected: true },
];
const setup = (phraseCount = 1, phraseIndex = 0) =>
  new WheelEngine(members, phraseCount, () => phraseIndex);
const act = (
  e: WheelEngine,
  id: string,
  type: string,
  extra: Record<string, unknown> = {},
  now = 0,
  index = 0,
) =>
  e.action(
    id,
    type,
    { revision: e.state.revision, ...extra },
    { now, wheelIndex: index },
  );
const land = (e: WheelEngine, now = SPIN_TOTAL_MS) => e.transition(now);
const finishReveal = (e: WheelEngine, now: number) =>
  e.transition(
    now + e.state.reveal!.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS,
  );

test("each equally indexed wedge has matching typed result and accurately aligned continuous trajectory", () => {
  assert.equal(WHEEL.length, 12);
  assert.deepEqual(
    WHEEL.reduce<Record<string, number>>(
      (a, w) => ((a[w.type] = (a[w.type] ?? 0) + 1), a),
      {},
    ),
    { cash: 9, bankrupt: 1, "lose-turn": 1, "free-play": 1 },
  );
  for (let i = 0; i < 12; i++) {
    const e = setup();
    const r = act(e, "a", "spin", {}, 100, i);
    const s = e.state.spin!;
    assert.equal(r.success, true);
    assert.deepEqual(s.wedge, WHEEL[i]);
    assert.equal(s.wheelIndex, i);
    assert.equal(
      (((s.startAngle + s.travelDegrees) % 360) + 360) % 360,
      s.endAngle,
    );
    assert.equal(s.endAngle, (((-i * 30 - 15) % 360) + 360) % 360);
    assert.equal(e.publicState("a", "player", false, 8099).canGuess, false);
    assert.equal(land(e, 8100).success, true);
    if (s.wedge.type === "cash") {
      assert.equal(e.state.pendingSpin, s.wedge.value);
      assert.equal(e.state.choice, "cash");
    } else if (s.wedge.type === "free-play")
      assert.equal(e.state.choice, "free-play");
    else assert.equal(e.state.currentPlayerId, "b");
  }
});
test("bankrupt clears winnings, lose turn preserves them, and landing applies exactly once", () => {
  for (const [index, expected] of [
    [2, 0],
    [5, 700],
  ] as const) {
    const e = setup();
    e.state.players[0]!.score = 700;
    act(e, "a", "spin", {}, 0, index);
    land(e);
    assert.equal(e.state.players[0]!.score, expected);
    assert.equal(e.state.currentPlayerId, "b");
    const snapshot = JSON.stringify(e.state);
    assert.equal(land(e).success, false);
    assert.equal(JSON.stringify(e.state), snapshot);
  }
});
test("cash consonants score per occurrence, reveal in board order, miss passes and repeated letters reject", () => {
  const e = setup();
  act(e, "a", "spin", {}, 0, 1);
  land(e);
  assert.equal(
    act(e, "a", "guess-letter", { letter: "g" }, 8000).success,
    true,
  );
  assert.equal(e.state.players[0]!.score, 1500);
  assert.deepEqual(e.state.reveal?.positions, [0, 7, 16]);
  assert.equal(
    e.publicState("s", "spectator", false, 8000).maskedPhrase,
    "______ ____ ______",
  );
  assert.equal(
    e.publicState("s", "spectator", false, 9000).maskedPhrase,
    "G_____ ____ ______",
  );
  assert.equal(act(e, "a", "spin", {}, 9000).success, false);
  finishReveal(e, 8000);
  assert.equal(e.state.currentPlayerId, "a");
  act(e, "a", "spin", {}, 11000, 0);
  land(e, 19000);
  assert.equal(
    act(e, "a", "guess-letter", { letter: "G" }, 19000).success,
    false,
  );
  assert.equal(
    act(e, "a", "guess-letter", { letter: "a" }, 19000).success,
    false,
  );
  assert.equal(
    act(e, "a", "guess-letter", { letter: "z" }, 19000).success,
    true,
  );
  assert.equal(e.state.currentPlayerId, "b");
});
test("vowel purchases charge only valid selections, hits retain turn, misses pass, and no vowels are offered when exhausted", () => {
  const e = setup();
  assert.equal(act(e, "a", "buy-vowel").success, false);
  e.state.players[0]!.score = 750;
  assert.equal(act(e, "a", "buy-vowel").event?.type, "vowel-purchase");
  assert.equal(act(e, "a", "choose-vowel", { letter: "g" }).success, false);
  assert.equal(e.state.players[0]!.score, 750);
  assert.equal(act(e, "a", "choose-vowel", { letter: "a" }).success, true);
  assert.equal(e.state.players[0]!.score, 500);
  finishReveal(e, 0);
  assert.equal(act(e, "a", "buy-vowel").success, true);
  assert.equal(act(e, "a", "choose-vowel", { letter: "a" }).success, false);
  assert.equal(e.state.players[0]!.score, 500);
  assert.equal(act(e, "a", "choose-vowel", { letter: "u" }).success, true);
  assert.equal(e.state.players[0]!.score, 250);
  assert.equal(e.state.currentPlayerId, "b");
  e.state.guesses.push("e", "i", "o");
  assert.equal(e.publicState("b", "player", false, 0).noMoreVowels, true);
  e.state.players[1]!.score = 500;
  assert.equal(act(e, "b", "buy-vowel").success, false);
});
test("free play protects misses and solutions, grants free vowels and $500 consonants, and is consumed", () => {
  for (const [type, extra] of [
    ["guess-letter", { letter: "z" }],
    ["choose-vowel", { letter: "u" }],
    ["solve", { phrase: "wrong" }],
  ] as const) {
    const e = setup();
    act(e, "a", "spin", {}, 0, 8);
    land(e);
    assert.equal(act(e, "a", type, extra, 8000).success, true);
    assert.equal(e.state.currentPlayerId, "a");
    assert.equal(e.state.choice, null);
    assert.equal(e.state.players[0]!.score, 0);
    assert.equal(
      act(e, "a", "guess-letter", { letter: "r" }, 8000).success,
      false,
    );
  }
  const e = setup();
  act(e, "a", "spin", {}, 0, 8);
  land(e);
  act(e, "a", "guess-letter", { letter: "g" }, 8000);
  assert.equal(e.state.players[0]!.score, 1500);
  finishReveal(e, 8000);
  act(e, "a", "spin", {}, 11000, 8);
  land(e, 19000);
  act(e, "a", "choose-vowel", { letter: "a" }, 19000);
  assert.equal(e.state.players[0]!.score, 1500);
  finishReveal(e, 19000);
  act(e, "a", "spin", {}, 21000, 8);
  land(e, 29000);
  assert.equal(
    act(e, "a", "solve", { phrase: "Golden Gate Bridge" }, 29000).completed,
    true,
  );
});
test("whole consonant alphabet guessed clears cash only after landing; eligible vowel and solve remain available", () => {
  const e = setup();
  e.state.guesses.push(...CONSONANTS);
  act(e, "a", "spin", {}, 0, 0);
  const end = e.state.spin!.endAngle;
  land(e);
  assert.equal(e.state.choice, null);
  assert.equal(e.state.wheelAngle, end);
  e.disconnected("a");
  e.reconnected("a2", "a");
  act(e, "b", "spin", {}, 8000, 1);
  assert.equal(e.state.spin!.startAngle, end);
});
test("drag input is bounded and cannot select outcomes; invalid and stale actions do not mutate", () => {
  const e = setup();
  const before = JSON.stringify(e.state);
  for (const extra of [
    { dragDistanceDegrees: 1 },
    { dragDistanceDegrees: 7, dragDurationMs: 100 },
    { dragDistanceDegrees: -1, dragDurationMs: 100 },
    { dragDistanceDegrees: Infinity, dragDurationMs: 1 },
    { wheelIndex: 8 },
  ])
    assert.equal(act(e, "a", "spin", extra).success, false);
  assert.equal(JSON.stringify(e.state), before);
  act(e, "a", "spin", { dragDistanceDegrees: 999, dragDurationMs: 1 }, 0, 1);
  assert.equal(e.state.spin!.dragDistanceDegrees, 180);
  assert.equal(e.state.spin!.dragDurationMs, 100);
  const snapshot = JSON.stringify(e.state);
  assert.equal(
    e.action("a", "spin", { revision: 0 }, { wheelIndex: 8 }).success,
    false,
  );
  assert.equal(JSON.stringify(e.state), snapshot);
});
test("pause freezes reveal and spin; disconnect cancels unapplied spin without reviving it", () => {
  const e = setup();
  e.state.players[0]!.score = 500;
  act(e, "a", "spin", {}, 0, 2);
  e.pauseSpin(1000);
  assert.equal(e.publicState("a", "player", true, 9000).spin?.elapsedMs, 1000);
  assert.equal(e.transition(9000).success, false);
  e.resumeSpin(9000);
  e.disconnected("a");
  assert.equal(e.state.spin, null);
  assert.equal(e.state.players[0]!.score, 500);
  e.reconnected("a2", "a");
  assert.equal(e.transition(20000).success, false);
});

test("intermediate solve holds its result, carries scores, rotates and starts a distinct clean phrase", () => {
  const e = setup(2),
    firstPhrase = e.state.phrase;
  assert.equal(e.state.phraseCount, 2);
  assert.equal(firstPhrase, PHRASES[0]!.phrase);
  assert.equal(act(e, "a", "solve", { phrase: firstPhrase }).completed, false);
  assert.equal(e.state.phase, "playing");
  assert.equal(e.state.completedPhrase?.phrase, firstPhrase);
  assert.equal(e.maskedPhrase(0), firstPhrase);
  assert.equal(e.state.players[0]!.score, 1000);
  assert.equal(e.publicState("a", "player", false, 0).canAct, false);
  assert.equal(act(e, "a", "solve", { phrase: firstPhrase }).success, false);
  assert.equal(e.transition(PHRASE_RESULT_HOLD_MS - 1).success, false);
  const advanced = e.transition(PHRASE_RESULT_HOLD_MS);
  assert.equal(advanced.success, true);
  assert.equal(advanced.event?.type, "phrase-started");
  assert.equal(e.state.phraseNumber, 2);
  assert.notEqual(e.state.phrase, firstPhrase);
  assert.equal(e.state.guesses.length, 0);
  assert.equal(e.state.revealedLetters.length, 0);
  assert.equal(e.state.completedPhrase, null);
  assert.equal(e.state.players[0]!.score, 1000);
  assert.equal(e.state.currentPlayerId, "b");
  assert.equal(e.publicState("b", "player", false, PHRASE_RESULT_HOLD_MS).canAct, true);
  assert.equal(
    act(e, "b", "solve", { phrase: e.state.phrase }, PHRASE_RESULT_HOLD_MS).completed,
    true,
  );
  assert.equal(e.state.phase, "complete");
  assert.equal(
    e.publicState("a", "player", false, PHRASE_RESULT_HOLD_MS)
      .completedPhrase?.phraseNumber,
    2,
  );
  assert.equal(e.maskedPhrase(PHRASE_RESULT_HOLD_MS), e.state.phrase);
  assert.deepEqual(e.state.result?.winnerIds, ["a", "b"]);
});
test("next phrase turn order survives an all-disconnected result hold", () => {
  const e = setup(2);
  act(e, "a", "solve", { phrase: e.state.phrase });
  e.disconnected("a");
  e.disconnected("b");
  e.disconnected("c");
  assert.equal(e.transition(PHRASE_RESULT_HOLD_MS).success, true);
  assert.equal(e.state.currentPlayerId, null);
  e.reconnected("b");
  assert.equal(e.state.currentPlayerId, "b");
});
test("a paused phrase hold cannot advance even when paused at its deadline", () => {
  const e = setup(2);
  act(e, "a", "solve", { phrase: e.state.phrase });
  e.pauseSpin(PHRASE_RESULT_HOLD_MS);
  assert.equal(e.transition(PHRASE_RESULT_HOLD_MS + 1000).success, false);
  e.resumeSpin(PHRASE_RESULT_HOLD_MS + 1000);
  assert.equal(e.transition(PHRASE_RESULT_HOLD_MS + 1000).success, true);
});
test("a legal final-letter sequence holds a completed phrase before advancing to the next phrase", () => {
  const e = setup(2, 15);
  assert.equal(e.state.phrase, "Busy Bee");
  let now = 0;
  const spinAndGuess = (letter: string) => {
    assert.equal(act(e, "a", "spin", {}, now, 1).success, true);
    now += SPIN_TOTAL_MS;
    assert.equal(land(e, now).success, true);
    assert.equal(act(e, "a", "guess-letter", { letter }, now).success, true);
    const duration =
      e.state.reveal!.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS;
    now += duration;
    return e.transition(now);
  };
  spinAndGuess("b");
  spinAndGuess("s");
  spinAndGuess("y");
  assert.equal(act(e, "a", "buy-vowel", {}, now).success, true);
  assert.equal(act(e, "a", "choose-vowel", { letter: "e" }, now).success, true);
  now += e.state.reveal!.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS;
  assert.equal(e.transition(now).success, true);
  assert.equal(act(e, "a", "buy-vowel", {}, now).success, true);
  assert.equal(act(e, "a", "choose-vowel", { letter: "u" }, now).completed, false);
  assert.equal(e.state.phase, "playing");
  const finalDelay =
    e.state.reveal!.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS;
  assert.equal(e.transition(now + finalDelay - 1).success, false);
  assert.equal(e.state.phase, "playing");
  now += finalDelay;
  assert.equal(e.transition(now).completed, false);
  assert.equal(e.state.phase, "playing");
  assert.equal(e.state.completedPhrase?.phraseNumber, 1);
  assert.equal(e.state.completedPhrase?.reason, "All letters revealed");
  assert.equal(e.maskedPhrase(now), "Busy Bee");
  assert.equal(e.transition(now + PHRASE_RESULT_HOLD_MS - 1).success, false);
  now += PHRASE_RESULT_HOLD_MS;
  assert.equal(e.transition(now).event?.type, "phrase-started");
  assert.equal(e.state.phraseNumber, 2);
  assert.equal(e.state.currentPlayerId, "b");
  assert.equal(e.state.guesses.length, 0);
  assert.equal(
    act(e, "b", "solve", { phrase: e.state.phrase }, now).completed,
    true,
  );
  assert.equal(e.state.phase, "complete");
});
test("removed high scorer is excluded from winners", () => {
  const e = setup();
  e.state.players[0]!.score = 9999;
  e.removed("a");
  assert.equal(
    act(e, "b", "solve", { phrase: "Golden Gate Bridge" }).completed,
    true,
  );
  assert.deepEqual(e.state.result?.winnerIds, ["b"]);
  assert.equal(e.state.players[0]!.score, 9999);
});

test("unused consonant absent from the phrase remains legal after every phrase consonant was guessed", () => {
  const e = setup();
  e.state.guesses.push(..."gldntbr");
  e.state.revealedLetters.push(..."gldntbr");
  assert.equal(act(e, "a", "spin", {}, 0, 1).success, true);
  assert.equal(e.transition(SPIN_TOTAL_MS - 1).success, false);
  assert.equal(e.state.choice, null);
  assert.equal(land(e).success, true);
  assert.equal(e.state.choice, "cash");
  assert.equal(e.state.pendingSpin, 500);
  assert.equal(
    act(e, "a", "guess-letter", { letter: "z" }, 8000).success,
    true,
  );
  assert.equal(e.state.currentPlayerId, "b");
  assert.equal(e.state.players[0]!.score, 0);
  assert.ok(e.state.guesses.includes("z"));
});

test("exhausted consonant alphabet clears cash after landing and allows vowel purchase or solve", () => {
  for (const next of ["buy-vowel", "solve"]) {
    const e = setup();
    e.state.guesses.push(...CONSONANTS);
    e.state.players[0]!.score = 500;
    act(e, "a", "spin", {}, 0, 1);
    const before = JSON.stringify(e.state);
    assert.equal(e.transition(7999).success, false);
    assert.equal(JSON.stringify(e.state), before);
    assert.equal(
      act(
        e,
        "a",
        next,
        { ...(next === "solve" ? { phrase: "Golden Gate Bridge" } : {}) },
        7999,
      ).success,
      false,
    );
    land(e);
    assert.equal(e.state.choice, null);
    assert.equal(e.state.pendingSpin, null);
    assert.equal(e.state.spin, null);
    assert.equal(e.state.currentPlayerId, "a");
    assert.equal(e.publicState("a", "player", false, 8000).canAct, true);
    assert.equal(
      act(
        e,
        "a",
        next,
        next === "solve" ? { phrase: "Golden Gate Bridge" } : {},
        8000,
      ).success,
      true,
    );
  }
});

test("shared orientation survives cash miss, vowel miss, protected miss, special outcomes, pause and identity changes", () => {
  const e = setup();
  let now = 0;
  for (const index of [1, 2, 5, 8, 11]) {
    const id = e.state.currentPlayerId!,
      angle = e.state.wheelAngle;
    act(
      e,
      id,
      "spin",
      { dragDistanceDegrees: 24, dragDurationMs: 240 },
      now,
      index,
    );
    const spin = e.state.spin!;
    assert.equal(spin.startAngle, angle);
    assert.equal(spin.dragDistanceDegrees, 24);
    e.pauseSpin(now + 1000);
    e.resumeSpin(now + 2000);
    now += 9000;
    land(e, now);
    assert.equal(e.state.wheelAngle, spin.endAngle);
    const snapshots = members
      .filter((m) => m.role === "player" || m.role === "spectator")
      .map((m) => e.publicState(m.id, m.role, false, now));
    for (const view of snapshots) assert.equal(view.wheelAngle, spin.endAngle);
    if (e.state.choice) {
      const letter = index === 8 ? "x" : index === 1 ? "z" : "q";
      act(e, id, "guess-letter", { letter }, now);
    }
    assert.equal(e.state.wheelAngle, spin.endAngle);
  }
  const id = e.state.currentPlayerId!,
    angle = e.state.wheelAngle;
  e.state.players.find((p) => p.id === id)!.score = 500;
  act(e, id, "buy-vowel", {}, now);
  act(e, id, "choose-vowel", { letter: "u" }, now);
  assert.equal(e.state.wheelAngle, angle);
  e.disconnected(id);
  e.reconnected(`${id}2`, id);
  assert.equal(e.state.wheelAngle, angle);
});

test("drag strengths are bounded and automatic spin uses the same shared angle and independent wedge selection", () => {
  const speeds: number[] = [];
  for (const input of [
    { dragDistanceDegrees: 8, dragDurationMs: 1000000 },
    {},
    { dragDistanceDegrees: 1e300, dragDurationMs: 1e-200 },
  ]) {
    const e = setup();
    e.state.wheelAngle = 137;
    assert.equal(act(e, "a", "spin", input, 0, 4).success, true);
    const s = e.state.spin!;
    assert.equal(s.startAngle, 137);
    assert.equal(s.wheelIndex, 4);
    assert.deepEqual(s.wedge, WHEEL[4]);
    assert.ok(s.dragDistanceDegrees >= 0 && s.dragDistanceDegrees <= 180);
    assert.ok(s.dragDurationMs >= 100 && s.dragDurationMs <= 3000);
    const remaining = s.travelDegrees - s.dragDistanceDegrees;
    speeds.push(remaining);
    // desired travel is at most 756 degrees, then wedge alignment adds less
    // than one full turn.
    assert.ok(remaining >= 180 && remaining < 1116);
    assert.ok(Number.isFinite(s.travelDegrees));
    assert.equal((s.startAngle + s.travelDegrees) % 360, s.endAngle);
  }
  assert.ok(speeds[0]! < speeds[2]!);
});

test("90 degree fast and slow releases preserve wedge four with distinct bounded travel", () => {
  const spinFor = (duration: number) => {
    const e = setup();
    assert.equal(act(e, "a", "spin", { dragDistanceDegrees: 90, dragDurationMs: duration }, 0, 4).success, true);
    return e.state.spin!;
  };
  const fast = spinFor(300);
  const slow = spinFor(1500);
  assert.equal(fast.wheelIndex, 4);
  assert.equal(slow.wheelIndex, 4);
  assert.deepEqual(fast.wedge, WHEEL[4]);
  assert.deepEqual(slow.wedge, WHEEL[4]);
  assert.equal(fast.endAngle, slow.endAngle);
  assert.equal(fast.spinDurationMs, 7000);
  assert.equal(slow.spinDurationMs, 7000);
  assert.equal(fast.travelDegrees, 945);
  assert.equal(slow.travelDegrees, 585);
  assert.ok(fast.travelDegrees > slow.travelDegrees);
  for (const duration of [600, 1000]) {
    const middle = spinFor(duration);
    assert.equal(middle.travelDegrees, 585);
    assert.equal(middle.endAngle, slow.endAngle);
    assert.equal(middle.spinDurationMs, 7000);
  }
});

test("every malformed action rejects without mutating revision, scores, clocks or random selection", () => {
  const e = setup();
  let random = 0;
  const invalid: [string, unknown][] = [
    ["spin", undefined],
    ["spin", null],
    ["spin", []],
    ["spin", 0],
    ["spin", {}],
    ["spin", { revision: "0" }],
    ["spin", { revision: -1 }],
    ["spin", { revision: 0.1 }],
    ["spin", { revision: Infinity }],
    ["spin", { revision: 0, dragDistanceDegrees: 8 }],
    ["spin", { revision: 0, dragDurationMs: 100 }],
    ...[NaN, Infinity, -Infinity, -1, 0, 7.99, "20", null].map(
      (n) =>
        [
          "spin",
          { revision: 0, dragDistanceDegrees: n, dragDurationMs: 100 },
        ] as [string, unknown],
    ),
    ...[0, -1, NaN, Infinity, "100", null].map(
      (n) =>
        [
          "spin",
          { revision: 0, dragDistanceDegrees: 8, dragDurationMs: n },
        ] as [string, unknown],
    ),
    ["spin", { revision: 0, value: 1000 }],
    ["solve", { revision: 0, phrase: "" }],
    ["solve", { revision: 0, phrase: " " }],
    ["solve", { revision: 0, phrase: "x".repeat(121) }],
    ["solve", { revision: 0, phrase: 5 }],
    ["unknown", { revision: 0 }],
    ["toString", { revision: 0 }],
    ["__proto__", { revision: 0 }],
  ];
  const before = JSON.stringify(e.state);
  for (const [type, payload] of invalid) {
    assert.equal(
      e.action("a", type, payload, {
        now: 0,
        chooseWheelIndex: () => {
          random++;
          return 1;
        },
      }).success,
      false,
      `${type}: ${JSON.stringify(payload)}`,
    );
    assert.equal(JSON.stringify(e.state), before);
  }
  assert.equal(random, 0);
  for (const id of ["b", "s", "missing"]) {
    assert.equal(act(e, id, "spin").success, false);
    assert.equal(JSON.stringify(e.state), before);
  }
});

test("mid-spin and landing reject every gameplay path, even when wall time exceeds the unprocessed deadline", () => {
  for (const index of [0, 2, 5, 8])
    for (const now of [0, 6999, 7000, 7999, 8000]) {
      const e = setup();
      e.state.players[0]!.score = 500;
      act(e, "a", "spin", {}, 0, index);
      const before = JSON.stringify(e.state);
      for (const [type, extra] of [
        ["spin", {}],
        ["buy-vowel", {}],
        ["guess-letter", { letter: "g" }],
        ["choose-vowel", { letter: "a" }],
        ["solve", { phrase: "Golden Gate Bridge" }],
      ] as const) {
        assert.equal(act(e, "a", type, extra, now).success, false);
        assert.equal(JSON.stringify(e.state), before);
      }
    }
});

test("Free Play protection ends before a later missed ordinary solve", () => {
  const e = setup();
  act(e, "a", "spin", {}, 0, 8);
  land(e);
  act(e, "a", "guess-letter", { letter: "z" }, 8000);
  assert.equal(e.state.currentPlayerId, "a");
  assert.equal(act(e, "a", "solve", { phrase: "wrong" }, 8000).success, true);
  assert.equal(e.state.currentPlayerId, "b");
});

test("final matching tile is visible for a full second before results and completion is exactly once", () => {
  const e = setup();
  e.state.guesses.push(..."gldntbriae");
  e.state.revealedLetters.push(..."gldntbriae");
  e.state.players[0]!.score = 500;
  act(e, "a", "buy-vowel");
  act(e, "a", "choose-vowel", { letter: "o" });
  assert.equal(e.maskedPhrase(0), "G_lden Gate Bridge");
  assert.equal(e.maskedPhrase(1000), "Golden Gate Bridge");
  assert.equal(e.state.phase, "playing");
  assert.equal(e.transition(1999).success, false);
  assert.equal(
    act(e, "a", "solve", { phrase: "Golden Gate Bridge" }, 1999).success,
    false,
  );
  assert.equal(e.transition(2000).completed, true);
  const before = JSON.stringify(e.state);
  assert.equal(e.transition(5000).success, false);
  assert.equal(JSON.stringify(e.state), before);
});

test("public snapshots and events cannot mutate authoritative wheel, reveal, players or result", () => {
  const e = setup();
  const event = act(e, "a", "spin", {}, 0, 1).event!.payload as {
    wedge: { value: number };
  };
  event.wedge.value = 1;
  assert.deepEqual(e.state.spin!.wedge, WHEEL[1]);
  const view = e.publicState("s", "spectator", false, 0);
  const wedge = view.wheel[1]!;
  if (wedge.type === "cash") wedge.value = 1;
  view.players[0]!.score = 9;
  if (view.spin?.wedge.type === "cash") view.spin.wedge.value = 9;
  assert.deepEqual(e.state.spin!.wedge, WHEEL[1]);
  assert.equal(e.state.players[0]!.score, 0);
  land(e);
  act(e, "a", "guess-letter", { letter: "g" }, 8000);
  const reveal = e.publicState("s", "spectator", false, 8000).reveal!;
  reveal.positions.push(1);
  assert.deepEqual(e.state.reveal?.positions, [0, 7, 16]);
  finishReveal(e, 8000);
  act(e, "a", "solve", { phrase: "Golden Gate Bridge" }, 12000);
  const result = e.publicState("s", "spectator", false, 12000).result!;
  result.winnerIds.push("s");
  assert.deepEqual(e.state.result?.winnerIds, ["a"]);
});
