import type { GameMember } from "@masonf539/game-sdk";
import { validatedPhraseCount } from "./definition.js";

export const SPIN_VALUES = [250, 500, 750, 1000] as const;
export type Wedge =
  | { type: "cash"; value: number }
  | { type: "bankrupt" | "lose-turn" | "free-play" };
export const WHEEL: readonly Wedge[] = [
  { type: "cash", value: 250 },
  { type: "cash", value: 500 },
  { type: "bankrupt" },
  { type: "cash", value: 750 },
  { type: "cash", value: 1000 },
  { type: "lose-turn" },
  { type: "cash", value: 250 },
  { type: "cash", value: 750 },
  { type: "free-play" },
  { type: "cash", value: 500 },
  { type: "cash", value: 1000 },
  { type: "cash", value: 750 },
];
export const WHEEL_VALUES = WHEEL;
export const SPIN_DURATION_MS = 7_000;
export const SPIN_LANDING_MS = 1_000;
export const SPIN_TOTAL_MS = SPIN_DURATION_MS + SPIN_LANDING_MS;
export const REVEAL_STEP_MS = 1_000;
export const REVEAL_HOLD_MS = 1_000;
export const PHRASE_RESULT_HOLD_MS = 5_000;
export const CONSONANTS = "bcdfghjklmnpqrstvwxyz";
export type Phase = "playing" | "complete";
export type PlayerState = {
  id: string;
  name: string;
  avatar: string;
  score: number;
  isConnected: boolean;
  hasLeft: boolean;
};
type TimedSpin = {
  id: string;
  sequence: number;
  playerId: string;
  wedge: Wedge;
  wheelIndex: number;
  startedAt: number;
  pausedAt: number | null;
  spinDurationMs: number;
  landingDurationMs: number;
  startAngle: number;
  dragDistanceDegrees: number;
  dragDurationMs: number;
  travelDegrees: number;
  endAngle: number;
};
export type SpinState = TimedSpin & {
  elapsedMs: number;
  stage: "spinning" | "landing" | "complete";
};
type TimedReveal = {
  id: string;
  sequence: number;
  playerId: string;
  letter: string;
  positions: number[];
  startedAt: number;
  pausedAt: number | null;
  completeGame: boolean;
};
export type RevealState = Omit<TimedReveal, "completeGame"> & {
  elapsedMs: number;
  stepDurationMs: number;
};
export type CompletedPhrase = {
  phraseNumber: number;
  phraseCount: number;
  phrase: string;
  reason: string;
  playerId: string;
  startedAt: number;
  pausedAt: number | null;
};
export type PublicCompletedPhrase = Omit<
  CompletedPhrase,
  "startedAt" | "pausedAt"
>;
export type EngineState = {
  category: string;
  phrase: string;
  phraseNumber: number;
  phraseCount: number;
  players: PlayerState[];
  currentPlayerId: string | null;
  phase: Phase;
  pendingSpin: number | null;
  choice: "cash" | "vowel" | "free-play" | null;
  spin: TimedSpin | null;
  spinSequence: number;
  reveal: TimedReveal | null;
  revealSequence: number;
  wheelAngle: number;
  revision: number;
  guesses: string[];
  revealedLetters: string[];
  completedPhrase: CompletedPhrase | null;
  result: { winnerIds: string[]; reason: string } | null;
};
export type PublicState = Omit<
  EngineState,
  "phrase" | "spin" | "reveal" | "completedPhrase"
> & {
  spin: SpinState | null;
  reveal: RevealState | null;
  completedPhrase: PublicCompletedPhrase | null;
  maskedPhrase: string;
  isPaused: boolean;
  canAct: boolean;
  canGuess: boolean;
  noMoreVowels: boolean;
  wheel: readonly Wedge[];
};
export type EngineResult = {
  success: boolean;
  message?: string;
  event?: { type: string; payload: unknown };
  completed?: boolean;
};

