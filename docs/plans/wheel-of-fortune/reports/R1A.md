# R1A — UI gap remediation

## Outcome

Blocked on a remaining live mobile Settings-label gap. The two specified commits were cherry-picked in order (`d6fd9b7`, then `c0c2c3c`); Node 24 install, check, tests and package dry-run passed, and the refreshed GameHub package built with all three installed public assets matching this checkout. The live browser suite reached the room using the supplied Playwright and Chromium paths, but failed twice: first on an incorrect desktop display-mode expectation in the new test, then on the real mobile label remaining `display: none`; I stopped after the second browser-gate failure as instructed. The scoreboard and Settings assertions after that point, screenshot capture, and v22 comparison remain unverified.

## Changes

- `public/client.js`: plain Tab now closes a scoreboard regardless of whether it opened by Tab or pointer. The helper describes solving before a spin and choosing a letter while a spin awaits a guess. Mounted-game and scoreboard-open body classes scope the host styling and are removed on dismissal or unmount.
- `public/template.html`: the initial helper matches the fresh-turn controls.
- `public/style.css`: adds scoped host Settings label and scoreboard dimming rules, and widens the mobile Settings button to fit its label. The live host still hid that label at 390 px, so this part is not verified as working and needs correction.
- `src/client.test.ts`: covers the phase helper, both scoreboard-opening paths, host-style class lifecycle and cleanup.
- `tests/browser-client.cjs`: checks Tab dismissal from both opening paths, helper phase copy, host Settings dialog behavior, scoreboard dimming and restoration, cleanup, and the actual Settings text/layout. The desktop check now allows GameHub's visible `block` label; the live mobile check currently fails because its computed display is `none`.
- `docs/implementation.md`: documents the helper, keyboard behavior and temporary host styling.
- `docs/plans/wheel-of-fortune/reports/R1A.md`: records this attempt's validation, remaining gap and screenshot status.

## Environment and package integration

Node was `v24.22.3`. The disposable host was `/tmp/wheel-of-fortune-t2/gamehub`; its server ran at `http://localhost:31879` under Node 24 and was stopped after the browser attempts. The current package archive was installed into that host. `public/client.js`, `public/style.css` and `public/template.html` all compared byte-for-byte equal between this checkout and the installed package.

The supplied Playwright path resolves to Playwright `1.65.1`, which expects Chromium and Chromium Headless Shell revision `1255`; both executables are present under `/home/mason/.cache/wheel-of-fortune-playwright`. The live suite used `NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules`, `PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/wheel-of-fortune-playwright`, and the absolute test path required by the brief. It did not fail during browser setup.

## Browser results and screenshots

Attempt 1 reached the room but stopped at the desktop Settings assertion: GameHub renders its visible desktop label with computed `display: block`, not `inline`. I corrected that test to check rendered text and visible layout instead. Attempt 2 reached the mobile Settings assertion and found the label has computed `display: none` despite the mounted game; this is the unresolved UI gap. Per the two-failure stop rule, I did not run a third browser attempt.

Both attempts failed before the test's first `saveScreenshot` call. No current-run built screenshots exist, the v22 mockups were not rendered, and no visual comparison was completed. The expected mappings are:

| v22 mockup | Size | Built screenshot path | Status |
| --- | --- | --- | --- |
| `artifacts/mockup-desktop-active-turn-v22.html` | 1280×800 | `/tmp/wof-r1a-current/screenshots/desktop-active-turn.png` | Not captured; browser assertion failed before capture |
| `artifacts/mockup-desktop-opponent-turn-v22.html` | 1280×800 | `/tmp/wof-r1a-current/screenshots/desktop-opponent-turn.png` | Not captured; browser assertion failed before capture |
| `artifacts/mockup-mobile-active-turn-v22.html` | 390×844 | `/tmp/wof-r1a-current/screenshots/mobile-active-turn.png` | Not captured; browser assertion failed before capture |
| `artifacts/mockup-mobile-opponent-turn-v22.html` | 390×844 | `/tmp/wof-r1a-current/screenshots/mobile-opponent-turn.png` | Not captured; browser assertion failed before capture |

