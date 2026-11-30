import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

type Listener = (event: any) => void;

class FakeElement {
  private _textContent = "";
  private _className = "";
  get textContent(): string { return this._textContent + this.children.map(child => child.textContent).join(""); }
  set textContent(value: string) { this._textContent = value; this.children.forEach(child => { child.parentElement = null; }); this.children = []; }
  innerHTML = "";
  get className(): string { return this._className; }
  set className(value: string) { this._className = value; this.classes = new Set(value.split(/\s+/).filter(Boolean)); }
  style = {
    properties: {} as Record<string, string>,
    setProperty(name: string, value: string) { this.properties[name] = value; },
    getPropertyValue(name: string) { return this.properties[name] || ""; },
    removeProperty(name: string) { delete this.properties[name]; }
  } as Record<string, any>;
  value = "";
  disabled = false;
  hidden = false;
  scrollTop = 0;
  scrollHeight = 0;
  type = "";
  tagName = "DIV";
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  children: FakeElement[] = [];
  listeners = new Map<string, Listener[]>();
  classes = new Set<string>();
  parentElement: FakeElement | null = null;
  isConnected = true;

  get classList() {
    return {
      add: (...names: string[]) => { names.forEach(name => this.classes.add(name)); this._className = [...this.classes].join(" "); },
      remove: (...names: string[]) => { names.forEach(name => this.classes.delete(name)); this._className = [...this.classes].join(" "); },
      toggle: (name: string, on?: boolean) => {
        const enabled = on ?? !this.classes.has(name);
        enabled ? this.classes.add(name) : this.classes.delete(name);
        this._className = [...this.classes].join(" ");
        return enabled;
      },
      contains: (name: string) => this.classes.has(name)
    };
  }

  append(...nodes: FakeElement[]) {
    nodes.forEach(node => {
      if (node.parentElement) node.parentElement.children = node.parentElement.children.filter(child => child !== node);
      node.parentElement = this;
      this.children.push(node);
    });
  }

  replaceChildren(...nodes: FakeElement[]) {
    this.children.forEach(child => { child.parentElement = null; });
    this.children = [];
    this.append(...nodes);
  }

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) || []), listener]);
  }

  removeEventListener(type: string, listener: Listener) {
    this.listeners.set(type, (this.listeners.get(type) || []).filter(item => item !== listener));
  }

  dispatch(type: string, event: any = {}) {
    for (const listener of [...(this.listeners.get(type) || [])]) {
      listener({ preventDefault() {}, target: this, key: "", ...event });
    }
  }

  setAttribute(name: string, value: string) { this.attrs[name] = value; }
  getAttribute(name: string) { return this.attrs[name] ?? null; }
  focus() { (globalThis as any).__doc.activeElement = this; }
  contains(node: any): boolean { return node === this || this.children.some(child => child.contains(node)); }
  isContentEditable = false;
  layoutReads = 0;
  get offsetWidth() { this.layoutReads++; return 0; }
  closest(selector: string): FakeElement | null {
    const matches = selector.split(",").some(part => {
      if (["input", "textarea", "select", "dialog"].includes(part)) return this.tagName === part.toUpperCase();
      if (part === ".modal") return this.classes.has("modal");
      if (part.startsWith("[contenteditable]")) return this.attrs.contenteditable !== undefined && this.attrs.contenteditable !== "false";
      const role = part.match(/^\[role='([^']+)'\]$/);
      return role ? this.attrs.role === role[1] : false;
    });
    return matches ? this : this.parentElement?.closest(selector) ?? null;
  }
  querySelector(selector: string): FakeElement | null {
    if (selector === "button" || selector === "[data-solve-form] button") {
      return this.querySelectorAll("button")[0] || null;
    }
    return null;
  }
  querySelectorAll(selector: string): FakeElement[] {
    const descendants = this.children.flatMap(child => [child, ...child.querySelectorAll("*")]);
    if (selector === "*") return descendants;
    if (selector === "button") return descendants.filter(child => child.tagName === "BUTTON");
    if (selector.includes("button:not")) return descendants.filter(child => child.tagName === "BUTTON" && !child.disabled);
    return [];
  }
}

