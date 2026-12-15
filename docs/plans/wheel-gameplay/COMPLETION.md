---
slug: wheel-gameplay
date: 2026-12-14
implemented-by: Critical gpt-6.1-sol, Critical gpt-6.2-sol, Standard gpt-6-luna, sub-lead follow-up
verified-by: []
---

# Completion Report — Improve the wheel and turns

## Spec coverage

| Spec item | Origin | Implemented at | Validated by |
|---|---|---|---|
| Server authority, turn validation, privacy and existing lifecycle | this run | src/engine.ts:245, src/engine.ts:326, src/session.ts:45 | src/session.test.ts:117, src/session.test.ts:139 |
| Twelve typed wedges and delayed special effects | this run | src/engine.ts:7, src/engine.ts:539 | src/engine.test.ts:38, src/engine.test.ts:69; live host report |
| Cash consonants, exhausted consonants and vowel purchase | this run | src/engine.ts:326 | src/engine.test.ts:85, src/engine.test.ts:122, src/engine.test.ts:277; live host report |
| Free Play protected letter, vowel and solve | this run | src/engine.ts:326 | src/engine.test.ts:143, src/engine.test.ts:463; live host report |
| Seven-second spin, landing, identity, pause and reconciliation | this run | src/engine.ts:22, src/session.ts:155, public/client.js:36 | src/session.test.ts:177, src/client.test.ts:450, src/client.test.ts:472 |
| Touch/mouse drag, bounded strength and automatic fallback | this run | public/client.js:535, src/engine.ts:326 | src/client.test.ts:303, src/client.test.ts:518; tests/browser-client.cjs:561 |
| Shared resting orientation, cancellation and reconnect | this run | src/engine.ts:539, src/engine.ts:605 | src/engine.test.ts:315, src/client.test.ts:545, src/client.test.ts:570; live host report |
| Wheel takeover, labels, selected outline and reduced motion | this run | public/client.js:169, public/client.js:199, public/client.js:462 | src/client.test.ts:379, src/client.test.ts:401, src/client.test.ts:498; live captures |
| Pegs and angle-driven flipper | this run | public/client.js:184, public/client.js:211 | src/client.test.ts:379, src/client.test.ts:419; tests/browser-client.cjs:561 |
| Board, synchronized reveal and completion hold | this run | public/client.js:265, public/client.js:462, src/engine.ts:539 | src/client.test.ts:629, src/client.test.ts:660, src/engine.test.ts:473; live captures |
| Player cards, scoreboard, chat and host ping | this run | public/client.js:248, public/client.js:592, public/style.css:90 | src/client.test.ts:315, src/client.test.ts:331, src/client.test.ts:730; live host report |
| Category footer and no-vowels animation | this run | public/client.js:227, public/client.js:265, public/style.css:178 | src/client.test.ts:711; tests/browser-client.cjs:270; live animation samples |
| Keyboard, focus, accessibility, reduced motion and privacy | this run | public/client.js:302, public/client.js:624, public/client.js:702 | src/client.test.ts:354, src/client.test.ts:498, src/session.test.ts:117; live host report |
| Engine, session and client regression coverage | this run | src/engine.test.ts:38, src/session.test.ts:82, src/client.test.ts:262 | `npm test`: 61 passed |
| Completed package on current GameHub and live desktop/mobile checks | this run | tests/browser-client.cjs:123, tests/gamehub-fixture.cjs:1 | reports/T4-reveal-followup.md; host build and package verification below |
| Gameplay, protocol and compatibility documentation | this run | README.md:3, docs/design.md:1, docs/implementation.md:19 | `npm run check`; pack and host checks below |

## Deviations from plan

Mason asked to stop pursuing the remaining no-vowels v72 visual mismatch. The effect remains animated and visible, but no claim is made that the remaining mismatch was resolved. The original worker-19 A screenshot timing discrepancy cannot be conclusively assigned to the confirmed clock race.

## Routers

None — this change moved no ownership and no router named a file it touched.

## Validation evidence

- `npm run check`: exit 0.
- `npm test`: exit 0; `# tests 61`, `# pass 61`, `# fail 0`.
- `npm pack --dry-run`: exit 0; 16 files, tarball SHA-1 `b6202b652f439928e2affaab939f6c58c6c54130`.
- GameHub main `5162f938dcfe0a8ca20024a7803c877df1d1d96b`, host 1.2.0, SDK 1.1.0: `npm run build` exit 0; `npm run verify:packages` exit 0, “Verified the GameHub SDK artifact and 3 configured game package(s).” Final archive included a documentation-only update after live play.
- Live room: `room 634HWG ... drag and automatic spins, pause/resume, cash, bankrupt, lose turn, Free Play, shared wheel angle, paid-vowel announcement, timed synchronized reveals, no-vowels art, phrase solve, scoreboard focus, host Settings navigation, chat, and spectator controls passed` (exit 0). Test-only deterministic outcomes cover those paths and do not establish random distribution.
- Mobile touch spin: exit 0; `frames: 421`, peg indices 0 through 35 observed with flipper deflection. See reports/T4-reveal-followup.md for logs and limits.

## Known gaps / residual risks

Independent full verification has not run: this sub-lead session is not permitted to dispatch a verifier. The live all-peg check samples rendered transforms during a spin; it does not measure physical force or sound. Scratch captures and logs can be deleted by the environment. The no-vowels visual mismatch remains as Mason directed.

## Remediation rounds

None yet.
