# R1A — UI gap remediation

## Changes

- `public/client.js`: Plain Tab closes the scoreboard whether opened by the Scoreboard control or by Tab. Shift+Tab, text/editable targets, modified keys, already-handled keys, other dialogs, and outside focus keep their prior navigation behavior. The active-turn helper now says solving is available before spinning and describes the pending-spin step accurately.
- `public/template.html`: The initial helper copy matches the corrected active-turn guidance.
- `src/client.test.ts`: Added coverage for helper copy and pointer-opened scoreboard Tab close; retained coverage for Shift+Tab, editable controls, modified keys, foreign dialogs, and focus restoration.
- `tests/browser-client.cjs`: Updated the pointer-open scoreboard expectation and added helper assertions. The final pending-spin assertion is currently timing-sensitive: it reads immediately after clicking Spin, before the authoritative state update has arrived.
- `docs/implementation.md`: Updated the keyboard behavior description.

## Settings comparison and remaining difference

The mobile Settings label and scoreboard dimming still differ from v22. In the disposable GameHub copy used for the live test, `public/index.html` puts `#app-settings-button` and its `.app-settings-label` in the host utility controls, outside `[data-game-plugin-root="wheel-of-fortune"]`. GameHub's `public/style.css` hides `.app-settings-label` below 575.98px and positions `.app-utility-controls` at z-index 1040. The SDK `GameClientContext` exposes the plugin `root`; its manifest exposes `stylePaths`, and GameHub emits those paths as document stylesheet links. This evidence does not establish that the host control is impossible to style from a plugin stylesheet, so I am not claiming an SDK limitation. The host Settings overrides were not completed before the repeated browser gate failure required stopping.

## Validation

All package gates used Node `v24.22.3`.

`npm install`:

```text
exit 0
(node:124267) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and is prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)

added 5 packages, and audited 6 packages in 490ms

found 0 vulnerabilities
```

`npm run check`:

```text
exit 0

> @masonf539/wheel-of-fortune@0.1.0 check
> tsc --noEmit && tsc --noEmit -p tsconfig.test.json
```

`npm test`:

```text
exit 0
...
✔ helper explains solving before a spin and after a guessed letter (0.791835ms)
✔ plain Tab closes a pointer-opened scoreboard while Shift+Tab keeps it open (0.952449ms)
...
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 66.283554
```

`npm pack --dry-run`:

```text
exit 0
(node:126584) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and is prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
...
npm notice name:     @masonf539/wheel-of-fortune
npm notice version:  0.1.0
npm notice filename: masonf539-wheel-of-fortune-0.1.0.tgz
npm notice total files: 16
masonf539-wheel-of-fortune-0.1.0.tgz
```

Disposable live GameHub test, installed from the fresh plugin archive into `/tmp/wof-r1a/gamehub` (no separate GameHub repository files changed):

```text
First attempt exit 1: The room rendered the old helper because npm retained the prior local archive installation. The archive contained the updated template; reinstalling the package in the disposable copy refreshed it.

Corrected run exit 0
room VLKVUH: 2 players, 2 spectators; spin/letter miss and pass, successful solve, scoreboard Tab close regardless of opener, focus restoration, Shift+Tab, focus containment, native/editable controls, modified Tab, host Settings navigation, ping fallback, chat, and spectator controls passed
screenshots: /tmp/wof-r1a/screenshots
/tmp/wof-r1a/screenshots/desktop-active-turn.png
/tmp/wof-r1a/screenshots/desktop-opponent-turn.png
/tmp/wof-r1a/screenshots/mobile-active-turn.png
/tmp/wof-r1a/screenshots/mobile-opponent-turn.png
/tmp/wof-r1a/screenshots/spectator-desktop.png
/tmp/wof-r1a/screenshots/spectator-mobile.png

Final rerun exit 1: after adding an immediate pending-spin helper assertion, it observed “Spin to guess a letter, or solve the phrase now.” before the server's pending-spin state had arrived; expected “Choose any unused letter; solve after your guess.” This was the second failed browser gate attempt, so I stopped without another iteration.
```

## Screenshot comparison

Mockups were rendered with headless Chromium at the named dimensions. Built screenshots come from the live room; mockup fixtures use four players and preset scores, while the room used two actual players with live scores and phrase state.

- `/tmp/wof-r1a/screenshots/desktop-active-turn.png` — `mockup-desktop-active-turn-v22.html`, 1280×800. Board layout and desktop Settings label are present; player count, names, scores, phrase, and helper state reflect live data. The helper is corrected.
- `/tmp/wof-r1a/screenshots/desktop-opponent-turn.png` — `mockup-desktop-opponent-turn-v22.html`, 1280×800. Scoreboard overlay is present; live player count and data differ from the four-player fixture. Host Settings remains undimmed in the built capture.
- `/tmp/wof-r1a/screenshots/mobile-active-turn.png` — `mockup-mobile-active-turn-v22.html`, 390×844. Layout and helper are captured; host Settings is icon-only because GameHub hides its label at this width.
- `/tmp/wof-r1a/screenshots/mobile-opponent-turn.png` — `mockup-mobile-opponent-turn-v22.html`, 390×844. Scoreboard overlay is present; the host Settings control remains bright and icon-only, unlike the dimmed “Settings” control in the mockup.

The four rendered reference images are in `/tmp/wof-r1a/mockups/` with matching names and `-v22.png` suffixes.

## Choices

- `public/client.js` helper copy: chose “Spin to guess a letter, or solve the phrase now.” before a spin and “Choose any unused letter; solve after your guess.” while a spin awaits a letter, since the brief required accurate guidance but did not prescribe exact wording.