function createClient(options: { reducedMotion?: boolean } = {}) {
  const selectors = [
    "[data-players]", "[data-puzzle]", "[data-keypad]", "[data-score-modal]", "[data-modal-backdrop]",
    "[data-score-close]", "[data-score-open]", "[data-chat]", "[data-spectators]", "[data-category]",
    "[data-revealed]", "[data-guesses]", "[data-spin]", "[data-solve-input]", "[data-solve-form]",
    "[data-wheel-value]", "[data-wheel-cap]", "[data-spin-result]", "[data-action-title]",
    "[data-action-help]", "[data-letter-state]", "[data-helper]", "[data-outcome]", "[data-score-table]",
    "[data-chat-form]", "[data-chat-input]", "[data-tab='chat']", "[data-tab='spectators']",
    "[data-panel='chat']", "[data-panel='spectators']", "[data-board]", "[data-wheel-game]", "[data-board-foot]",
    "[data-spin-view]", "[data-spin-wheel]", "[data-wheel-rotor]", "[data-spin-pointer]",
    "[data-spin-caption]", "[data-spin-title]", "[data-spin-subtitle]", "[data-spin-status]",
    "[data-spin-status-text]", "[data-landed-dot]", "[data-spin-zoom]", "[data-spin-zoom-value]", "[data-spin-zoom-wheel]",
    "[data-spin-announcement]", "[data-pulse-dot]"
  ];
  const nodes = new Map(selectors.map(selector => [selector, new FakeElement()]));
  const buttons = ["[data-spin]", "[data-score-close]", "[data-score-open]", "[data-tab='chat']", "[data-tab='spectators']"];
  buttons.forEach(selector => { nodes.get(selector)!.tagName = "BUTTON"; });
  nodes.get("[data-tab='chat']")!.dataset.tab = "chat";
  nodes.get("[data-tab='spectators']")!.dataset.tab = "spectators";
  nodes.get("[data-score-open]")!.dataset.tab = "scoreboard";
  const solveButton = new FakeElement();
  solveButton.tagName = "BUTTON";
  nodes.get("[data-solve-form]")!.append(solveButton);
  nodes.get("[data-score-modal]")!.hidden = true;
  nodes.get("[data-score-modal]")!.setAttribute("role", "dialog");
  nodes.get("[data-score-modal]")!.append(nodes.get("[data-score-close]")!);

  nodes.get("[data-spin-view]")!.className = "spin-view";
  nodes.get("[data-spin-zoom]")!.append(nodes.get("[data-spin-zoom-wheel]")!, nodes.get("[data-spin-zoom-value]")!);
  nodes.get("[data-spin-view]")!.hidden = true;
  nodes.get("[data-spin-wheel]")!.append(nodes.get("[data-wheel-rotor]")!);
  nodes.get("[data-board]")!.className = "board";
  nodes.get("[data-wheel-game]")!.className = "wheel-game";
  nodes.get("[data-board]")!.append(nodes.get("[data-category]")!, nodes.get("[data-puzzle]")!, nodes.get("[data-board-foot]")!, nodes.get("[data-spin-view]")!, nodes.get("[data-outcome]")!);

  const root = new FakeElement();
  root.querySelector = (selector: string) => selector === "[data-solve-form] button"
    ? nodes.get("[data-solve-form]")!.querySelector("button")
    : nodes.get(selector) || null;
  root.querySelectorAll = (selector: string) => {
    if (selector === "[data-score-open]") return [nodes.get("[data-score-open]")!];
    if (selector === "[data-tab]") return [nodes.get("[data-tab='chat']")!, nodes.get("[data-tab='spectators']")!, nodes.get("[data-score-open]")!];
    if (selector === "[data-panel]") return [nodes.get("[data-panel='chat']")!, nodes.get("[data-panel='spectators']")!];
    return [];
  };
  root.contains = (node: any) => node === root || root.children.some(child => child.contains(node)) || [...nodes.values()].some(item => item.contains(node));

  const docListeners = new Map<string, Listener>();
  let clock = 0, nextTimer = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const mediaListeners = new Set<Listener>();
  const media = {
    matches: !!options.reducedMotion,
    addEventListener: (_type: string, listener: Listener) => mediaListeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => mediaListeners.delete(listener),
    change(matches: boolean) { this.matches = matches; for (const listener of mediaListeners) listener({ matches }); }
  };
  const document = {
    activeElement: new FakeElement(),
    body: new FakeElement(),
    createElement: (_tag: string) => new FakeElement(),
    createElementNS: (_namespace: string, tag: string) => { const node = new FakeElement(); node.tagName = tag.toUpperCase(); return node; },
    addEventListener(type: string, handler: Listener) { docListeners.set(type, handler); },
    removeEventListener(type: string, handler: Listener) { if (docListeners.get(type) === handler) docListeners.delete(type); }
  };
  (globalThis as any).__doc = document;
  let module: any;
  const notifications: string[] = [], actions: any[] = [], chatSent: string[] = [];
  runInNewContext(readFileSync(path.join(__dirname, "../public/client.js"), "utf8"), {
    window: { GameHubRegisterGameClientModule: (_id: string, value: any) => { module = value; }, matchMedia: () => media },
    document,
    performance: { now: () => clock },
    setTimeout: (callback: () => void, delay: number) => { const id = ++nextTimer; timers.set(id, { at: clock + Math.max(0, delay), callback }); return id; },
    clearTimeout: (id: number) => { timers.delete(id); },
    console
  });
  const context = {
    root,
    memberId: "p1",
    role: "player",
    submitAction: async (action: any) => { actions.push(action); return { success: true }; },
    sendChat: async (message: string) => { chatSent.push(message); return { success: true }; },
    notify: (message: string) => notifications.push(message)
  };
  const client = module.mount(context);
  function advance(milliseconds: number) {
    const target = clock + milliseconds;
    while (true) {
      const due = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]); clock = due[1].at; due[1].callback();
    }
    clock = target;
  }
  return { client, root, nodes, document, docListeners, actions, chatSent, notifications, media, advance, timers };
}

