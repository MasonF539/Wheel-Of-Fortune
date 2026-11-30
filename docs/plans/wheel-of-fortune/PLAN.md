---
slug: wheel-of-fortune
status: verifying
created: 2026-11-29
# adopted-from: <path>   # only when adopted from an external document; omit otherwise
---

# Wheel of Fortune game

**Idea:** `IDEA.md` — what this is for and why, in plain language. Read it first; it is
the north star this plan serves. Goal and Constraints live there, not here, so they don't
get buried as this file grows.

## Open Questions

## Watch List

Things noticed that need looking into — not yet decisions for the user. Written down the
moment they're spotted so they can't be forgotten, surfaced to the user one line at a
time as they appear, and emptied before Stage 1 exits.

Each item ends up settled by the agent (noted in the Log), promoted to an Open Question,
promoted to a Constraint or Accepted Risk, or waved off by the user.

| # | Noticed | What needs looking into | Raised to user? | Outcome |
|---|---------|-------------------------|-----------------|---------|


## Decision Log

Append-only. A reversal is a new entry superseding the old, never an edit.

| # | Decision | Rationale | Source |
|---|----------|-----------|--------|
| 1 | Use proof-of-concept mode. | Focus the first version on a playable demonstration. | user |
| 2 | Two to eight players take individual turns and compete for their own scores. | Use the shared GameHub room for direct competition. | user |
| 3 | Use simple core rules: spinning, guessing letters, solving a phrase and scoring. | Keep the proof of concept focused. | user |
| 4 | Include a scoreboard and chat. | The user requested both for the game view. | idea-change |
| 5 | Use the GameHub game package template as the starting point. | The user supplied the template for this game. | user |
| 6 | Test integration with a packed local package in a disposable GameHub checkout. | The template documents this path without publication. | defaulted |
| 7 | Follow current GameHub SDK contracts when Egyptian War differs. | The reference source is older than GameHub’s pinned release. | defaulted |
| 8 | Show Scoreboard as a panel tab and support the keyboard Tab key in the game. | The user wants both, despite GameHub reserving Tab in configurable shortcuts. | user |
| 9 | Place connection status in a right-aligned ping tab in the scoreboard. | Match the user’s requested layout. | user |
| 10 | Show scoreboard as a pop-up with ping inside; pin player cards left and the chat/spectators/scoreboard panel right below letter controls. Highlight the active player card; remove turn labels and the footer. | User supplied a reference image and layout changes, superseding the earlier ping placement. | user |
| 11 | Agree the four v22 mockups, including the icon-only disconnected indicator and emoji before each name. | The user approved these designs. | user |
| 12 | Support two to eight players. | The user specified the game limit. | user |
| 13 | Follow Egyptian War’s scoreboard ping behavior. | The user asked to match its implementation. | user |
| 14 | Show the latest supplied ping and a disconnected plug when no ping is supplied. | User specified the unavailable-ping display, superseding decision 13. | user |
| 15 | Use one phrase per game and simple cash-only spins, with misses passing the turn. | A concrete core game for the proof of concept. | defaulted |
| 16 | Keep permanently departed players’ scores visible but exclude them from winning. | The user chose remaining players as eligible winners. | user |

## Spec

### Package and integration

- Start from `https://github.com/MasonF539/GameHub-Game-Template.git` revision `d967d37f0220d148ede23e809ec69aebefb4a7b7`; copy its tracked starter files into this repository without `.git` or generated files. Rename its identity to `@masonf539/wheel-of-fortune`, game id `wheel-of-fortune`, and game title. Keep the package private and use its SDK peer compatibility, build scripts, license and Node 24 verification approach. Fill in its `docs/design.md` and `docs/implementation.md` with actual rules and implementation. Remove all starter-game behavior and metadata.
- Implement a GameHub game plugin, not a separate server or connection. Declare 2–8 players, enable GameHub chat, and use its room, member, spectator, lifecycle and client APIs. Support a locally packed archive installed into a disposable GameHub checkout as documented in the template; do not publish packages or change the separate GameHub repository. The reference hub is `https://github.com/MasonF539/GameHub.git` at `17be8e606ed710af7e87299ad2a3348054d820b0`; adapt to its SDK, not a hypothetical newer interface.

### Rules and state

