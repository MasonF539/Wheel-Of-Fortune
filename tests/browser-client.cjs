"use strict";

// Run against a disposable GameHub configured with this package. Start that host
// with NODE_OPTIONS=--require=<absolute path to tests/gamehub-fixture.cjs> to
// select a known phrase and wedge sequence. This fixture does not test randomness.
// Set GAMEHUB_URL and make Playwright available; optionally set WOF_CHROMIUM_PATH.


const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { PHRASES, WHEEL } = require("../dist/engine.js");

const baseUrl = process.env.GAMEHUB_URL;
const screenshotDir = process.env.WOF_SCREENSHOT_DIR || "/tmp/wheel-of-fortune-screenshots";
const screenshotCss = `
  html, body { width: 100%; height: 100%; margin: 0 !important; overflow: hidden !important; }
  .hub-shell { width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; }
  .hub-header, #entry-view, #lobby-view { display: none !important; }
  #gameplay-view { display: block !important; width: 100vw !important; height: 100vh !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; overflow: hidden !important; }
  #game-root, [data-game-plugin-root="wheel-of-fortune"] { width: 100%; height: 100% !important; min-height: 100% !important; padding: 0 !important; }
`;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, message, timeoutMs = 10000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${message}`);
}

async function makePage(browser, name, viewport, errors) {
  const context = await browser.newContext({ viewport, hasTouch: true });
  await context.addInitScript(() => {
    const watched = new Set();
    const add = Document.prototype.addEventListener;
    const remove = Document.prototype.removeEventListener;
    Document.prototype.addEventListener = function(type, listener, options) {
      if (type === "keydown" && listener?.name === "onKeyDown") watched.add(listener);
      return add.call(this, type, listener, options);
    };
    Document.prototype.removeEventListener = function(type, listener, options) {
      if (type === "keydown" && listener?.name === "onKeyDown") watched.delete(listener);
      return remove.call(this, type, listener, options);
    };
    window.__wheelKeyHandlers = watched;
    window.__revealTrace = [];
    setInterval(() => {
      const tile = document.querySelector('.tile.flipping');
      if (!tile) return;
      window.__revealTrace.push({ wall: Date.now(), mono: performance.now(), visibility: document.visibilityState,
        position: tile.getAttribute('data-position'), title: document.querySelector('[data-action-title]')?.textContent });
      if (window.__revealTrace.length > 200) window.__revealTrace.shift();
    }, 200);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("console", msg => console.log(`${name} console ${msg.type()}: ${msg.text()}`));
  page.on("response", response => { if (response.status() >= 400) console.log(`${name} HTTP ${response.status()}: ${response.url()}`); });
  page.on("websocket", socket => socket.on("framereceived", frame => {
    const payload = String(frame.payload);
    if (payload.includes("game-state")) console.log(`${name} state frame: ${payload}`);
  }));
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const status = document.querySelector("#connection-status");
    return status && status.textContent.includes("Connected to server");
  });
  await page.locator("#player-name").fill(name);
  return { context, page, name };
}

async function createRoom(identity) {
  await identity.page.locator("#create-room").click();
  await identity.page.locator("#created-room").waitFor();
  if (!/^Room code: [A-Z0-9]{6}$/.test((await identity.page.locator("#created-room").innerText()).trim())) {
    await identity.page.locator("#toggle-room-code").click();
  }
  await identity.page.waitForFunction(() =>
    /^Room code: [A-Z0-9]{6}$/.test(document.querySelector("#created-room")?.textContent?.trim() || "")
  );
  return (await identity.page.locator("#created-room").innerText()).replace(/^Room code: /, "");
}

async function joinRoom(identity, roomCode, activeGame = false) {
  await identity.page.locator("#room-code").fill(roomCode);
  await identity.page.locator("#join-room").click();
  if (activeGame) await identity.page.locator("main.wheel-game").waitFor({ state: "visible" });
  else await identity.page.locator("#lobby-view:not(.d-none)").waitFor();
}

async function currentPlayer(page) {
  return page.locator("[data-players] .player-card.is-active .player-name").textContent();
}

async function activePlayer(players) {
  let result;
  await waitFor(async () => {
    const labels = await Promise.all(players.map(({ page }) =>
      page.locator("[data-players] .player-card.is-active .player-name").allTextContents()));
    const mapped = labels.map((items, index) => {
      if (items.length !== 1) return null;
      const label = items[0].toLocaleLowerCase();
      if (/\byou\b/.test(label)) return players[index];
      return players.find(({ name }) => label.includes(name.toLocaleLowerCase())) || null;
    });
    if (mapped[0] && mapped.every(item => item?.name === mapped[0].name)) {
      result = mapped[0];
      return true;
    }
    return false;
  }, "all players to agree on the live active turn");
  return result;
}

async function beginSpin(page, method) {
  await page.locator("[data-spin]").click();
  await page.locator("[data-spin-view].is-ready").waitFor({ state: "visible" });
  if (method === "drag") {
    const rect = await page.locator("[data-spin-wheel]").boundingBox();
    assert.ok(rect && rect.width > 50, "drag wheel has a rendered target");
    const centerX = rect.x + rect.width / 2;
    const centerY = rect.y + rect.height / 2;
    await page.mouse.move(centerX + rect.width * 0.3, centerY);
    await page.mouse.down();
    for (let step = 1; step <= 8; step++) {
      const angle = (Math.PI / 2) * (step / 8);
      await page.mouse.move(centerX + Math.cos(angle) * rect.width * 0.3,
        centerY + Math.sin(angle) * rect.height * 0.3, { steps: 1 });
    }
    await page.mouse.up();
  } else if (method === "touch") {
    const rect = await page.locator("[data-spin-wheel]").boundingBox();
    assert.ok(rect && rect.width > 50, "touch drag wheel has a rendered target");
    const centerX = rect.x + rect.width / 2, centerY = rect.y + rect.height / 2;
    const cdp = await page.context().newCDPSession(page);
    const send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }]
    });
    await send("touchStart", centerX + rect.width * 0.3, centerY);
    for (let step = 1; step <= 8; step++) {
      const angle = Math.PI / 2 * step / 8;
      await send("touchMove", centerX + Math.cos(angle) * rect.width * 0.3,
        centerY + Math.sin(angle) * rect.height * 0.3);
    }
    await send("touchEnd", 0, 0);
    await cdp.detach();
  } else {
    await page.locator("[data-spin-view]").press("Enter");
  }
  await waitFor(() => page.locator("[data-spin-view]").isVisible(), "spin presentation to start");
  await waitFor(async () => await page.locator("[data-spin-wheel]").getAttribute("aria-label") === "Wheel spinning",
    "the authoritative spin state");
}

async function restingWheelAngle(page) {
  return page.locator("[data-wheel-rotor]").getAttribute("transform");
}

async function beginSpinAtSharedAngle(page, method, expectedAngle) {
  assert.equal(await restingWheelAngle(page), expectedAngle, "the next spin starts at the shared resting angle");
  await beginSpin(page, method);
}

async function assertSharedRestingAngle(pages) {
  await waitForCompletedPresentation(pages.map((page) => ({ page })));
  const angles = await Promise.all(pages.map(restingWheelAngle));
  assert.ok(angles.every((angle) => angle === angles[0]), `all viewers share resting wheel angle (${angles.join(", ")})`);
  return angles[0];
}

async function saveSpinScreens(desktop, mobile, phase) {
  await Promise.all([
    saveScreenshot(desktop, `desktop-${phase}.png`, 1440, 900),
    saveScreenshot(mobile, `mobile-${phase}.png`, 390, 844)
  ]);
}

async function assertChatLayout(localPage, remotePage, message) {
  const local = localPage.locator("[data-chat] .chat-bubble.local").filter({ hasText: message });
  const remote = remotePage.locator("[data-chat] .chat-bubble.other").filter({ hasText: message });
  await Promise.all([local.waitFor(), remote.waitFor()]);
  const checks = await Promise.all([
    local.evaluate(el => ({ align: getComputedStyle(el).alignSelf, wrap: getComputedStyle(el.querySelector("span")).overflowWrap,
      rect: el.getBoundingClientRect().toJSON(), panel: el.parentElement.getBoundingClientRect().toJSON(),
      scrollHeight: el.parentElement.scrollHeight, clientHeight: el.parentElement.clientHeight,
      scrollTop: el.parentElement.scrollTop })),
    remote.evaluate(el => ({ align: getComputedStyle(el).alignSelf,
      rect: el.getBoundingClientRect().toJSON(), panel: el.parentElement.getBoundingClientRect().toJSON(),
      scrollHeight: el.parentElement.scrollHeight, clientHeight: el.parentElement.clientHeight,
      scrollTop: el.parentElement.scrollTop }))
  ]);
  assert.ok(["flex-start", "flow-start"].includes(checks[0].align), "the sender sees their own message on the left");
  assert.ok(["flex-end", "flow-end"].includes(checks[1].align), "other viewers see the sender on the right");
  assert.equal(checks[0].wrap, "anywhere", "long messages can wrap inside a bubble");
  assert.ok(checks.every(({ rect, panel }) => rect.width <= panel.width), "chat bubbles remain within the chat column");
  assert.ok(checks[0].rect.left < checks[1].rect.left, "local bubbles sit left of remote bubbles");
  if (message.length > 100) {
    assert.ok(checks.every(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight), "long messages make chat scroll");
    assert.ok(checks.every(({ scrollTop, scrollHeight, clientHeight }) => scrollTop >= scrollHeight - clientHeight),
      "new messages leave chat scrolled to the bottom");
  }
  for (const page of [localPage, remotePage]) {
    assert.doesNotMatch(await page.locator("main.wheel-game").innerText(), /room\s+code/i,
      "the embedded game never displays room-code information");
  }
}

async function waitForLanding(page, expected) {
  await waitFor(async () => await page.locator("[data-result-value]").innerText().catch(() => "") === expected,
    `${expected} landing result`);
  assert.equal(await page.locator("[data-spin-view]").isVisible(), true, "the wheel remains displayed through landing");
  const geometry = await readWheelGeometry(page);
  assert.ok(geometry.path && geometry.path.startsWith("M") && geometry.path.includes("A188 188") &&
    geometry.path.includes("A56.5 56.5"), "landing outline spans both wedge edges, rim, and hub");
  assert.ok(Number(geometry.selectedIndex) >= 0 && Number(geometry.selectedIndex) < 12, "landing selects one of twelve wedges");
  assert.equal(geometry.pegCount, 36, "wheel renders all 36 pegs during landing");
  return geometry;
}

async function waitForCompletedPresentation(players) {
  await Promise.all(players.map(({ page }) => page.waitForFunction(() => {
    const game = document.querySelector("main.wheel-game");
    const wheel = game?.querySelector("[data-spin-view]");
    const svg = game?.querySelector("[data-spin-wheel]");
    return game && wheel && !game.classList.contains("is-active-spin") &&
      !wheel.classList.contains("is-zoomed") && svg?.getAttribute("aria-label")?.startsWith("Wheel. Drag");
  })));
}

async function clickGuess(page, letter) {
  await page.getByRole("button", { name: `Guess ${letter}`, exact: true }).click();
}

async function waitForRevealOrMiss(page, letter, allPages) {
  await waitFor(async () =>
    (await page.locator(`[data-keypad] button[aria-label="${letter}, already guessed"]`).count()) > 0,
    `${letter} to be accepted`);
  const flips = page.locator(".tile.flipping");
  if (await flips.count()) {
    assert.equal(await flips.count(), 1, "one tile is blue at each reveal step");
    const first = await flips.first().getAttribute("data-position");
    assert.equal(await flips.first().evaluate((tile) => getComputedStyle(tile).backgroundColor), "rgb(9, 73, 118)",
      "the current reveal tile uses the dark blue intermediate color");
    for (const width of [1280, 390]) {
      const view = allPages.find((candidate) => candidate.viewportSize().width === width);
      await saveScreenshot(view, `${width === 390 ? "mobile" : "desktop"}-reveal-${letter.toLowerCase()}-step-1.png`, width, width === 390 ? 844 : 800);
    }
    const others = allPages.filter((other) => other !== page);
    for (const other of others) {
      await waitFor(async () => (await other.locator(".tile.flipping").count()) === 1,
        "the same reveal step on every viewer");
      assert.equal(await other.locator(".tile.flipping").first().getAttribute("data-position"), first,
        "players and spectators reveal the same tile in the same step");
    }
    const beforeWait = Date.now();
    await waitFor(async () => {
      const count = await flips.count();
      return count === 0 || (await flips.first().getAttribute("data-position")) !== first;
    }, `${letter} reveal to move past tile ${first}`, 4000);
    const afterWait = Date.now();
    const trace = await page.evaluate(() => window.__revealTrace.slice(-25));
    console.log(`REVEAL_TRACE ${letter} first=${first} waitMs=${afterWait-beforeWait} ${JSON.stringify(trace)}`);
    assert.equal((await page.locator(`[data-position="${first}"]`).innerText()).trim().toUpperCase(), letter,
      "the previous tile turns white with its letter");
    await page.locator("[data-reveal-cadence]").waitFor({ state: "hidden", timeout: 5000 });
  }
  return await page.locator(`[data-keypad] button[aria-label="${letter}, already guessed"]`).count() > 0;
}

async function chooseUnusedVowel(page, preferred = null) {
  await page.locator("[data-vowels]").waitFor({ state: "visible" });
  let button = page.locator("[data-vowels] .vowel-key:not(:disabled)").first();
  if (preferred) {
    const options = await page.locator("[data-vowels] .vowel-key:not(:disabled)").all();
    const selected = await Promise.all(options.map(async (candidate) => ({
      candidate,
      text: (await candidate.innerText()).trim()
    })));
    button = selected.find(({ text }) => text.startsWith(preferred))?.candidate ?? button;
  }
  await button.click();
  const label = await page.locator("[data-choose-vowel]").innerText();
  const letter = label.match(/(?:Buy|Choose) ([AEIOU])/i)?.[1]?.toUpperCase();
  assert.ok(letter, `vowel confirmation identifies its selected letter: ${label}`);
  await page.locator("[data-choose-vowel]").click();
  return letter;
}

async function playerScore(page, name) {
  const value = await page.locator("[data-players] .player-card").evaluateAll((cards, target) => {
    const card = cards.find((item) => item.querySelector(".player-name")?.textContent?.toLowerCase().includes(target.toLowerCase()));
    return card?.querySelector(".player-score")?.textContent ?? "$0";
  }, name);
  return Number(value.replace(/[^\d-]/g, ""));
}

async function observeNoVowelAnimation(page) {
  const values = [];
  const capture = async () => page.evaluate(() => {
    const ribbon = document.querySelector("[data-category]");
    const cue = document.querySelector("[data-no-vowels]");
    const rayRoot = cue.querySelector(":scope > g");
    const layers = [...rayRoot.querySelectorAll("g")];
    const bright = layers.find(layer => layer.getAttribute("mask") === "url(#wheel-bright-ray-fade)");
    const hueRotation = (filter) => filter.match(/hue-rotate\(([^)]+)\)/)?.[1] ?? null;
    const brightFilter = getComputedStyle(bright).filter;
    const cueBounds = cue.getBoundingClientRect();
    const isPaintable = (path) => {
      const bounds = path.getBoundingClientRect();
      if (bounds.width <= 0 && bounds.height <= 0) return false;
      if (Math.min(bounds.right, cueBounds.right) <= Math.max(bounds.left, cueBounds.left)
        || Math.min(bounds.bottom, cueBounds.bottom) <= Math.max(bounds.top, cueBounds.top)) return false;
      for (let node = path; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility !== "visible" || Number(style.opacity) <= 0) return false;
        if (node === cue) break;
      }
      const style = getComputedStyle(path);
      return style.stroke !== "none" && parseFloat(style.strokeWidth) > 0 && parseFloat(style.strokeOpacity) > 0;
    };
    return {
      ribbon: getComputedStyle(ribbon).backgroundColor,
      layerCounts: layers.map(layer => [...layer.children].filter(child => child.localName === "path").length),
      renderedPathCounts: layers.map(layer => [...layer.children].filter(child => child.localName === "path" && isPaintable(child)).length),
      brightLayerCount: [...bright.children].filter(child => child.localName === "path").length,
      brightFilter,
      brightHueRotation: hueRotation(brightFilter)
    };
  });
  values.push(await capture());
  for (let phase = 1; phase <= 3; phase++) {
    await delay(4700);
    values.push(await capture());
  }
  assert.equal(values[0].layerCounts.length, 3, "the no-vowels art contains all three authored ray layers");
  assert.ok(values[0].layerCounts.every(count => count > 0), "all three no-vowels ray layers contain paths");
  assert.ok(values[0].renderedPathCounts.every(count => count > 0), "each ray layer has a visible, stroked path intersecting the cue bounds");
  assert.ok(values[0].brightLayerCount > 0, "the masked bright ray layer contains paths");
  assert.ok(new Set(values.map(({ ribbon }) => ribbon)).size >= 3, "the category footer moves through green, purple, and blue samples");
  assert.ok(values.every(({ brightHueRotation }) => brightHueRotation !== null), "the masked bright ray layer has a computed hue rotation");
  assert.ok(new Set(values.map(({ brightHueRotation }) => brightHueRotation)).size > 1,
    "the masked bright ray layer's computed hue rotation changes over time");
  return values;
}

async function sampleFlipperDuringSpin(page, sampleMs = 1200) {
  return page.evaluate(async (duration) => {
    const flipper = document.querySelector("[data-spin-pointer]");
    const samples = [];
    const start = performance.now();
    while (performance.now() - start < duration) {
      const match = flipper.getAttribute("transform").match(/rotate\(([-\d.]+)/);
      samples.push(Math.abs(Number(match?.[1] || 0)));
      await new Promise(requestAnimationFrame);
    }
    return { maxDegrees: Math.max(...samples), sampleCount: samples.length };
  }, sampleMs);
}

async function readWheelGeometry(page) {
  return page.locator("[data-winning-highlight]").evaluate((outline) => ({
    path: outline.getAttribute("d"),
    selectedIndex: outline.getAttribute("data-selected-index"),
    pegCount: document.querySelectorAll("[data-spin-wheel] .wheel-peg").length,
    flipperTransform: document.querySelector("[data-spin-pointer]").getAttribute("transform")
  }));
}

async function clickHostPause(hostPage, paused) {
  if (!(await hostPage.locator("#app-settings-modal").evaluate((el) => el.classList.contains("show")))) {
    await hostPage.locator("#app-settings-button").click();
  }
  await hostPage.locator("#app-settings-modal.show").waitFor();
  const toggle = hostPage.locator("#app-game-pause-toggle");
  await waitFor(() => toggle.isEnabled(), "host pause control to be enabled");
  const expected = paused ? "Pause" : "Resume";
  if ((await toggle.innerText()).trim() === expected) await toggle.click();
  await waitFor(() => toggle.innerText().then((text) => text.trim() === (paused ? "Resume" : "Pause")),
    `host game ${paused ? "pause" : "resume"}`);
}

async function hostSettingsStyle(page) {
  return page.locator("#app-settings-button").evaluate((button) => ({
    height: button.getBoundingClientRect().height,
    width: button.getBoundingClientRect().width,
    padding: getComputedStyle(button).padding,
    fontFamily: getComputedStyle(button).fontFamily,
    fontSize: getComputedStyle(button).fontSize,
    borderColor: getComputedStyle(button).borderTopColor,
    borderWidth: getComputedStyle(button).borderTopWidth,
    borderRadius: getComputedStyle(button).borderTopLeftRadius,
    backgroundColor: getComputedStyle(button).backgroundColor,
    color: getComputedStyle(button).color,
    boxShadow: getComputedStyle(button).boxShadow,
    labelDisplay: getComputedStyle(button.querySelector(".app-settings-label")).display,
    labelText: button.querySelector(".app-settings-label").innerText.trim(),
    labelVisible: button.querySelector(".app-settings-label").getClientRects().length > 0,
    utilityOpacity: getComputedStyle(button.closest(".app-utility-controls")).opacity,
    mounted: document.body.classList.contains("wheel-game-mounted"),
    scoreboardOpen: document.body.classList.contains("wheel-scoreboard-open")
  }));
}

function assertSettingsMatchesMockup(style, mobile, placement) {
  assert.equal(style.height, mobile ? 34 : 36, `${placement} Settings height matches its v22 mockup`);
  assert.ok(Math.abs(style.width - (mobile ? 90.28125 : 94.28125)) < 0.05, `${placement} Settings width matches its v22 mockup`);
  assert.equal(style.padding, mobile ? "0px 10px" : "0px 12px", `${placement} Settings padding matches its v22 mockup`);
  assert.equal(style.fontFamily, "Arial, sans-serif", `${placement} Settings uses the v22 toolbar typeface`);
  assert.equal(style.fontSize, "13.3333px", `${placement} Settings uses the v22 toolbar type size`);
  assert.equal(style.borderColor, "rgb(96, 99, 107)", `${placement} Settings outline matches the v22 mockup`);
  assert.equal(style.borderWidth, "1px", `${placement} Settings outline is one pixel`);
  assert.equal(style.borderRadius, "9px", `${placement} Settings corners match the v22 mockup`);
  assert.equal(style.backgroundColor, "rgb(36, 40, 50)", `${placement} Settings background matches the v22 mockup`);
  assert.equal(style.color, "rgb(246, 244, 237)", `${placement} Settings text matches the v22 mockup`);
  assert.equal(style.boxShadow, "rgba(0, 0, 0, 0.4) 0px 2px 8px 0px", `${placement} Settings shadow matches the v22 mockup`);
}

async function waitForStableSettingsStyle(page) {
  let previous = "";
  let stableFrames = 0;
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const style = await hostSettingsStyle(page);
    const sample = JSON.stringify([style.height, style.width, style.boxShadow, style.utilityOpacity]);
    stableFrames = sample === previous ? stableFrames + 1 : 0;
    if (stableFrames >= 3) return style;
    previous = sample;
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  throw new Error("GameHub Settings appearance did not settle before measurement");
}

async function waitForSettingsOpacity(page, expected) {
  await waitFor(async () => (await hostSettingsStyle(page)).utilityOpacity === expected, `host Settings opacity ${expected}`);
  return waitForStableSettingsStyle(page);
}

async function sendChat(page, message) {
  await page.locator("[data-chat-input]").fill(message);
  await page.locator("[data-chat-form] button[type=submit]").click();
}

async function saveScreenshot(page, name, width, height) {
  const viewport = page.viewportSize();
  const resize = viewport.width !== width || viewport.height !== height;
  if (resize) await page.setViewportSize({ width, height });
  try {
    await page.screenshot({ path: path.join(screenshotDir, name), style: screenshotCss });
  } finally {
    if (resize) await page.setViewportSize(viewport);
  }
}

// Real browser focus navigation for native and edited controls, on both the board
// and the scoreboard. Fixtures are removed before every screenshot.
async function checkEditableTabs(page, container) {
  for (const markup of [
    '<input aria-label="probe">', '<textarea aria-label="probe"></textarea>',
    '<select aria-label="probe"><option>One</option></select>',
    '<div contenteditable="true"><span>Edited content</span></div>',
    '<div contenteditable=""><span>Edited content</span></div>',
    '<div contenteditable="plaintext-only"><span>Edited content</span></div>',
    '<div role="textbox" tabindex="0">Edited content</div>'
  ]) {
    await page.locator(container).evaluate((parent, markup) => {
      const fixture = document.createElement("div");
      fixture.dataset.tabProbe = "";
      fixture.innerHTML = markup + '<button type="button" data-probe-next>Next</button>';
      parent.append(fixture);
      fixture.firstElementChild.focus();
    }, markup);
    const wasHidden = await page.locator("[data-score-modal]").isHidden();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute("data-probe-next")), true, `${markup}: normal Tab moves to Next`);
    assert.equal(await page.locator("[data-score-modal]").isHidden(), wasHidden, `${markup}: Tab leaves the scoreboard state alone`);
    await page.locator("[data-tab-probe]").evaluate(el => el.remove());
  }
}

async function checkModifiedTabs(page, selector) {
  const outcomes = await page.locator(selector).evaluate(target =>
    ["altKey", "ctrlKey", "metaKey"].map(modifier => {
      const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true, [modifier]: true });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    })
  );
  assert.deepEqual(outcomes, [false, false, false], "modified Tab is not consumed");
}

async function selectWheelGame(page) {
  const modal = page.locator("#game-picker-modal");
  await page.locator("#open-game-picker").click();
  await modal.waitFor({ state: "visible" });
  // Bootstrap ignores hide requests during the opening transition.
  await page.waitForFunction(() => document.querySelector("#game-picker-modal")?.classList.contains("show"));
  await page.waitForTimeout(400);
  await modal.locator('[data-game-id="wheel-of-fortune"]').click();
  await waitFor(async () => (await page.locator("#selected-game-name").innerText()).trim() === "Wheel of Fortune", "Wheel of Fortune to be selected");
  // Some hosts close after selection; selecting the current game can leave it open.
  await page.waitForTimeout(400);
  if (await modal.isVisible()) await modal.locator('[data-bs-dismiss="modal"]').click();
  await modal.waitFor({ state: "hidden" });
}

async function main() {
  if (process.env.WOF_LAYOUT_FIXTURE === "1") {
    await compareEmbeddedLayouts();
    return;
  }
  if (!baseUrl) throw new Error("Set GAMEHUB_URL to the disposable GameHub base URL.");
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.WOF_CHROMIUM_PATH || undefined, headless: process.env.WOF_HEADED !== "1" });
  const identities = [];
  const pageErrors = [];
  try {
    const alex = await makePage(browser, "Alex", { width: 1280, height: 800 }, pageErrors);
    const maya = await makePage(browser, "Maya", { width: 390, height: 844 }, pageErrors);
    identities.push(alex, maya);
    const roomCode = await createRoom(alex);
    await joinRoom(maya, roomCode);
    await alex.page.locator("#player-list li").nth(1).waitFor();
    await selectWheelGame(alex.page);
    await alex.page.locator("#game-settings").click();
    await alex.page.locator("#setting-phraseCount").selectOption("1");
    await alex.page.locator("#save-game-settings").click();
    await alex.page.locator("#settings-modal").waitFor({ state: "hidden" });
    await alex.page.locator("#start-game").waitFor({ state: "visible" });
    await waitFor(() => alex.page.locator("#start-game").isEnabled(), "the game to be selectable");
    await alex.page.locator("#start-game").click();
    await alex.page.locator("main.wheel-game").waitFor({ state: "visible" });
    await alex.page.locator("[data-players] .player-card").nth(1).waitFor();
    await maya.page.locator("main.wheel-game").waitFor({ state: "visible" });
    for (const player of [alex, maya]) {
      await player.page.waitForTimeout(1000);
      console.log(`${player.name} player DOM: ${await player.page.locator("[data-players]").innerHTML()}`);
      console.log(`${player.name} action: ${await player.page.locator("[data-action-title]").innerText()}`);
      await player.page.screenshot({ path: path.join(screenshotDir, `${player.name}-initial.png`) });
    }
    await Promise.all([alex.page, maya.page].map((page) => waitFor(async () =>
      (await page.locator("[data-players] .player-card.is-active .player-name").allTextContents()).some(label => /up now/i.test(label)), "the active turn to render on both player tabs")));

    const desktopSettings = await waitForStableSettingsStyle(alex.page);
    assert.notEqual(desktopSettings.labelDisplay, "none", "desktop host Settings label stays visible while the game is mounted");
    assert.equal(desktopSettings.labelText, "Settings", "desktop host Settings label retains its rendered text");
    assert.equal(desktopSettings.labelVisible, true, "desktop host Settings label occupies visible layout space");
    assert.equal(desktopSettings.utilityOpacity, "1", "host Settings control is undimmed outside the scoreboard");
    assert.equal(desktopSettings.mounted, true, "plugin-scoped host styling is enabled while mounted");
    assertSettingsMatchesMockup(desktopSettings, false, "desktop gameplay-placed");
    await alex.page.evaluate(() => document.body.append(document.querySelector(".app-utility-controls")));
    assertSettingsMatchesMockup(await waitForStableSettingsStyle(alex.page), false, "desktop body-placed");
    await alex.page.evaluate(() => document.querySelector("#gameplay-view").append(document.querySelector(".app-utility-controls")));
    const mobileSettings = await waitForStableSettingsStyle(maya.page);
    assert.notEqual(mobileSettings.labelDisplay, "none", "mobile host Settings label remains visible");
    assert.equal(mobileSettings.labelText, "Settings", "mobile host Settings label has its actual rendered text");
    assert.equal(mobileSettings.labelVisible, true, "mobile host Settings label occupies visible layout space");
    assert.equal(mobileSettings.utilityOpacity, "1", "mobile host Settings control is undimmed outside the scoreboard");
    assertSettingsMatchesMockup(mobileSettings, true, "mobile gameplay-placed");

    // Exercise the alternate host placement with the real GameHub control.
    await maya.page.evaluate(() => document.body.append(document.querySelector(".app-utility-controls")));
    const bodyPlacedSettings = await waitForStableSettingsStyle(maya.page);
    assert.notEqual(bodyPlacedSettings.labelDisplay, "none", "body-placed mobile Settings label is visible");
    assertSettingsMatchesMockup(bodyPlacedSettings, true, "mobile body-placed");
    await maya.page.locator("[data-score-open]").click();
    assert.equal((await waitForSettingsOpacity(maya.page, "0.35")).utilityOpacity, "0.35", "body-placed Settings dims with the scoreboard");
    await maya.page.locator("[data-score-close]").click();
    assert.equal((await waitForSettingsOpacity(maya.page, "1")).utilityOpacity, "1", "body-placed Settings restores after dismissal");
    await maya.page.evaluate(() => document.querySelector("#gameplay-view").append(document.querySelector(".app-utility-controls")));

    const players = [alex, maya];
    const playerPages = players.map(({ page }) => page);
    const current = await activePlayer(players);
    const opponent = players.find(({ page }) => page !== current.page).page;
    assert.equal(await current.page.locator("[data-spin]").isEnabled(), true, "the observed active player can spin");
    assert.equal(await opponent.locator("[data-spin]").isDisabled(), true, "the other player cannot spin");
    await Promise.all(players.map(({ page }) => waitFor(() => page.evaluate(() => window.__wheelKeyHandlers.size === 1), "the mounted keyboard listener")));

    // Reload one actual player tab and wait for GameHub's saved room session to restore the active game.
    await maya.page.reload({ waitUntil: "domcontentloaded" });
    await maya.page.locator("main.wheel-game").waitFor({ state: "visible", timeout: 20000 });
    await maya.page.waitForFunction(() => document.querySelector("#connection-status")?.textContent.includes("Connected to server"));
    assert.ok(["Alex", "Maya"].includes((await activePlayer(players)).name),
      "reconnect restores the observed player turn");

    await sendChat(maya.page, "Nice spin!");
    await sendChat(alex.page, "Let's solve it!");
    await alex.page.getByText("Nice spin!", { exact: true }).waitFor();

    const spectatorDesktop = await makePage(browser, "Jordan", { width: 1280, height: 800 }, pageErrors);
    const spectatorMobile = await makePage(browser, "Sam", { width: 390, height: 844 }, pageErrors);
    identities.push(spectatorDesktop, spectatorMobile);
    await joinRoom(spectatorDesktop, roomCode, true);
    await joinRoom(spectatorMobile, roomCode, true);
    for (const spectator of [spectatorDesktop.page, spectatorMobile.page]) {
      const dismiss = spectator.locator('#gamehub-toast.show [data-bs-dismiss="toast"]');
      if (await dismiss.isVisible()) await dismiss.click();
      assert.equal(await spectator.locator("[data-spin]").isDisabled(), true, "spectators cannot spin");
      assert.equal(await spectator.locator("[data-solve-input]").isDisabled(), true, "spectators cannot solve");
      await spectator.locator('[data-tab="spectators"]').click();
      await spectator.locator("[data-spectators]").getByText("Jordan", { exact: false }).waitFor();
      await spectator.locator('[data-tab="chat"]').click();
    }
    await sendChat(spectatorMobile.page, "Watching from the balcony!");
    await alex.page.getByText("Watching from the balcony!", { exact: true }).waitFor();
    await assertChatLayout(spectatorMobile.page, alex.page, "Watching from the balcony!");
    const longChat = `A long chat message that must wrap cleanly on narrow screens. ${"Wheel game layout. ".repeat(10)}`;
    assert.ok(longChat.length <= 300, "the long chat fixture respects GameHub's 300-character limit");
    await delay(800); // GameHub rate-limits each sender to one message per 750 ms.
    await sendChat(spectatorMobile.page, longChat);
    await assertChatLayout(spectatorMobile.page, alex.page, longChat);

    const spectatorPages = [spectatorDesktop.page, spectatorMobile.page];
    const allPages = [...playerPages, ...spectatorPages];
    const category = (await alex.page.locator("[data-category]").innerText()).trim();
    const candidates = PHRASES.filter((entry) => entry.category.toUpperCase() === category.toUpperCase());
    assert.ok(candidates.length > 0, `bundled phrase list contains ${category}`);
    const fixturePhrase = PHRASES[21];
    assert.equal(fixturePhrase.category.toUpperCase(), category.toUpperCase(), "the disposable host's deterministic phrase fixture matches the public category");

    if (process.env.WOF_PREFLIGHT === "1") {
      const player = await activePlayer(players);
      console.log(`preflight: active=${player.name}; category=${category}; players and spectators joined`);
      await player.page.locator("[data-spin]").click();
      await player.page.locator("[data-spin-view].is-ready").waitFor({ state: "visible" });
      assert.ok(await player.page.locator("[data-spin-wheel]").boundingBox());
      assert.ok(await player.page.locator("[data-wheel-slot]").isVisible());
      assert.ok(await player.page.locator("[data-spin-wheel]").boundingBox());
      await player.page.locator("[data-cancel-spin]").click();
      console.log("preflight: compact wheel input, keyboard path and cancel available");
      return;
    }
    await saveScreenshot(alex.page, "desktop-active-turn.png", 1280, 800);
    await saveScreenshot(maya.page, "mobile-active-turn.png", 390, 844);
    let active = await activePlayer(players);

    // First live spin: mouse drag, actual flipper contact sampling, host pause/resume and synchronized landing.
    const firstSpinner = active.name;
    const observedWedges = [];
    if (process.env.WOF_TOUCH_SMOKE === "1") {
      await active.page.setViewportSize({ width: 390, height: 844 });
      await beginSpin(active.page, "touch");
      const contacts = await active.page.evaluate(async () => {
        const rotor = document.querySelector("[data-wheel-rotor]");
        const pointer = document.querySelector("[data-spin-pointer]");
        const seen = new Set();
        let frames = 0;
        const end = performance.now() + 7000;
        while (performance.now() < end) {
          await new Promise(requestAnimationFrame);
          const angle = Number(rotor.getAttribute("transform").match(/rotate\(([-\d.]+)/)?.[1]);
          const deflection = Number(pointer.getAttribute("transform").match(/rotate\(([-\d.]+)/)?.[1]);
          frames++;
          if (deflection < -0.2) seen.add(((Math.round(-angle / 10) % 36) + 36) % 36);
        }
        return { frames, pegIndices: [...seen].sort((a, b) => a - b) };
      });
      assert.deepEqual(contacts.pegIndices, Array.from({ length: 36 }, (_, index) => index),
        "the flipper deflects as each peg passes during the live spin");
      console.log(`Mobile touch spin flipper samples: ${JSON.stringify(contacts)}`);
      return;
    }
    await beginSpin(active.page, "drag");
    const flipperMotion = await sampleFlipperDuringSpin(active.page, 1800);
    assert.ok(flipperMotion.sampleCount >= 50, "flipper timing was sampled over browser animation frames");
    assert.ok(flipperMotion.maxDegrees >= 10, `flipper visibly meets a passing peg (${flipperMotion.maxDegrees}°)`);
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "spin");
    await clickHostPause(alex.page, true);
    await waitFor(async () => (await Promise.all(allPages.map((page) => page.locator("[data-action-title]").innerText()))).every((title) => title === "Game paused"),
      "pause to reach players and spectators");
    const pausedAngle = await restingWheelAngle(spectatorDesktop.page);
    await delay(700);
    assert.equal(await restingWheelAngle(spectatorDesktop.page), pausedAngle, "pause freezes the wheel angle");
    await clickHostPause(alex.page, false);
    await alex.page.locator('#app-settings-modal [data-bs-dismiss="modal"]').click();
    await alex.page.locator("#app-settings-modal").waitFor({ state: "hidden" });
    observedWedges.push({ label: "$1,000", ...(await waitForLanding(active.page, "$1,000")) });
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "landing");
    assert.equal((await activePlayer(players)).name, firstSpinner,
      "cash remains with the same player until a letter action");
    await waitForCompletedPresentation(allPages.map((page) => ({ page })));
    let sharedAngle = await assertSharedRestingAngle(allPages);
    await clickGuess(active.page, "M");
    await waitForRevealOrMiss(active.page, "M", allPages);
    assert.equal((await activePlayer(players)).name, firstSpinner, "a correct consonant keeps the same turn");
    const scoreBeforeBankrupt = await playerScore(spectatorDesktop.page, firstSpinner);
    assert.ok(scoreBeforeBankrupt >= 2000, "the cash wedge awarded $1,000 for each of two M matches");

    // Buy a vowel after earning enough cash; all four views must announce it before the selection.
    await active.page.locator("[data-buy-vowel]").click();
    await waitFor(async () => (await active.page.locator("[data-action-title]").innerText()) === "Want to buy a vowel?",
      "the vowel purchase state");
    for (const page of allPages) {
      await waitFor(async () => /buying a vowel/i.test(await page.locator("[data-announcement]").innerText()),
        "the purchase announcement on every viewer");
    }
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "vowel-purchase");
    const paidVowel = await chooseUnusedVowel(active.page, "A");
    assert.equal(paidVowel, "A", "the fixture's first paid vowel is A");
    await waitForRevealOrMiss(active.page, paidVowel, allPages);
    assert.equal((await activePlayer(players)).name, firstSpinner, "the correct paid vowel retains the turn");

    // The next two observed outcomes are Bankrupt and Lose a Turn; both effects wait for landing completion.
    const bankruptSpinner = await activePlayer(players);
    assert.equal(bankruptSpinner.name, firstSpinner, "the player with winnings owns the next spin");
    await beginSpinAtSharedAngle(bankruptSpinner.page, "auto", sharedAngle);
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "bankrupt-spin");
    observedWedges.push({ label: "Bankrupt", ...(await waitForLanding(bankruptSpinner.page, "Bankrupt")) });
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "bankrupt-landing");
    assert.equal((await activePlayer(players)).name, firstSpinner,
      "Bankrupt does not apply before the landing ends");
    await waitForCompletedPresentation(allPages.map((page) => ({ page })));
    sharedAngle = await assertSharedRestingAngle(allPages);
    assert.equal(await playerScore(spectatorDesktop.page, firstSpinner), 0, "Bankrupt clears the player's winnings");
    await waitFor(async () => (await activePlayer(players)).name !== firstSpinner, "Bankrupt turn transition");
    active = await activePlayer(players);
    assert.notEqual(active.name, firstSpinner, "Bankrupt passes the turn");

    const loseSpinner = active;
    await beginSpinAtSharedAngle(loseSpinner.page, "drag", sharedAngle);
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "lose-turn-spin");
    observedWedges.push({ label: "Lose a Turn", ...(await waitForLanding(loseSpinner.page, "Lose a Turn")) });
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "lose-turn-landing");
    assert.equal((await activePlayer(players)).name, loseSpinner.name,
      "Lose a Turn waits until the landing is finished");
    await waitForCompletedPresentation(allPages.map((page) => ({ page })));
    sharedAngle = await assertSharedRestingAngle(allPages);
    await waitFor(async () => (await activePlayer(players)).name !== loseSpinner.name, "Lose a Turn transition");
    active = await activePlayer(players);
    assert.notEqual(active.name, loseSpinner.name, "Lose a Turn advances to the other player");

    const freeSpinner = active;
    await beginSpinAtSharedAngle(freeSpinner.page, "auto", sharedAngle);
    observedWedges.push({ label: "Free Play", ...(await waitForLanding(freeSpinner.page, "Free Play")) });
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "free-play-landing");
    await waitForCompletedPresentation(allPages.map((page) => ({ page })));
    const freeTitle = await freeSpinner.page.locator("[data-action-title]").innerText();
    assert.equal(freeTitle, "Free Play", "Free Play grants its protected choice");
    await clickGuess(freeSpinner.page, "T");
    await waitForRevealOrMiss(freeSpinner.page, "T", allPages);
    assert.equal((await activePlayer(players)).name, freeSpinner.name, "a Free Play miss or hit retains the turn");
    sharedAngle = await assertSharedRestingAngle(allPages);

    // Continue with deterministic cash/free-play outcomes until every vowel is public and the no-vowels art is live.
    const followups = [
      { outcome: "$1,000", letter: "N" }, { outcome: "Free Play", vowel: "E" },
      { outcome: "$1,000", letter: "D" }, { outcome: "Free Play", vowel: "I" },
      { outcome: "$1,000", letter: "B" }, { outcome: "Free Play", vowel: "O" },
      { outcome: "$1,000", letter: "C" }, { outcome: "Free Play", vowel: "U" }
    ];
    for (const [index, action] of followups.entries()) {
      active = await activePlayer(players);
      await beginSpinAtSharedAngle(active.page, "auto", sharedAngle);
      if (index === 0) await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "auto-spin");
      observedWedges.push({ label: action.outcome, ...(await waitForLanding(active.page, action.outcome)) });
      if (index === 0) await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "auto-landing");
      await waitForCompletedPresentation(allPages.map((page) => ({ page })));
      sharedAngle = await assertSharedRestingAngle(allPages);
      if (action.letter) {
        const before = active.name;
        await clickGuess(active.page, action.letter);
        await waitForRevealOrMiss(active.page, action.letter, allPages);
        if (["N", "D"].includes(action.letter)) assert.equal((await activePlayer(players)).name, before,
          `${action.letter} is a correct consonant in the fixed phrase`);
      } else {
        const selected = await chooseUnusedVowel(active.page, action.vowel);
        assert.equal(selected, action.vowel, `Free Play selects unused vowel ${action.vowel}`);
        await waitForRevealOrMiss(active.page, selected, allPages);
      }
      if (action.vowel === "U") {
        await waitFor(() => spectatorMobile.page.locator("[data-no-vowels]").isVisible(),
          "the no-vowels message to reach the mobile spectator");
      }
    }
    for (const page of allPages) {
      assert.equal(await page.locator("[data-no-vowels]").isVisible(), true, "every player and spectator sees the no-vowels cue");
    }
    await saveSpinScreens(spectatorDesktop.page, spectatorMobile.page, "no-vowels");
    await saveScreenshot(spectatorDesktop.page, "desktop-windows-no-vowels.png", 1365, 768);
    const effectSamples = await observeNoVowelAnimation(spectatorDesktop.page);
    console.log(`no-vowels animation samples: ${JSON.stringify(effectSamples)}`);

    await spectatorDesktop.page.locator('[data-tab="spectators"]').click();
    await saveScreenshot(spectatorDesktop.page, "spectator-desktop.png", 1280, 800);
    await spectatorMobile.page.locator('[data-tab="spectators"]').click();
    await saveScreenshot(spectatorMobile.page, "spectator-mobile.png", 390, 844);

    // The remaining W completes the first game through a final-letter reveal.
    active = await activePlayer(players);
    await beginSpinAtSharedAngle(active.page, "auto", sharedAngle);
    observedWedges.push({ label: "$1,000", ...(await waitForLanding(active.page, "$1,000")) });
    await waitForCompletedPresentation(allPages.map((page) => ({ page })));
    sharedAngle = await assertSharedRestingAngle(allPages);
    await clickGuess(active.page, "W");
    await waitForRevealOrMiss(active.page, "W", allPages);
    await waitFor(async () => (await alex.page.locator("[data-action-title]").innerText()) === "Game complete",
      "the final-letter reveal to complete the phrase");
    assert.equal(await alex.page.locator(".tile.blank").count(), 0, "the final-letter reveal exposes the complete phrase");
    assert.equal((await alex.page.locator("[data-puzzle] [data-position]").allTextContents()).join("").toLowerCase(),
      fixturePhrase.phrase.replace(/\s/g, "").toLowerCase(), "the revealed tiles match the fixed phrase");
    for (const page of allPages) {
      await page.waitForFunction(() => document.querySelector("[data-action-title]")?.textContent === "Game complete");
    }

    // GameHub promotes the first game's spectators when it returns to the lobby.
    await Promise.all(allPages.map((page) => page.locator("#lobby-view").waitFor({ state: "visible", timeout: 20000 })));
    await alex.page.locator("#player-list li").nth(identities.length - 1).waitFor();
    console.log("Final-letter completion: all four viewers saw the revealed phrase and returned to the visible lobby.");
    await selectWheelGame(alex.page);
    await waitFor(() => alex.page.locator("#start-game").isEnabled(), "the second game to be selectable");
    await alex.page.locator("#start-game").click();
    await Promise.all(allPages.map(async (page) => {
      await page.locator("main.wheel-game").waitFor({ state: "visible" });
      const scores = page.locator("[data-players] .player-score");
      await waitFor(async () => await scores.count() === identities.length, "all four fresh-game scores");
      assert.deepEqual(await scores.allTextContents(), identities.map(() => "$0"),
        "a fresh game starts every player at zero on each screen");
    }));
    active = await activePlayer(identities);
    const freshPuzzle = active.page.locator("[data-puzzle] [data-position]");
    const expectedTileCount = [...fixturePhrase.phrase].filter((letter) => letter !== " ").length;
    await waitFor(async () => await freshPuzzle.count() === expectedTileCount,
      "the new game to render the fresh phrase");
    assert.equal(await active.page.locator("[data-puzzle] .tile.blank").count(), expectedTileCount,
      "a fresh game starts with every letter concealed");
    assert.equal(await active.page.locator("[data-puzzle] [data-position]:not(.blank)").count(), 0,
      "a fresh game carries no revealed letters from the completed game");
    assert.equal(await active.page.locator("[data-letter-state]").textContent(), "After spin",
      "a fresh game resets the letter action state");
    assert.equal(await active.page.locator("[data-spin-result]").isHidden(), true,
      "a fresh game shows no prior wheel result");
    assert.notEqual(await active.page.locator("[data-action-title]").innerText(), "Game complete",
      "a fresh game clears the previous completion state");
    console.log("Fresh game: all four players started at $0 with a concealed phrase and no previous wheel result.");
    await active.page.locator("[data-solve-input]").fill(fixturePhrase.phrase);
    await active.page.locator("[data-solve-form] button").click();
    await Promise.all(allPages.map(async (page) => {
      await page.waitForFunction(() => document.querySelector("[data-action-title]")?.textContent === "Game complete");
      assert.equal(await page.locator(".tile.blank").count(), 0, "the solved phrase is revealed to every player");
    }));
    console.log("Successful solve: all four players saw the completed fresh game.");

    // Scoreboard opens explicitly and preserves ordinary Tab navigation.
    await alex.page.locator("[data-score-open]").click();
    const scoreboard = alex.page.locator("[data-score-modal]");
    await scoreboard.waitFor({ state: "visible" });
    assert.equal(await scoreboard.locator("tbody tr").count(), identities.length);
    assert.equal(await scoreboard.locator('[role="img"][aria-label="No ping supplied"]').count(), identities.length);
    await checkEditableTabs(alex.page, "[data-score-modal] .modal-body");
    await alex.page.locator("[data-score-close]").click();
    assert.equal(await alex.page.evaluate(() => document.activeElement?.matches("[data-score-open]")), true);
    await checkEditableTabs(alex.page, "main.wheel-game");
    await checkModifiedTabs(alex.page, '[data-tab="chat"]');
    // The SDK keeps completed games mounted for 15 seconds; after the hub
    // returns all views to the lobby, the client's document listener is gone.
    await Promise.all(allPages.map((page) => page.locator("#lobby-view").waitFor({ state: "visible", timeout: 20000 })));
    for (const identity of identities) {
      await waitFor(() => identity.page.evaluate(() => window.__wheelKeyHandlers.size === 0), `${identity.name} to unmount`);
      assert.equal(await identity.page.evaluate(() => window.__wheelKeyHandlers.size), 0, `${identity.name}'s client removes its keydown listener on unmount`);
      assert.equal(await identity.page.evaluate(() => document.body.classList.contains("wheel-game-mounted")), false, `${identity.name}'s client removes its mounted host-style scope on unmount`);
      assert.equal((await hostSettingsStyle(identity.page)).utilityOpacity, "1", `${identity.name}'s host control is undimmed after unmount`);
    }

    assert.deepEqual(pageErrors, [], "browser pages report no uncaught JavaScript errors");
    console.log(`room ${roomCode}: active player observed as ${firstSpinner} after room start; room-code reveal, reload reconnect, 2 players, 2 spectators, drag and automatic spins, pause/resume, cash, bankrupt, lose turn, Free Play, shared wheel angle, paid-vowel announcement, timed synchronized reveals, no-vowels art, phrase solve, scoreboard focus, host Settings navigation, chat, and spectator controls passed`);
    console.log(`spin evidence: ${JSON.stringify({ flipperMaxDegrees: flipperMotion.maxDegrees, flipperFrames: flipperMotion.sampleCount, finalSharedTransform: sharedAngle, wedges: observedWedges.map(({ label, selectedIndex, pegCount }) => ({ label, selectedIndex, pegCount })), mockupViewports: ["1280x800", "390x844"] })}`);
    console.log(`screenshots: ${screenshotDir}`);
    for (const file of [
      "desktop-active-turn.png", "mobile-active-turn.png",
      "desktop-spin.png", "mobile-spin.png", "desktop-landing.png", "mobile-landing.png",
      "desktop-vowel-purchase.png", "mobile-vowel-purchase.png", "desktop-reveal-m-step-1.png", "mobile-reveal-m-step-1.png",
      "desktop-no-vowels.png", "mobile-no-vowels.png", "spectator-desktop.png", "spectator-mobile.png",
      "desktop-windows-no-vowels.png"
    ]) {
      console.log(path.join(screenshotDir, file));
    }
  } catch (error) {
    for (const identity of identities) {
      console.log(`FAIL_TRACE ${identity.name} ${JSON.stringify(await identity.page.evaluate(() => window.__revealTrace.slice(-40)).catch(() => []))}`);
      await identity.page.screenshot({ path: path.join(screenshotDir, `${identity.name}-failure.png`) }).catch(() => {});
      fs.writeFileSync(path.join(screenshotDir, `${identity.name}-failure.html`), await identity.page.content().catch(() => ""));
    }
    console.error(`page errors: ${JSON.stringify(pageErrors)}`);
    throw error;
  } finally {
    await Promise.all(identities.map(({ context }) => context.close().catch(() => {})));
    await browser.close();
  }
}