export const PHRASES: readonly { category: string; phrase: string }[] = [
  { category: "Places", phrase: "Golden Gate Bridge" },
  { category: "Food", phrase: "Peanut Butter And Jelly" },
  { category: "Movies", phrase: "The Wizard Of Oz" },
  { category: "Nature", phrase: "Northern Lights" },
  { category: "Travel", phrase: "Window Seat" },
  { category: "Music", phrase: "Drum Solo" },
  { category: "Things", phrase: "A Stitch In Time" },
  { category: "Animals", phrase: "Red Panda" },
  { category: "Food", phrase: "Chocolate Chip Cookies" },
  { category: "Places", phrase: "Grand Canyon" },
  { category: "Everyday Life", phrase: "Rainy Day Fund" },
  { category: "Movies", phrase: "Back To The Future" },
  { category: "Nature", phrase: "Sandy Beach" },
  { category: "Music", phrase: "Dancing In The Moonlight" },
  { category: "Things", phrase: "Piece Of Cake" },
  { category: "Animals", phrase: "Busy Bee" },
  { category: "Travel", phrase: "Road Trip" },
  { category: "Food", phrase: "Fresh Squeezed Lemonade" },
  { category: "Places", phrase: "City Hall" },
  { category: "Everyday Life", phrase: "The Early Bird" },
  { category: "Movies", phrase: "Finding Nemo" },
  { category: "Nature", phrase: "Mountain Meadow" },
];
const vowel = (c: string) => /^[aeiou]$/.test(c);
const mod = (n: number, m: number) => ((n % m) + m) % m;