- One game has one randomly selected phrase and category from a bundled list of at least 20 suitable phrases. Keep the answer and random outcome on the server; publish only the category, masked phrase, revealed letters, guesses, players, scores, current turn, game phase and result. Preserve spaces and punctuation and reveal matching letters case-insensitively. Never send hidden letters in public state or events before completion.
- Start at zero points, select the first player by room order, and cycle through connected players. On a turn, a player can spin or submit a complete solution. A spin chooses one of 250, 500, 750, or 1000 points using the server random source, then requires one unused letter. A correct letter reveals all occurrences, adds spin value per occurrence, and keeps the turn; a missing letter passes the turn. All letters, including vowels, follow the same free spin-and-guess rule. An incorrect solution passes the turn; a correct solution ends the game, adds 1000 points to the solver, reveals the phrase, and displays final scores and winner(s) with the highest score. If all letters are revealed through guesses, end the game with current high score as winner; ties are shown and completion has no single winner. No special spaces, purchases, multiple rounds or teams.
- Server validates membership, role, turn, phase, letters, duplicate guesses, and solution input. Invalid or out-of-turn actions do not alter state. Spectators cannot play. Reconnect preserves the player's score and turn identity; skip disconnected or removed players. If all remaining players are temporarily disconnected, retain state and wait for reconnection while GameHub retains the room; its host recovery expiry may close the room. Keep permanently removed players in final scores marked as left, but exclude them from winning; finish without a winner only when all players have been permanently removed. If the active player disconnects or is removed after spinning, discard the pending spin and give the next connected player a fresh turn; if nobody is connected, wait for a returning player to start a fresh turn. Respect GameHub pause/resume, finish and cleanup contracts; reject actions while paused or after completion. On a normal win or tie, broadcast the completed state and leave it visible for 15 seconds before invoking GameHub finish; pause and resume this countdown with the game, and clear it on disposal.

```mermaid
flowchart TD
  A[Players join the game] --> B[Server selects a hidden phrase]
  B --> C[Current player spins or solves]
  C --> D{Guess correct?}
  D -- Letter correct --> E[Reveal letters and add points]
  E --> C
  D -- Incorrect --> F[Pass to the next player]
  F --> C
  D -- Phrase solved or fully revealed --> G[Show final scores]
  G --> H[Return players to the lobby]
```

### Game board

- Implement the agreed screens below: player cards pinned left, active card highlighted, no separate turn labels or footer; the letter controls and chat/spectator/scoreboard controls on the right; adaptive layout for mobile. Show player emoji then name without a separator. Provide visible spin, letter and solve controls appropriate to phase, disable controls for other players and spectators, and clearly show spin result and game outcome. Use GameHub chat/spectator events and services rather than a separate connection.
- Scoreboard opens in a Bootstrap modal from the Scoreboard control and shows player emoji, name, score, and right-aligned latest supplied ping. When a player's ping is absent, show the separated-plug indicator alone with an accessible label; never invent measurements. Use connected member data and the most recent real values the host supplies; on the current SDK no per-player measurements are exposed, so the indicator appears until they are supplied. Do not add GameHub changes. Preserve accessible focus on open/close.
- Tab opens or closes the scoreboard as a game-only shortcut when focus is on the game board, without intercepting text inputs, editable controls, other modals, modified keystrokes, or Shift+Tab; leave standard navigation available elsewhere. Do not declare Tab as a GameHub keybind, since the SDK reserves it. Remove listeners when the game unmounts.

### Mockups

- `artifacts/mockup-desktop-active-turn-v22.html` — game board, 1280 × 800.
- `artifacts/mockup-desktop-opponent-turn-v22.html` — scoreboard pop-up, 1280 × 800.
- `artifacts/mockup-mobile-active-turn-v22.html` — game board, 390 × 844.
- `artifacts/mockup-mobile-opponent-turn-v22.html` — scoreboard pop-up, 390 × 844.

### Validation

- On Node 24 run `npm install`, `npm run check`, `npm test`, and `npm pack --dry-run`. Add meaningful engine and session tests for score calculation, guesses, turn changes, solve/win/ties, privacy, invalid actions, pause, disconnect and reconnect; browser tests for controls, chat, modal, ping fallback and keyboard focus/cleanup.
- Pack the game, install it into a disposable checkout of the named GameHub revision using the template’s `vendor` archive procedure, add the package to its game configuration, and run `npm run build` there. Run the GameHub package-artifact checks against the local archive using a scratch copy of its verifier with only the Wheel dependency resolution adapted to the `.tgz`; the unmodified `npm run verify:packages` rejects `file:` dependencies and its failure must be reported. Exercise an actual room with two players, guessing, solve, scoreboard, chat and spectator views, including desktop and mobile layouts; report any environment limitation.

