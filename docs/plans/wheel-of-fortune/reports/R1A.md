# R1A — UI remediation

## Outcome

Blocked: the live browser gate failed twice in this attempt, so no further retries were run. The first failure was an overly strict expectation that a visible flex item computes to `inline`; the test now checks that it is not `none`. The second run joined two players and two spectators, passed the Settings checks for both host placements and scoreboard dimming in the body placement, and captured the desktop active screenshot, but failed the assertion that a missed guess had passed the turn. Remaining room assertions, unmount verification and the other three built screenshots were not reached.

## Changes

- Cherry-picked `6e24e4c`, `a0a2003`, and `39c7a08` as `cdb3c23`, `fd32634`, and `dd8104a`. These implement scoreboard Tab toggling regardless of opener, accurate phase helper text, scoped host styling, tests and documentation.
- `public/style.css`: match both direct body and `#gameplay-view` utility-control placements with enough specificity to override the host mobile rule. The mounted and scoreboard classes scope label, button width and dimming; client cleanup removes the classes.
- `tests/browser-client.cjs`: exercise both placements using the actual host control, verify dimming and restoration, and check post-unmount opacity. Test actual visibility rather than a specific computed display value.

## Screenshots

The four mockups were rendered at their requested dimensions under `/tmp/wheel-of-fortune-t2/w8-screenshots/`. The only built capture was `/tmp/wof-r1a-w14/screenshots/desktop-active-turn.png` (1280×800), compared with `mockup-desktop-active.png`: layout aligns; live game data, fresh puzzle, participant count and helper copy differ from the static mockup, and the host Settings button has a brighter outline. The desktop opponent, mobile active and mobile opponent built captures were not reached, so comparison is incomplete. Mockups are `mockup-desktop-opponent.png` (1280×800), `mockup-mobile-active.png` and `mockup-mobile-opponent.png` (both 390×844).

The disposable host was stopped after testing. Installed public assets compared byte-for-byte equal to this checkout. The browser used the specified Playwright and browser cache paths and the absolute test path.

## Validation evidence

All commands used Node 24 via `npm exec --yes --package=node@24 --`; test suites wrote scratch logs and the excerpts below are their complete tails. Host commands ran in `/tmp/wheel-of-fortune-t2/gamehub`.

### install

`npm exec --yes --package=node@24 -- npm install`

```text
install exit 0
(node:134487) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
(Use `node --trace-deprecation ...` to show where the warning was created)

added 5 packages, and audited 6 packages in 468ms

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

✔ controls submit spin, letter and solve actions and disable unavailable choices (14.58449ms)
✔ GameHub chat and spectator events render and chat sends through the shared service (1.219017ms)
✔ scoreboard displays a real supplied ping and the no-ping fallback, then restores focus (1.228295ms)
✔ reveal count uses tile positions including masked letters (0.782487ms)
✔ helper explains solving before a spin and after a guessed letter (0.765564ms)
✔ masked phrase keeps punctuation visible and groups whole words for wrapping (0.591243ms)
✔ Tab opens then closes the scoreboard, restoring focus and the selected panel (0.822212ms)
✔ plain Tab closes a pointer-opened scoreboard while Shift+Tab keeps it open (0.994139ms)
✔ Shift+Tab navigates within a keyboard-opened modal without closing it (0.742061ms)
✔ text controls, editable descendants, other dialogs and modified Tab retain navigation (1.40478ms)
✔ Tab shortcut leaves outside focus and board Shift+Tab alone and cleans up an open modal (0.601444ms)
✔ spin, correct letter scoring, and missed letter turn changes (0.670594ms)
✔ solve adds points, reveals answer only upon completion and ties are retained (0.580944ms)
✔ invalid, duplicate, out of turn, and spectator actions do not mutate (0.176355ms)
✔ reconnect preserves identity and score; disconnected active turn is discarded (0.658832ms)
✔ removed players remain scored but cannot win; all removed completes without winner (0.208697ms)
✔ revealing every letter ends the game with tied high scores (0.29473ms)
✔ package identity and manifest satisfy the pinned SDK (1.082869ms)
✔ session uses server randomness and publishes no hidden phrase in state or events (0.854684ms)
✔ a pending spin requires a letter and rejects solve without changing state (0.125929ms)
✔ current room membership and player role are revalidated on every action (0.243673ms)
✔ spectator, out-of-turn, paused, malformed, and duplicate actions do not mutate game state (0.458061ms)
✔ active disconnect discards a spin, passes the turn, and reconnect preserves player identity (0.186554ms)
✔ all disconnected players retain the game and a returning player starts a fresh turn (0.320409ms)
✔ permanent removal retains score, skips the player, and completes without winners when all leave (0.572157ms)
✔ disconnects and removals during the result display do not rewrite the completed result (0.916906ms)
✔ the completed result stays public until the actual 15-second timer expires (0.379542ms)
✔ pause freezes and resume continues the remaining result countdown (0.21557ms)
✔ disposal clears the completion timer and rejects later actions (0.164532ms)
ℹ tests 29
ℹ suites 0
ℹ pass 29
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 61.070047
```

### pack-dry

`npm exec --yes --package=node@24 -- npm pack --dry-run`

```text
pack-dry exit 0
(node:134696) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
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
(node:134789) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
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

`npm exec --yes --package=node@24 --package=npm@11 -- npm install --force --package-lock=false`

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

added 1 package, changed 140 packages, and audited 144 packages in 5s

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

`GAMEHUB_URL=http://127.0.0.1:31879 NODE_PATH=/tmp/wheel-of-fortune-t2/node_modules PLAYWRIGHT_BROWSERS_PATH=/home/mason/.cache/wheel-of-fortune-playwright WOF_SCREENSHOT_DIR=/tmp/wof-r1a-w14/screenshots npm exec --yes --package=node@24 -- node /home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w14/tests/browser-client.cjs`

```text
browser exit 1
AssertionError [ERR_ASSERTION]: mobile host Settings label remains visible

'block' !== 'inline'

    at main (/home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w14/tests/browser-client.cjs:166:12)
```

Failure excerpt (`grep -n -A30 'not ok\|FAIL\|Error'`):

```text
1:AssertionError [ERR_ASSERTION]: mobile host Settings label remains visible
```

### browser-retry

`same browser command after fixing the display assertion`

```text
browser-retry exit 1
AssertionError [ERR_ASSERTION]: a missed guess passes the turn

false !== true

    at main (/home/mason/.local/state/wheelchair/worktrees/Wheel-Of-Fortune/wc-4f58d93c2ed6-w14/tests/browser-client.cjs:216:12)
```

Failure excerpt (`grep -n -A30 'not ok\|FAIL\|Error'`):

```text
1:AssertionError [ERR_ASSERTION]: a missed guess passes the turn
```

## Choices

- `public/style.css`: retain the inherited `0.35` scoreboard opacity and mobile button padding for both host placements.
- `tests/browser-client.cjs`: move the actual host control temporarily to the body to test the alternate placement, then restore it to gameplay view.
- `tests/browser-client.cjs`: accept any visible computed display mode, since flex layout computes the label as `block`.