The browser clients were closed by the test's `finally` handler. I stopped the host process and confirmed port 31879 had no listener afterward.

## Validation commands and output

Each suite wrote to a scratch log, then printed its exit status and the last 80 lines.

### Node version

Command:

```sh
npm exec --yes --package=node@24 -- node --version > /tmp/wof-r1a-current/logs/node-version.log 2>&1; echo "node version exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/node-version.log
```

Output:

```text
node version exit 0
v24.22.3
```

### Package install

Command:

```sh
npm exec --yes --package=node@24 -- npm install > /tmp/wof-r1a-current/logs/install.log 2>&1; echo "install exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/install.log
```

Output:

```text
install exit 0
(node:131404) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and is prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)

added 5 packages, and audited 6 packages in 470ms

found 0 vulnerabilities
```

### Type check

Command:

```sh
npm exec --yes --package=node@24 -- npm run check > /tmp/wof-r1a-current/logs/check.log 2>&1; echo "check exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/check.log
```

Output:

```text
check exit 0

> @masonf539/wheel-of-fortune@0.1.0 check
> tsc --noEmit && tsc --noEmit -p tsconfig.test.json
```

### Unit tests

Command:

```sh
npm exec --yes --package=node@24 -- npm test > /tmp/wof-r1a-current/logs/test.log 2>&1; echo "test exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/test.log
```

Output:

```text
test exit 0

> @masonf539/wheel-of-fortune@0.1.0 test
> npm run build:test && node --test dist-test/*.test.js


> @masonf539/wheel-of-fortune@0.1.0 build:test
> npm run clean:test && tsc -p tsconfig.test.json


> @masonf539/wheel-of-fortune@0.1.0 clean:test
> node -e "require('node:fs').rmSync('dist-test',{recursive:true,force:true})"

✔ controls submit spin, letter and solve actions and disable unavailable choices (16.578085ms)
✔ GameHub chat and spectator events render and chat sends through the shared service (1.84569ms)
✔ scoreboard displays a real supplied ping and the no-ping fallback, then restores focus (1.057189ms)
✔ reveal count uses tile positions including masked letters (0.895823ms)
✔ helper explains solving before a spin and after a guessed letter (0.657901ms)
✔ masked phrase keeps punctuation visible and groups whole words for wrapping (0.764002ms)
✔ Tab opens then closes the scoreboard, restoring focus and the selected panel (1.156126ms)
✔ plain Tab closes a pointer-opened scoreboard while Shift+Tab keeps it open (1.076375ms)
✔ Shift+Tab navigates within a keyboard-opened modal without closing it (0.771145ms)
✔ text controls, editable descendants, other dialogs and modified Tab retain navigation (1.428152ms)
✔ Tab shortcut leaves outside focus and board Shift+Tab alone and cleans up an open modal (0.747691ms)
✔ spin, correct letter scoring, and missed letter turn changes (2.139236ms)
✔ solve adds points, reveals answer only upon completion and ties are retained (0.746524ms)
✔ invalid, duplicate, out of turn, and spectator actions do not mutate (0.183699ms)
✔ reconnect preserves identity and score; disconnected active turn is discarded (0.641069ms)
✔ removed players remain scored but cannot win; all removed completes without winner (0.26292ms)
✔ revealing every letter ends the game with tied high scores (0.379581ms)
✔ package identity and manifest satisfy the pinned SDK (0.893538ms)
✔ session uses server randomness and publishes no hidden phrase in state or events (1.304193ms)
✔ a pending spin requires a letter and rejects solve without changing state (0.188628ms)
✔ current room membership and player role are revalidated on every action (0.2474ms)
✔ spectator, out-of-turn, paused, malformed, and duplicate actions do not mutate game state (0.418395ms)
✔ active disconnect discards a spin, passes the turn, and reconnect preserves player identity (0.188008ms)
✔ all disconnected players retain the game and a returning player starts a fresh turn (0.339325ms)
✔ permanent removal retains score, skips the player, and completes without winners when all leave (0.482457ms)
✔ disconnects and removals during the result display do not rewrite the completed result (0.973841ms)
✔ the completed result stays public until the actual 15-second timer expires (0.493488ms)
✔ pause freezes and resume continues the remaining result countdown (0.265375ms)
✔ disposal clears the completion timer and rejects later actions (0.17898ms)
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 74.532144
```