const state = (extra: any = {}) => {
  const value = {
    category: "Places",
    players: [
      { id: "p1", name: "Alex", avatar: "🦊", score: 1250, isConnected: true },
      { id: "p2", name: "Maya", avatar: "🐼", score: 900, isConnected: true }
    ],
    currentPlayerId: "p1",
    phase: "playing",
    pendingSpin: null as number | null,
    spin: null as any,
    spinSequence: 0,
    guesses: [] as string[],
    revealedLetters: [] as string[],
    maskedPhrase: "____ ____",
    isPaused: false,
    canAct: true,
    canGuess: false,
    result: null as any,
    ...extra
  };
  if (!("canGuess" in extra)) value.canGuess = value.pendingSpin !== null;
  return value;
};
const timedSpin = (value = 750, wheelIndex = 2, sequence = 1, elapsedMs = 0, id = `spin-${sequence}`) => ({
  id, sequence, playerId: "p1", value, wheelIndex, startedAt: 1_000,
  pausedAt: null, elapsedMs, spinDurationMs: 4_000, landingDurationMs: 1_000,
  stage: elapsedMs < 4_000 ? "spinning" : elapsedMs < 5_000 ? "landing" : "complete"
});

test("controls submit spin, letter and solve actions and disable unavailable choices", async () => {
  const view = createClient();
  view.client.receiveState(state());
  assert.equal(view.nodes.get("[data-spin]")!.disabled, false);
  view.nodes.get("[data-spin]")!.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(JSON.parse(JSON.stringify(view.actions[0])), { type: "spin", payload: null });

  view.client.receiveState(state({ pendingSpin: 500 }));
  const key = view.nodes.get("[data-keypad]")!.children[0]!;
  assert.equal(key.textContent, "A");
  assert.equal(key.disabled, false);
  key.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(JSON.parse(JSON.stringify(view.actions[1])), { type: "guess-letter", payload: "A" });

  view.client.receiveState(state());
  const input = view.nodes.get("[data-solve-input]")!;
  input.value = " the answer ";
  view.nodes.get("[data-solve-form]")!.dispatch("submit");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(JSON.parse(JSON.stringify(view.actions[2])), { type: "solve", payload: "the answer" });
  view.client.receiveState(state({ canAct: false }));
  assert.equal(view.nodes.get("[data-spin]")!.disabled, true);
  view.client.destroy();
});

test("GameHub chat and spectator events render and chat sends through the shared service", async () => {
  const view = createClient();
  view.client.receivePlatformEvent({ type: "chat-message", payload: { senderName: "Maya", message: "Nice spin!" } });
  assert.match(view.nodes.get("[data-chat]")!.children[0]!.textContent, /Maya/);
  view.client.receivePlatformEvent({ type: "spectators", payload: [{ name: "Jordan", avatar: "🐸" }] });
  assert.match(view.nodes.get("[data-spectators]")!.children[0]!.textContent, /Jordan/);
  const form = view.nodes.get("[data-chat-form]")!, input = view.nodes.get("[data-chat-input]")!;
  input.value = " hello ";
  form.dispatch("submit");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(view.chatSent, ["hello"]);
  view.client.destroy();
});

test("scoreboard displays a real supplied ping and the no-ping fallback, then restores focus", () => {
  const view = createClient(), opener = view.nodes.get("[data-score-open]")!;
  assert.equal(view.document.body.classList.contains("wheel-game-mounted"), true);
  view.client.receiveState(state({ players: [
    { id: "p1", name: "Alex", avatar: "🦊", score: 1250, pingMs: 42.4 },
    { id: "p2", name: "Maya", avatar: "🐼", score: 900 }
  ] }));
  view.document.activeElement = opener;
  opener.dispatch("click");
  const modal = view.nodes.get("[data-score-modal]")!;
  assert.equal(view.document.body.classList.contains("wheel-scoreboard-open"), true);
  assert.equal(modal.hidden, false);
  assert.equal(view.document.activeElement, view.nodes.get("[data-score-close]"));
  const rows = view.nodes.get("[data-score-table]")!.children;
  assert.equal(rows.length, 2);
  assert.equal(rows[0]!.children[2]!.textContent, "42 ms");
  assert.match(rows[1]!.children[2]!.children[0]!.getAttribute("aria-label"), /No ping/);
  assert.equal(rows[1]!.children[2]!.children[0]!.getAttribute("role"), "img");
  view.nodes.get("[data-score-close]")!.dispatch("click");
  assert.equal(modal.hidden, true);
  assert.equal(view.document.body.classList.contains("wheel-scoreboard-open"), false);
  assert.equal(view.document.activeElement, opener);
  view.client.destroy();
  assert.equal(view.document.body.classList.contains("wheel-game-mounted"), false);
});

test("reveal count uses tile positions including masked letters", () => {
  const view = createClient();
  view.client.receiveState(state({ maskedPhrase: "A_A A_!", revealedLetters: ["a"] }));
  assert.equal(view.nodes.get("[data-revealed]")!.textContent, "3 of 5 revealed");
  view.client.receiveState(state({ maskedPhrase: "___ __!", revealedLetters: [] }));
  assert.equal(view.nodes.get("[data-revealed]")!.textContent, "0 of 5 revealed");
});

test("helper explains solving before a spin and after a guessed letter", () => {
  const view = createClient();
  view.client.receiveState(state());
  assert.equal(view.nodes.get("[data-helper]")!.textContent, "Spin to guess any unused letter, including vowels, or solve the phrase now.");
  view.client.receiveState(state({ pendingSpin: 400 }));
  assert.equal(view.nodes.get("[data-helper]")!.textContent, "Choose any unused letter, including vowels; solve after your guess.");
  view.client.destroy();
});