export class WheelEngine {
  readonly state: EngineState;
  #order: string[];
  #phrases: (typeof PHRASES)[number][];
  #nextPlayerAnchor: string | null = null;
  #fallbackId = 0;
  #paused = false;
  constructor(
    members: readonly GameMember[],
    phraseCount: number,
    choosePhraseIndex: (max: number) => number = (max) =>
      Math.floor(Math.random() * max),
  ) {
    const count = validatedPhraseCount(phraseCount),
      remaining = PHRASES.map((_, index) => index);
    this.#phrases = Array.from({ length: count }, () => {
      const draw = choosePhraseIndex(remaining.length),
        selectedIndex = Number.isSafeInteger(draw) && draw >= 0 && draw < remaining.length ? draw : 0,
        phraseIndex = remaining.splice(selectedIndex, 1)[0]!;
      return PHRASES[phraseIndex]!;
    });
    this.#order = members.filter((m) => m.role === "player").map((m) => m.id);
    this.state = {
      ...this.#phrases[0]!,
      phraseNumber: 1,
      phraseCount: count,
      players: members
        .filter((m) => m.role === "player")
        .map((m) => ({
          id: m.id,
          name: m.name,
          avatar: m.avatar,
          score: 0,
          isConnected: m.isConnected,
          hasLeft: false,
        })),
      currentPlayerId: null,
      phase: "playing",
      pendingSpin: null,
      choice: null,
      spin: null,
      spinSequence: 0,
      reveal: null,
      revealSequence: 0,
      wheelAngle: 0,
      revision: 0,
      guesses: [],
      revealedLetters: [],
      completedPhrase: null,
      result: null,
    };
    this.#setFirst();
  }
  #player(id: string) {
    return this.state.players.find((p) => p.id === id);
  }
  #eligible() {
    return this.state.players.filter((p) => !p.hasLeft);
  }
  #clearTurn() {
    this.state.pendingSpin = null;
    this.state.choice = null;
    this.state.spin = null;
  }
  #setFirst() {
    this.#nextPlayerAnchor = null;
    this.state.currentPlayerId =
      this.#order.find((id) => {
        const p = this.#player(id);
        return p && !p.hasLeft && p.isConnected;
      }) ?? null;
    this.#clearTurn();
  }
  #next(from: string) {
    const start = this.#order.indexOf(from);
    for (let step = 1; step <= this.#order.length; step++) {
      const id = this.#order[mod(start + step, this.#order.length)]!;
      const p = this.#player(id);
      if (p && !p.hasLeft && p.isConnected) {
        this.state.currentPlayerId = id;
        this.#nextPlayerAnchor = null;
        this.#clearTurn();
        return;
      }
    }
    this.state.currentPlayerId = null;
    this.#nextPlayerAnchor = from;
    this.#clearTurn();
  }
  #complete(reason: string) {
    this.state.phase = "complete";
    this.#clearTurn();
    const eligible = this.#eligible();
    const high = Math.max(-1, ...eligible.map((p) => p.score));
    this.state.result = {
      winnerIds:
        high < 0
          ? []
          : eligible.filter((p) => p.score === high).map((p) => p.id),
      reason,
    };
  }
  #finishPhrase(reason: string, playerId: string, now: number) {
    this.#clearTurn();
    this.state.reveal = null;
    this.state.revealedLetters = [
      ...new Set(
        [...this.state.phrase.toLowerCase()].filter((c) => /[a-z]/.test(c)),
      ),
    ];
    this.state.completedPhrase = {
      phraseNumber: this.state.phraseNumber,
      phraseCount: this.state.phraseCount,
      phrase: this.state.phrase,
      reason,
      playerId,
      startedAt: now,
      pausedAt: null,
    };
    if (this.state.phraseNumber === this.state.phraseCount)
      this.#complete(reason);
  }
  #advancePhrase() {
    const completed = this.state.completedPhrase;
    if (
      !completed ||
      this.state.phase !== "playing" ||
      completed.phraseNumber >= this.state.phraseCount
    )
      return { success: false } as const;
    const nextNumber = completed.phraseNumber + 1,
      next = this.#phrases[nextNumber - 1]!;
    this.state.category = next.category;
    this.state.phrase = next.phrase;
    this.state.phraseNumber = nextNumber;
    this.state.guesses = [];
    this.state.revealedLetters = [];
    this.state.completedPhrase = null;
    this.#next(completed.playerId);
    this.state.revision++;
    return {
      success: true,
      event: {
        type: "phrase-started",
        payload: {
          phraseNumber: this.state.phraseNumber,
          phraseCount: this.state.phraseCount,
          category: this.state.category,
        },
      },
    } as const;
  }
  #elapsed(t: { startedAt: number; pausedAt: number | null }, now: number) {
    return Math.max(0, (t.pausedAt ?? now) - t.startedAt);
  }
  #noMoreVowels() {
    return ![...this.state.phrase.toLowerCase()].some(
      (c) => vowel(c) && !this.state.guesses.includes(c),
    );
  }
  // Absence from the puzzle does not make an unused consonant illegal.
  #noMoreConsonants() {
    return [...CONSONANTS].every((c) => this.state.guesses.includes(c));
  }
  #masked(now: number) {
    const r = this.state.reveal;
    const shown = r
      ? Math.min(
          r.positions.length,
          Math.floor(this.#elapsed(r, now) / REVEAL_STEP_MS),
        )
      : 0;
    return [...this.state.phrase]
      .map((c, i) =>
        !/[a-z]/i.test(c) ||
        this.state.revealedLetters.includes(c.toLowerCase()) ||
        r?.positions.slice(0, shown).includes(i)
          ? c
          : "_",
      )
      .join("");
  }
  publicState(
    viewerId: string,
    role: string,
    isPaused: boolean,
    now = Date.now(),
  ): PublicState {
    const p = this.#player(viewerId),
      s = this.state.spin,
      r = this.state.reveal;
    const elapsed = s ? Math.min(SPIN_TOTAL_MS, this.#elapsed(s, now)) : 0;
    const spin: SpinState | null = s
      ? {
          ...s,
          wedge: { ...s.wedge },
          elapsedMs: elapsed,
          stage:
            elapsed < SPIN_DURATION_MS
              ? "spinning"
              : elapsed < SPIN_TOTAL_MS
                ? "landing"
                : "complete",
        }
      : null;
    const reveal: RevealState | null = r
      ? {
          id: r.id,
          sequence: r.sequence,
          playerId: r.playerId,
          letter: r.letter,
          positions: [...r.positions],
          startedAt: r.startedAt,
          pausedAt: r.pausedAt,
          elapsedMs: Math.min(
            r.positions.length * REVEAL_STEP_MS,
            this.#elapsed(r, now),
          ),
          stepDurationMs: REVEAL_STEP_MS,
        }
      : null;
    const canAct =
      !isPaused &&
      !this.#paused &&
      this.state.phase === "playing" &&
      role === "player" &&
      !!p &&
      !p.hasLeft &&
      p.isConnected &&
      viewerId === this.state.currentPlayerId &&
      !this.state.completedPhrase &&
      !r &&
      (!s || this.state.choice !== null);
    return {
      category: this.state.category,
      phraseNumber: this.state.phraseNumber,
      phraseCount: this.state.phraseCount,
      players: this.state.players.map((x) => ({ ...x })),
      currentPlayerId: this.state.currentPlayerId,
      phase: this.state.phase,
      pendingSpin: this.state.pendingSpin,
      choice: this.state.choice,
      spin,
      spinSequence: this.state.spinSequence,
      reveal,
      revealSequence: this.state.revealSequence,
      wheelAngle: this.state.wheelAngle,
      revision: this.state.revision,
      guesses: [...this.state.guesses],
      revealedLetters: [...this.state.revealedLetters],
      completedPhrase: this.state.completedPhrase
        ? {
            phraseNumber: this.state.completedPhrase.phraseNumber,
            phraseCount: this.state.completedPhrase.phraseCount,
            phrase: this.state.completedPhrase.phrase,
            reason: this.state.completedPhrase.reason,
            playerId: this.state.completedPhrase.playerId,
          }
        : null,
      result: this.state.result
        ? {
            winnerIds: [...this.state.result.winnerIds],
            reason: this.state.result.reason,
          }
        : null,
      maskedPhrase: this.#masked(now),
      isPaused,
      canAct,
      canGuess:
        canAct &&
        (this.state.choice === "cash" || this.state.choice === "free-play"),
      noMoreVowels: this.#noMoreVowels(),
      wheel: WHEEL.map((w) => ({ ...w })),
    };
  }
  action(
    id: string,
    type: string,
    payload: unknown,
    options: {
      spinId?: string;
      now?: number;
      wheelIndex?: number;
      chooseWheelIndex?: () => number;
    } = {},
  ): EngineResult {
    const now = options.now ?? Date.now(),
      player = this.#player(id),
      data = payload as Record<string, unknown> | null;
    if (this.#paused) return { success: false, message: "The game is paused." };
    if (this.state.phase !== "playing")
      return { success: false, message: "This game has finished." };
    if (!player || player.hasLeft || !player.isConnected)
      return { success: false, message: "Only connected players can play." };
    if (id !== this.state.currentPlayerId)
      return { success: false, message: "It is not your turn." };
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !Object.hasOwn(data, "revision") ||
      !Number.isSafeInteger(data.revision) ||
      data.revision !== this.state.revision
    )
      return { success: false, message: "Stale or invalid revision." };
    const keys: Record<string, string[]> = {
      spin: ["revision", "dragDistanceDegrees", "dragDurationMs"],
      "buy-vowel": ["revision"],
      "guess-letter": ["revision", "letter"],
      "choose-vowel": ["revision", "letter"],
      solve: ["revision", "phrase"],
    };
    if (
      !Object.hasOwn(keys, type) ||
      Object.keys(data).some((key) => !keys[type]!.includes(key))
    )
      return { success: false, message: "Malformed or unsupported action." };
    if (
      this.state.completedPhrase ||
      this.state.reveal ||
      (this.state.spin && this.state.choice === null)
    )
      return {
        success: false,
        message: this.state.completedPhrase
          ? "Wait for the next phrase."
          : "Wait for the presentation to finish.",
      };
    let event: { type: string; payload: unknown };
    if (type === "spin") {
      if (this.state.choice)
        return {
          success: false,
          message: "Complete your current choice first.",
        };
      const distance = data.dragDistanceDegrees,
        duration = data.dragDurationMs;
      if (
        (distance === undefined) !== (duration === undefined) ||
        (distance !== undefined &&
          (typeof distance !== "number" ||
            !Number.isFinite(distance) ||
            typeof duration !== "number" ||
            !Number.isFinite(duration) ||
            distance < 8 ||
            duration <= 0))
      )
        return { success: false, message: "Invalid drag." };
      // Draw only after validating the actor, revision, phase and drag.
      const index = options.chooseWheelIndex?.() ?? options.wheelIndex;
      if (!Number.isInteger(index) || index! < 0 || index! >= WHEEL.length)
        return { success: false, message: "Invalid spin." };
      const drag = Math.min(180, (distance as number) ?? 0),
        ms = Math.min(3000, Math.max(100, (duration as number) ?? 500));
      const strength =
        distance === undefined ? 0.5 : Math.min(1, (drag / ms) * 3);
      const start = this.state.wheelAngle,
        dragged = drag,
        target = mod(-index! * 30 - 15, 360);
      // Medium motion starts at 0.8 revolutions; advance to the chosen wedge
      // rather than biasing the outcome to fit the requested travel.
      // Keep release speed visible after wedge alignment by scaling a full turn
      // of the desired travel with the bounded drag strength.
      const desired = 180 + strength * (216 + 360);
      const minTravel = dragged + desired;
      const travel = minTravel + mod(target - mod(start + minTravel, 360), 360);
      const sequence = ++this.state.spinSequence;
      const spin: TimedSpin = {
        id: options.spinId ?? `engine-spin-${++this.#fallbackId}`,
        sequence,
        playerId: id,
        wedge: { ...WHEEL[index!]! },
        wheelIndex: index!,
        startedAt: now,
        pausedAt: null,
        spinDurationMs: SPIN_DURATION_MS,
        landingDurationMs: SPIN_LANDING_MS,
        startAngle: start,
        dragDistanceDegrees: drag,
        dragDurationMs: ms,
        travelDegrees: travel,
        endAngle: target,
      };
      this.state.spin = spin;
      event = {
        type: "spin-result",
        payload: {
          ...spin,
          wedge: { ...spin.wedge },
          elapsedMs: 0,
          stage: "spinning",
        },
      };
    } else if (type === "buy-vowel") {
      if (this.state.choice || player.score < 250 || this.#noMoreVowels())
        return { success: false, message: "A vowel cannot be purchased now." };
      this.state.choice = "vowel";
      event = { type: "vowel-purchase", payload: { playerId: id } };
    } else if (type === "guess-letter" || type === "choose-vowel") {
      const free = this.state.choice === "free-play",
        isVowel = type === "choose-vowel";
      if (
        isVowel
          ? this.state.choice !== "vowel" && !free
          : this.state.choice !== "cash" && !free
      )
        return {
          success: false,
          message: "That letter choice is not available.",
        };
      if (typeof data.letter !== "string" || !/^[a-z]$/i.test(data.letter))
        return { success: false, message: "Choose one letter." };
      const letter = data.letter.toLowerCase();
      if (vowel(letter) !== isVowel || this.state.guesses.includes(letter))
        return {
          success: false,
          message: "Choose an unused letter of the correct type.",
        };
      if (isVowel && !free && player.score < 250)
        return { success: false, message: "Not enough money." };
      const positions = [...this.state.phrase].flatMap((c, i) =>
        c.toLowerCase() === letter ? [i] : [],
      );
      const points = isVowel
        ? 0
        : positions.length * (free ? 500 : this.state.pendingSpin!);
      if (isVowel && !free) player.score -= 250;
      player.score += points;
      this.state.guesses.push(letter);
      const spin = this.state.spin;
      this.#clearTurn();
      if (positions.length) {
        const sequence = ++this.state.revealSequence;
        const completeGame = [...this.state.phrase.toLowerCase()].every(
          (c) =>
            !/[a-z]/.test(c) ||
            this.state.revealedLetters.includes(c) ||
            c === letter,
        );
        this.state.reveal = {
          id: `reveal-${sequence}`,
          sequence,
          playerId: id,
          letter,
          positions,
          startedAt: now,
          pausedAt: null,
          completeGame,
        };
      } else if (!free) this.#next(id);
      event = {
        type: "letter-guessed",
        payload: {
          playerId: id,
          letter,
          hitCount: positions.length,
          pointsEarned: points,
          spinId: spin?.id,
          spinSequence: spin?.sequence,
          revealId: this.state.reveal?.id,
          revealSequence: this.state.reveal?.sequence,
        },
      };
    } else if (type === "solve") {
      if (this.state.choice && this.state.choice !== "free-play")
        return {
          success: false,
          message: "Complete your current choice first.",
        };
      if (
        typeof data.phrase !== "string" ||
        !data.phrase.trim() ||
        data.phrase.length > 120
      )
        return { success: false, message: "Enter a complete phrase." };
      const correct =
          data.phrase.trim().toLowerCase() === this.state.phrase.toLowerCase(),
        free = this.state.choice === "free-play";
      if (correct) {
        player.score += 1000;
        this.#finishPhrase("Phrase solved", id, now);
      } else if (free) this.#clearTurn();
      else this.#next(id);
      event = {
        type: "solution-attempted",
        payload: { playerId: id, correct },
      };
    } else return { success: false, message: "That action is not supported." };
    this.state.revision++;
    return { success: true, event, completed: this.state.result !== null };
  }
  transition(now: number): EngineResult {
    const s = this.state.spin,
      r = this.state.reveal;
    if (
      this.state.completedPhrase &&
      this.state.phase === "playing" &&
      this.state.completedPhrase.pausedAt === null &&
      this.#elapsed(this.state.completedPhrase, now) >= PHRASE_RESULT_HOLD_MS
    )
      return this.#advancePhrase();
    if (
      s &&
      s.pausedAt === null &&
      this.#elapsed(s, now) >= SPIN_TOTAL_MS &&
      this.state.choice === null
    ) {
      this.state.wheelAngle = s.endAngle;
      const player = this.#player(s.playerId)!;
      if (s.wedge.type === "cash") {
        if (this.#noMoreConsonants()) this.#clearTurn();
        else {
          this.state.pendingSpin = s.wedge.value;
          this.state.choice = "cash";
        }
      } else if (s.wedge.type === "free-play") this.state.choice = "free-play";
      else {
        if (s.wedge.type === "bankrupt") player.score = 0;
        this.#next(s.playerId);
      }
      this.state.revision++;
      return {
        success: true,
        event: {
          type: "spin-landed",
          payload: {
            id: s.id,
            sequence: s.sequence,
            playerId: s.playerId,
            wedge: { ...s.wedge },
            wheelIndex: s.wheelIndex,
            wheelAngle: this.state.wheelAngle,
          },
        },
      };
    }
    // Keep the final white tile visible before unlocking or showing results.
    if (
      r &&
      r.pausedAt === null &&
      this.#elapsed(r, now) >=
        r.positions.length * REVEAL_STEP_MS + REVEAL_HOLD_MS
    ) {
      this.state.revealedLetters.push(r.letter);
      this.state.reveal = null;
      if (r.completeGame)
        this.#finishPhrase("All letters revealed", r.playerId, now);
      this.state.revision++;
      return {
        success: true,
        event: {
          type: "reveal-complete",
          payload: { id: r.id, sequence: r.sequence },
        },
        completed: this.state.phase === "complete",
      };
    }
    return { success: false };
  }
  syncMembers(members: readonly GameMember[]) {
    for (const p of this.state.players) {
      const m = members.find((x) => x.id === p.id);
      p.isConnected = !!m?.isConnected;
    }
  }
  disconnected(id: string) {
    const p = this.#player(id);
    if (!p || this.state.phase === "complete") return;
    p.isConnected = false;
    if (id === this.state.currentPlayerId && !this.state.completedPhrase)
      this.#next(id);
    this.state.revision++;
  }
  reconnected(id: string, previousId = id) {
    const old = this.#player(previousId),
      m = this.#player(id);
    if (old && previousId !== id && this.state.phase !== "complete") {
      old.id = id;
      old.isConnected = true;
      if (this.state.completedPhrase?.playerId === previousId)
        this.state.completedPhrase.playerId = id;
      const i = this.#order.indexOf(previousId);
      if (i >= 0) this.#order[i] = id;
      if (this.state.currentPlayerId === previousId)
        this.state.currentPlayerId = id;
    } else if (m) m.isConnected = true;
    if (
      this.state.phase !== "complete" &&
      this.state.currentPlayerId === null &&
      this.#eligible().some((p) => p.isConnected)
    )
      this.#nextPlayerAnchor
        ? this.#next(this.#nextPlayerAnchor)
        : this.#setFirst();
    this.state.revision++;
  }
  removed(id: string) {
    if (this.state.phase === "complete") return;
    const p = this.#player(id);
    if (!p || p.hasLeft) return;
    const current = id === this.state.currentPlayerId;
    p.hasLeft = true;
    p.isConnected = false;
    if (!this.#eligible().length) {
      this.state.reveal = null;
      this.#complete("All players left");
    } else if (current && !this.state.completedPhrase) this.#next(id);
    else if (this.state.currentPlayerId === null) this.#setFirst();
    this.state.revision++;
  }
  maskedPhrase(now = Date.now()) {
    return this.#masked(now);
  }
  pauseSpin(now: number) {
    this.#paused = true;
    for (const t of [
      this.state.spin,
      this.state.reveal,
      this.state.completedPhrase,
    ])
      if (t && t.pausedAt === null) t.pausedAt = now;
    this.state.revision++;
  }
  resumeSpin(now: number) {
    this.#paused = false;
    for (const t of [
      this.state.spin,
      this.state.reveal,
      this.state.completedPhrase,
    ])
      if (t && t.pausedAt !== null) {
        t.startedAt += Math.max(0, now - t.pausedAt);
        t.pausedAt = null;
      }
    this.state.revision++;
  }
}