### Package dry-run

Command:

```sh
npm exec --yes --package=node@24 -- npm pack --dry-run > /tmp/wof-r1a-current/logs/pack-dry-run.log 2>&1; echo "pack dry-run exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/pack-dry-run.log
```

Output:

```text
pack dry-run exit 0
(node:131626) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and is prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
npm notice
npm notice 📦  @masonf539/wheel-of-fortune@0.1.0
npm notice === Tarball Contents ===
npm notice 902B   LICENSE
npm notice 1.7kB  README.md
npm notice 788B   dist/definition.d.ts
npm notice 1.1kB  dist/definition.js
npm notice 1.5kB  dist/engine.d.ts
npm notice 9.2kB  dist/engine.js
npm notice 1.7kB  dist/index.d.ts
npm notice 1.8kB  dist/index.js
npm notice 831B   dist/session.d.ts
npm notice 4.9kB  dist/session.js
npm notice 4.9kB  docs/design.md
npm notice 6.2kB  docs/implementation.md
npm notice 1.3kB  package.json
npm notice 11.6kB public/client.js
npm notice 16.7kB public/style.css
npm notice 3.2kB  public/template.html
npm notice === Tarball Details ===
npm notice name:          @masonf539/wheel-of-fortune
npm notice version:       0.1.0
npm notice filename:      masonf539-wheel-of-fortune-0.1.0.tgz
npm notice package size:  19.3 kB
npm notice unpacked size: 68.4 kB
npm notice shasum:        d4fd0c312d7538c08b984503aab40c6ee541b6bd
npm notice integrity:     sha512-6kl5LBVc/fhEZ[...]Ws1/nUmE5EWOw==
npm notice total files:   16
npm notice
masonf539-wheel-of-fortune-0.1.0.tgz
```

### Pack current archive into disposable GameHub

Command (run from this package checkout):

```sh
npm exec --yes --package=node@24 -- npm pack --pack-destination /tmp/wheel-of-fortune-t2/gamehub/vendor > /tmp/wof-r1a-current/logs/pack-host-archive.log 2>&1; echo "pack archive exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/pack-host-archive.log
```

Output:

```text
pack archive exit 0
(node:131761) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and is prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)
npm notice
npm notice 📦  @masonf539/wheel-of-fortune@0.1.0
npm notice === Tarball Contents ===
npm notice 902B   LICENSE
npm notice 1.7kB  README.md
npm notice 788B   dist/definition.d.ts
npm notice 1.1kB  dist/definition.js
npm notice 1.5kB  dist/engine.d.ts
npm notice 9.2kB  dist/engine.js
npm notice 1.7kB  dist/index.d.ts
npm notice 1.8kB  dist/index.js
npm notice 831B   dist/session.d.ts
npm notice 4.9kB  dist/session.js
npm notice 4.9kB  docs/design.md
npm notice 6.2kB  docs/implementation.md
npm notice 1.3kB  package.json
npm notice 11.6kB public/client.js
npm notice 16.7kB public/style.css
npm notice 3.2kB  public/template.html
npm notice === Tarball Details ===
npm notice name:          @masonf539/wheel-of-fortune
npm notice version:       0.1.0
npm notice filename:     masonf539-wheel-of-fortune-0.1.0.tgz
npm notice package size:  19.3 kB
npm notice unpacked size: 68.4 kB
npm notice shasum:        d4fd0c312d7538c08b984503aab40c6ee541b6bd
npm notice integrity:     sha512-6kl5LBVc/fhEZ[...]Ws1/nUmE5EWOw==
npm notice total files:   16
npm notice
masonf539-wheel-of-fortune-0.1.0.tgz
```

