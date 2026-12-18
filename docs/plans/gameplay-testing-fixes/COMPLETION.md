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
| No-vowels cue matches desktop/mobile references | this run | `public/template.html:17`, `public/client.js:304`, `public/style.css:727` | Local Chromium captures in reports/T2.md and reports/T3.md, v72 reference comparison |
| Chat alignment, wrapping and scrolling | this run | `public/client.js:765`, `public/style.css:376` | `src/client.test.ts:392`, browser fixture `tests/browser-client.cjs:812`; reports/T2.md |
| Responsive embedded layout, active spin and title space, no room code | this run | `public/template.html:2`, `public/style.css:14`, `public/style.css:756`, `public/client.js:472` | Local Chromium v3 comparisons, 1440×900, 390×844, 1365×768, pointer checks; reports/T2.md and reports/T3.md |
| Required tests, browser and host investigation | this run | `src/engine.test.ts:232`, `src/session.test.ts:288`, `src/client.test.ts:315`, `tests/browser-client.cjs:812` | Integrated commands below; GameHub source/contract investigation in reports/T1.md; limitations below |

## Deviations from plan

Live GameHub end-to-end completion and native Windows embedding were not exercised. The GameHub checkout was unbuilt and configured for other games; the package host contract was exercised through session tests, and 1365×768 was checked using Linux Chromium. The reported live host failure and Windows-specific cause remain unconfirmed.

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

Actual host lifecycle and native Windows layout remain unverified; see reports/T1.md and reports/T3.md. The 74 px desktop wheel is a compact pointer target, with desktop drag exercised in Chromium.

## Remediation rounds
