"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const { PHRASES } = require("../dist/engine.js");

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
  const context = await browser.newContext({ viewport });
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
  });
  const page = await context.newPage();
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
  return page.locator("[data-players] .player-card.is-active .player-name").innerText();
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
  await page.setViewportSize({ width, height });
  await page.addStyleTag({ content: screenshotCss });
  await page.screenshot({ path: path.join(screenshotDir, name) });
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

async function main() {
  if (!baseUrl) throw new Error("Set GAMEHUB_URL to the disposable GameHub base URL.");
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: process.env.WOF_HEADED !== "1" });
  const identities = [];
  const pageErrors = [];
  try {
    const alex = await makePage(browser, "Alex", { width: 1280, height: 800 }, pageErrors);
    const maya = await makePage(browser, "Maya", { width: 390, height: 844 }, pageErrors);
    identities.push(alex, maya);
    const roomCode = await createRoom(alex);
    await joinRoom(maya, roomCode);
    await alex.page.locator("#player-list li").nth(1).waitFor();
    await alex.page.locator("#open-game-picker").click();
    await alex.page.locator('[data-game-id="wheel-of-fortune"]').click();
    await waitFor(async () => (await alex.page.locator("#selected-game-name").innerText()).trim() === "Wheel of Fortune", "Wheel of Fortune to be selected");
    await alex.page.locator("#start-game").waitFor({ state: "visible" });
    await waitFor(() => alex.page.locator("#start-game").isEnabled(), "the game to be selectable");
    await alex.page.locator("#start-game").click();
    await alex.page.locator("main.wheel-game").waitFor({ state: "visible" });
    await alex.page.locator("[data-players] .player-card").nth(1).waitFor();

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

    assert.equal((await currentPlayer(alex.page)).includes("Alex"), true, "room order gives Alex the opening turn");
    assert.equal(await alex.page.locator("[data-spin]").isEnabled(), true, "active player can spin");
    assert.equal(await maya.page.locator("[data-spin]").isDisabled(), true, "opponent controls are disabled");
    await waitFor(() => alex.page.evaluate(() => window.__wheelKeyHandlers.size === 1), "the mounted keyboard listener");

    await sendChat(maya.page, "Nice spin!");
    await sendChat(alex.page, "Let's solve it!");
    await alex.page.getByText("Nice spin!", { exact: true }).waitFor();

    const spectatorDesktop = await makePage(browser, "Jordan", { width: 1280, height: 800 }, pageErrors);
    const spectatorMobile = await makePage(browser, "Sam", { width: 390, height: 844 }, pageErrors);
    identities.push(spectatorDesktop, spectatorMobile);
    await joinRoom(spectatorDesktop, roomCode, true);
    await joinRoom(spectatorMobile, roomCode, true);
    for (const spectator of [spectatorDesktop.page, spectatorMobile.page]) {
      assert.equal(await spectator.locator("[data-spin]").isDisabled(), true, "spectators cannot spin");
      assert.equal(await spectator.locator("[data-solve-input]").isDisabled(), true, "spectators cannot solve");
      await spectator.locator('[data-tab="spectators"]').click();
      await spectator.locator("[data-spectators]").getByText("Jordan", { exact: false }).waitFor();
      await spectator.locator('[data-tab="chat"]').click();
    }
    await sendChat(spectatorMobile.page, "Watching from the balcony!");
    await alex.page.getByText("Watching from the balcony!", { exact: true }).waitFor();

    await saveScreenshot(alex.page, "desktop-active-turn.png", 1280, 800);

    const categoryLabel = await maya.page.locator("[data-category]").innerText();
    const category = categoryLabel.split("·").at(-1).trim();
    const candidates = PHRASES.filter((entry) => entry.category.toUpperCase() === category.toUpperCase());
    assert.ok(candidates.length > 0, `bundled phrase list contains ${category}`);
    const alphabet = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    // Prefer a guaranteed miss for this category; if none exists, try each
    // unused letter until the turn changes or the puzzle is fully revealed.
    const letters = alphabet.sort((a, b) =>
      Number(candidates.some(({ phrase }) => phrase.toUpperCase().includes(a))) -
      Number(candidates.some(({ phrase }) => phrase.toUpperCase().includes(b))));
    let completedByLetters = false;
    let passed = false;
    for (const letter of letters) {
      if (await alex.page.getByRole("button", { name: `${letter}, already guessed`, exact: true }).count()) continue;
      await alex.page.locator("[data-spin]").click();
      await waitFor(() => alex.page.locator("[data-spin-result]").isVisible(), "the authoritative pending-spin state");
      assert.equal(await alex.page.locator("[data-helper]").innerText(), "Choose any unused letter; solve after your guess.");
      await alex.page.getByRole("button", { name: `Guess ${letter}`, exact: true }).click();
      await waitFor(async () => {
        if ((await alex.page.locator("[data-action-title]").innerText()) === "Game complete") return true;
        return (await alex.page.getByRole("button", { name: `${letter}, already guessed`, exact: true }).count()) > 0 &&
          (await alex.page.locator("[data-spin-result]").isHidden());
      }, "the guess and resulting turn state");
      completedByLetters = (await alex.page.locator("[data-action-title]").innerText()) === "Game complete";
      if (completedByLetters) break;
      passed = (await currentPlayer(alex.page)).includes("Maya");
      if (passed) break;
    }
    assert.ok(passed || completedByLetters, "a miss passes the turn or all letters complete the game");
    if (passed) {
      await waitFor(() => maya.page.locator("[data-spin]").isEnabled(), "the next player's turn state");
      assert.equal(await alex.page.locator("[data-spin]").isDisabled(), true, "the previous player loses control");
      assert.equal(await maya.page.locator("[data-helper]").innerText(), "Spin to guess a letter, or solve the phrase now.");
    }
    await saveScreenshot(maya.page, "mobile-active-turn.png", 390, 844);

    // The live SDK does not supply player pings, so the scoreboard must show
    // its accessible no-measurement icon for both actual players.
    await alex.page.locator('[data-tab="chat"]').focus();
    await alex.page.keyboard.press("Tab");
    const scoreboard = alex.page.locator("[data-score-modal]");
    await scoreboard.waitFor({ state: "visible" });
    const dimmedSettings = await waitForSettingsOpacity(alex.page, "0.35");
    assert.equal(dimmedSettings.scoreboardOpen, true, "the scoreboard marks its temporary host-control styling");
    assert.equal(dimmedSettings.utilityOpacity, "0.35", "host Settings dims while the scoreboard is open");
    assert.equal(await scoreboard.locator("tbody tr").count(), 2, "scoreboard contains both players");
    assert.equal(await scoreboard.locator('[role="img"][aria-label="No ping supplied"]').count(), 2, "missing pings have accessible fallback icons");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.getAttribute("data-score-close")), "", "opening the scoreboard moves focus to Close");
    await alex.page.keyboard.press("Shift+Tab");
    assert.equal(await scoreboard.isVisible(), true, "Shift+Tab keeps the keyboard-opened modal open");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.matches("[data-score-close]")), true, "Shift+Tab wraps to the only modal control");
    await checkModifiedTabs(alex.page, "[data-score-close]");
    await checkEditableTabs(alex.page, "[data-score-modal] .modal-body");
    await alex.page.locator("[data-score-close]").focus();
    await alex.page.keyboard.press("Tab");
    assert.equal(await scoreboard.isHidden(), true, "plain Tab closes the scoreboard");
    assert.equal((await hostSettingsStyle(alex.page)).utilityOpacity, "1", "host Settings styling restores when the scoreboard closes");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.dataset.tab), "chat", "Tab close restores the opener's focus");
    await alex.page.keyboard.press("Tab");
    await scoreboard.waitFor({ state: "visible" });
    await saveScreenshot(alex.page, "desktop-opponent-turn.png", 1280, 800);
    await alex.page.keyboard.press("Escape");
    assert.equal(await scoreboard.isHidden(), true, "Escape closes the scoreboard");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.dataset.tab), "chat", "closing restores focus to the opener");

    await alex.page.locator("[data-chat-input]").focus();
    await alex.page.keyboard.press("Tab");
    assert.equal(await scoreboard.isHidden(), true, "Tab in a text input does not open the scoreboard");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.matches('[data-chat-form] button')), true, "text input keeps normal Tab navigation");
    await alex.page.keyboard.press("Shift+Tab");
    assert.equal(await scoreboard.isHidden(), true, "Shift+Tab remains normal navigation");

    await checkEditableTabs(alex.page, "main.wheel-game");
    await checkModifiedTabs(alex.page, '[data-tab="chat"]');
    await alex.page.locator('[data-tab="chat"]').focus();
    await alex.page.keyboard.press("Shift+Tab");
    assert.equal(await scoreboard.isHidden(), true, "Shift+Tab on the board does not open the scoreboard");
    // Use the host's real Bootstrap dialog to check that our listener leaves it alone.
    await alex.page.locator("#app-settings-button").click();
    await alex.page.locator("#app-settings-modal.show").waitFor();
    const settingsDialogStyle = await hostSettingsStyle(alex.page);
    assert.equal(settingsDialogStyle.scoreboardOpen, false, "the host Settings dialog does not activate scoreboard styling");
    assert.equal(settingsDialogStyle.utilityOpacity, "1", "the host Settings control remains undimmed in its own dialog");
    await alex.page.locator("#app-settings-game-tab").focus();
    await alex.page.keyboard.press("Tab");
    assert.equal(await scoreboard.isHidden(), true, "Tab in GameHub Settings does not open the scoreboard");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.id), "app-settings-game-panel", "host active tab retains normal navigation into its panel");
    await alex.page.locator('#app-settings-modal [data-bs-dismiss="modal"]').click();
    await alex.page.locator("#app-settings-modal").waitFor({ state: "hidden" });

    await spectatorDesktop.page.locator('[data-tab="spectators"]').click();
    await saveScreenshot(spectatorDesktop.page, "spectator-desktop.png", 1280, 800);
    await alex.page.setViewportSize({ width: 390, height: 844 });
    await alex.page.locator('[data-score-open]').click();
    const dimmedMobileSettings = await waitForSettingsOpacity(alex.page, "0.35");
    assert.notEqual(dimmedMobileSettings.labelDisplay, "none", "mobile host Settings label remains visible over the scoreboard");
    assert.equal(dimmedMobileSettings.labelText, "Settings", "mobile host Settings label stays readable over the scoreboard");
    assert.equal(dimmedMobileSettings.labelVisible, true, "mobile host Settings label remains in visible layout over the scoreboard");
    assert.equal(dimmedMobileSettings.utilityOpacity, "0.35", "mobile host Settings dims while the scoreboard is open");
    await saveScreenshot(alex.page, "mobile-opponent-turn.png", 390, 844);
    await alex.page.keyboard.press("Tab");
    assert.equal(await scoreboard.isHidden(), true, "plain Tab closes a pointer-opened scoreboard");
    assert.equal((await hostSettingsStyle(alex.page)).utilityOpacity, "1", "mobile host Settings styling restores after dismissal");
    await alex.page.locator("[data-score-open]").click();
    await scoreboard.waitFor({ state: "visible" });
    await alex.page.keyboard.press("Shift+Tab");
    assert.equal(await scoreboard.isVisible(), true, "Shift+Tab keeps a pointer-opened scoreboard open");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.matches("[data-score-close]")), true, "pointer-opened modal contains reverse focus");
    await alex.page.locator("[data-score-close]").click();
    assert.equal(await alex.page.evaluate(() => document.activeElement?.matches("[data-score-open]")), true, "pointer dismissal restores Scoreboard focus");
    await spectatorMobile.page.locator('[data-tab="spectators"]').click();
    await saveScreenshot(spectatorMobile.page, "spectator-mobile.png", 390, 844);

    let solved = completedByLetters;
    if (!completedByLetters) {
      for (const candidate of candidates) {
        const activeName = await currentPlayer(alex.page);
        const active = activeName.includes("Maya") ? maya.page : alex.page;
        await waitFor(() => active.locator("[data-solve-input]").isEnabled(), "the active player's solve control");
        await active.locator("[data-solve-input]").fill(candidate.phrase);
        await active.locator("[data-solve-form] button").click();
        await waitFor(async () =>
          (await alex.page.locator("[data-action-title]").innerText()) === "Game complete" ||
          (await currentPlayer(alex.page)) !== activeName,
        "the phrase attempt to resolve");
        if ((await alex.page.locator("[data-action-title]").innerText()) === "Game complete") {
          solved = true;
          break;
        }
      }
    }
    assert.equal(solved, true, "the puzzle completes through guesses or a bundled candidate solve");
    assert.equal(await alex.page.locator(".tile.blank").count(), 0, "the completed phrase is revealed");
    await waitFor(async () => (await maya.page.locator("[data-action-title]").innerText()) === "Game complete", "Maya to receive the authoritative completed state");
    assert.equal(await maya.page.locator(".tile.blank").count(), 0, "all players see the solved phrase");

    // The SDK keeps completed games mounted for 15 seconds; after the hub
    // returns all views to the lobby, the client's document listener is gone.
    await waitFor(() => alex.page.locator("#lobby-view").evaluate((el) => !el.classList.contains("d-none")), "the game to finish and return to the lobby", 20000);
    for (const identity of identities) {
      await waitFor(() => identity.page.evaluate(() => window.__wheelKeyHandlers.size === 0), `${identity.name} to unmount`);
      assert.equal(await identity.page.evaluate(() => window.__wheelKeyHandlers.size), 0, `${identity.name}'s client removes its keydown listener on unmount`);
      assert.equal(await identity.page.evaluate(() => document.body.classList.contains("wheel-game-mounted")), false, `${identity.name}'s client removes its mounted host-style scope on unmount`);
      assert.equal((await hostSettingsStyle(identity.page)).utilityOpacity, "1", `${identity.name}'s host control is undimmed after unmount`);
    }

    assert.deepEqual(pageErrors, [], "browser pages report no uncaught JavaScript errors");
    console.log(`room ${roomCode}: 2 players, 2 spectators; ${completedByLetters ? "all letters revealed" : "spin/letter miss and pass, successful solve"}, scoreboard Tab close regardless of opener, focus restoration, Shift+Tab, focus containment, native/editable controls, modified Tab, host Settings navigation, ping fallback, chat, and spectator controls passed`);
    console.log(`screenshots: ${screenshotDir}`);
    for (const file of ["desktop-active-turn.png", "desktop-opponent-turn.png", "mobile-active-turn.png", "mobile-opponent-turn.png", "spectator-desktop.png", "spectator-mobile.png"]) {
      console.log(path.join(screenshotDir, file));
    }
  } finally {
    await Promise.all(identities.map(({ context }) => context.close().catch(() => {})));
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
