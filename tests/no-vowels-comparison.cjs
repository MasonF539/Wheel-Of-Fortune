"use strict";

// Local rendered comparison for the no-vowels ray layers. This deliberately
// leaves tests/browser-client.cjs untouched and samples the actual cascade.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");
const { WHEEL } = require("../dist/engine.js");

const root = path.resolve(__dirname, "..");
const shots = process.env.WOF_RAY_SCREENSHOT_DIR || path.join(os.tmpdir(), "wheel-ray-comparisons");
const phases = [0, 1000, 2000, 3000, 4000];
const template = fs.readFileSync(path.join(root, "public/template.html"), "utf8");
const css = fs.readFileSync(path.join(root, "public/style.css"), "utf8");

async function mountBuilt(page, width, height, activeSpin = false) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#fixture-root{width:100%;height:100%;margin:0;overflow:hidden}</style><style>${css}</style></head><body><div data-game-plugin-root="wheel-of-fortune" id="fixture-root"></div></body></html>`);
  await page.evaluate(() => { window.GameHubRegisterGameClientModule = (_id, module) => { window.__wheelModule = module; }; });
  await page.addScriptTag({ path: path.join(root, "public/client.js") });
  await page.evaluate(({ markup, wheel, activeSpin }) => {
    const players = ["Alex", "Maya", "Jordan", "Leo", "Ava", "Sam", "Nia", "Kai"].map((name, index) => ({
      id: `p${index + 1}`, name, avatar: "", score: 0, isConnected: true, hasLeft: false
    }));
    const fixtureRoot = document.querySelector("#fixture-root");
    fixtureRoot.innerHTML = markup;
    window.__wheelClient = window.__wheelModule.mount({ root: fixtureRoot, memberId: "p1", role: "player",
      submitAction: async () => ({ success: true }), sendChat: async () => ({ success: true }), notify: () => {} });
    const spin = activeSpin ? { id: "ray-layout", sequence: 1, playerId: "p1", wedge: wheel[3], wheelIndex: 3,
      startedAt: 0, pausedAt: null, elapsedMs: 1100, spinDurationMs: 7000, landingDurationMs: 1000,
      startAngle: 0, dragDistanceDegrees: 0, dragDurationMs: 500, travelDegrees: 705, endAngle: 75, stage: "spinning" } : null;
    window.__wheelClient.receiveState({ category: "A Thing", players, currentPlayerId: "p1", phase: "playing", revision: activeSpin ? 2 : 1,
      pendingSpin: null, choice: null, spin, spinSequence: activeSpin ? 1 : 0, reveal: null, revealSequence: 0,
      guesses: ["A", "E", "I", "O", "U"], revealedLetters: ["A"], maskedPhrase: "A ______", isPaused: false,
      canAct: true, canGuess: false, result: null, noMoreVowels: true, wheel, wheelAngle: 0 });
    window.__rayPhaseStart = performance.now();
  }, { markup: template, wheel: WHEEL, activeSpin });
}

async function inspect(page, variant) {
  return page.evaluate((variant) => {
    const cue = document.querySelector(variant === "built" ? "[data-no-vowels]" : ".no-vowels-cue");
    const board = document.querySelector(variant === "built" ? "[data-board]" : ".board");
    const rect = (node) => {
      const r = node.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
    };
    const directRayGroups = [...cue.querySelectorAll("g")].filter(group =>
      [...group.children].some(child => child.localName === "path"));
    const intersect = (a, b) => {
      const left = Math.max(a.x, b.x), top = Math.max(a.y, b.y);
      const right = Math.min(a.x + a.width, b.x + b.width), bottom = Math.min(a.y + a.height, b.y + b.height);
      return { x: +left.toFixed(1), y: +top.toFixed(1), width: +Math.max(0, right - left).toFixed(1), height: +Math.max(0, bottom - top).toFixed(1) };
    };
    const groups = directRayGroups.map(group => {
      const style = getComputedStyle(group), box = group.getBoundingClientRect(), local = group.getBBox();
      const paths = [...group.children].filter(child => child.localName === "path");
      const strokes = [...new Set(paths.map(path => path.getAttribute("stroke") || style.stroke))];
      const screenBounds = { x: +box.x.toFixed(1), y: +box.y.toFixed(1), width: +box.width.toFixed(1), height: +box.height.toFixed(1) };
      return { class: group.getAttribute("class"), mask: group.getAttribute("mask"), count: paths.length,
        sourceHeight: +local.height.toFixed(1), clippedBounds: intersect(rect(cue), screenBounds),
        strokeKinds: strokes.length, animation: style.animationName, duration: style.animationDuration,
        filter: style.filter, opacity: style.opacity };
    });
    const wheelSlot = document.querySelector(".wheel-preview");
    const paintedWheel = document.querySelector("[data-spin-wheel]");
    const wheelCenterDelta = wheelSlot && paintedWheel && paintedWheel.getBoundingClientRect().width > 0
      ? +((paintedWheel.getBoundingClientRect().top + paintedWheel.getBoundingClientRect().height / 2)
        - (wheelSlot.getBoundingClientRect().top + wheelSlot.getBoundingClientRect().height / 2)).toFixed(1) : null;
    const cueStyle = getComputedStyle(cue);
    return { viewport: `${innerWidth}x${innerHeight}`, board: rect(board), boardBackground: getComputedStyle(board).backgroundColor, cue: rect(cue), groups,
      cueAnimation: cueStyle.animationName, cueDuration: cueStyle.animationDuration, cueOpacity: cueStyle.opacity,
      wheelSlot: wheelSlot ? rect(wheelSlot) : null, paintedWheel: paintedWheel ? rect(paintedWheel) : null, wheelCenterDelta };
  }, variant);
}

