# R2A retry — mounted Settings visual match

## Changes

- `public/style.css`: styled the mounted GameHub Settings button in both supported utility placements to match the v22 box dimensions, typography, border, colors, radius and shadow. Desktop measures 94.28125×36px; mobile measures 90.28125×34px. The mounted scoreboard state dims the utility to 0.35 opacity; host click behavior is unchanged.
- `tests/browser-client.cjs`: reads the real host button’s rendered box and computed styles, checks the desktop and mobile mockup values in both host placements, waits for dimensions/shadow/opacity to settle across animation frames, and verifies active and opponent state screenshots. The live room run also exercised the host Settings dialog and unmount cleanup.

## Mockup comparison and screenshots

Chromium measurement of each v22 mockup’s toolbar button: desktop active and opponent, 94.28125×36px; mobile active and opponent, 90.28125×34px. The live button assertions passed for body-placed and gameplay-placed utility controls at both viewport sizes. They also checked Arial 10pt/700 typography, padding, border, colors, radius and shadow. During the opponent captures, the host utility computed to 0.35 opacity. The surrounding live room content differs from the illustrative mockups, as expected.

- `mockup-desktop-active-turn-v22.html` (1280×800): `/tmp/wof-r2a-w17/screenshots/desktop-active-turn.png` — Settings box matches measured reference dimensions and style.
- `mockup-desktop-opponent-turn-v22.html` (1280×800): `/tmp/wof-r2a-w17/screenshots/desktop-opponent-turn.png` — same Settings box, dimmed with the scoreboard.
- `mockup-mobile-active-turn-v22.html` (390×844): `/tmp/wof-r2a-w17/screenshots/mobile-active-turn.png` — Settings box matches measured reference dimensions and style.
- `mockup-mobile-opponent-turn-v22.html` (390×844): `/tmp/wof-r2a-w17/screenshots/mobile-opponent-turn.png` — same Settings box, dimmed with the scoreboard.

The first live-browser invocation could not connect because the prior GameHub server had exited. The socket endpoint then returned no connection. I relaunched the disposable checkout at port 31896 and reran the browser gate successfully; no visual assertion failed in the retry.

```text
GAMEHUB_URL=http://127.0.0.1:31896 NODE_PATH=/home/mason/wheelchair/viewer/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/ms-playwright WOF_SCREENSHOT_DIR=/tmp/wof-r2a-w17/screenshots npm exec --yes --package=node@24 -- node tests/browser-client.cjs
first invocation: page.waitForFunction: Timeout 30000ms exceeded.
at makePage (tests/browser-client.cjs:51:14)
```

## Validation

Node version:

```text
npm exec --yes --package=node@24 -- node --version
v24.22.3
```

Install:

```text
npm exec --yes --package=node@24 -- npm install
exit 0
added 5 packages, and audited 6 packages in 469ms
found 0 vulnerabilities
```

Check:

```text
npm exec --yes --package=node@24 -- npm run check > /tmp/wof-r2a-w17/logs/check.log 2>&1; echo "exit $?"; tail -n 80 /tmp/wof-r2a-w17/logs/check.log
exit 0
> @masonf539/wheel-of-fortune@0.1.0 check
> tsc --noEmit && tsc --noEmit -p tsconfig.test.json
```

Tests:

```text
npm exec --yes --package=node@24 -- npm test > /tmp/wof-r2a-w17/logs/test.log 2>&1; echo "exit $?"; tail -n 80 /tmp/wof-r2a-w17/logs/test.log
exit 0
ℹ tests 29
ℹ pass 29
ℹ fail 0
```

Package dry run:

```text
npm exec --yes --package=node@24 -- npm pack --dry-run > /tmp/wof-r2a-w17/logs/pack.log 2>&1; echo "exit $?"; tail -n 80 /tmp/wof-r2a-w17/logs/pack.log
exit 0
npm notice name: @masonf539/wheel-of-fortune
npm notice version: 0.1.0
npm notice filename: masonf539-wheel-of-fortune-0.1.0.tgz
npm notice total files: 16
```

Pinned disposable GameHub `17be8e606ed710af7e87299ad2a3348054d820b0` archive install and build:

```text
cd /home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w17 && npm exec --yes --package=node@24 -- npm pack --pack-destination /tmp/wof-r2a-w16/gamehub/vendor > /tmp/wof-r2a-w17/logs/pack-archive.log 2>&1; echo "pack archive exit $?"; tail -n 30 /tmp/wof-r2a-w17/logs/pack-archive.log
pack archive exit 0
masonf539-wheel-of-fortune-0.1.0.tgz

cd /tmp/wof-r2a-w16/gamehub && npm exec --yes --package=node@24 --package=npm@11 -- npm install --force --package-lock=false > /tmp/wof-r2a-w17/logs/gamehub-install.log 2>&1; echo "install exit $?"; tail -n 80 /tmp/wof-r2a-w17/logs/gamehub-install.log
install exit 0
changed 37 packages, and audited 144 packages in 4s
found 0 vulnerabilities

cd /tmp/wof-r2a-w16/gamehub && npm exec --yes --package=node@24 -- npm run build > /tmp/wof-r2a-w17/logs/gamehub-build.log 2>&1; echo "exit $?"; tail -n 80 /tmp/wof-r2a-w17/logs/gamehub-build.log
exit 0
> gamehub@1.0.0 build
> npm run clean && npm run build:workspaces && tsc
```

Installed archive assets:

```text
cmp public/style.css /tmp/wof-r2a-w16/gamehub/node_modules/@masonf539/wheel-of-fortune/public/style.css
style asset compare exit 0
cmp public/client.js /tmp/wof-r2a-w16/gamehub/node_modules/@masonf539/wheel-of-fortune/public/client.js
client asset compare exit 0
```

Live GameHub browser gate (actual room `LV5E9F`, 2 players and 2 spectators):

```text
GAMEHUB_URL=http://127.0.0.1:31896 NODE_PATH=/home/mason/wheelchair/viewer/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/ms-playwright WOF_SCREENSHOT_DIR=/tmp/wof-r2a-w17/screenshots npm exec --yes --package=node@24 -- node tests/browser-client.cjs > /tmp/wof-r2a-w17/logs/browser-final.log 2>&1; echo "browser exit $?"; tail -n 80 /tmp/wof-r2a-w17/logs/browser-final.log
exit 0
room LV5E9F: 2 players, 2 spectators; spin/letter miss and pass, successful solve, scoreboard Tab close regardless of opener, focus restoration, Shift+Tab, focus containment, native/editable controls, modified Tab, host Settings navigation, ping fallback, chat, and spectator controls passed
screenshots: /tmp/wof-r2a-w17/screenshots
```

The four screenshots were confirmed as 1280×800 or 390×844 PNGs as named above. GameHub source was not edited. `verify:packages` was not run; no registry-only package verification pass is claimed.

## Choices

- `public/style.css`: set explicit fractional widths from Chromium’s measured v22 toolbar boxes so the real two-span host button lands on the exact reference width despite its flex gap.
- `public/style.css`: used `10pt` Arial to match the mockup button’s computed type size and weight.
- `tests/browser-client.cjs`: require three stable animation frames before reading styles so transition samples cannot masquerade as final values.
- `tests/browser-client.cjs`: check both utility placements at both desktop and mobile sizes, covering the full placement/viewport matrix named by the brief.
