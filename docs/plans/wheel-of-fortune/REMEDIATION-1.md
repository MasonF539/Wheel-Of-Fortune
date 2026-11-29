# Remediation 1

Verified commit: `57f472dffc83c81c7ffa2c17950a73353b099f99`.

## Gaps

- Game-only Tab shortcut — Plain Tab does not close a scoreboard opened with the Scoreboard control. The handler closes it only when it was opened by Tab; the live browser test explicitly confirms that a pointer-opened scoreboard stays open — public/client.js, tests/browser-client.cjs.
- Clear phase controls — On a fresh turn the helper says “Spin to unlock letter and solve controls,” although solving is already available and spinning disables it until a letter is guessed. This misstates a core rule — public/client.js, public/client.js.
- Spec validation — The required unmodified GameHub npm run verify:packages exits 1 on the mandated vendor archive before inspecting the package: @masonf539/wheel-of-fortune must be an exact version in GameHub dependencies, actual file:vendor/masonf539-wheel-of-fortune-0.1.0.tgz — /tmp/wof-verifier/hub-verify.log.
- Approved mockups — The built mobile screens show an icon-only Settings control where both approved mobile mockups show “Settings”; on both scoreboard screens the host Settings control remains undimmed while the mockups dim it. These are visible differences in the captured screens, although the control belongs to GameHub — screenshots listed in verifier report.

## Tasks

| ID | Objective | Boundary | Validation | Provider |
|----|-----------|----------|------------|----------|
| R1A | Correct Tab, helper and mockup visual differences | public/, src/client.test.ts, tests/browser-client.cjs, docs/implementation.md | Node 24 check, test, pack; live browser room and all four screenshots | gpt |
| R1B | Resolve unmodified GameHub verification on the local archive within approved constraints or document exact impossibility | scratch artifacts and `docs/plans/wheel-of-fortune/reports/R1B.md` | pinned GameHub npm run verify:packages, preserve vendor install; no changes to separate repository or publication | gpt |