test("the rendered wheel places each authoritative value beneath the fixed pointer", () => {
  const values = [250, 500, 750, 1000];
  values.forEach((value, index) => {
    const view = createClient();
    const spin = timedSpin(value, index, 1, 1_000, `value-${value}`);
    view.client.receiveState(state({ pendingSpin: value, spin, spinSequence: 1, canGuess: false }));
    const rotor = view.nodes.get("[data-wheel-rotor]")!;
    const sectors = rotor.children.filter(child => child.attrs["data-wheel-index"] !== undefined);
    const labels = rotor.children.filter(child => child.attrs["data-wheel-label-index"] !== undefined);
    assert.equal(sectors.length, 12);
    assert.equal(sectors[index]!.attrs["data-wheel-value"], String(value));
    assert.equal(labels[index]!.textContent, `$${value.toLocaleString("en-US")}`);
    assert.equal(sectors[index]!.classes.has("winning-wedge"), false);
    const centerUnderPointer = (-75 + index * 30 + (2880 - index * 30 - 15)) % 360;
    assert.equal((centerUnderPointer + 360) % 360, 270, "the selected wedge center aligns with the pointer at 12 o'clock");
    assert.equal(rotor.style.getPropertyValue("--wheel-end-angle"), `${2880 - index * 30 - 15}deg`);
    assert.equal(rotor.style.animationName, "wheelSpin");
    assert.equal(view.nodes.get("[data-spin-pointer]")!.style.animationName, "none");
    assert.equal(view.nodes.get("[data-spin-wheel]")!.getAttribute("aria-label"), "Twelve wedge cash wheel spinning");
    view.client.destroy();
  });
});

test("landed wheel labels match the approved orientation for every sector", () => {
  const values = [250, 500, 750, 1000, 250, 750, 500, 1000, 750, 250, 1000, 500];
  const mockupAngles = [15, 45, 75, -75, -45, -15, 15, 45, 75, 105, 135, 165];
  for (let selectedIndex = 0; selectedIndex < values.length; selectedIndex++) {
    const view = createClient();
    const spin = timedSpin(values[selectedIndex], selectedIndex, 1, 4_000, `orientation-${selectedIndex}`);
    view.client.receiveState(state({ pendingSpin: values[selectedIndex], spin, spinSequence: 1, canGuess: false }));
    const rotor = view.nodes.get("[data-wheel-rotor]")!;
    const sectors = rotor.children.filter(child => child.attrs["data-wheel-index"] !== undefined);
    const labels = rotor.children.filter(child => child.attrs["data-wheel-label-index"] !== undefined);
    const endAngle = 2880 - selectedIndex * 30 - 15;

    assert.equal(sectors[selectedIndex]!.classes.has("winning-wedge"), true);
    assert.equal(labels[selectedIndex]!.classes.has("winning-label"), true);
    assert.equal(rotor.style.transform, `rotate(${endAngle}deg)`);
    labels.forEach((label, index) => {
      const center = -75 + index * 30;
      const rotationFromMockup = ((endAngle - 285 + 180) % 360 + 360) % 360 - 180;
      const expected = `rotate(${mockupAngles[index]! + rotationFromMockup} ${(220 + Math.cos(center * Math.PI / 180) * 137).toFixed(2)} ${(220 + Math.sin(center * Math.PI / 180) * 137).toFixed(2)})`;
      assert.equal(label.attrs.transform, expected, `label ${index} orientation for selected sector ${selectedIndex}`);
      assert.equal(label.textContent, `$${values[index]!.toLocaleString("en-US")}`);
    });
    view.client.destroy();
  }
});

// Independent numerical inversion of the CSS timing curve for expected peg times.
function crossingTime(angle: number, endAngle: number) {
  const curve = (t: number, a: number, b: number) => 3 * (1-t) ** 2 * t * a + 3 * (1-t) * t ** 2 * b + t ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (curve(mid, .72, 1) < angle / endAngle) lo = mid; else hi = mid;
  }
  return 4000 * curve((lo + hi) / 2, .12, .16);
}
function nextAngleAt(time: number, endAngle: number) {
  let angle = 10;
  while (crossingTime(angle, endAngle) <= time) angle += 10;
  return angle;
}

test("pointer restarts at successive eased peg crossings and repeated renders preserve the click", () => {
  const view = createClient();
  const spin = timedSpin(750, 2);
  const current = state({ pendingSpin: 750, spin, spinSequence: 1, canGuess: false });
  view.client.receiveState(current);
  const pointer = view.nodes.get("[data-spin-pointer]")!;
  const end = 2805;
  assert.equal(pointer.style.animationName, "none");
  let time = 0;
  for (const angle of [10, 20, 30, 40]) {
    const deadline = Math.ceil(crossingTime(angle, end));
    view.advance(deadline - time - 1);
    assert.equal(pointer.layoutReads, angle / 10 - 1, `no click before ${angle} degrees`);
    view.advance(1); time = deadline;
    assert.equal(pointer.layoutReads, angle / 10, `click at ${angle} degrees`);
    assert.equal(pointer.style.animationName, "pointerClick");
    if (angle === 10) {
      view.client.receiveState(current);
      assert.equal(pointer.layoutReads, 1, "state renders do not restart the pointer");
      assert.equal(pointer.style.animationName, "pointerClick");
      assert.equal(view.nodes.get("[data-wheel-rotor]")!.style.animationDelay, `-${time}ms`);
    }
  }
  view.client.destroy();
});