// Local browser fixture for the approved layouts. It mounts the real template,
// stylesheet and client with the state shape supplied by GameHub.
async function compareEmbeddedLayouts() {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.WOF_CHROMIUM_PATH || undefined, headless: true });
  const errors = [];
  const templateMarkup = fs.readFileSync(path.join(__dirname, "../public/template.html"), "utf8");
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#fixture-root{width:100%;height:100%;margin:0;overflow:hidden}</style><style>${fs.readFileSync(path.join(__dirname, "../public/style.css"), "utf8")}</style></head><body><div data-game-plugin-root="wheel-of-fortune" id="fixture-root"></div></body></html>`);
    await page.evaluate(() => { window.GameHubRegisterGameClientModule = (_id, module) => { window.__wheelModule = module; }; });
    await page.addScriptTag({ path: path.join(__dirname, "../public/client.js") });
    const players = ["Alex", "Maya", "Jordan", "Leo", "Ava", "Sam", "Nia", "Kai"].map((name, index) => ({
      id: `p${index + 1}`, name, avatar: ["🦊", "🐼", "🐸", "🦁", "🐰", "🐻", "🐱", "🐨"][index],
      score: [1500, 900, 1600, 750, 1200, 500, 2050, 1100][index], isConnected: true, hasLeft: false
    }));
    const fixtureState = (overrides = {}) => ({
      category: "A Thing", players, currentPlayerId: "p1", phase: "playing", revision: 1, pendingSpin: null,
      choice: null, spin: null, spinSequence: 0, reveal: null, revealSequence: 0,
      guesses: ["a"], revealedLetters: ["a"], maskedPhrase: "a ______", isPaused: false,
      canAct: false, canGuess: false, result: null, noMoreVowels: true, wheel: WHEEL, wheelAngle: 0, ...overrides
    });
    const mountFresh = async state => {
      await page.evaluate(({ template, nextState }) => {
        window.__wheelClient?.destroy();
        const root = document.querySelector("#fixture-root");
        root.innerHTML = template;
        window.__wheelActions = [];
        window.__wheelClient = window.__wheelModule.mount({ root, memberId: "p1", role: "player",
          submitAction: async action => { window.__wheelActions.push(action); return { success: true }; },
          sendChat: async () => ({ success: true }), notify: () => {} });
        window.__wheelClient.receivePlatformEvent({ type: "chat-message", payload: { senderId: "p1", senderName: "Alex", message: "That wheel is moving fast!" } });
        window.__wheelClient.receivePlatformEvent({ type: "chat-message", payload: { senderId: "p2", senderName: "Maya", message: "Come on, land on $750!" } });
        window.__wheelClient.receiveState(nextState);
      }, { template: templateMarkup, nextState: state });
    };
    const spin = { id: "layout-spin", sequence: 1, playerId: "p1", wedge: WHEEL[3], wheelIndex: 3,
      startedAt: 0, pausedAt: null, elapsedMs: 1100, spinDurationMs: 7000, landingDurationMs: 1000,
      startAngle: 0, dragDistanceDegrees: 0, dragDurationMs: 500, travelDegrees: 705, endAngle: 75, stage: "spinning" };
    const renderBuilt = async (width, height, state, name) => {
      await page.setViewportSize({ width, height });
      await mountFresh(state);
      await page.screenshot({ path: path.join(screenshotDir, name) });
      const geometry = await page.evaluate(() => {
        const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; };
        const border = selector => {
          const style = getComputedStyle(document.querySelector(selector));
          return { width: style.borderTopWidth, color: style.borderTopColor };
        };
        const innerFrame = getComputedStyle(document.querySelector(".play-area"), "::after");
        return { board: rect("[data-board]"), wheel: rect(".wheel-preview"), liveWheel: rect("[data-spin-view]"), playArea: rect(".play-area"),
          playcard: rect(".playcard"), statusFrame: rect(".turn-copy"), guess: rect(".guesscard"), chatPanel: rect(".shared-panel"),
          wheelBorder: border(".wheel-preview"), playcardBorder: border(".playcard"), statusBorder: border(".turn-copy"),
          innerFrameBorder: innerFrame.borderTopWidth,
          phraseHidden: document.querySelector("[data-phrase-board]").hidden,
          cueHidden: document.querySelector("[data-no-vowels]").hasAttribute("hidden"), title: document.querySelector("[data-action-title]").textContent,
          chatClasses: [...document.querySelectorAll("[data-chat] .chat-bubble")].map(node => node.className),
          scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight };
      });
      console.log(`${name}: ${JSON.stringify(geometry)}`);
      return geometry;
    };
    const desktopStill = await renderBuilt(1440, 900, fixtureState(), "built-desktop-no-vowels.png");
    assert.equal(desktopStill.cueHidden, false, "desktop no-vowels cue is present");
    const mobileStill = await renderBuilt(390, 844, fixtureState(), "built-mobile-no-vowels.png");
    assert.equal(mobileStill.cueHidden, false, "mobile no-vowels cue is present");
    const desktop = await renderBuilt(1440, 900, fixtureState({ revision: 2, spin, spinSequence: 1 }), "built-desktop-active-spin.png");
    assert.equal(desktop.phraseHidden, false, "desktop active spin retains the puzzle");
    assert.equal(desktop.cueHidden, false, "desktop active spin retains the no-vowels cue");
    assert.ok(desktop.wheel.width < desktop.board.width / 3, "desktop status wheel is compact");
    assert.equal(desktop.innerFrameBorder, "1px", "desktop active spin has an inner frame around the wheel and status");
    assert.ok(Math.abs(desktop.guess.height - 350) <= 3, "desktop consonant card ends near its v3 reference bound");
    assert.deepEqual(desktop.chatClasses, ["chat-bubble local", "chat-bubble other"], "browser fixture aligns local and remote chat bubbles");
    const mobile = await renderBuilt(390, 844, fixtureState({ revision: 3, spin, spinSequence: 1 }), "built-mobile-active-spin.png");
    assert.equal(mobile.phraseHidden, false, "mobile active spin retains the puzzle");
    assert.ok(mobile.wheel.width < 150, "mobile status wheel is compact");
    assert.equal(mobile.wheelBorder.width, "2px", "mobile wheel is inside its own gold frame");
    assert.equal(mobile.playcardBorder.width, "1px", "mobile status has its own framed panel");
    assert.equal(mobile.statusBorder.width, "1px", "mobile status copy has the inner gold frame");
    assert.equal(mobile.playArea.width, mobile.wheel.width + mobile.playcard.width + 8,
      "mobile active spin keeps the wheel and status panels side by side");
    const windows = await renderBuilt(1365, 768, fixtureState({ revision: 4, spin, spinSequence: 1 }), "built-windows-viewport-active-spin.png");
    assert.equal(windows.scrollWidth, 1365, "Windows-sized viewport has no horizontal overflow");
    const inspectPreview = async (width, height, noMoreVowels) => {
      await page.setViewportSize({ width, height });
      await mountFresh(fixtureState({ revision: 1, spinSequence: 0, canAct: true, noMoreVowels }));
      assert.equal(await page.locator("[data-spin]").isEnabled(), true, `${width}x${height} starts from a fresh actionable template`);
      await page.locator("[data-spin]").click();
      await page.locator("[data-spin-view].is-ready").waitFor({ state: "visible" });
      const layout = await page.evaluate(() => {
        const box = element => {
          const r = element.getBoundingClientRect();
          return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };
        const cardNodes = [...document.querySelectorAll(".player-card")];
        const cards = cardNodes.map((card, index) => {
          const style = getComputedStyle(card), rect = card.getBoundingClientRect();
          const samples = [[.18,.18],[.82,.18],[.18,.82],[.82,.82],[.5,.5]];
          const frontmostSamples = samples.filter(([x, y]) => {
            const node = document.elementFromPoint(rect.left + rect.width * x, rect.top + rect.height * y);
            return node && (node === card || card.contains(node));
          }).length;
          return { index, rect: box(card), visible: style.visibility !== "hidden" && style.display !== "none"
            && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0,
            insideViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
            frontmost: frontmostSamples >= 4 };
        });
        const named = [
          { name: "board", rect: box(document.querySelector("[data-board]")) },
          ...cardNodes.map((card, index) => ({ name: `player-${index + 1}`, rect: box(card) })),
          { name: "play-area", rect: box(document.querySelector(".play-area")) },
          { name: "guess-panel", rect: box(document.querySelector(".guesscard")) },
          { name: "shared-panel", rect: box(document.querySelector(".shared-panel")) }
        ];
        const overlaps = [];
        for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
          const a = named[i], b = named[j];
          const width = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.x, b.rect.x);
          const height = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.y, b.rect.y);
          if (width > 1 && height > 1) overlaps.push(`${a.name}/${b.name}`);
        }
        return { cards, overlaps, keypadCount: document.querySelectorAll("[data-keypad]").length,
          keyCount: document.querySelectorAll("[data-keypad] > button").length,
          cueHidden: document.querySelector("[data-no-vowels]").hasAttribute("hidden"),
          scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight };
      });
      const screenshotName = `built-preview-${width < 500 ? "mobile" : "desktop"}-${noMoreVowels ? "no-vowels" : "vowels-available"}.png`;
      await page.screenshot({ path: path.join(screenshotDir, screenshotName) });
      console.log(`preview ${width}x${height} noMoreVowels=${noMoreVowels}: ${JSON.stringify(layout)}`);
      assert.equal(layout.keypadCount, 1, `${width}x${height} has exactly one keyboard container`);
      assert.equal(layout.keyCount, 26, `${width}x${height} has one set of 26 keyboard keys`);
      assert.equal(layout.cards.length, 8, `${width}x${height} renders all eight player cards`);
      assert.ok(layout.cards.every(card => card.visible && card.insideViewport && card.frontmost),
        `${width}x${height} keeps all eight player cards visible and unobscured`);
      assert.deepEqual(layout.overlaps, [], `${width}x${height} preview has no board/player/panel overlap`);
      assert.equal(layout.cueHidden, !noMoreVowels, `${width}x${height} preview matches its no-vowels state`);
    };

    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const isMobile = width < 500;
      await inspectPreview(width, height, false);
      await inspectPreview(width, height, true);
      // The true no-vowels preview is still mounted here; capture it before input.
      await page.screenshot({ path: path.join(screenshotDir,
        `built-${isMobile ? "mobile" : "desktop"}-hand-preview.png`) });
      const rect = await page.locator("[data-spin-wheel]").boundingBox();
      assert.ok(rect && rect.width > 50, `${width}x${height} wheel has a usable pointer target`);
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2, radius = rect.width * .3;
      if (isMobile) {
        const cdp = await page.context().newCDPSession(page);
        const sendTouch = (type, tx, ty) => cdp.send("Input.dispatchTouchEvent", {
          type, touchPoints: type === "touchEnd" ? [] : [{ x: tx, y: ty, id: 1 }]
        });
        await sendTouch("touchStart", x + radius, y);
        for (let step = 1; step <= 8; step++) {
          const angle = Math.PI / 2 * step / 8;
          await sendTouch("touchMove", x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
        }
        await sendTouch("touchEnd", 0, 0);
        await cdp.detach();
      } else {
        await page.mouse.move(x + radius, y);
        await page.mouse.down();
        await page.mouse.move(x, y + radius, { steps: 8 });
        await page.mouse.up();
      }
      await waitFor(async () => page.evaluate(() => window.__wheelActions.length === 1), "desktop/mobile hand spin submission");
      const submitted = await page.evaluate(() => window.__wheelActions[0]);
      assert.ok(submitted.payload.dragDistanceDegrees >= 8, `${width}x${height} submits a clockwise drag`);
      assert.ok(submitted.payload.dragDurationMs >= 100 && submitted.payload.dragDurationMs <= 3000,
        `${width}x${height} release duration stays within server bounds`);
      assert.equal(await page.evaluate(() => window.__wheelActions.length), 1, `${width}x${height} hand release submits one spin`);
      console.log(`drag ${width}x${height}: ${JSON.stringify(submitted)}`);
    }
    await page.evaluate(() => window.__wheelClient?.destroy());
    for (const [filename, width, height, label] of [
      ["mockup-desktop-embedded-game-v3.html", 1440, 900, "mockup-desktop-embedded-game-v3.png"],
      ["mockup-mobile-embedded-game-v3.html", 390, 844, "mockup-mobile-embedded-game-v3.png"],
      ["../../wheel-gameplay/artifacts/mockup-desktop-no-vowels-v72.html", 1440, 900, "mockup-desktop-no-vowels-v72.png"],
      ["../../wheel-gameplay/artifacts/mockup-mobile-no-vowels-v72.html", 390, 844, "mockup-mobile-no-vowels-v72.png"]
    ]) {
      await page.setViewportSize({ width, height });
      const reference = path.resolve(__dirname, "../docs/plans/gameplay-testing-fixes/artifacts", filename);
      await page.goto(`file://${reference}`);
      await page.screenshot({ path: path.join(screenshotDir, label) });
    }
    assert.deepEqual(errors, [], "local browser fixture has no client errors");
    console.log(`screenshots: ${screenshotDir}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