### Refresh disposable GameHub install

Command (run from `/tmp/wheel-of-fortune-t2/gamehub`):

```sh
npm exec --yes --package=node@24 --package=npm@11 -- npm install --force --package-lock=false > /tmp/wof-r1a-current/logs/host-install.log 2>&1; echo "host install exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/host-install.log
```

Output:

```text
host install exit 0
npm warn using --force Recommended protections disabled.
npm warn Unknown env config "metrics-registry". This will stop working in the next major version of npm. See `npm help config` for supported config options.
npm warn Unknown env config "globalignorefile". This will stop working in the next major version of npm. See `npm help config` for supported config options.
npm warn ERESOLVE overriding peer dependency
npm warn While resolving: gamehub@1.0.0
npm warn Found: peer @masonf539/game-sdk@"^1.0.0" from @masonf539/egyptian-war@1.0.1-beta.5
npm warn node_modules/@masonf539/egyptian-war
npm warn   @masonf539/egyptian-war@"1.0.1-beta.5" from the root project
npm warn
npm warn Could not resolve dependency:
npm warn peer @masonf539/game-sdk@"^1.0.0" from @masonf539/egyptian-war@1.0.1-beta.5
npm warn node_modules/@masonf539/egyptian-war
npm warn   @masonf539/egyptian-war@"1.0.1-beta.5" from the root project
npm warn
added 2 packages, removed 3 packages, changed 139 packages, and audited 144 packages in 7s

42 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities
```

### Installed public assets

Command:

```sh
for asset in client.js style.css template.html; do cmp -s "public/$asset" "/tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/$asset"; result=$?; if [ "$result" -eq 0 ]; then echo "$asset: identical"; else echo "$asset: DIFFERENT"; fi; done; sha256sum public/client.js /tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/client.js public/style.css /tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/style.css public/template.html /tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/template.html
```

Output:

```text
client.js: identical
style.css: identical
template.html: identical
b452789bd34bae1b491ca22a67f52df5fcc6d9abf4a00c3031f9f51470adc234  public/client.js
b452789bd34bae1b491ca22a67f52df5fcc6d9abf4a00c3031f9f51470adc234  /tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/client.js
2b3e99086498878fbfa81c241d35e95eb4bb79d8a352605e007532df7e5a63c7  public/style.css
2b3e99086498878fbfa81c241d35e95eb4bb79d8a352605e007532df7e5a63c7  /tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/style.css
baad6377c42878379db3587437f3eee14454f6b1e73620def1e2dacacdfe0277  public/template.html
baad6377c42878379db3587437f3eee14454f6b1e73620def1e2dacacdfe0277  /tmp/wheel-of-fortune-t2/gamehub/node_modules/@masonf539/wheel-of-fortune/public/template.html
```

### GameHub build under Node 24

Command (run from `/tmp/wheel-of-fortune-t2/gamehub`):

```sh
npm exec --yes --package=node@24 -- npm run build > /tmp/wof-r1a-current/logs/host-build.log 2>&1; echo "host build exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/host-build.log
```

Output:

```text
host build exit 0

> gamehub@1.0.0 build
> npm run clean && npm run build:workspaces && tsc


> gamehub@1.0.0 clean
> node -e "require('node:fs').rmSync('dist',{recursive:true,force:true})"


> gamehub@1.0.0 build:workspaces
> npm run build --workspaces --if-present


> @masonf539/game-sdk@1.0.1 build
> npm run clean && tsc


> @masonf539/game-sdk@1.0.1 clean
> node -e "require('node:fs').rmSync('dist',{recursive:true,force:true})"
```

### Playwright and browser preflight

Command:

```sh
NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules node -e 'const fs=require("node:fs"),path=require("node:path"); const p=require.resolve("playwright"); const root=path.dirname(p); const version=require(path.join(root,"package.json")).version; const core=path.dirname(require.resolve("playwright-core")); const browsers=JSON.parse(fs.readFileSync(path.join(core,"browsers.json"),"utf8")).browsers.filter(x=>x.name.includes("chromium")); console.log(JSON.stringify({playwright:version,browsers},null,2))'
```

