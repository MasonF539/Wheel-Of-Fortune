---
slug: gameplay-testing-fixes
date: 2026-12-18
implemented-by: heavy (gpt-6.1-terra), standard (gpt-6-luna)
verified-by: []
---

# Completion Report — Fix issues found while playing

## Spec coverage

| Spec item | Origin | Implemented at (file:line) | Validated by |
|-----------|--------|----------------------------|--------------|
| Game length and completion: 1–10 setting, distinct phrases, five-second intermediate hold, score carry, next player, final winner and finish | this run | `src/definition.ts:8`, `src/engine.ts:168`, `src/engine.ts:257`, `src/engine.ts:277`, `src/session.ts:94`, `src/session.ts:130` | `src/engine.test.ts:232`, `src/session.test.ts:288`, `src/session.test.ts:338`; reports/T1.md |
| Timed and hand-controlled wheel, server authority, accessibility and synchronization | this run | `public/client.js:472`, `public/client.js:555`, `public/client.js:594`, `public/client.js:819`, `src/engine.ts:469` | `src/client.test.ts:315`, `src/client.test.ts:355`, `src/client.test.ts:531`, browser fixture `tests/browser-client.cjs:812`; reports/T3.md |
| No-vowels cue matches desktop/mobile references | this run | `public/template.html:17`, `public/client.js:285`, `public/style.css:743` | Five-phase desktop/mobile Chromium comparisons in reports/T7.md; matching cue opacity and hue at 0–4000 ms |
| Chat alignment, wrapping and scrolling | this run | `public/client.js:765`, `public/style.css:376` | `src/client.test.ts:392`, browser fixture `tests/browser-client.cjs:812`; reports/T2.md |
| Responsive embedded layout, active spin and title space, no room code | this run | `public/template.html:2`, `public/style.css:14`, `public/style.css:756`, `public/client.js:472` | Local Chromium v3 comparisons, 1440×900, 390×844, 1365×768, pointer checks; reports/T2.md and reports/T3.md |
| Required tests, browser and host investigation | this run | `src/engine.test.ts:232`, `src/session.test.ts:288`, `src/client.test.ts:315`, `tests/browser-client.cjs:812` | Integrated commands below; GameHub source/contract investigation in reports/T1.md; limitations below |

## Deviations from plan

The live GameHub lifecycle was exercised during remediation; native Windows embedding was not exercised. Linux Chromium covered a 1365×768 viewport. The original reported failure and any Windows-specific cause remain unconfirmed.

## Routers

None — this change moved no ownership and no router named a file it touched.

## Validation evidence

The feature worktree initially had no TypeScript dependencies: `npm run check` exited 127 (`tsc: not found`). After `npm ci`:

```text
npm run check: exit 0 (tsc --noEmit && tsc --noEmit -p tsconfig.test.json)
npm test: exit 0
1..69
# tests 69
# pass 69
# fail 0
npm run build: exit 0
WOF_LAYOUT_FIXTURE=1 node tests/browser-client.cjs: exit 0
screenshots: /tmp/wc-integrated-shots
```

The browser run used scratch Playwright and cached Linux Chromium, tested 1440×900 and 390×844 active and preview states, 1365×768 layout, desktop mouse and mobile touch, and compared the built screens with the plan's v3 and v72 mockups. Exact command, geometry and original outputs are in reports/T2.md and reports/T3.md. The fake host in the fixture is not a live GameHub session.

## Known gaps / residual risks

Native Windows browser layout remains unverified; Linux Chromium covered a Windows-sized viewport. The 74 px desktop wheel is a compact pointer target, with desktop drag exercised in Chromium.

## Remediation rounds

Verification 1 checked `6f5ef1e9efc7c721411f8d11bc35220cab21e981` and found five gaps in wheel tracking, chat history, the mobile idle wheel, active-spin layout, and the live fixture; see REMEDIATION-1.md. T4–T8 addressed those gaps; T9 updates the host animation assertion for T7's authored ray layers.

Independent T8 checks: `npm run check` exit 0; `npm test` 72 passed, 0 failed; local Chromium layout fixture exit 0; live disposable GameHub fixture exit 0 with final-letter completion, four clients returning to lobby, fresh zero scores, and successful solve. Logs: `/tmp/wc-t8-independent-tests.log`, `/tmp/wc-t8-independent-layout.log`, `/tmp/wc-t8-independent-live.log`. Native Windows was not tested.

Independent T7 checks: `npm run check` exit 0; `npm test` 72 passed, 0 failed; local layout and five-phase desktop/mobile v72 comparisons exit 0. Screenshots: `/tmp/wc-t7-independent-rays`; mobile layer bounds matched and desktop artwork retained the same proportions on its larger board. The bright layer's computed hue sampled 0°, 16°, 32°, 16°, 0° over four seconds; the whole cue pulses over three seconds. See reports/T7.md.


Independent T9 live check: separately managed disposable GameHub and integrated fixture exited 0; all three ray layers had visible stroked paths, bright hue varied, final-letter completion returned four viewers to the lobby, the fresh game had four zero scores, and a solve completed. Log: `/tmp/wc-t9-independent-RLigmI/separate-live.log`. Previous combined-process attempts lost the host connection; no product failure was reproduced.

Integrated feature worktree: `npm run check` exit 0, `npm test` 72 passed and 0 failed, and `npm run build` exit 0; logs `/tmp/wc-final-tests.log` and `/tmp/wc-final-build.log`.

## Remediation 2

Verifier 2 checked `687731a2130f4e4746008ff6fea51bafd7798f92`; live host and both v72 comparisons passed, but release speed could be erased by wedge alignment. T10 derives shared client easing from bounded authoritative drag strength and extends speed-scaled travel while retaining server-selected landing and the shared clock (`src/engine.ts:516`, `public/client.js:44`). Independent `npm run check`, `npm test` (74 passed), `npm run build`, and the Chromium motion check passed; the 300 ms and 1,500 ms examples differed by 324° at 1,750 ms and landed on wedge 4 while paused. Controlled client tests also cover 600 and 1,000 ms, synchronization, pause and reconnect. Logs `/tmp/wc-t10-heavy-independent-test.log` and screenshots `/tmp/wc-t10-heavy-independent-browser`.
