import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { PHRASES, WHEEL } from "./engine";

type Listener = (event: any) => void;

class FakeElement {
  private ownText = "";
  private classes = new Set<string>();
  private captured = new Set<number>();
  readonly attrs = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly listeners = new Map<string, Set<Listener>>();
  readonly style = {
    properties: new Map<string, string>(),
    setProperty(name: string, value: string) { this.properties.set(name, value); }
  };
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  textWrites = 0;
  disabled = false;
  hidden = false;
  tabIndex = 0;
  inert = false;
  value = "";
  scrollTop = 0;
  scrollHeight = 0;
  type = "";

  constructor(readonly tagName: string, private owner?: FakeDocument) {}

  get className() { return [...this.classes].join(" "); }
  set className(value: string) { this.classes = new Set(value.split(/\s+/).filter(Boolean)); }
  readonly classList = {
    add: (...names: string[]) => { names.forEach(name => this.classes.add(name)); },
    remove: (...names: string[]) => { names.forEach(name => this.classes.delete(name)); },
    toggle: (name: string, enabled = !this.classes.has(name)) => {
      if (enabled) this.classes.add(name);
      else this.classes.delete(name);
      return enabled;
    },
    contains: (name: string) => this.classes.has(name)
  };

  get textContent() { return this.ownText + this.children.map(child => child.textContent).join(""); }
  set textContent(value: string) {
    this.replaceChildren();
    this.ownText = value;
    this.textWrites++;
  }

  get isConnected(): boolean { return this === this.owner?.body || !!this.parentElement?.isConnected; }

  append(...nodes: FakeElement[]) {
    for (const node of nodes) {
      if (node.parentElement) node.parentElement.children = node.parentElement.children.filter(child => child !== node);
      node.parentElement = this;
      this.children.push(node);
    }
  }

  replaceChildren(...nodes: FakeElement[]) {
    this.ownText = "";
    for (const child of this.children) child.parentElement = null;
    this.children = [];
    this.append(...nodes);
  }

  setAttribute(name: string, value: string) {
    if (name === "class") this.className = value;
    else this.attrs.set(name, value);
    if (name === "hidden") this.hidden = true;
    if (name.startsWith("data-")) this.dataset[name.slice(5).replace(/-(\w)/g, (_, char) => char.toUpperCase())] = value;
  }
  getAttribute(name: string) { return name === "class" ? this.className : this.attrs.get(name) ?? null; }
  removeAttribute(name: string) {
    this.attrs.delete(name);
    if (name === "hidden") this.hidden = false;
  }

  contains(node: FakeElement): boolean { return node === this || this.children.some(child => child.contains(node)); }

  focus() {
    for (let node: FakeElement | null = this; node; node = node.parentElement) {
      if (node.disabled || node.hidden || node.inert) return;
    }
    if (this.isConnected && this.owner) this.owner.activeElement = this;
  }

  addEventListener(type: string, listener: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: Listener) { this.listeners.get(type)?.delete(listener); }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    const event = {
      defaultPrevented: false, currentTarget: this, target: this, key: "",
      preventDefault() { this.defaultPrevented = true; },
      ...props
    };
    for (const listener of this.listeners.get(type) ?? []) listener(event);
    return event;
  }

  getBoundingClientRect() { return { left: 0, top: 0, width: 440, height: 440 }; }
  setPointerCapture(id: number) { this.captured.add(id); }
  hasPointerCapture(id: number) { return this.captured.has(id); }
  releasePointerCapture(id: number) { this.captured.delete(id); }

  private matchesSelector(selector: string): boolean {
    if (selector === "*") return true;
    if (selector.startsWith(".")) return this.classList.contains(selector.slice(1));
    const attr = selector.match(/^\[([^=\]]+)(?:=['"]([^'"]*)['"])?\]$/);
    if (attr) return attr[2] === undefined ? this.getAttribute(attr[1]) !== null : this.getAttribute(attr[1]) === attr[2];
    return this.tagName === selector.toUpperCase();
  }

  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  querySelectorAll(selector: string): FakeElement[] {
    const [first, second] = selector.split(" ");
    const descendants = this.children.flatMap(child => [child, ...child.querySelectorAll("*")]);
    const matches = descendants.filter(child => child.matchesSelector(first));
    return second ? matches.flatMap(child => child.querySelectorAll(second)) : matches;
  }
}

class FakeDocument extends FakeElement {
  readonly body = new FakeElement("BODY", this);
  activeElement = this.body;

  constructor() { super("#DOCUMENT"); }
  createElement = (tag: string) => new FakeElement(tag.toUpperCase(), this);
  createElementNS = (_namespace: string, tag: string) => this.createElement(tag);
}

const template = readFileSync(path.join(__dirname, "../public/template.html"), "utf8");
const script = readFileSync(path.join(__dirname, "../public/client.js"), "utf8");
const css = readFileSync(path.join(__dirname, "../public/style.css"), "utf8");

function installMarkup(document: FakeDocument, root: FakeElement) {
  const nodes = [root];
  const voidTags = new Set(["input"]);
  for (const match of template.matchAll(/<(\/?)([\w-]+)([^<>]*)>/g)) {
    const [, closing, tag, attributes] = match;
    if (closing) {
      nodes.pop();
      continue;
    }
    const el = document.createElement(tag);
    for (const [, name, value] of attributes.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) el.setAttribute(name, value ?? "");
    nodes.at(-1)!.append(el);
    if (!voidTags.has(tag) && !attributes.endsWith("/")) nodes.push(el);
  }
}

function createClient(options: { reducedMotion?: boolean; mobile?: boolean; role?: string; denied?: boolean } = {}) {
  const document = new FakeDocument();
  const root = document.createElement("div");
  document.body.append(root);
  installMarkup(document, root);
  let time = 0;
  let nextTimer = 0;
  let clockIncrement = 0;
  let clockOffset = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  function later(callback: () => void, delay: number) {
    const id = ++nextTimer;
    timers.set(id, { at: time + delay, callback });
    return id;
  }
  const media = new class extends FakeElement {
    matches = !!options.reducedMotion;
    change(matches: boolean) {
      this.matches = matches;
      this.dispatch("change");
    }
  }("MEDIA");
  let module: any;
  const actions: any[] = [], chatSent: string[] = [], notifications: string[] = [];
  runInNewContext(script, {
    window: {
      GameHubRegisterGameClientModule: (_id: string, value: any) => { module = value; },
      matchMedia: (query: string) => query.includes("max-width") ? { matches: !!options.mobile } : media,
      requestAnimationFrame: (callback: () => void) => later(callback, 16),
      cancelAnimationFrame: (id: number) => timers.delete(id)
    },
    document, performance: { now: () => { const value = time + clockOffset; clockOffset += clockIncrement; return value; } }, setTimeout: later, clearTimeout: (id: number) => timers.delete(id)
  });
  const client = module.mount({
    root, memberId: "p1", role: options.role ?? "player",
    submitAction: async (action: any) => {
      actions.push(JSON.parse(JSON.stringify(action)));
      return options.denied ? { success: false, message: "Action rejected" } : { success: true };
    },
    sendChat: async (message: string) => { chatSent.push(message); return { success: true }; },
    notify: (message: string) => notifications.push(message)
  });
  function advance(ms: number) {
    const target = time + ms;
    while (true) {
      const due = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      time = due[1].at;
      due[1].callback();
    }
    time = target;
  }
  return {
    client, root, get: (name: string) => root.querySelector(`[data-${name}]`)!,
    document, actions, chatSent, notifications, media, advance, timers,
    tickClock: (increment: number) => { clockIncrement = increment; clockOffset = 0; }
  };
}

