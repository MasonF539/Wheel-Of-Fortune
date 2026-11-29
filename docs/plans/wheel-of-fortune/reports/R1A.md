# R1A — UI gap remediation

## Outcome

The code changes and Node 24 package gates pass. The live-room browser gate remains unverified: two setup failures prevented Chromium from launching, so I stopped further attempts as the brief requires. No current-run mockup screenshots were captured.

## Changes

- Cherry-picked `6e24e4c` as `79c8dba`: plain Tab now closes a scoreboard opened by either path, and the active-turn helper correctly describes solving before a spin and choosing a letter after it. The template's initial helper and implementation notes match.
- `public/client.js`: adds mount and scoreboard state classes to the body and removes them at dismissal and unmount.
- `public/style.css`: while the game is mounted, reveals the host Settings label at mobile widths; while this game's scoreboard is open, dims the host utility controls. The mobile button expands to fit the label.
- `src/client.test.ts`: covers both body classes and verifies cleanup.
- `tests/browser-client.cjs`: waits for the authoritative pending-spin indicator before checking helper text; adds live checks for desktop/mobile Settings visibility, scoreboard dimming/restoration, host Settings dialog isolation, and unmount cleanup.
- `docs/implementation.md`: documents the mounted host styling and cleanup behavior.

## Validation

All package commands used Node `v24.22.3`.

`npx --yes --package=node@24 --call 'node --version && npm install'`:

```text
exit 0
v24.22.3
(node:128837) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and is prone to errors that have security implications.

added 5 packages, and audited 6 packages in 483ms

found 0 vulnerabilities
```

`npx --yes --package=node@24 --call 'npm run check'`:

```text
exit 0
> @masonf539/wheel-of-fortune@0.1.0 check
> tsc --noEmit && tsc --noEmit -p tsconfig.test.json
```

`npx --yes --package=node@24 --call 'npm test'`:

```text
exit 0
✔ helper explains solving before a spin and after a guessed letter
✔ plain Tab closes a pointer-opened scoreboard while Shift+Tab keeps it open
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

`npx --yes --package=node@24 --call 'npm pack --dry-run'`:

```text
exit 0
npm notice name:     @masonf539/wheel-of-fortune
npm notice version:  0.1.0
npm notice filename: masonf539-wheel-of-fortune-0.1.0.tgz
npm notice total files: 16
masonf539-wheel-of-fortune-0.1.0.tgz
```

The plugin was packed into `/tmp/wof-r1a` and installed into the disposable `/tmp/wof-r1a/gamehub` host. The host build used Node 24:

```text
GameHub plugin install exit 0
up to date, audited 146 packages in 419ms
3 vulnerabilities (1 moderate, 2 high)

GameHub build exit 0
> gamehub@1.0.0 build
> npm run clean && npm run build:workspaces && tsc
```

Live browser attempts against the disposable host:

```text
Attempt 1 exit 1
Error: Cannot find module '/tmp/wof-r1a/gamehub/tests/browser-client.cjs'
```

```text
Attempt 2 exit 1
browserType.launch: Executable doesn't exist at
/home/mason/.cache/wheel-of-fortune-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome
```

The first command used a host-relative test path; the corrected command reached Playwright, but the configured browser executable was absent. The brief says to stop after the same gate fails twice, so there was no third attempt. The second attempt log is `/tmp/wof-r1a/browser-current.log`; both command outputs are pasted above.

Four requested screenshot paths are listed here, but the files currently at these paths are from a prior run before these changes and are not current-run evidence:

- `/tmp/wof-r1a/screenshots/desktop-active-turn.png` — prior `mockup-desktop-active-turn-v22.html` comparison; stale.
- `/tmp/wof-r1a/screenshots/desktop-opponent-turn.png` — prior `mockup-desktop-opponent-turn-v22.html` comparison; stale.
- `/tmp/wof-r1a/screenshots/mobile-active-turn.png` — prior `mockup-mobile-active-turn-v22.html` comparison; stale.
- `/tmp/wof-r1a/screenshots/mobile-opponent-turn.png` — prior `mockup-mobile-opponent-turn-v22.html` comparison; stale.

## Choices

- `public/client.js` helper: kept the concise copy “Spin to guess a letter, or solve the phrase now” before a spin and “Choose any unused letter; solve after your guess” while a spin awaits a letter.
- `public/client.js` CSS lifecycle: used dedicated body classes for mounted-game and scoreboard-open styling state.
- `public/style.css` host controls: used `opacity: 0.35` while the scoreboard is open and auto width with `0.75rem` inline padding on mobile to fit “Settings”.
- `tests/browser-client.cjs` race: waited for the visible spin-result element as the authoritative pending-spin signal before checking the helper text.