test("late join schedules the next decelerating peg and pause resumes from the frozen angle", () => {
  const view = createClient();
  const end = 2805, join = 3000;
  view.client.receiveState(state({ pendingSpin: 750, spin: timedSpin(750, 2, 1, join), spinSequence: 1, canGuess: false }));
  const pointer = view.nodes.get("[data-spin-pointer]")!;
  const crossing = Math.ceil(crossingTime(nextAngleAt(join, end), end));
  view.advance(crossing - join - 1);
  assert.equal(pointer.layoutReads, 0);
  view.client.setPaused(true);
  view.advance(30000);
  assert.equal(pointer.layoutReads, 0);
  view.client.setPaused(false);
  view.advance(1);
  assert.equal(pointer.layoutReads, 1);
  assert.equal(pointer.style.animationName, "pointerClick");
  view.client.destroy();
});

test("motion preference changes cancel clicks and resume at the current peg", () => {
  const view = createClient();
  const end = 2805;
  view.client.receiveState(state({ pendingSpin: 750, spin: timedSpin(750, 2), spinSequence: 1, canGuess: false }));
  const pointer = view.nodes.get("[data-spin-pointer]")!;
  view.advance(1000);
  const prior = pointer.layoutReads;
  assert.ok(prior > 0);
  view.media.change(true);
  assert.equal(pointer.style.animationName, "none");
  view.advance(1000);
  assert.equal(pointer.layoutReads, prior);
  view.media.change(false);
  const deadline = Math.ceil(crossingTime(nextAngleAt(2000, end), end));
  view.advance(deadline - 2000 - 1);
  assert.equal(pointer.layoutReads, prior);
  view.advance(1);
  assert.equal(pointer.layoutReads, prior + 1);
  assert.equal(pointer.style.animationName, "pointerClick");
  view.client.destroy();
});

test("the real four-second stop and one-second highlight boundaries restore the phrase before guesses unlock", () => {
  const view = createClient();
  const spin = timedSpin(750, 2);
  view.client.receiveState(state({ pendingSpin: 750, spin, spinSequence: 1, canGuess: false }));
  assert.equal(view.nodes.get("[data-spin-view]")!.hidden, false);
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "YOUR SPIN");
  assert.equal(view.nodes.get("[data-action-title]")!.textContent, "Ready to spin");
  assert.equal(view.nodes.get("[data-wheel-cap]")!.textContent, "WHEEL READY");
  assert.equal(view.nodes.get("[data-spin-result]")!.hidden, true);
  assert.match(view.nodes.get("[data-helper]")!.textContent, /including vowels/);
  assert.equal(view.nodes.get("[data-keypad]")!.children[0]!.disabled, true);
  const rotor = view.nodes.get("[data-wheel-rotor]")!;
  const wedge = rotor.children.find(child => child.attrs["data-wheel-index"] === "2")!;
  const label = rotor.children.find(child => child.attrs["data-wheel-label-index"] === "2")!;
  assert.equal(wedge.classes.has("winning-wedge"), false);
  assert.equal(label.classes.has("winning-label"), false);
  view.advance(3_999);
  assert.equal(wedge.classes.has("winning-wedge"), false);
  assert.equal(label.classes.has("winning-label"), false);
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "YOUR SPIN");
  assert.equal(view.nodes.get("[data-spin-zoom]")!.hidden, true);
  view.advance(1);
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "SPIN COMPLETE");
  assert.equal(wedge.classes.has("winning-wedge"), true);
  assert.equal(label.classes.has("winning-label"), true);
  assert.equal(view.nodes.get("[data-spin-status-text]")!.textContent, "STOPPED · $750 AT THE POINTER");
  assert.equal(view.nodes.get("[data-spin-zoom]")!.hidden, false);
  assert.equal(view.nodes.get("[data-spin-zoom-value]")!.textContent, "$750");
  assert.equal(view.nodes.get("[data-spin-announcement]")!.textContent, "The wheel landed on $750.");
  view.advance(999);
  assert.equal(view.nodes.get("[data-spin-view]")!.hidden, false);
  view.advance(1);
  assert.equal(view.nodes.get("[data-spin-view]")!.hidden, true);
  assert.equal(view.nodes.get("[data-puzzle]")!.hidden, false);
  assert.equal(view.nodes.get("[data-keypad]")!.children[0]!.disabled, true, "the client waits for the server ready state");
  view.client.receiveState(state({ pendingSpin: 750, spin: timedSpin(750, 2, 1, 5_000), spinSequence: 1, canGuess: true }));
  assert.equal(view.nodes.get("[data-keypad]")!.children[0]!.disabled, false);
  assert.equal(view.nodes.get("[data-spin-result]")!.hidden, false);
  assert.equal(view.nodes.get("[data-solve-input]")!.disabled, true, "the existing solve-after-letter rule stays in force");
  view.client.destroy();
});

