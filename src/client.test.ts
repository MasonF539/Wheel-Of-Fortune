import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

type Listener = (event: any) => void;

class FakeElement {
  private _textContent = "";
  get textContent(): string { return this._textContent + this.children.map(child => child.textContent).join(""); }
  set textContent(value: string) { this._textContent = value; }
  innerHTML = "";
  className = "";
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
      add: (...names: string[]) => names.forEach(name => this.classes.add(name)),
      remove: (...names: string[]) => names.forEach(name => this.classes.delete(name)),
      toggle: (name: string, on?: boolean) => {
        const enabled = on ?? !this.classes.has(name);
        enabled ? this.classes.add(name) : this.classes.delete(name);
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
      return this.children.find(child => child.tagName === "BUTTON") || null;
    }
    return null;
  }
  querySelectorAll(selector: string): FakeElement[] {
    return selector.includes("button:not") ? this.children.filter(child => child.tagName === "BUTTON" && !child.disabled) : [];
  }
}

function createClient() {
  const selectors = [
    "[data-players]", "[data-puzzle]", "[data-keypad]", "[data-score-modal]", "[data-modal-backdrop]",
    "[data-score-close]", "[data-score-open]", "[data-chat]", "[data-spectators]", "[data-category]",
    "[data-revealed]", "[data-guesses]", "[data-spin]", "[data-solve-input]", "[data-solve-form]",
    "[data-wheel-value]", "[data-wheel-cap]", "[data-spin-result]", "[data-action-title]",
    "[data-action-help]", "[data-letter-state]", "[data-helper]", "[data-outcome]", "[data-score-table]",
    "[data-chat-form]", "[data-chat-input]", "[data-tab='chat']", "[data-tab='spectators']",
    "[data-panel='chat']", "[data-panel='spectators']"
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
  const document = {
    activeElement: new FakeElement(),
    body: new FakeElement(),
    createElement: (_tag: string) => new FakeElement(),
    addEventListener(type: string, handler: Listener) { docListeners.set(type, handler); },
    removeEventListener(type: string, handler: Listener) { if (docListeners.get(type) === handler) docListeners.delete(type); }
  };
  (globalThis as any).__doc = document;
  let module: any;
  const notifications: string[] = [], actions: any[] = [], chatSent: string[] = [];
  runInNewContext(readFileSync(path.join(__dirname, "../public/client.js"), "utf8"), {
    window: { GameHubRegisterGameClientModule: (_id: string, value: any) => { module = value; } },
    document,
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
  return { client, root, nodes, document, docListeners, actions, chatSent, notifications };
}

const state = (extra: any = {}) => ({
  category: "Places",
  players: [
    { id: "p1", name: "Alex", avatar: "🦊", score: 1250, isConnected: true },
    { id: "p2", name: "Maya", avatar: "🐼", score: 900, isConnected: true }
  ],
  currentPlayerId: "p1",
  phase: "playing",
  pendingSpin: null,
  guesses: [],
  revealedLetters: [],
  maskedPhrase: "____ ____",
  isPaused: false,
  canAct: true,
  result: null,
  ...extra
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
  assert.equal(view.nodes.get("[data-helper]")!.textContent, "Spin to guess a letter, or solve the phrase now.");
  view.client.receiveState(state({ pendingSpin: 400 }));
  assert.equal(view.nodes.get("[data-helper]")!.textContent, "Choose any unused letter; solve after your guess.");
  view.client.destroy();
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
  assert.equal(view.nodes.get("[data-helper]")!.textContent, "Spin to guess a letter, or solve the phrase now.");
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