async function sample(page, variant, viewport, phase) {
  await page.evaluate((phase) => {
    const cue = document.querySelector("[data-no-vowels], .no-vowels-cue");
    for (const animation of cue.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = phase;
    }
  }, phase);
  const metrics = await inspect(page, variant);
  const clip = await page.evaluate(() => {
    const r = document.querySelector(document.querySelector("[data-no-vowels]") ? "[data-no-vowels]" : ".no-vowels-cue").getBoundingClientRect();
    const x = Math.max(0, Math.floor(r.x - 18)), y = Math.max(0, Math.floor(r.y - 18));
    return { x, y, width: Math.min(innerWidth - x, Math.ceil(r.width + 36)), height: Math.min(innerHeight - y, Math.ceil(r.height + 36)) };
  });
  const filename = `${variant}-${viewport}-t${String(phase).padStart(4, "0")}.png`;
  await page.screenshot({ path: path.join(shots, filename), clip });
  return { phaseMs: phase, metrics };
}

function printSamples(variant, viewport, samples) {
  const first = samples[0].metrics;
  const summary = { viewport: first.viewport, board: first.board, boardBackground: first.boardBackground, cue: first.cue,
    cueAnimation: first.cueAnimation, cueDuration: first.cueDuration,
    groups: first.groups.map(({ class: className, mask, count, strokeKinds, animation, duration }) => ({ class: className, mask, count, strokeKinds, animation, duration })),
    phases: samples.map(({ phaseMs, metrics }) => ({ phaseMs, cueOpacity: metrics.cueOpacity,
      groups: metrics.groups.map(({ clippedBounds, filter, opacity }) => ({ clippedBounds, filter, opacity })) })) };
  console.log(`${variant}-${viewport}: ${JSON.stringify(summary)}`);
}

async function main() {
  fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [width, height, viewport, reference] of [
      [1440, 900, "desktop", "mockup-desktop-no-vowels-v72.html"],
      [390, 844, "mobile", "mockup-mobile-no-vowels-v72.html"]
    ]) {
      const built = await browser.newPage({ viewport: { width, height } });
      await mountBuilt(built, width, height);
      await built.screenshot({ path: path.join(shots, `built-${viewport}-full.png`) });
      const builtSamples = [];
      for (const phase of phases) builtSamples.push(await sample(built, "built", viewport, phase));
      printSamples("built", viewport, builtSamples);
      const mockup = await browser.newPage({ viewport: { width, height } });
      const referencePath = path.join(root, "docs/plans/wheel-gameplay/artifacts", reference);
      await mockup.goto(`file://${referencePath}`, { waitUntil: "domcontentloaded" });
      await mockup.evaluate(() => { window.__rayPhaseStart = performance.now(); });
      await mockup.screenshot({ path: path.join(shots, `reference-${viewport}-full.png`) });
      const referenceSamples = [];
      for (const phase of phases) referenceSamples.push(await sample(mockup, "reference", viewport, phase));
      printSamples("reference", viewport, referenceSamples);
      await mountBuilt(built, width, height, true);
      const active = await inspect(built, "built");
      await built.screenshot({ path: path.join(shots, `built-${viewport}-active-spin.png`) });
      console.log(`built-${viewport}-active-spin: ${JSON.stringify({ board: active.board, boardBackground: active.boardBackground,
        wheelSlot: active.wheelSlot, paintedWheel: active.paintedWheel, wheelCenterDelta: active.wheelCenterDelta })}`);
      await built.close();
      await mockup.close();
    }
    console.log(`screenshots: ${shots}`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
