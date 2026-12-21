# Verification 1 remediation

Checked commit: `6f5ef1e9efc7c721411f8d11bc35220cab21e981`.

## Gaps

- GAP: Wheel hand tracking — Drag clockwise beyond half a revolution while holding the pointer: the wheel stops following at 180° even if the hand continues. The preview distance is clamped before rendering at public/client.js:555.
- GAP: Chat history — Send nine messages and scroll up: the first disappears from the game, although GameHub retains and restores the latest 50. The client discards messages beyond eight at public/client.js:764.
- GAP: Mobile idle layout — At 390×844 with no vowels remaining and no spin active, the bordered wheel panel is empty. public/client.js:474 hides the wheel outside preview or spin. Compare built mobile no-vowels with mockup-mobile-no-vowels-v72.
- GAP: v3 spinning layout — During a spin, the desktop board changes from the mockup’s dark background to blue, and the mobile wheel sits at the top of its panel instead of vertically centered. See public/style.css:207 and public/style.css:790. Compared captures: desktop built and mockup-desktop-embedded-game-v3; mobile built and mockup-mobile-embedded-game-v3.
- GAP: Live-host browser validation — The committed fixture cannot complete against the available GameHub: it leaves the game picker open before clicking Start at tests/browser-client.cjs:487, sends a message over the host’s 300-character limit at tests/browser-client.cjs:569, and expects soft-ray animation at tests/browser-client.cjs:322. The last assertion failed after scratch-only setup corrections; the v72 reference animates the bright rays. These are fixture failures, not evidence of a host completion defect.

## Tasks

T4 — Correct hand tracking beyond 180 degrees, keeping server payload bounded. Own `public/client.js`, `src/client.test.ts`; verify `npm run check; npm test` and meaningful multi-turn pointer test.

T5 — Retain GameHub chat history through at least 50 messages, scrolling and alignment intact. Own `public/client.js`, `src/client.test.ts`; verify `npm run check; npm test`.

T6 — Restore the visible idle mobile wheel in the no-vowels view, comparing `docs/plans/wheel-gameplay/artifacts/mockup-mobile-no-vowels-v72.html` at 390×844. Own `public/client.js`, `public/template.html`, `public/style.css` and relevant `src/client.test.ts`; verify `npm run check; npm test` and local browser comparison.

T7 — Match dark desktop board and vertically centered mobile wheel to desktop 1440×900 and mobile 390×844 `docs/plans/gameplay-testing-fixes/artifacts/mockup-*-embedded-game-v3.html`. Own `public/style.css` and relevant client test; verify `npm run check; npm test` and local browser comparisons.

T8 — Repair the host browser fixture's picker, host-length chat and bright-ray assertion; run it on a disposable real GameHub and cover completion through final-letter, solve and new game if possible. Own `tests/browser-client.cjs`, supporting tests/fixtures if required and `reports/T8.md`; verify `npm run check; npm test`, local browser fixture and live GameHub run, and report Windows limits. Use the verifier's scratch host at `/tmp/wc-1000/9f7906776a26/wc-scratch-ga3G9d/host` as evidence/setup, not a persistent dependency.