test("event-first, state-first, duplicate, and cancelled spin deliveries share one presentation", () => {
  const spin = timedSpin(500, 1, 1, 0, "ordered-spin");
  const eventFirst = createClient();
  eventFirst.client.receiveEvent({ type: "spin-result", payload: spin });
  eventFirst.client.receiveState(state({ spinSequence: 0 }));
  assert.equal(eventFirst.nodes.get("[data-spin-view]")!.hidden, false);
  const eventRotor = eventFirst.nodes.get("[data-wheel-rotor]")!;
  const selectedFromEvent = eventRotor.children.find(child => child.attrs["data-wheel-index"] === "1");
  eventFirst.client.receiveState(state({ pendingSpin: 500, spin, spinSequence: 1, canGuess: false }));
  assert.equal(eventRotor.children.find(child => child.attrs["data-wheel-index"] === "1"), selectedFromEvent, "state reconciles the event without rebuilding or restarting the wheel");

  const stateFirst = createClient();
  stateFirst.client.receiveState(state({ pendingSpin: 500, spin, spinSequence: 1, canGuess: false }));
  const selectedFromState = stateFirst.nodes.get("[data-wheel-rotor]")!.children.find(child => child.attrs["data-wheel-index"] === "1");
  stateFirst.client.receiveEvent({ type: "spin-result", payload: spin });
  assert.equal(stateFirst.nodes.get("[data-wheel-rotor]")!.children.find(child => child.attrs["data-wheel-index"] === "1"), selectedFromState);
  stateFirst.client.receiveState(state({ pendingSpin: null, spin: null, spinSequence: 1 }));
  stateFirst.client.receiveEvent({ type: "spin-result", payload: spin });
  assert.equal(stateFirst.nodes.get("[data-spin-view]")!.hidden, true, "a late start event cannot revive a cancelled or completed spin");
  eventFirst.client.destroy();
  stateFirst.client.destroy();
});


test("discarded same-sequence spins cannot return through delayed state or events", () => {
  const spin = timedSpin(500, 1, 1, 0, "discarded");
  const active = state({ pendingSpin: 500, spin, spinSequence: 1, canGuess: false });
  const cancelled = state({ pendingSpin: null, spin: null, spinSequence: 1, maskedPhrase: "A__" });
  for (const mode of ["state", "event", "reconnect"]) {
    const view = createClient();
    if (mode === "event") view.client.receiveEvent({ type: "spin-result", payload: spin });
    if (mode !== "reconnect") view.client.receiveState(active);
    if (mode === "event") view.client.receiveEvent({ type: "letter-guessed", payload: { spinSequence: 1 } });
    view.client.receiveState(cancelled);
    view.client.receiveState(active);
    view.client.receiveEvent({ type: "spin-result", payload: spin });
    assert.equal(view.nodes.get("[data-spin-view]")!.hidden, true, mode);
    assert.equal(view.nodes.get("[data-puzzle]")!.hidden, false, mode);
    assert.match(view.nodes.get("[data-puzzle]")!.textContent, /A/, mode);
    view.client.receiveState(state({ pendingSpin: 750, spin: timedSpin(750, 2, 2), spinSequence: 2, canGuess: false }));
    assert.equal(view.nodes.get("[data-spin-view]")!.hidden, false, "a later spin still starts");
    view.client.destroy();
  }
});

test("a reconnect starts at the server's current landing stage and keeps the result after completion", () => {
  const view = createClient();
  const spin = timedSpin(1000, 3, 4, 4_500, "late-spin");
  view.client.receiveState(state({ pendingSpin: 1000, spin, spinSequence: 4, canGuess: false }));
  const rotor = view.nodes.get("[data-wheel-rotor]")!;
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "SPIN COMPLETE");
  assert.equal(rotor.style.animationName, "none", "a late viewer does not restart the four-second spin");
  assert.equal(rotor.style.animationDelay, "-4000ms");
  assert.equal(view.nodes.get("[data-spin-zoom]")!.hidden, false);
  assert.equal(view.nodes.get("[data-spin-status-text]")!.textContent, "STOPPED · $1,000 AT THE POINTER");
  view.advance(500);
  assert.equal(view.nodes.get("[data-spin-view]")!.hidden, true);
  assert.equal(view.nodes.get("[data-puzzle]")!.hidden, false);
  assert.equal(view.nodes.get("[data-keypad]")!.children[0]!.disabled, true, "the guess control waits for authoritative ready state");
  view.client.receiveState(state({ pendingSpin: 1000, spin: timedSpin(1000, 3, 4, 5_000, "late-spin"), spinSequence: 4, canGuess: true }));
  assert.equal(view.nodes.get("[data-wheel-value]")!.textContent, "$1,000");
  assert.equal(view.nodes.get("[data-keypad]")!.children[0]!.disabled, false);
  view.client.destroy();
});

