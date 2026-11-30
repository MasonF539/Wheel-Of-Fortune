# R1A — UI remediation

## Outcome and changes

Completed. Cherry-picked `6e24e4c`, `a0a2003`, `39c7a08`, and `dc7e367` in order. `public/client.js` corrects the phase helper and allows plain Tab to close the scoreboard whether opened by keyboard or pointer, while preserving normal editable, modified and reverse Tab navigation and cleaning up on unmount. `public/style.css` scopes the mobile host Settings label and scoreboard dimming to the mounted game for both host placements. `src/client.test.ts` covers helper, focus, keyboard and cleanup behavior; `docs/implementation.md` describes it.

`tests/browser-client.cjs` chooses an unused letter absent from all category candidates when available, otherwise continues legal guesses until the turn changes or all letters complete the puzzle. It waits for authoritative state and the next player's controls; completion by letters bypasses solve attempts. The live room tested two players and two spectators, both actual host control placements, mobile label visibility and dimming/restoration, both scoreboard openers, helper text, solve, chat and unmount cleanup. Installed assets were compared byte-for-byte with the checkout. The disposable server was stopped after testing.

## Mockup comparison

Mockups were rendered from the four `v22` HTML artifacts at 1280×800 desktop and 390×844 mobile. The built screenshots use the live GameHub room, with screenshot-only CSS removing host chrome and filling the viewport. Compared at the same dimensions:

- `mockup-desktop-active-turn-v22.html`: `/tmp/wheel-of-fortune-t2/w8-screenshots/mockup-desktop-active.png` → `/tmp/wof-r1a-w15/screenshots/desktop-active-turn.png`. Layout matches; live names, scores, player count, category, puzzle, chat and corrected helper differ from static data. Native host Settings has a brighter outline and slightly different shape.
- `mockup-desktop-opponent-turn-v22.html`: `/tmp/wheel-of-fortune-t2/w8-screenshots/mockup-desktop-opponent.png` → `/tmp/wof-r1a-w15/screenshots/desktop-opponent-turn.png`. Modal and dimming match; the live room has two players instead of four, no supplied ping, and a different turn phase and puzzle. Native Settings outline differs.
- `mockup-mobile-active-turn-v22.html`: `/tmp/wheel-of-fortune-t2/w8-screenshots/mockup-mobile-active.png` → `/tmp/wof-r1a-w15/screenshots/mobile-active-turn.png`. Layout follows the mockup; two players rather than four shorten the board and move subsequent sections upward. Live state and corrected helper differ; native host Settings button is wider and outlined more brightly.
- `mockup-mobile-opponent-turn-v22.html`: `/tmp/wheel-of-fortune-t2/w8-screenshots/mockup-mobile-opponent.png` → `/tmp/wof-r1a-w15/screenshots/mobile-opponent-turn.png`. Modal and dimmed, visible Settings label match; the underlying two-player layout and phase differ, and the native Settings outline and width differ. Mockup shows a ping the pinned host does not supply.

## Validation evidence

Commands use Node 24 through `npm exec`; logs are in `/tmp/wof-r1a-w15`. The host commands run in `/tmp/wheel-of-fortune-t2/gamehub`.

### install

`npm exec --yes --package=node@24 -- npm install`

```text
install exit 0
(node:136364) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)

added 5 packages, and audited 6 packages in 451ms

found 0 vulnerabilities
```

### check

`npm exec --yes --package=node@24 -- npm run check`

```text
check exit 0

> @masonf539/wheel-of-fortune@0.1.0 check
> tsc --noEmit && tsc --noEmit -p tsconfig.test.json

```

### test

`npm exec --yes --package=node@24 -- npm test`

```text
test exit 0

> @masonf539/wheel-of-fortune@0.1.0 test
> npm run build:test && node --test dist-test/*.test.js


> @masonf539/wheel-of-fortune@0.1.0 build:test
> npm run clean:test && tsc -p tsconfig.test.json


> @masonf539/wheel-of-fortune@0.1.0 clean:test
> node -e "require('node:fs').rmSync('dist-test',{recursive:true,force:true})"

✔ controls submit spin, letter and solve actions and disable unavailable choices (19.549295ms)
✔ GameHub chat and spectator events render and chat sends through the shared service (1.354094ms)
✔ scoreboard displays a real supplied ping and the no-ping fallback, then restores focus (1.213606ms)
✔ reveal count uses tile positions including masked letters (0.761778ms)
✔ helper explains solving before a spin and after a guessed letter (0.759614ms)
✔ masked phrase keeps punctuation visible and groups whole words for wrapping (0.588228ms)
✔ Tab opens then closes the scoreboard, restoring focus and the selected panel (0.8313ms)
✔ plain Tab closes a pointer-opened scoreboard while Shift+Tab keeps it open (0.988698ms)
✔ Shift+Tab navigates within a keyboard-opened modal without closing it (0.808977ms)
✔ text controls, editable descendants, other dialogs and modified Tab retain navigation (1.334977ms)
✔ Tab shortcut leaves outside focus and board Shift+Tab alone and cleans up an open modal (0.643182ms)
✔ spin, correct letter scoring, and missed letter turn changes (0.911652ms)
✔ solve adds points, reveals answer only upon completion and ties are retained (0.961597ms)
✔ invalid, duplicate, out of turn, and spectator actions do not mutate (0.205581ms)
✔ reconnect preserves identity and score; disconnected active turn is discarded (0.662409ms)
✔ removed players remain scored but cannot win; all removed completes without winner (0.205831ms)
✔ revealing every letter ends the game with tied high scores (0.312284ms)
✔ package identity and manifest satisfy the pinned SDK (1.187407ms)
✔ session uses server randomness and publishes no hidden phrase in state or events (0.896684ms)
✔ a pending spin requires a letter and rejects solve without changing state (0.163751ms)
✔ current room membership and player role are revalidated on every action (0.265364ms)
✔ spectator, out-of-turn, paused, malformed, and duplicate actions do not mutate game state (0.538874ms)
✔ active disconnect discards a spin, passes the turn, and reconnect preserves player identity (0.22596ms)
✔ all disconnected players retain the game and a returning player starts a fresh turn (0.335658ms)
✔ permanent removal retains score, skips the player, and completes without winners when all leave (0.548603ms)
✔ disconnects and removals during the result display do not rewrite the completed result (0.375895ms)
✔ the completed result stays public until the actual 15-second timer expires (1.002064ms)
✔ pause freezes and resume continues the remaining result countdown (0.22082ms)
✔ disposal clears the completion timer and rejects later actions (0.101383ms)
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 70.96172
```