const state = (extra: Record<string, unknown> = {}) => ({
  category: "Places",
  players: [
    { id: "p1", name: "Alex", avatar: "🦊", score: 1250, isConnected: true, hasLeft: false },
    { id: "p2", name: "Maya", avatar: "🐼", score: 900, isConnected: true, hasLeft: false }
  ],
  currentPlayerId: "p1", phase: "playing", revision: 1, pendingSpin: null,
  choice: null, spin: null, spinSequence: 0, reveal: null, revealSequence: 0,
  guesses: [], revealedLetters: [], maskedPhrase: "______ ______",
  isPaused: false, canAct: true, canGuess: false, result: null, noMoreVowels: false,
  wheel: WHEEL, wheelAngle: 0,
  ...extra
});

function spin(wheelIndex = 3, elapsedMs = 0, extra: Record<string, unknown> = {}) {
  const endAngle = ((-30 * wheelIndex - 15) % 360 + 360) % 360;
  return {
    id: "spin-1", sequence: 1, playerId: "p1", wedge: WHEEL[wheelIndex], wheelIndex,
    startedAt: 10_000, pausedAt: null, elapsedMs,
    spinDurationMs: 7000, landingDurationMs: 1000, startAngle: 0,
    dragDistanceDegrees: 0, dragDurationMs: 500, travelDegrees: 360 + endAngle, endAngle,
    stage: elapsedMs < 7000 ? "spinning" : elapsedMs < 8000 ? "landing" : "complete",
    ...extra
  };
}

const spinState = (item: ReturnType<typeof spin>, extra: Record<string, unknown> = {}) =>
  state({ revision: 2, spin: item, spinSequence: item.sequence, canAct: false, ...extra });

const reveal = (elapsedMs = 0, extra: Record<string, unknown> = {}) => ({
  id: "reveal-1", sequence: 1, playerId: "p1", letter: "e", positions: [1, 4, 7],
  startedAt: 10_000, pausedAt: null, elapsedMs, stepDurationMs: 1000,
  ...extra
});