Output:

```json
{
  "playwright": "1.65.1",
  "browsers": [
    {
      "name": "chromium",
      "revision": "1255",
      "installByDefault": true,
      "browserVersion": "159.0.8154.6",
      "title": "Chrome for Testing"
    },
    {
      "name": "chromium-headless-shell",
      "revision": "1255",
      "installByDefault": true,
      "browserVersion": "159.0.8154.6",
      "title": "Chrome Headless Shell"
    }
  ]
}
```

### GameHub startup and cleanup

Startup command (run from `/tmp/wheel-of-fortune-t2/gamehub`):

```sh
PORT=31879 npm exec --yes --package=node@24 -- node dist/server.js
```

Startup output:

```text
GameHub is running on http://localhost:31879
```

I interrupted that foreground process after the browser attempts. Cleanup check:

```sh
ss -ltn | rg ':31879\b' || echo 'no listener on 31879'
```

```text
no listener on 31879
```

### Live browser attempt 1

Command:

```sh
GAMEHUB_URL=http://127.0.0.1:31879 NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/wheel-of-fortune-playwright WOF_SCREENSHOT_DIR=/tmp/wof-r1a-current/screenshots npm exec --yes --package=node@24 -- node /home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w13/tests/browser-client.cjs > /tmp/wof-r1a-current/logs/browser-client.log 2>&1; echo "browser client exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/browser-client.log
```

Output:

```text
browser client exit 1
AssertionError [ERR_ASSERTION]: desktop host Settings label stays visible while the game is mounted

'block' !== 'inline'

    at main (/home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w13/tests/browser-client.cjs:160:12)
```

Failure excerpt command:

```sh
grep -n -A30 'not ok\|FAIL\|Error' /tmp/wof-r1a-current/logs/browser-client.log
```

```text
1:AssertionError [ERR_ASSERTION]: desktop host Settings label stays visible while the game is mounted
2-
3-'block' !== 'inline'
4-
5-    at main (/home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w13/tests/browser-client.cjs:160:12)
```

I corrected the desktop assertion to accept any visible display mode and added explicit checks for the rendered label text and layout box.

### Live browser attempt 2

Command:

```sh
GAMEHUB_URL=http://127.0.0.1:31879 NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/wheel-of-fortune-playwright WOF_SCREENSHOT_DIR=/tmp/wof-r1a-current/screenshots npm exec --yes --package=node@24 -- node /home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w13/tests/browser-client.cjs > /tmp/wof-r1a-current/logs/browser-client-retry.log 2>&1; echo "browser client retry exit $?"; tail -n 80 /tmp/wof-r1a-current/logs/browser-client-retry.log
```

Output:

```text
browser client retry exit 1
AssertionError [ERR_ASSERTION]: mobile host Settings label remains visible

'none' !== 'inline'

    at main (/home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w13/tests/browser-client.cjs:166:12)
```

Failure excerpt command:

```sh
grep -n -A30 'not ok\|FAIL\|Error' /tmp/wof-r1a-current/logs/browser-client-retry.log
```

```text
1:AssertionError [ERR_ASSERTION]: mobile host Settings label remains visible
2-
3-'none' !== 'inline'
4-
5-    at main (/home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w13/tests/browser-client.cjs:166:12)
```

## Choices

- `public/client.js` helper: use “Spin to guess a letter, or solve the phrase now.” before spinning and “Choose any unused letter; solve after your guess.” while awaiting a letter.
- `public/client.js`: use body classes to scope mounted-game host styling and track scoreboard-open state, then remove both on cleanup.
- `public/style.css`: dim host utility controls to `opacity: 0.35`; let the mobile Settings button use automatic width with `0.75rem` inline padding.
- `tests/browser-client.cjs`: treat the visible spin-result element as the authoritative pending-spin signal before checking phase helper copy.
- `tests/browser-client.cjs`: assert the host's actual rendered Settings text and layout box; allow GameHub's desktop label to compute as `block`.