### pack-dry

`npm exec --yes --package=node@24 -- npm pack --dry-run`

```text
pack-dry exit 0
(node:136424) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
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
npm notice 17.0kB public/style.css      
npm notice 3.2kB  public/template.html  
npm notice === Tarball Details === 
npm notice name:          @masonf539/wheel-of-fortune             
npm notice version:       0.1.0                                   
npm notice filename:      masonf539-wheel-of-fortune-0.1.0.tgz    
npm notice package size:  19.3 kB                                 
npm notice unpacked size: 68.6 kB                                 
npm notice shasum:        551200b843c0fb2ee405448a121343460c19e9ba
npm notice integrity:     sha512-afXEmztO9tmPy[...]/KQhd9NFaDYLQ==
npm notice total files:   16                                      
npm notice 
masonf539-wheel-of-fortune-0.1.0.tgz
```

### pack

`npm exec --yes --package=node@24 -- npm pack --pack-destination /tmp/wheel-of-fortune-t2/gamehub/vendor`

```text
pack exit 0
(node:136664) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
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
npm notice 17.0kB public/style.css      
npm notice 3.2kB  public/template.html  
npm notice === Tarball Details === 
npm notice name:          @masonf539/wheel-of-fortune             
npm notice version:       0.1.0                                   
npm notice filename:      masonf539-wheel-of-fortune-0.1.0.tgz    
npm notice package size:  19.3 kB                                 
npm notice unpacked size: 68.6 kB                                 
npm notice shasum:        551200b843c0fb2ee405448a121343460c19e9ba
npm notice integrity:     sha512-afXEmztO9tmPy[...]/KQhd9NFaDYLQ==
npm notice total files:   16                                      
npm notice 
masonf539-wheel-of-fortune-0.1.0.tgz
```

### host-install

`node -e "require('node:fs').rmSync('node_modules/@masonf539/wheel-of-fortune',{recursive:true,force:true})"; npm exec --yes --package=node@24 --package=npm@11 -- npm install --force --package-lock=false`

```text
host-install exit 0
npm warn using --force Recommended protections disabled.
npm warn Unknown env config "metrics-registry". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.
npm warn Unknown env config "globalignorefile". This will stop working in the next major version of npm. See `npm help npmrc` for supported config options.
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

added 1 package, changed 140 packages, and audited 144 packages in 3s

42 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities
```

### host-build

`npm exec --yes --package=node@24 -- npm run build`

```text
host-build exit 0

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

### compare

`cmp each public asset against the installed host package`

```text
compare exit 0
client.js identical
style.css identical
template.html identical
```

### mockups

`NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/wheel-of-fortune-playwright node /tmp/wheel-of-fortune-t2/w8-render.cjs`

```text
mockups exit 0
Rendered four v22 mockups
```

### browser

`GAMEHUB_URL=http://127.0.0.1:31880 NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/wheel-of-fortune-playwright WOF_SCREENSHOT_DIR=/tmp/wof-r1a-w15/screenshots npm exec --yes --package=node@24 -- node /home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w15/tests/browser-client.cjs`

```text
browser exit 0
room UA7587: 2 players, 2 spectators; spin/letter miss and pass, successful solve, scoreboard Tab close regardless of opener, focus restoration, Shift+Tab, focus containment, native/editable controls, modified Tab, host Settings navigation, ping fallback, chat, and spectator controls passed
screenshots: /tmp/wof-r1a-w15/screenshots
/tmp/wof-r1a-w15/screenshots/desktop-active-turn.png
/tmp/wof-r1a-w15/screenshots/desktop-opponent-turn.png
/tmp/wof-r1a-w15/screenshots/mobile-active-turn.png
/tmp/wof-r1a-w15/screenshots/mobile-opponent-turn.png
/tmp/wof-r1a-w15/screenshots/spectator-desktop.png
/tmp/wof-r1a-w15/screenshots/spectator-mobile.png
```

## Choices

- `tests/browser-client.cjs`: sort letters absent from all category candidates first, then alphabetically try the remaining unused letters if no guaranteed miss exists.
- `tests/browser-client.cjs`: accept completion by revealing all letters as the valid alternate outcome and skip solve attempts in that case.
- `public/style.css`: retain the host's native Settings button styling apart from mobile label/width and scoreboard opacity; the native border and width differ from the static mockup.
- `tests/browser-client.cjs`: move the actual host control temporarily between its supported placements, then restore it to gameplay view.