## Deferred

Optional; present only in the lighter modes.

| # | Item | Why it can wait | Source | Notes for the follow-up |
|---|------|-----------------|--------|-------------------------|

## Accepted Risks

Real issues consciously not fixed, each with the reason. Part of the spec, not review
scaffolding — an implementer should read these, and later review rounds must not
re-raise them. Rare paths per `protocol/app/realism.md` land here in every mode, with round
`review-round-N`, `verification-N` or `lead-check`.

| Risk | Why accepted | Round |
|------|--------------|-------|

## Check Once Built

Review findings only the built code can settle, per `protocol/app/realism.md`. Verifiers
check each row against the build; a listed row is settled for later review rounds and
stays as review history.

| # | What to check | Round |
|---|---------------|-------|

## Review Rounds

### Round 1 — 2026-11-29

**Lanes:** gpt / gpt-6.1-terra; cross-family: no.

Written for every round, including one where the table below stays empty. The table gets a row
per finding, so a clean round would otherwise leave no record of which gate ran — which is the
round where knowing it matters most.

<!-- Round 2+: list what changed since the previous round; that list scopes the reviewers. -->

**Changed since Round N-1:** n/a (first round — whole Spec in scope)

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|
| Both | major | GameHub immediately unmounts the result on finish. | upheld | Show result for 15 seconds before finish. |
| Both | major | Ending on temporary disconnection loses the game before reconnection. | upheld | Wait for reconnect; finish only after permanent removal of all players. |

### Round 2 — 2026-11-29

**Lanes:** gpt / gpt-6.1-terra; cross-family: no.

**Changed since Round 1:** Result display before finish and recovery when all players disconnect.

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|
| Both | blocking | Hub can close a room after host recovery expires. | upheld | Bound recovery to GameHub room lifetime. |
| Both | major | Active-player disconnection after a spin leaves the phase unclear. | upheld | Discard pending spin and begin a fresh turn. |

### Round 3 — 2026-11-29

**Lanes:** gpt / gpt-6.1-terra; cross-family: no.

**Changed since Round 2:** Bound recovery to the hub room lifetime and define abandoned spins.

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|
| Both | major | Removed players’ winner eligibility was unspecified. | upheld | Retain their score, mark them left, and exclude them from winning. |

### Round 4 — 2026-11-29

**Lanes:** gpt / gpt-6.1-terra; cross-family: no.

**Changed since Round 3:** The user confirmed departed players cannot win.

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|

Reported severity is the reviewer's opinion; the lead verdict
(`upheld`/`downgraded`/`declined`/`accepted-risk`/`check-once-built`/`user-decision`) is what gates the
exit. Downgrades and declines cite evidence.

## Prior Work

Parts of the Spec already built before this plan reached Stage 3 — adopted from outside
with work already done, or left behind by an implementation run that died partway.

Stage 3 does not re-implement `pre-existing` items and does not touch their code. Stage 4
verifies them exactly as rigorously as everything else: this code has never been through
the gate, so skipping it would leave the least-trustworthy part of the change as the only
part nobody checked.

Ambiguous evidence means **not done**. A wrong "done" is a silent hole; a wrong "not done"
costs a worker one look.

| Spec item | State | Evidence (file:line) | Confidence |
|-----------|-------|----------------------|------------|
|           | pre-existing / partial | | high / low |

`partial` items are implemented by Stage 3 — the brief names what exists so the worker
completes it instead of restarting it.

## Implementation Tasks

Filled by Stage 3. One row per worker brief.

| # | Objective | Ownership boundary | Lane | Session id | Validation | Status |
|---|-----------|--------------------|------|-----------|------------|--------|
| T1 | tricky: Package, server rules and integration | Starter files, src/, server tests, package metadata and docs | standard / gpt-6-luna | wc-4f58d93c2ed6-worker-3 (retry, xhigh effort) | Node 24 npm install, check, test, pack dry-run | done |
| T2 | tricky: Game board and browser tests | public/ and browser tests | standard / gpt-6-luna (Claude unavailable) | wc-4f58d93c2ed6-worker-9 (retry, critical) | Node 24 npm check and browser tests | done |

Session id = the `thread_id` of a `codex exec` lane, so remediation can resume it.

## Log

Free-form running notes: deviations discovered mid-implementation, scope events,
anything a future session needs that fits nowhere above.

Ready check: session service reachable; Codex preflight passed; session list reports no project tool problems.

