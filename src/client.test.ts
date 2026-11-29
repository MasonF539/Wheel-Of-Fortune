import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

type Instance = { receiveState(state: unknown): void; setPaused(isPaused: boolean): void; destroy(): void };
type ClientModule = { mount(context: unknown): Instance };

/** Mounts the actual starter client with controllable action responses. */
function createClient() {
  const element = () => ({
    textContent: "", className: "", disabled: false,
    append(..._children: unknown[]) {}, replaceChildren() {},
    addEventListener() {}, removeEventListener() {}
  });
  const status = element(), scores = element(), button = element();
  let gameModule!: ClientModule;
  let action!: () => Promise<void>;
  const notifications: string[] = [];
  let reply!: (result: { success: boolean; message: string }) => void;
  let reject!: (error: Error) => void;
  runInNewContext(readFileSync(path.join(__dirname, "../public/client.js"), "utf8"), {
    window: { GameHubRegisterGameClientModule: (_id: string, module: ClientModule) => { gameModule = module; } },
    document: { createElement: element }
  });
  const context = {
    root: { querySelector: (selector: string) => selector.endsWith("status]") ? status : selector.endsWith("scores]") ? scores : button },
    input: { onAction: (_id: string, handler: () => Promise<void>) => { action = handler; return () => {}; } },
    submitAction: () => new Promise((resolve, fail) => { reply = resolve; reject = fail; }),
    notify: (message: string) => notifications.push(message)
  };
  const mount = () => gameModule.mount(context);
  const state = { scores: [], targetScore: 3, winnerId: null, isPaused: false, canScore: true };
  return { mount, state, button, notifications, score: () => action(), reply: (result: { success: boolean; message: string }) => reply(result), fail: (error: Error) => reject(error) };
}

test("mount disables the reused action button until a snapshot arrives", () => {
  const view = createClient();
  const instance = view.mount();
  assert.equal(view.button.disabled, true);
  instance.receiveState(view.state);
  assert.equal(view.button.disabled, false);
  instance.destroy();
});

for (const stale of [false, true]) {
  test(`${stale ? "destroyed" : "current"} client action replies ${stale ? "cannot notify a replacement game" : "still report failures"}`, async () => {
    const view = createClient();
    const first = view.mount();
    first.receiveState(view.state);
    const pending = view.score();
    assert.equal(view.button.disabled, true);
    let replacement: Instance | undefined;
    if (stale) {
      first.destroy();
      replacement = view.mount();
      replacement.receiveState(view.state);
    }
    view.reply({ success: false, message: "Action failed." });
    await pending;
    assert.deepEqual(view.notifications, stale ? [] : ["Action failed."]);
    assert.equal(view.button.disabled, false);
    (replacement ?? first).destroy();
  });
}


for (const destroyed of [false, true]) {
  test(`a rejected action ${destroyed ? "does not affect a replacement client" : "releases the action button for retry"}`, async () => {
    const view = createClient(), first = view.mount(); first.receiveState(view.state);
    const pending = view.score(); assert.equal(view.button.disabled, true);
    let replacement: Instance | undefined;
    if (destroyed) { first.destroy(); replacement = view.mount(); replacement.receiveState(view.state); }
    view.fail(new Error("Connection lost"));
    await assert.doesNotReject(pending);
    assert.equal(view.button.disabled, false); assert.equal(view.notifications.length, destroyed ? 0 : 1);
    if (!destroyed) { const retry = view.score(); assert.equal(view.button.disabled, true); view.reply({ success: true, message: "" }); await retry; assert.equal(view.button.disabled, false); }
    (replacement ?? first).destroy();
  });
}

test("pause events disable scoring before the next authoritative snapshot", () => {
  const view = createClient(), instance = view.mount(); instance.receiveState(view.state);
  instance.setPaused(true); assert.equal(view.button.disabled, true);
  instance.setPaused(false); assert.equal(view.button.disabled, false);
  instance.receiveState({ ...view.state, canScore: false });
  instance.setPaused(true); instance.setPaused(false); assert.equal(view.button.disabled, true);
  instance.destroy();
});