type View = ReturnType<typeof createClient>;
const letters = (view: View) => view.get("keypad").children;
const tile = (view: View, position: number) => view.root.querySelector(`[data-position="${position}"]`)!;
const rotation = (view: View, node: string) => Number(view.get(node).getAttribute("transform")?.match(/rotate\(([^ ]+)/)?.[1]);
function dragPoint(angle: number, pointerType = "mouse", pointerId = 4) {
  const radians = angle * Math.PI / 180;
  return { pointerId, pointerType, isPrimary: true, button: 0, clientX: 220 + Math.cos(radians) * 170, clientY: 220 + Math.sin(radians) * 170 };
}

test("gameplay paths send a revision and only the payload fields allowed by the current choice", () => {
  const v = createClient();
  v.client.receiveState(state());
  assert.equal(v.get("solve-input").disabled, false);
  assert.match(v.get("action-help").textContent, /solve/);
  v.get("buy-vowel").dispatch("click");
  assert.deepEqual(v.actions, [{ type: "buy-vowel", payload: { revision: 1 } }]);
  v.get("buy-vowel").dispatch("click");
  assert.equal(v.actions.length, 1);
  v.client.receiveState(state({ revision: 2, choice: "vowel", guesses: ["a"] }));
  assert.equal(v.get("vowels").children[0].disabled, true);
  assert.equal(v.get("solve-input").disabled, true);
  v.get("vowels").children[2].dispatch("click");
  v.get("choose-vowel").dispatch("click");
  assert.deepEqual(v.actions.at(-1), { type: "choose-vowel", payload: { letter: "I", revision: 2 } });
  v.client.receiveState(spinState(spin(3, 8000), { revision: 4, choice: "cash", pendingSpin: 750, canAct: true, canGuess: true, guesses: ["r"] }));
  assert.equal(letters(v)[0].disabled, true);
  assert.equal(letters(v)[17].disabled, true);
  assert.equal(v.get("solve-input").disabled, true);
  letters(v)[1].dispatch("click");
  assert.deepEqual(v.actions.at(-1), { type: "guess-letter", payload: { letter: "B", revision: 4 } });
  v.client.receiveState(state({ revision: 5, spinSequence: 1 }));
  assert.equal(v.get("solve-input").disabled, false);
  v.get("solve-input").value = "  Golden Gate Bridge  ";
  v.get("solve-form").dispatch("submit");
  assert.deepEqual(v.actions.at(-1), { type: "solve", payload: { phrase: "Golden Gate Bridge", revision: 5 } });
});

test("mobile idle no-vowels view keeps one live wheel in the bordered wheel slot", () => {
  const v = createClient({ mobile: true });
  v.client.receiveState(state({ noMoreVowels: true, guesses: ["a", "e", "i", "o", "u"] }));
  const wheel = v.get("spin-view");
  assert.equal(wheel.parentElement, v.get("wheel-slot"));
  assert.equal(wheel.hidden, false);
  assert.equal(wheel.tabIndex, -1, "the idle wheel is visible but does not claim spin interaction");
  assert.equal(v.root.querySelectorAll("[data-spin-wheel]").length, 1);
  assert.equal(wheel.querySelectorAll("[id]").length, 2, "the live wheel's SVG IDs occur once");
  assert.match(css, /\.wheel-game:not\(\.is-active-spin\) \.wheel-preview \.spin-view\s*\{[^}]*align-content:\s*center/s,
    "the idle SVG participates in vertical centering inside its mobile wheel slot");
  assert.match(css, /\.wheel-game\.is-active-spin \.spin-view\s*\{[^}]*align-content:\s*center/s,
    "the active SVG is vertically centered inside its mobile wheel slot");
  assert.match(css, /\.wheel-game\.is-active-spin \.spin-wheel\s*\{[^}]*position:\s*relative/s,
    "the active wheel artwork participates in the centered spin-view grid");

  v.get("spin").dispatch("click");
  assert.equal(wheel.parentElement, v.get("wheel-slot"));
  assert.equal(wheel.hidden, false);
  assert.equal(wheel.tabIndex, 0);
  v.client.receiveState(spinState(spin()));
  assert.equal(wheel.parentElement, v.get("wheel-slot"));
  assert.equal(wheel.hidden, false);
});

test("Free Play exposes protected consonants, vowels and solve even when ordinary purchases are unavailable", () => {
  const v = createClient();
  const free = spinState(spin(8, 8000), { choice: "free-play", canAct: true, canGuess: true, noMoreVowels: true });
  v.client.receiveState(free);
  assert.equal(v.get("buy-vowel").hidden, true);
  assert.equal(v.get("vowels").hidden, false);
  assert.equal(v.get("solve-input").disabled, false);
  assert.equal(letters(v)[1].disabled, false);
  assert.match(v.get("choose-vowel").textContent, /Free/);
  v.get("choose-vowel").dispatch("click");
  assert.deepEqual(v.actions.at(-1), { type: "choose-vowel", payload: { letter: "A", revision: 2 } });
});

test("keyboard focus and Enter/Space automatic spin use the same revisioned path without drag fields", () => {
  const v = createClient();
  v.client.receiveState(state());
  v.get("spin").focus();
  v.get("spin").dispatch("click");
  assert.equal(v.document.activeElement, v.get("spin-view"));
  assert.equal(v.get("spin-view").hidden, false);
  v.get("spin-view").dispatch("keydown", { key: "Enter" });
  v.get("spin-view").dispatch("keydown", { key: " " });
  assert.deepEqual(v.actions, [{ type: "spin", payload: { revision: 1 } }]);
});

test("idle timer submits once after two seconds and cancellation, pause, state change, and unmount clear it", () => {
  const v = createClient();
  v.client.receiveState(state());
  v.get("spin").dispatch("click");
  v.advance(1999);
  assert.equal(v.actions.length, 0);
  v.advance(1);
  assert.deepEqual(v.actions, [{ type: "spin", payload: { revision: 1 } }]);
  v.advance(3000);
  assert.equal(v.actions.length, 1, "timer cannot submit twice");

  const cancelled = createClient();
  cancelled.client.receiveState(state());
  cancelled.get("spin").dispatch("click");
  cancelled.get("cancel-spin").dispatch("click");
  cancelled.advance(2500);
  assert.equal(cancelled.actions.length, 0);

  const paused = createClient();
  paused.client.receiveState(state());
  paused.get("spin").dispatch("click");
  paused.client.setPaused(true);
  paused.advance(2500);
  assert.equal(paused.actions.length, 0);

  const changed = createClient();
  changed.client.receiveState(state());
  changed.get("spin").dispatch("click");
  changed.client.receiveState(state({ revision: 2, currentPlayerId: "p2", canAct: false }));
  changed.advance(2500);
  assert.equal(changed.actions.length, 0);

  const unmounted = createClient();
  unmounted.client.receiveState(state());
  unmounted.get("spin").dispatch("click");
  unmounted.client.destroy();
  unmounted.advance(2500);
  assert.equal(unmounted.actions.length, 0);
});

test("idle countdown pauses during hand interaction and clockwise release speed is submitted", () => {
  const v = createClient();
  v.client.receiveState(state());
  v.get("spin").dispatch("click");
  v.advance(1200);
  const wheel = v.get("spin-view");
  wheel.dispatch("pointerdown", dragPoint(-90));
  v.advance(3000);
  assert.equal(v.actions.length, 0, "active pointer interaction prevents the idle action");
  wheel.dispatch("pointerup", dragPoint(-90));
  v.advance(799);
  assert.equal(v.actions.length, 0, "the timer resumes with its remaining time");
  v.advance(1);
  assert.deepEqual(v.actions, [{ type: "spin", payload: { revision: 1 } }]);

  const fast = createClient();
  fast.client.receiveState(state());
  fast.get("spin").dispatch("click");
  fast.get("spin-view").dispatch("pointerdown", dragPoint(-90));
  fast.advance(100);
  fast.get("spin-view").dispatch("pointermove", dragPoint(0));
  fast.get("spin-view").dispatch("pointerup", dragPoint(0));
  assert.equal(fast.actions[0].payload.dragDurationMs, 100);

  const slow = createClient();
  slow.client.receiveState(state());
  slow.get("spin").dispatch("click");
  slow.get("spin-view").dispatch("pointerdown", dragPoint(-90));
  slow.advance(800);
  slow.get("spin-view").dispatch("pointermove", dragPoint(0));
  slow.get("spin-view").dispatch("pointerup", dragPoint(0));
  assert.equal(slow.actions[0].payload.dragDurationMs, 800);
  assert.ok(fast.actions[0].payload.dragDistanceDegrees / fast.actions[0].payload.dragDurationMs
    > slow.actions[0].payload.dragDistanceDegrees / slow.actions[0].payload.dragDurationMs,
  "fast and slow releases carry measurably different spin strengths");
});

test("chat and spectators render from GameHub and the composer sends through GameHub", async () => {
  const v = createClient();
  v.client.receiveState(state());
  v.get("chat").scrollHeight = 42;
  v.client.receivePlatformEvent({ type: "chat-message", payload: { senderId: "p1", senderName: "Alex", message: "A local message" } });
  v.client.receivePlatformEvent({ type: "chat-message", payload: { senderId: "p2", senderName: "Maya", message: "<Nice spin!>" } });
  v.client.receivePlatformEvent({ type: "spectators", payload: [{ avatar: "🐸", name: "Kim" }] });
  v.root.querySelector("[data-tab='spectators']")!.dispatch("click");
  assert.match(v.get("spectators").textContent, /Kim/);
  v.root.querySelector("[data-tab='chat']")!.dispatch("click");
  assert.equal(v.get("chat").textContent, "AlexA local messageMaya<Nice spin!>");
  assert.deepEqual(v.get("chat").children.map(line => line.className), ["chat-bubble local", "chat-bubble other"]);
  assert.equal(v.get("chat").scrollTop, 42);
  v.get("chat-input").value = "  Hello!  ";
  v.get("chat-form").dispatch("submit");
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(v.chatSent, ["Hello!"]);
  assert.equal(v.get("chat-input").value, "");
});

test("chat keeps the newest 50 GameHub messages in order with sender identity and scrolling", () => {
  const v = createClient();
  v.client.receiveState(state());
  const chat = v.get("chat");
  chat.scrollHeight = 500;

  const emit = (i: number) => v.client.receivePlatformEvent({ type: "chat-message", payload: {
    senderId: i % 2 ? "p1" : "p2", senderName: i % 2 ? "Alex" : "Maya", message: `Message ${i}`
  } });
  for (let i = 1; i <= 9; i++) emit(i);
  assert.equal(chat.children.length, 9, "the ninth event remains available");
  assert.equal(chat.children[0].textContent, "AlexMessage 1");
  for (let i = 10; i <= 50; i++) emit(i);
  assert.equal(chat.children.length, 50);
  assert.equal(chat.children[0].textContent, "AlexMessage 1");
  assert.equal(chat.children[49].textContent, "MayaMessage 50");
  assert.equal(chat.children[0].className, "chat-bubble local");
  assert.equal(chat.children[1].className, "chat-bubble other");
  assert.equal(chat.scrollTop, 500);

  // A later host event evicts only the oldest item and preserves the latest 50.
  v.client.receivePlatformEvent({ type: "chat-message", payload: {
    senderId: "p1", senderName: "Alex", message: "Message 51"
  } });
  assert.equal(chat.children.length, 50);
  assert.equal(chat.children[0].textContent, "MayaMessage 2");
  assert.equal(chat.children[49].textContent, "AlexMessage 51");
  assert.equal(chat.scrollTop, 500);

  // GameHub's restored history arrives as chat-message events too; its full batch remains visible.
  const restored = createClient();
  restored.client.receiveState(state());
  for (let i = 1; i <= 50; i++) {
    restored.client.receivePlatformEvent({ type: "chat-message", payload: {
      senderId: i === 50 ? "p1" : "p2", senderName: i === 50 ? "Alex" : "Maya", message: `Restored ${i}`
    } });
  }
  assert.equal(restored.get("chat").children.length, 50);
  assert.equal(restored.get("chat").children[0].textContent, "MayaRestored 1");
  assert.equal(restored.get("chat").children[49].className, "chat-bubble local");
});

test("scoreboard preserves supplied ping, fallback, panel selection and previous focus", () => {
  const v = createClient();
  const initial = state();
  v.client.receiveState(state({ players: [{ ...initial.players[0], pingMs: 47.8 }, initial.players[1]] }));
  const spectator = v.root.querySelector("[data-tab='spectators']")!;
  spectator.dispatch("click");
  spectator.focus();
  v.get("score-open").dispatch("click");
  assert.equal(v.get("score-modal").hidden, false);
  assert.equal(v.document.activeElement, v.get("score-close"));
  assert.equal(v.get("score-table").children[0].children[2].textContent, "48 ms");
  assert.equal(v.get("score-table").children[1].children[2].children[0].getAttribute("aria-label"), "No ping supplied");
  assert.doesNotMatch(v.get("players").textContent, /48 ms|ping/i);
  v.get("score-close").dispatch("click");
  assert.equal(v.document.activeElement, spectator);
  assert.equal(v.root.querySelector("[data-panel='spectators']")!.hidden, false);
  // A synthetic activation from outside the game falls back to the opening button.
  v.document.body.focus();
  v.get("score-open").dispatch("click");
  v.get("modal-backdrop").dispatch("click");
  assert.equal(v.document.activeElement, v.get("score-open"));
});

test("ordinary Tab and Shift+Tab are native inside and outside the scoreboard, and Escape restores focus", () => {
  const v = createClient();
  v.client.receiveState(state());
  for (const target of [v.get("spin"), v.get("solve-input"), v.get("chat-input"), v.document.body]) {
    for (const modifiers of [{}, { shiftKey: true }, { ctrlKey: true }, { altKey: true }]) {
      assert.equal(v.document.dispatch("keydown", { key: "Tab", target, ...modifiers }).defaultPrevented, false);
      assert.equal(v.get("score-modal").hidden, true);
    }
  }
  v.get("score-open").focus();
  v.get("score-open").dispatch("click");
  assert.equal(v.document.dispatch("keydown", { key: "Tab", target: v.get("score-close") }).defaultPrevented, false);
  assert.equal(v.document.dispatch("keydown", { key: "Tab", shiftKey: true, target: v.get("score-close") }).defaultPrevented, false);
  const settingsClose = v.document.createElement("button");
  assert.equal(v.document.dispatch("keydown", { key: "Escape", target: settingsClose }).defaultPrevented, false);
  assert.equal(v.document.dispatch("keydown", { key: "Escape", target: v.get("score-close") }).defaultPrevented, true);
  assert.equal(v.document.activeElement, v.get("score-open"));
  v.get("score-open").dispatch("click");
  v.client.destroy();
  assert.equal(v.get("score-modal").hidden, true);
  assert.equal(v.document.activeElement, v.get("score-open"));
  assert.equal(v.document.body.classList.contains("modal-open"), false);
  assert.equal(v.document.listeners.get("keydown")?.size, 0);
});

test("the authoritative wheel table renders all labels radially and 36 rim pegs in groups of three", () => {
  const v = createClient();
  v.client.receiveState(spinState(spin()));
  const sectors = v.root.querySelectorAll("[data-wheel-index]");
  const labels = v.root.querySelectorAll("[data-wheel-label-index]");
  const pegs = v.root.querySelectorAll(".wheel-peg");
  assert.equal(sectors.length, WHEEL.length);
  assert.deepEqual(labels.map(label => label.textContent),
    ["$250", "$500", "BANKRUPT", "$750", "$1,000", "LOSE A TURN", "$250", "$750", "FREE PLAY", "$500", "$1,000", "$750"]);
  assert.equal(pegs.length, 36);
  assert.equal(v.root.querySelectorAll(".boundary-peg").length, 12);
  assert.equal(v.root.querySelectorAll(".interior-peg").length, 24);
  for (const [index, peg] of pegs.entries()) {
    const x = Number(peg.getAttribute("cx")) - 220, y = Number(peg.getAttribute("cy")) - 220;
    assert.ok(Math.abs(Math.hypot(x, y) - 203) < .002);
    assert.ok(Math.abs(((Math.atan2(y, x) * 180 / Math.PI + 450) % 360) - index * 10) < .002);
    assert.equal(peg.classList.contains("boundary-peg"), index % 3 === 0);
    assert.equal(peg.hidden, false);
  }
  labels.forEach((label, index) => assert.match(label.getAttribute("transform")!, new RegExp(`^rotate\\(${-75 + index * 30} `)));
});

test("all twelve sectors land on their own index with an outline painted over both neighbors", () => {
  const v = createClient();
  WHEEL.forEach((_, index) => {
    const item = spin(index, 7300, { id: `spin-${index + 1}`, sequence: index + 1 });
    v.client.receiveState(spinState(item, { revision: index + 3 }));
    const outline = v.get("winning-highlight");
    assert.equal(outline.getAttribute("data-selected-index"), String(index));
    assert.match(outline.getAttribute("d")!, /^M.* L.* A188 188 .* L.* A56.5 56.5 .* Z$/);
    assert.equal((rotation(v, "wheel-rotor") + index * 30 + 15) % 360, 0);
    const children = v.get("wheel-rotor").children;
    assert.ok(children.indexOf(outline) > children.indexOf(v.root.querySelector("[data-wheel-index='11']")!));
    assert.ok(children.indexOf(outline) < children.indexOf(v.root.querySelector(".wheel-peg")!));
  });
  assert.equal(v.get("spin-view").classList.contains("is-zoomed"), true);
  assert.ok(Number(v.get("spin-view").style.properties.get("--landing-progress")) > .99);
  assert.equal(v.get("solve-input").disabled, true);
});

test("flipper deflects from the same angle at successive crossings and settles on pause and landing", () => {
  const v = createClient();
  const item = spin(3, 0, { travelDegrees: 255 });
  v.client.receiveState(spinState(item));
  assert.equal(rotation(v, "spin-pointer"), -14);
  const moving: [number, number][] = [];
  for (let ms = 0; ms < 410; ms += 16) {
    v.advance(16);
    moving.push([rotation(v, "wheel-rotor"), rotation(v, "spin-pointer")]);
  }
  for (const peg of [10, 20, 30]) {
    const contacts = moving.filter(([angle, deflect]) => Math.abs(angle - peg) < 1.4 && deflect < -3);
    assert.ok(contacts.length, `Expected physical contact at ${peg} degrees`);
  }
  assert.ok(moving.some(([angle, deflect]) => angle % 10 > 4 && angle % 10 < 8 && deflect === 0));
  const angle = rotation(v, "wheel-rotor");
  v.client.setPaused(true);
  assert.equal(rotation(v, "spin-pointer"), 0);
  v.advance(2000);
  assert.equal(rotation(v, "wheel-rotor"), angle);
  assert.equal(v.timers.size, 0);
  v.client.setPaused(false);
  v.advance(200);
  assert.ok(rotation(v, "wheel-rotor") > angle);
  v.advance(7000);
  assert.equal(rotation(v, "spin-pointer"), 0);
  assert.equal(v.timers.size, 1);
  v.advance(500);
  assert.equal(v.timers.size, 0);
});

test("90 degree fast and slow releases diverge visibly and land on server-selected wedge four", () => {
  const slow = createClient();
  const slowSpin = spin(4, 0, { id: "slow", dragDistanceDegrees: 90, dragDurationMs: 1500, travelDegrees: 585 });
  slow.client.receiveState(spinState(slowSpin));
  const fast = createClient();
  const fastSpin = spin(4, 0, { id: "fast", dragDistanceDegrees: 90, dragDurationMs: 300, travelDegrees: 945 });
  fast.client.receiveState(spinState(fastSpin));

  slow.advance(1750);
  fast.advance(1750);
  assert.notEqual(rotation(slow, "wheel-rotor"), rotation(fast, "wheel-rotor"));
  assert.ok(Math.abs(rotation(slow, "wheel-rotor") - rotation(fast, "wheel-rotor")) > 100,
    "the server travel values produce visibly different mid-spin positions");

  for (const [viewer, item] of [[slow, slowSpin], [fast, fastSpin]] as const) {
    viewer.client.receiveState(spinState({ ...item, elapsedMs: 7300 }, { revision: 3, isPaused: true }));
    assert.equal(viewer.get("winning-highlight").getAttribute("data-selected-index"), "4");
    assert.equal((rotation(viewer, "wheel-rotor") % 360 + 360) % 360, item.endAngle,
      "the accumulated angle lands on the authoritative wedge modulo full turns");
    const landed = rotation(viewer, "wheel-rotor");
    viewer.advance(2000);
    assert.equal(rotation(viewer, "wheel-rotor"), landed, "paused landing remains synchronized and frozen");
  }
});

test("equal-travel release speeds remain visible and synchronized through pause and reconnect", () => {
  const samples: number[] = [];
  for (const [duration, travel] of [[300, 945], [600, 585], [1000, 585], [1500, 585]] as const) {
    const item = spin(4, 0, { id: `speed-${duration}`, dragDistanceDegrees: 90, dragDurationMs: duration, travelDegrees: travel });
    const first = createClient(), second = createClient();
    first.client.receiveState(spinState(item));
    second.client.receiveState(spinState(item));
    first.advance(1750); second.advance(1750);
    const paused = spin(4, 1750, { ...item, elapsedMs: 1750, pausedAt: 11750 });
    first.client.receiveState(spinState(paused, { revision: 3, isPaused: true }));
    second.client.receiveState(spinState(paused, { revision: 3, isPaused: true }));
    const angle = rotation(first, "wheel-rotor");
    assert.equal(rotation(second, "wheel-rotor"), angle);
    first.advance(1000); second.advance(1000);
    assert.equal(rotation(first, "wheel-rotor"), angle);
    const reconnected = createClient();
    reconnected.client.receiveState(spinState(paused, { revision: 3, isPaused: true }));
    assert.equal(rotation(reconnected, "wheel-rotor"), angle);
    samples.push(angle);
    for (const viewer of [first, second, reconnected]) {
      let prior = angle;
      viewer.client.receiveState(spinState({ ...item, elapsedMs: 1750 }, { revision: 4 }));
      for (let step = 0; step < 5; step++) {
        viewer.advance(1000);
        const next = rotation(viewer, "wheel-rotor");
        assert.ok(next >= prior, "spin remains forward");
        prior = next;
      }
      viewer.client.receiveState(spinState({ ...item, elapsedMs: 7300 }, { revision: 5, isPaused: true }));
      assert.equal((rotation(viewer, "wheel-rotor") % 360 + 360) % 360, item.endAngle);
      assert.equal(viewer.get("winning-highlight").getAttribute("data-selected-index"), "4");
    }
    console.log(`speed sample: ${duration}ms travel=${travel} angle@1750=${angle} final=${item.endAngle}`);
  }
  for (let i = 1; i < samples.length; i++) assert.ok(samples[i - 1]! - samples[i]! > 10);
});

test("late viewers begin at server elapsed, pause snapshots freeze exactly, and the complete clock never unlocks early", () => {
  const v = createClient();
  v.client.receiveState(spinState(spin(3, 3500)));
  assert.equal(rotation(v, "wheel-rotor"), 615 * .875);
  v.advance(500);
  v.client.receiveState(spinState(spin(3, 3750, { pausedAt: 13_750 }), { revision: 3, isPaused: true }));
  const frozen = 615 * (1 - (1 - 3750 / 7000) ** 3);
  assert.equal(rotation(v, "wheel-rotor"), frozen);
  v.advance(10000);
  assert.equal(rotation(v, "wheel-rotor"), frozen);
  v.client.receiveState(spinState(spin(3, 3750), { revision: 4 }));
  v.advance(3264);
  assert.equal(v.get("spin-view").classList.contains("is-zoomed"), true);
  v.advance(1000);
  assert.equal(v.get("spin-view").hidden, true);
  assert.equal(v.get("solve-input").disabled, true);
  v.client.receiveState(spinState(spin(3, 8000), { revision: 5, canAct: true, canGuess: true, choice: "cash", pendingSpin: 750, wheelAngle: 255 }));
  assert.equal(rotation(v, "wheel-rotor"), 255);
  assert.match(v.get("spin-result").textContent, /\$750/);
  assert.equal(letters(v)[1].disabled, false);
});

test("event-first, state-first, duplicate, stale and cancelled deliveries never revive a result", () => {
  const v = createClient();
  v.client.receiveState(state());
  const item = spin();
  v.client.receiveEvent({ type: "spin-result", payload: item });
  assert.equal(v.get("spin-view").hidden, false);
  v.advance(512);
  const angle = rotation(v, "wheel-rotor");
  v.client.receiveEvent({ type: "spin-result", payload: item });
  v.client.receiveState(spinState(spin(3, 400)));
  assert.equal(rotation(v, "wheel-rotor"), angle);
  v.client.receiveEvent({ type: "letter-guessed", payload: { revealId: "reveal-1", letter: "x" } });
  assert.equal(v.get("spin-view").hidden, false);
  v.client.receiveState(state({ revision: 3, spinSequence: 1, currentPlayerId: "p2", canAct: false, wheelAngle: 110 }));
  v.client.receiveState(spinState(item));
  v.client.receiveEvent({ type: "spin-result", payload: item });
  v.client.receiveEvent({ type: "spin-landed", payload: item });
  assert.equal(v.get("spin-view").hidden, true);
  assert.equal(rotation(v, "wheel-rotor"), 110);
  assert.equal(v.timers.size, 0);
  const next = spin(4, 7300, { id: "spin-2", sequence: 2, playerId: "p2" });
  v.client.receiveState(spinState(next, { revision: 4, currentPlayerId: "p2" }));
  v.client.receiveEvent({ type: "spin-result", payload: { ...next, elapsedMs: 0 } });
  assert.equal(v.get("spin-view").classList.contains("is-zoomed"), true);
});

test("reduced motion presents the correct static wedge, keeps timing and cleans up when toggled or unmounted", () => {
  const v = createClient();
  v.client.receiveState(spinState(spin(5, 1296)));
  v.media.change(true);
  assert.equal(rotation(v, "wheel-rotor"), spin(5).endAngle);
  assert.equal(rotation(v, "spin-pointer"), 0);
  assert.equal(v.get("spin-view").classList.contains("is-zoomed"), false);
  assert.match(v.get("spin-wheel").getAttribute("aria-label")!, /Lose a Turn/);
  assert.equal(v.get("solve-input").disabled, true);
  v.advance(1000);
  v.media.change(false);
  assert.ok(rotation(v, "wheel-rotor") < spin(5).travelDegrees);
  v.client.destroy();
  assert.equal(rotation(v, "spin-pointer"), 0);
  assert.equal(v.timers.size, 0);
  assert.equal(v.media.listeners.get("change")?.size, 0);
  v.advance(10000);
  assert.equal(v.timers.size, 0);
});

test("clockwise touch and mouse drags capture the pointer, enforce thresholds, and clamp both server fields", () => {
  for (const pointer of ["touch", "mouse"]) {
    const v = createClient();
    v.client.receiveState(state({ wheelAngle: 315 }));
    v.get("spin").dispatch("click");
    const wheel = v.get("spin-view");
    wheel.dispatch("pointerdown", dragPoint(-90, pointer));
    assert.equal(wheel.hasPointerCapture(4), true);
    wheel.dispatch("pointermove", dragPoint(-85, pointer));
    wheel.dispatch("pointerup", dragPoint(-85, pointer));
    assert.equal(wheel.hasPointerCapture(4), false);
    assert.equal(rotation(v, "wheel-rotor"), 315);
    wheel.dispatch("pointerdown", dragPoint(-90, pointer));
    wheel.dispatch("pointermove", dragPoint(-120, pointer));
    wheel.dispatch("pointerup", dragPoint(-150, pointer));
    assert.equal(v.actions.length, 0);
    wheel.dispatch("pointerdown", dragPoint(-90, pointer));
    for (const angle of [-30, 30, 90, 150]) wheel.dispatch("pointermove", dragPoint(angle, pointer));
    assert.equal(rotation(v, "wheel-rotor"), 555);
    v.advance(3500);
    wheel.dispatch("pointerup", dragPoint(150, pointer));
    assert.equal(wheel.hasPointerCapture(4), false);
    assert.deepEqual(v.actions, [{ type: "spin", payload: { revision: 1, dragDistanceDegrees: 180, dragDurationMs: 3000 } }]);
    assert.equal(rotation(v, "wheel-rotor"), 555);
  }
});

test("accepted drag starts at the preview angle and the next player and reconnect use the shared rest angle", () => {
  const v = createClient();
  v.client.receiveState(state({ wheelAngle: 210 }));
  v.get("spin").dispatch("click");
  const wheel = v.get("spin-view");
  wheel.dispatch("pointerdown", dragPoint(-90));
  wheel.dispatch("pointermove", dragPoint(0));
  assert.equal(rotation(v, "wheel-rotor"), 300);
  wheel.dispatch("pointermove", dragPoint(-45));
  assert.equal(rotation(v, "wheel-rotor"), 300, "a backward hand correction never rolls the wheel back");
  wheel.dispatch("pointerup", dragPoint(-45));
  assert.deepEqual(v.actions, [{ type: "spin", payload: { revision: 1, dragDistanceDegrees: 90, dragDurationMs: 100 } }]);
  const item = spin(3, 0, { startAngle: 210, dragDistanceDegrees: 90, dragDurationMs: 100, travelDegrees: 405 });
  v.client.receiveEvent({ type: "spin-result", payload: item });
  assert.equal(rotation(v, "wheel-rotor"), 300);
  v.client.receiveState(spinState(item, { wheelAngle: 210 }));
  assert.equal(rotation(v, "wheel-rotor"), 300);
  v.advance(16);
  assert.ok(rotation(v, "wheel-rotor") > 300);
  v.client.receiveState(state({ revision: 3, spinSequence: 1, currentPlayerId: "p2", canAct: false, wheelAngle: 255 }));
  assert.equal(rotation(v, "wheel-rotor"), 255);
  const reconnect = createClient();
  reconnect.client.receiveState(state({ revision: 3, spinSequence: 1, wheelAngle: 255 }));
  reconnect.get("spin").dispatch("click");
  assert.equal(rotation(reconnect, "wheel-rotor"), 255);
});

test("hand tracking follows multiple turns and hands off forward across event and state order", () => {
  const v = createClient();
  v.client.receiveState(state());
  v.get("spin").dispatch("click");
  const wheel = v.get("spin-view");
  wheel.dispatch("pointerdown", dragPoint(-90));
  for (const angle of [0, 90, 180, 270, 360, 450, 540, 630, 720, 810, 900, 990]) wheel.dispatch("pointermove", dragPoint(angle));
  assert.equal(rotation(v, "wheel-rotor"), 1080, "the visible wheel follows three complete turns");
  wheel.dispatch("pointermove", dragPoint(960));
  assert.equal(rotation(v, "wheel-rotor"), 1080, "a backward correction does not roll back the wheel");
  wheel.dispatch("pointerup", dragPoint(960));
  assert.equal(v.actions[0].payload.dragDistanceDegrees, 180, "the server payload remains capped");

  const item = spin(3, 0, { startAngle: 0, dragDistanceDegrees: 180, travelDegrees: 615 });
  v.client.receiveEvent({ type: "spin-result", payload: item });
  assert.equal(rotation(v, "wheel-rotor"), 1080, "the event handoff has no release jump");
  v.advance(1000);
  assert.ok(rotation(v, "wheel-rotor") > 1080, "the handoff never moves backward");
  v.client.setPaused(true);
  const pausedAngle = rotation(v, "wheel-rotor");
  v.advance(1000);
  assert.equal(rotation(v, "wheel-rotor"), pausedAngle, "pause freezes server progress and the handoff");
  v.client.setPaused(false);
  v.advance(5999);
  assert.equal(v.get("wheel-game").classList.contains("is-landing"), false,
    "the wheel remains in its spin phase until the server's spin-duration boundary");
  v.advance(1);
  const settled = rotation(v, "wheel-rotor");
  assert.equal((settled % 360 + 360) % 360, item.endAngle, "the final orientation matches the server result modulo full turns");
  assert.ok(settled >= 1080, "the handoff converges without backward motion");
  assert.equal(v.get("wheel-game").classList.contains("is-landing"), true,
    "the game enters landing on the server spin boundary");
  v.advance(item.landingDurationMs);
  assert.equal(v.get("spin-view").hidden, true, "the local result presentation ends at the server landing boundary");
  v.client.receiveState(state({ revision: 3, spinSequence: 1, currentPlayerId: "p2", canAct: false, wheelAngle: item.endAngle }));
  assert.equal(rotation(v, "wheel-rotor"), item.endAngle, "the completed server state restores the shared rest angle");

  const stateFirst = createClient();
  stateFirst.client.receiveState(state());
  stateFirst.get("spin").dispatch("click");
  const stateWheel = stateFirst.get("spin-view");
  stateWheel.dispatch("pointerdown", dragPoint(-90));
  for (const angle of [0, 90, 180, 270, 360, 450, 540, 630, 720, 810, 900, 990]) stateWheel.dispatch("pointermove", dragPoint(angle));
  stateWheel.dispatch("pointerup", dragPoint(990));
  const stateFirstItem = { ...item, id: "state-first" };
  stateFirst.client.receiveState(spinState(stateFirstItem, { wheelAngle: 0 }));
  assert.equal(rotation(stateFirst, "wheel-rotor"), 1080, "a matching state can hand off before its event");
  stateFirst.client.receiveEvent({ type: "spin-result", payload: stateFirstItem });
  assert.equal(rotation(stateFirst, "wheel-rotor"), 1080, "the later event does not reset that handoff");
});

test("loss of capture, turn, pause, unmount and rejected drag restore or clean up local input", async () => {
  const v = createClient({ denied: true });
  v.client.receiveState(state({ wheelAngle: 71 }));
  v.get("spin").dispatch("click");
  const wheel = v.get("spin-view");
  const drag = () => {
    wheel.dispatch("pointerdown", dragPoint(-90));
    wheel.dispatch("pointermove", dragPoint(0));
  };
  for (const event of ["pointercancel", "lostpointercapture"]) {
    drag();
    wheel.dispatch(event, dragPoint(0));
    assert.equal(wheel.hasPointerCapture(4), false);
    assert.equal(rotation(v, "wheel-rotor"), 71);
  }
  drag();
  wheel.dispatch("pointerup", dragPoint(0));
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(rotation(v, "wheel-rotor"), 71);
  assert.deepEqual(v.notifications, ["Action rejected"]);
  drag();
  v.client.setPaused(true);
  assert.equal(wheel.hasPointerCapture(4), false);
  assert.equal(wheel.hidden, true);
  assert.equal(rotation(v, "wheel-rotor"), 71);
  v.client.receiveState(state({ revision: 2, wheelAngle: 71 }));
  v.get("spin").dispatch("click");
  drag();
  v.client.receiveState(state({ revision: 3, currentPlayerId: "p2", canAct: false, wheelAngle: 71 }));
  assert.equal(wheel.hasPointerCapture(4), false);
  assert.equal(wheel.hidden, true);
  v.client.receiveState(state({ revision: 4, wheelAngle: 71 }));
  v.get("spin").dispatch("click");
  drag();
  v.client.destroy();
  assert.equal(wheel.hasPointerCapture(4), false);
  assert.equal(wheel.listeners.get("pointerdown")?.size, 0);
  assert.equal(v.actions.length, 1);
});

test("spectators, nonactive or disconnected players, and paused players cannot initiate a drag or automatic spin", () => {
  const cases = [
    { role: "spectator" },
    { extra: { currentPlayerId: "p2" } },
    { extra: { isPaused: true } },
    { extra: { players: [{ ...state().players[0], isConnected: false }, state().players[1]] } }
  ];
  for (const { role, extra } of cases) {
    const v = createClient({ role });
    v.client.receiveState(state(extra));
    v.get("spin").dispatch("click");
    v.get("spin-view").dispatch("pointerdown", dragPoint(-90));
    v.get("spin-view").dispatch("pointerup", dragPoint(0));
    v.advance(2000);
    assert.equal(v.get("spin-view").hidden, true);
    assert.equal(v.actions.length, 0);
  }
});

test("public reveal order uses character positions, one new letter per second, then holds the visible final board", () => {
  const v = createClient();
  const item = reveal(0, { positions: [1, 5, 8] });
  v.client.receiveState(state({ canAct: false, reveal: item, revealSequence: 1, maskedPhrase: "____ __!___", guesses: ["e"] }));
  assert.equal(tile(v, 1).classList.contains("flipping"), true);
  assert.equal(tile(v, 1).textContent, "");
  assert.equal(tile(v, 1).getAttribute("aria-label"), "Revealing a letter");
  v.advance(999);
  assert.equal(tile(v, 1).textContent, "");
  v.advance(1);
  assert.equal(tile(v, 1).textContent, "E");
  // Reports use raw character positions. An empty word separator is never rendered as a letter.
  assert.equal(tile(v, 4), null);
  assert.equal(tile(v, 5).classList.contains("flipping"), true);
  v.advance(1000);
  assert.equal(tile(v, 8).classList.contains("flipping"), true);
  assert.equal(tile(v, 8).textContent, "");
  assert.equal(tile(v, 7).textContent, "!");
  v.advance(1000);
  assert.equal(tile(v, 8).textContent, "E");
  assert.equal(v.get("solve-input").disabled, true);
  v.advance(1000);
  v.client.receiveEvent({ type: "reveal-complete", payload: { id: item.id, sequence: 1 } });
  assert.equal(v.get("outcome").hidden, true);
  v.client.receiveState(state({ revision: 3, revealSequence: 1, phase: "complete", canAct: false,
    maskedPhrase: "TREE BELLS", result: { winnerIds: ["p1"], reason: "letters" } }));
  assert.equal(v.get("outcome").hidden, false);
  assert.match(v.get("outcome").textContent, /Alex wins/);
  assert.equal(v.root.querySelector(".flipping"), null);
});

test("reveal schedules its final transition when the clock crosses a boundary during rendering", () => {
  const v = createClient();
  v.client.receiveState(state({ canAct: false, reveal: reveal(0, { positions: [1] }), revealSequence: 1, guesses: ["e"] }));
  const timer = [...v.timers.values()][0];
  timer.at = 999.8;
  v.tickClock(0.1);
  v.advance(1002);
  assert.equal(tile(v, 1).textContent, "E");
  assert.equal(tile(v, 1).classList.contains("flipping"), false);
});

test("late viewers reconstruct masked reveal positions and ignore early notifications without leaking the answer", () => {
  const v = createClient();
  v.client.receiveState(state({ maskedPhrase: "____ ______" }));
  v.client.receiveEvent({ type: "letter-guessed", payload: { revealId: "reveal-1", revealSequence: 1, letter: "e" } });
  assert.doesNotMatch(v.get("puzzle").textContent, /[A-Z]/);
  const item = reveal(1150, { positions: [1, 5, 8] });
  v.client.receiveState(state({ revision: 2, maskedPhrase: "_E__ ______", guesses: ["e"], reveal: item, revealSequence: 1, canAct: false }));
  assert.equal(tile(v, 1).textContent, "E");
  assert.equal(tile(v, 5).classList.contains("flipping"), true);
  assert.equal(tile(v, 8).textContent, "");
  v.client.receiveState(state({ revision: 3, maskedPhrase: "_E__ ______", guesses: ["e"], reveal: { ...item, elapsedMs: 1250, pausedAt: 11250 },
    revealSequence: 1, canAct: false, isPaused: true }));
  v.advance(5000);
  assert.equal(tile(v, 5).textContent, "");
  assert.equal(v.timers.size, 0);
  v.client.receiveState(state({ revision: 4, maskedPhrase: "_E__ ______", guesses: ["e"], reveal: { ...item, elapsedMs: 1250 },
    revealSequence: 1, canAct: false }));
  v.advance(750);
  assert.equal(tile(v, 5).textContent, "E");
  assert.equal(tile(v, 8).classList.contains("flipping"), true);
  v.client.receiveState(state({ revision: 5, maskedPhrase: "_E__ E__E__", guesses: ["e"], revealSequence: 1 }));
  v.client.receiveState(state({ revision: 2, maskedPhrase: "_E__ ______", reveal: item, revealSequence: 1, canAct: false }));
  assert.equal(tile(v, 8).textContent, "E");
  assert.equal(v.root.querySelector(".flipping"), null);
  assert.doesNotMatch(v.get("puzzle").textContent, /[A-DF-Z]/);
});

test("every existing puzzle fits in board order while spaces, punctuation and masked blanks remain distinct", () => {
  const v = createClient();
  const phrases = [...PHRASES.map(p => p.phrase), "A RE-SET! O'HARE", "___ __ __"];
  let revision = 1;
  for (const phrase of phrases) {
    v.client.receiveState(state({ revision: revision++, maskedPhrase: phrase }));
    const tiles = v.root.querySelectorAll("[data-position]");
    const expected = [...phrase].flatMap((char, index) => /\s/.test(char) ? [] : [[String(index), char === "_" ? "" : char.toUpperCase()]]);
    assert.deepEqual(tiles.map(tile => [tile.getAttribute("data-position"), tile.textContent]), expected, phrase);
    assert.equal(v.get("puzzle").children.length, 48);
  }
});

test("vowel purchase and no-vowels announcements are visible and stable across repeated snapshots", () => {
  const v = createClient({ role: "spectator" });
  const buying = state({ choice: "vowel", canAct: false });
  v.client.receiveEvent({ type: "vowel-purchase", payload: { playerId: "p1" } });
  v.client.receiveState(buying);
  const live = v.get("announcement");
  assert.equal(live.textContent, "Alex is buying a vowel.");
  const writes = live.textWrites;
  v.client.receiveState(buying);
  assert.equal(live.textWrites, writes);
  v.client.receiveState(state({ revision: 2, noMoreVowels: true, canAct: false }));
  assert.equal(v.get("buy-vowel").hidden, true);
  assert.equal(v.get("no-vowels").getAttribute("hidden"), null);
  assert.equal(v.get("no-vowels").getAttribute("aria-label"), "No more vowels");
  assert.match(live.textContent, /No more vowels/);
});

test("eight cards keep distinct colors and active spins preserve the phrase with a compact wheel", () => {
  const v = createClient();
  const players = Array.from({ length: 8 }, (_, i) => ({ ...state().players[0], id: "p" + (i + 1) }));
  v.client.receiveState(state({ players }));
  const top = v.get("players").children, bottom = v.get("players-bottom").children;
  assert.equal(top.length, 4);
  assert.equal(bottom.length, 4);
  assert.equal(new Set([...top, ...bottom].map(player => player.style.properties.get("--player-color"))).size, 8);
  v.client.receiveState(spinState(spin(), { noMoreVowels: true }));
  assert.equal(v.get("phrase-board").hidden, false);
  assert.equal(v.get("board").classList.contains("spin-board"), true);
  assert.equal(v.get("wheel-game").classList.contains("is-active-spin"), true);
  assert.equal(v.get("spin-view").hidden, false);
  assert.equal(v.get("spin").hidden, true);
  assert.equal(v.get("no-vowels").getAttribute("hidden"), null);
  assert.equal(v.get("wheel-game").classList.contains("is-no-vowels"), true);
  assert.match(css, /aspect-ratio: 1\.75/);
  assert.match(css, /@media \(max-width: 850px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.wheel-game\.is-active-spin \.wheel-preview/);
  assert.match(css, /\.wheel-game \.spin-board\s*\{\s*background:\s*#091923;/,
    "the active desktop board uses the dark v3 mockup color");
  assert.match(css, /app-settings-button/);
  assert.match(css, /\.chat-bubble\.local\s*\{[^}]*align-self:\s*flex-start/s);
  assert.match(css, /\.chat-bubble\.other\s*\{[^}]*align-self:\s*flex-end/s);
  assert.match(css, /overflow-wrap:\s*anywhere/);
  assert.match(css, /\.wheel-game \.chat-messages\s*\{[^}]*overflow-y:\s*auto/s);
  assert.match(css, /@keyframes ray-shimmer/);
  assert.match(template, /id="wheel-bright-ray-fade"/);
  assert.match(css, /\.wheel-game \.no-vowels\s*\{[^}]*animation:\s*no-vowels-pulse 3s ease-in-out infinite/s);
  assert.match(css, /hue-rotate\(32deg\)/);
  assert.doesNotMatch(template, /room\s+code/i);
});

test("the landing zoom reconstructs from the server sample and freezes on pause", () => {
  const v = createClient();
  const progress = () => Number(v.get("spin-view").style.properties.get("--landing-progress"));
  v.client.receiveState(spinState(spin(3, 7080)));
  assert.equal(progress(), 1 - .75 ** 3);
  v.client.receiveState(spinState(spin(3, 7080, { pausedAt: 17_080 }), { revision: 3, isPaused: true }));
  v.advance(1000);
  assert.equal(progress(), 1 - .75 ** 3);
  v.client.receiveState(spinState(spin(3, 7080), { revision: 4 }));
  v.advance(256);
  assert.equal(progress(), 1);
});