Build accepted: approval 2f269356-4532-46f5-9857-6a196b863a6a

- 2026-11-29 — T1 first attempt rejected: a solve was allowed after a spin, contrary to the required letter phase; retry brief sharpened and effort raised to high.

- 2026-11-29 — T1 retry hit the fails-twice guardrail on a test incorrectly treating a server-selected spin as invalid; clarified the assertion and raised effort to xhigh.

- 2026-11-29 — T1 accepted (band: self): Node 24 install, check, 24 tests and pack dry-run passed.
- 2026-11-29 — Choice: T1, phrases and validation: 22 bundled phrases, trimmed case-insensitive solutions up to 120 characters, underscores for hidden letters.
- 2026-11-29 — Choice: T1, package: include design and implementation docs while excluding plan materials from the archive.
- 2026-11-29 — Choice: T1, lifecycle: finish immediately when all players leave; preserve completed scores and winners through later membership callbacks.
- 2026-11-29 — Choice: T1, matching: use locale-independent casing.

- 2026-11-29 — T2 first attempt hit its fails-twice guardrail on client test DOM control lookups; retry brief targets the harness and requests a user-local browser for actual room and mockup checks.

- 2026-11-29 — T2 retry stopped after a further client harness failure; corrected assertions remain unverified. Fresh retry clarifies the per-attempt gate and raises effort to xhigh.

- 2026-11-29 — T2 browser gate failed twice, exposing modal CSS interference; worker then hit a workspace credit limit while preparing its report. Stopped the quiet session and replaced it in its existing worktree at Heavy after sharpening the recovery brief.

- 2026-11-29 — T2 recovery failed its browser gate twice, with a synchronized solve assertion and visible mockup differences; sharpened the retry brief and raised Heavy effort to xhigh.

- 2026-11-29 — T2 Heavy xhigh review found Tab traps focus in scoreboard instead of closing it as required; requested approval through the lead before a Critical escalation. The live-room exercise otherwise passed; GameHub package verification still rejects the local archive.

- 2026-11-29 — Lead authorized continuation of corrected T2 attempt; Critical worker dispatched. Supplemental copy of GameHub artifact verifier passed on the local archive with only Wheel dependency resolution adapted; unmodified verify:packages remains incompatible with file: dependencies.

- 2026-11-29 — T2 accepted (band: self): independently reran Node 24 install, check, 28 tests, pack dry-run and the live room browser exercise; all passed.
- 2026-11-29 — Choice: T2, scoreboard: shared panel is the pointer launcher, keyboard-opened modal closes on Tab, pointer-opened modal retains focus containment, dismissal restores focus and panel.
- 2026-11-29 — Choice: T2, layout: wrap whole words, preserve punctuation and scope modal CSS to the game root.
- 2026-11-29 — Choice: T2, keyboard: respect prevented and modified events, foreign dialogs and editable descendants.
- 2026-11-29 — Choice: T2, validation: use two player and two spectator contexts, category-based solution candidates, Q/Z for a miss, synthetic modified Tab and optional headed Chromium; refresh the disposable hub install with npm 11.

- 2026-11-29 — R1A accepted (band: self): independent Node 24 checks and live browser room passed; Tab, helper and Settings visual gaps corrected.
- 2026-11-29 — Choice: R1A, helper: show phase-specific spin-or-solve guidance.
- 2026-11-29 — Choice: R1A, host Settings: scoped body classes reveal mobile label and dim native control to 0.35 during the scoreboard, keeping native border styling and restoring on unmount.
- 2026-11-29 — Choice: R1A, browser exercise: choose letters absent from category candidates first, allow completion by letters, and test both actual host control placements.

- 2026-11-29 — User chose the local archive check in place of the unmodified registry-only package verifier; retain the original command failure in the completion report.

- 2026-11-29 — R2A first worker stopped after its browser gate failed twice: the first attempt sampled a transitioning shadow, and the final check found the desktop Settings width still outside its mockup tolerance. Retry sharpened the dimensional comparison and raised Standard effort to high.

- 2026-11-29 — R2A retry accepted (band: scout): independently reran Node 24 install, check, 29 tests, pack dry-run and live GameHub room; all passed. Both host Settings placements and all four viewport/modal views were checked.
- 2026-11-29 — Choice: R2A retry, Settings styling: use measured fractional widths and 10pt Arial matching v22.
- 2026-11-29 — Choice: R2A retry, browser validation: wait for three stable frames and exercise both host utility placements at each viewport.