test("client pause freezes the spin and resumes from the same elapsed point", () => {
  const view = createClient();
  view.client.receiveState(state({ pendingSpin: 500, spin: timedSpin(500, 1), spinSequence: 1, canGuess: false }));
  view.advance(2_000);
  view.client.setPaused(true);
  const rotor = view.nodes.get("[data-wheel-rotor]")!;
  assert.equal(rotor.style.animationPlayState, "paused");
  view.advance(30_000);
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "YOUR SPIN");
  view.client.setPaused(false);
  view.advance(1_999);
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "YOUR SPIN");
  view.advance(1);
  assert.equal(view.nodes.get("[data-spin-caption]")!.textContent, "SPIN COMPLETE");
  view.client.destroy();
});

test("reduced motion shows the authoritative landing without wheel or pointer animation", () => {
  const view = createClient({ reducedMotion: true });
  const spin = timedSpin(1000, 3, 1, 0, "reduced-spin");
  view.client.receiveState(state({ pendingSpin: 1000, spin, spinSequence: 1, canGuess: false }));
  const rotor = view.nodes.get("[data-wheel-rotor]")!;
  assert.equal(rotor.style.animationName, "none");
  assert.equal(rotor.style.transform, "rotate(2775deg)");
  assert.equal(view.nodes.get("[data-spin-zoom]")!.hidden, false);
  assert.equal(view.nodes.get("[data-spin-status-text]")!.textContent, "STOPPED · $1,000 AT THE POINTER");
  assert.equal(view.nodes.get("[data-spin-pointer]")!.style.animationName, "none");
  assert.equal(view.nodes.get("[data-keypad]")!.children[0]!.disabled, true);
  view.client.destroy();
});

test("zoom lens uses the selected wedge and its true neighbors for all twelve indices", () => {
  const values = [250, 500, 750, 1000, 250, 750, 500, 1000, 750, 250, 1000, 500];
  const colors = ["#e8493e", "#f4c84b", "#35a866", "#35a8cf", "#f6f0dc", "#df58a5", "#f08a32", "#70bd45", "#43b3ba", "#ef6541", "#f7d856", "#9364c2"];
  for (let index = 0; index < values.length; index++) {
    const view = createClient();
    const spin = timedSpin(values[index], index, index + 1, 4_000, `zoom-${index}`);
    view.client.receiveState(state({ pendingSpin: values[index], spin, spinSequence: index + 1, canGuess: false }));
    const lens = view.nodes.get("[data-spin-zoom-wheel]")!;
    const wedges = lens.children.filter(child => child.attrs["data-zoom-index"] !== undefined);
    const labels = lens.children.filter(child => child.attrs["data-zoom-label-index"] !== undefined);
    const expected = [(index + 11) % 12, index, (index + 1) % 12];
    assert.deepEqual(wedges.map(wedge => Number(wedge.attrs["data-zoom-index"])), expected, `neighbor indices for ${index}`);
    assert.deepEqual(wedges.map(wedge => wedge.attrs.fill), expected.map(neighbor => colors[neighbor]), `neighbor colors for ${index}`);
    assert.deepEqual(wedges.map(wedge => Number(wedge.attrs["data-zoom-value"])), expected.map(neighbor => values[neighbor]), `neighbor values for ${index}`);
    assert.deepEqual(labels.map(label => label.textContent), expected.map(neighbor => `$${values[neighbor].toLocaleString("en-US")}`));
    assert.equal(wedges.filter(wedge => wedge.attrs.class?.includes("is-selected")).length, 1);
    assert.match(wedges[1]!.attrs.class || "", /is-selected/);
    assert.equal(view.nodes.get("[data-spin-zoom-value]")!.textContent, `$${values[index].toLocaleString("en-US")}`);
    assert.equal(view.nodes.get("[data-spin-status-text]")!.textContent, `STOPPED · $${values[index].toLocaleString("en-US")} AT THE POINTER`);
    view.client.destroy();
  }
});

