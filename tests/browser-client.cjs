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

async function sendChat(page, message) {
  await page.locator("[data-chat-input]").fill(message);
  await page.locator("[data-chat-form] button[type=submit]").click();
}

async function saveScreenshot(page, name, width, height) {
  await page.setViewportSize({ width, height });
  await page.addStyleTag({ content: screenshotCss });
  await page.screenshot({ path: path.join(screenshotDir, name) });
}

async function main() {
  if (!baseUrl) throw new Error("Set GAMEHUB_URL to the disposable GameHub base URL.");
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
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

    // Q and Z cannot both occur in any bundled phrase, so at most two legal
    // spin-and-guess actions pass the opening turn to Maya.
    for (const letter of ["Q", "Z"]) {
      if ((await currentPlayer(alex.page)).includes("Maya")) break;
      await alex.page.locator("[data-spin]").click();
      await alex.page.getByRole("button", { name: `Guess ${letter}`, exact: true }).click();
      await waitFor(async () => (await currentPlayer(alex.page)).includes("Maya") || (await alex.page.locator("[data-action-title]").innerText()) === "Game complete", "the opening turn to pass");
    }
    assert.equal((await currentPlayer(alex.page)).includes("Maya"), true, "a missed guess passes the turn");
    assert.equal(await maya.page.locator("[data-spin]").isEnabled(), true, "the next player receives control");
    assert.equal(await alex.page.locator("[data-spin]").isDisabled(), true, "the previous player loses control");
    await saveScreenshot(maya.page, "mobile-active-turn.png", 390, 844);

    // The live SDK does not supply player pings, so the scoreboard must show
    // its accessible no-measurement icon for both actual players.
    await alex.page.locator('[data-tab="chat"]').focus();
    await alex.page.keyboard.press("Tab");
    const scoreboard = alex.page.locator("[data-score-modal]");
    await scoreboard.waitFor({ state: "visible" });
    assert.equal(await scoreboard.locator("tbody tr").count(), 2, "scoreboard contains both players");
    assert.equal(await scoreboard.locator('[role="img"][aria-label="No ping supplied"]').count(), 2, "missing pings have accessible fallback icons");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.getAttribute("data-score-close")), "", "opening the scoreboard moves focus to Close");
    await alex.page.keyboard.press("Tab");
    assert.equal(await alex.page.evaluate(() => document.activeElement?.getAttribute("data-score-close")), "", "Tab remains inside the modal");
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

    await spectatorDesktop.page.locator('[data-tab="spectators"]').click();
    await saveScreenshot(spectatorDesktop.page, "spectator-desktop.png", 1280, 800);
    await alex.page.setViewportSize({ width: 390, height: 844 });
    await alex.page.locator('[data-score-open]').click();
    await saveScreenshot(alex.page, "mobile-opponent-turn.png", 390, 844);
    await alex.page.locator("[data-score-close]").click();
    await spectatorMobile.page.locator('[data-tab="spectators"]').click();
    await saveScreenshot(spectatorMobile.page, "spectator-mobile.png", 390, 844);

    const categoryLabel = await maya.page.locator("[data-category]").innerText();
    const category = categoryLabel.split("·").at(-1).trim();
    const candidates = PHRASES.filter((entry) => entry.category.toUpperCase() === category.toUpperCase());
    assert.ok(candidates.length > 0, `bundled phrase list contains ${category}`);
    let solved = false;
    for (const candidate of candidates) {
      const activeName = await currentPlayer(alex.page);
      const active = activeName.includes("Maya") ? maya.page : alex.page;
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
    assert.equal(solved, true, "a candidate from the bundled phrase list solves the live room");
    assert.equal(await alex.page.locator(".tile.blank").count(), 0, "the completed phrase is revealed");
    await waitFor(async () => (await maya.page.locator("[data-action-title]").innerText()) === "Game complete", "Maya to receive the authoritative completed state");
    assert.equal(await maya.page.locator(".tile.blank").count(), 0, "all players see the solved phrase");

    // The SDK keeps completed games mounted for 15 seconds; after the hub
    // returns all views to the lobby, the client's document listener is gone.
    await waitFor(() => alex.page.locator("#lobby-view").evaluate((el) => !el.classList.contains("d-none")), "the game to finish and return to the lobby", 20000);
    for (const identity of identities) {
      await waitFor(() => identity.page.evaluate(() => window.__wheelKeyHandlers.size === 0), `${identity.name} to unmount`);
      assert.equal(await identity.page.evaluate(() => window.__wheelKeyHandlers.size), 0, `${identity.name}'s client removes its keydown listener on unmount`);
    }

    assert.deepEqual(pageErrors, [], "browser pages report no uncaught JavaScript errors");
    console.log(`room ${roomCode}: 2 players, 2 spectators; spin/letter miss and pass, successful solve, scoreboard, ping fallback, chat, and spectator controls passed`);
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