test("spin layout keeps the approved desktop board and compact mobile board and chat sizing", () => {
  const css = readFileSync(path.join(__dirname, "../public/style.css"), "utf8");
  assert.match(css, /\.wheel-game \.big-wheel \{ position: absolute; inset: 100px 12px 42px/);
  assert.match(css, /@media \(max-width: 500px\)[\s\S]*?\.wheel-game \.board\.spin-board \{ height: 470px; min-height: 470px/);
  assert.match(css, /\.wheel-game \.big-wheel \{ inset: 82px 4px 39px; \}/);
  assert.match(css, /\.wheel-game \.zoom-card \{ top: auto; right: 8px; bottom: 39px/);
  assert.match(css, /\.wheel-game\.is-spinning \.right > \.playcard,[\s\S]*?\.wheel-game\.is-spinning \.right > \.guesscard \{ display: none; \}/);
  assert.match(css, /\.wheel-game\.is-spinning \.shared-panel \{ flex-basis: 112px; height: 112px; min-height: 112px; \}/);
});

test("masked phrase keeps punctuation visible and groups whole words for wrapping", () => {
  const view = createClient();
  view.client.receiveState(state({ maskedPhrase: "___'__ ___" }));
  const words = view.nodes.get("[data-puzzle]")!.children;
  assert.equal(words.length, 2);
  assert.equal(words[0]!.className, "word");
  assert.equal(words[0]!.children.length, 6);
  assert.equal(words[0]!.children[3]!.textContent, "'");
  assert.match(words[0]!.children[3]!.className, /punctuation/);
  view.client.destroy();
});

function pressTab(view: ReturnType<typeof createClient>, target: FakeElement, changes: any = {}) {
  const event = {
    key: "Tab", shiftKey: false, altKey: false, ctrlKey: false, metaKey: false,
    target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...changes
  };
  view.docListeners.get("keydown")!(event);
  return event;
}

test("Tab opens then closes the scoreboard, restoring focus and the selected panel", () => {
  const view = createClient();
  view.client.receiveState(state());
  assert.equal(view.nodes.get("[data-helper]")!.textContent, "Spin to guess any unused letter, including vowels, or solve the phrase now.");
  const opener = view.nodes.get("[data-tab='spectators']")!;
  opener.dispatch("click");
  opener.focus();
  assert.equal(pressTab(view, opener).defaultPrevented, true);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, false);
  const close = view.nodes.get("[data-score-close]")!;
  assert.equal(view.document.activeElement, close);
  assert.equal(pressTab(view, close).defaultPrevented, true);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, true);
  assert.equal(view.document.activeElement, opener);
  assert.equal(opener.getAttribute("aria-selected"), "true");
  view.client.destroy();
  assert.equal(view.docListeners.has("keydown"), false);
});

test("plain Tab closes a pointer-opened scoreboard while Shift+Tab keeps it open", () => {
  const view = createClient();
  view.client.receiveState(state());
  const opener = view.nodes.get("[data-score-open]")!, close = view.nodes.get("[data-score-close]")!;
  opener.focus();
  pressTab(view, opener);
  pressTab(view, close);
  opener.dispatch("click");
  assert.equal(pressTab(view, close, { shiftKey: true }).defaultPrevented, true);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, false);
  assert.equal(view.document.activeElement, close);
  assert.equal(pressTab(view, close).defaultPrevented, true);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, true);
  assert.equal(view.document.activeElement, opener);
  view.client.destroy();
});

test("Shift+Tab navigates within a keyboard-opened modal without closing it", () => {
  const view = createClient();
  view.client.receiveState(state());
  const close = view.nodes.get("[data-score-close]")!, extra = new FakeElement();
  extra.tagName = "BUTTON";
  view.nodes.get("[data-score-modal]")!.append(extra);
  pressTab(view, view.root);
  assert.equal(pressTab(view, close, { shiftKey: true }).defaultPrevented, true);
  assert.equal(view.document.activeElement, extra);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, false);
  pressTab(view, extra);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, true);
  view.client.destroy();
});

test("text controls, editable descendants, other dialogs and modified Tab retain navigation", () => {
  const view = createClient();
  view.client.receiveState(state());
  const modal = view.nodes.get("[data-score-modal]")!, close = view.nodes.get("[data-score-close]")!;
  const excluded: FakeElement[] = [];
  for (const tag of ["INPUT", "TEXTAREA", "SELECT"]) {
    const input = new FakeElement(); input.tagName = tag; excluded.push(input);
  }
  for (const value of ["true", "", "plaintext-only"]) {
    const editor = new FakeElement(), child = new FakeElement();
    editor.setAttribute("contenteditable", value); editor.append(child); excluded.push(child);
  }
  const editor = new FakeElement(); editor.isContentEditable = true; excluded.push(editor);
  const textbox = new FakeElement(); textbox.setAttribute("role", "textbox"); excluded.push(textbox);
  for (const role of ["dialog", "alertdialog"]) {
    const dialog = new FakeElement(), button = new FakeElement();
    dialog.setAttribute("role", role); dialog.append(button); excluded.push(button);
  }
  const dialog = new FakeElement(); dialog.tagName = "DIALOG"; excluded.push(dialog);
  const bootstrapModal = new FakeElement(); bootstrapModal.classList.add("modal"); excluded.push(bootstrapModal);
  // First attach excluded targets to the board, then to the open scoreboard.
  // This checks both opening and closing guards, including nested foreign dialogs.
  for (const container of [view.root, modal]) {
    if (container === modal) pressTab(view, view.root);
    for (const target of excluded) {
      let ancestor = target;
      while (ancestor.parentElement && ancestor.parentElement !== view.root) ancestor = ancestor.parentElement;
      container.append(ancestor);
      assert.equal(pressTab(view, target).defaultPrevented, false);
    }
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "defaultPrevented"]) {
      const target = container === modal ? close : view.root;
      const event = pressTab(view, target, { [modifier]: true });
      assert.equal(event.defaultPrevented, modifier === "defaultPrevented");
    }
    assert.equal(modal.hidden, container !== modal);
  }
  view.client.destroy();
});

test("Tab shortcut leaves outside focus and board Shift+Tab alone and cleans up an open modal", () => {
  const view = createClient();
  view.client.receiveState(state());
  assert.equal(pressTab(view, new FakeElement()).defaultPrevented, false);
  assert.equal(pressTab(view, view.root, { shiftKey: true }).defaultPrevented, false);
  const opener = view.nodes.get("[data-tab='chat']")!;
  opener.focus(); pressTab(view, opener);
  view.client.destroy();
  assert.equal(view.docListeners.has("keydown"), false);
  assert.equal(view.nodes.get("[data-score-modal]")!.hidden, true);
  assert.equal(view.document.activeElement, opener);
  assert.equal(view.document.body.classList.contains("modal-open"), false);
});
