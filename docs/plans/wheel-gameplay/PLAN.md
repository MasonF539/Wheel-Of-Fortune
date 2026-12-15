---
slug: wheel-gameplay
status: verifying
created: 2026-12-03
---

# Improve the wheel and turns

**Idea:** `IDEA.md`

## Open Questions

None currently.

## Watch List

| # | Noticed | What needs looking into | Raised to user? | Outcome |
|---|---------|-------------------------|-----------------|---------|


## Decision Log

| # | Decision | Rationale | Source |
|---|----------|-----------|--------|
| 1 | Use thorough planning. | Cover gameplay, visuals and compatibility together. | user |
| 2 | Include Bankrupt, Lose a Turn and Free Play; leave held items for later. | Mason chose these tiles. | user |
| 3 | Use GameHub main for compatibility testing. | Mason selected current main. | user |
| 4 | Give the board and all game elements the look and feel of the real Wheel of Fortune. | Mason requested more faithful colors and atmosphere. | idea-change |
| 5 | Reveal matching letters one at a time with a blue tile animation, one second apart; show the category in a full-width flowing footer that blends from green to purple to blue, with white text, and remove the letter counter and phrase title. | Mason clarified that the entire bar changes color, blending from green to purple to blue in sequence. | user |
| 6 | Animate a slightly curved white “No more vowels” message above the category bar when none remain. | Mason requested this cue and supplied a reference. | idea-change |
| 7 | Remove the “Vowel choice” bubble from the phrase box. | Mason requested its removal. | user |
| 9 | Give player cards eight distinct colors: red, yellow, blue, green, purple, orange, teal, and pink. | Mason requested distinct player colors and five more beyond the original three. | user |
| 10 | Center revealed letters in their tiles; use a thinner blue reveal highlight and darken the overall board. | Mason reports the A appears left-shifted and asks for a thinner highlight and darker look. | user |
| 11 | Preserve the green board background, show connection ping only in the scoreboard, and style Chat, Spectators, and Scoreboard as clear buttons. | Mason requested these interface corrections. | user |
| 8 | Reveal multiple matching letters sequentially, one second apart; each revealed tile turns blue. | Mason requested this cadence; v11 mockups show one intermediate frame. | idea-change |
| 12 | Agree the v24 desktop and mobile spin, landing, vowel and reveal screens and the v72 no-more-vowels screens as the visual target. | Mason approved the complete design and the final ray reach. | user |
| 13 | Use the show’s historical protected choice on Free Play, with $500 per consonant occurrence. | Mason chose it conditional on the show using it. | user |
| 14 | Select an explicit wedge uniformly from the visible wheel, with one each of Bankrupt, Lose a Turn and Free Play; use nine varied cash wedges. | Makes each displayed wedge correspond to a server-selected outcome without introducing new prize rules. | defaulted |
| 15 | Reveal letters in board order and lock gameplay until the synchronized reveal completes. | Prevents a later action from overtaking the one-second-per-letter presentation. | defaulted |
| 17 | Clear a cash result when no consonants remain; cancel an unapplied spin on disconnect or turn change; restore normal keyboard navigation. | Prevent stuck turns, contradictory effects and blocked access to controls. | review-round-1 |
| 16 | Add touch and mouse dragging, varied spin motion and a shared persistent resting angle; offer an automatic spin button as the suggested alternative. | Mason chose physical dragging and clarified the button's role. | user |

## Spec

```mermaid
flowchart TD
  A[Player chooses an action] --> B{Spin, buy a vowel, or solve?}
  B -- Spin --> C[Drag the wheel or use automatic spin]
  C --> D[Server selects and presents the result]
  D --> E{Which tile?}
  E -- Cash --> F[Choose a consonant, or return to choices if none remain]
  E -- Bankrupt or Lose a Turn --> G[Apply the result and end the turn]
  E -- Free Play --> H[Choose a protected letter or solve]
  B -- Buy a vowel --> I[Announce the choice and select a vowel]
  B -- Solve --> J[Attempt the phrase]
  F --> K[Reveal matching letters in sequence]
  H --> K
  I --> K
  K --> L[Continue or pass the turn]
```

### Authoritative turns and wheel

- Keep the existing single-puzzle scoring and winner rules, connection handling, pause/resume and answer secrecy. The server alone validates the active connected player, chooses the wedge and updates state. Clients cannot choose an outcome or spend another player’s balance. Reject malformed, duplicate, stale, wrong-turn, spectator and paused actions without mutation.
- Use 12 visible wedges with equal selection probability: nine cash wedges ($250, $500, $750 and $1,000 in a varied distribution), plus one each of Bankrupt, Lose a Turn and Free Play. Define one shared ordered wedge table so the selected index, result, labels, peg spacing, server effects and every viewer agree. Represent outcomes as typed values, not a fake dollar amount. Resolve Bankrupt by clearing the active player’s current game winnings and ending their turn; Lose a Turn ends the turn without clearing winnings. Apply either once after the landing presentation if the spin is still active; pause delays it. If the active player disconnects or the turn changes before application, cancel the pending spin and its effect; reconnect never revives it.
- After a cash spin finishes, permit one unused consonant; award the wedge amount per occurrence, retain the turn on a hit, and pass on a miss. Reject vowels through this path. If all consonants have been guessed, clear the cash result after landing and return to normal turn choices so the player can buy an eligible vowel or solve. On a normal turn, allow the active player to choose Buy a vowel before a spin, visibly announce that choice to all viewers, then select an unused vowel. Charge exactly $250 once when the valid vowel is selected, require sufficient balance, reveal hits and keep the turn; a miss passes the turn after the charge. Reject invalid or duplicate vowels without charging. After a hit, allow another vowel purchase, a spin or a solve. Do not offer another vowel if no unrevealed vowels remain in the phrase; expose only that boolean, not hidden letters or the answer.
- Free Play is a one-action protection, not a held item: after landing, choose a consonant for $500 per occurrence, a free vowel, or a solve attempt. A wrong letter or solution retains the turn; a correct solve completes normally. A successful or missed letter consumes the Free Play choice; no later action inherits its protection. Historical sources: https://newrepublic.com/article/116732/wheel-fortune-strategy-how-win-gameshow and https://wofgamerrecap.blogspot.com/2014/04/how-to-play.html. Keep Wild Card, Million Dollar wedge, other held items and the final one-player phrase out of scope.
- Use a seven-second decelerating medium spin based on approximately 80% of a revolution, adjusting the final travel as needed to land accurately on the server-selected wedge, followed by a one-second landing. Match the motion in `mockup-mobile-spin-v93.html`; never force the wrong outcome to fit a fixed distance. Preserve the existing spin ID, monotonic sequence, pause clock, event/state reconciliation and cancellation on disconnect or turn change. All clients see the same selected wedge and outcomes. Block guesses and special-wedge effects until the landing completes. A restarted/reconnected client reconstructs the current presentation from server state and elapsed time rather than replaying an old spin; stale/duplicate events cannot pay or skip twice.

### Dragging and shared wheel position

- Show the wheel in the main board when the active player chooses to spin. Let them drag tangentially with a finger or cursor and release to spin; provide an obvious affordance, pointer capture, a minimum-drag threshold, and cancellation that does not consume a turn. Offer an automatic spin button as the suggested alternative; pressing it starts a normal medium spin without a drag. Keyboard and assistive-technology users can complete the entire action without a pointer. Invalid/out-of-turn, paused, disconnected and spectator drags do not spin.
- The server remains authoritative: validate and clamp the submitted drag distance and velocity; determine one random wedge and the resulting trajectory, so clients cannot dictate or forge a win. Drag strength affects the visible starting motion and slowdown; the seven-second, approximately 80%-of-a-turn preview is the medium-motion reference, not a fixed distance that can override the selected wedge. Select sensible bounded weak/strong variations and maintain the natural deceleration Mason requested. Integrate the drag and spin continuously from the last resting angle, rather than resetting the wheel at the beginning of a turn.
- Store the final rotation as shared session state and preserve it between players, normal turns, misses, special outcomes, pauses and reconnects. All viewers converge on the same authoritative wheel orientation, wedge and flipper; no jump at the transition from dragging to accepted motion or from one player’s spin to the next. If a local drag is cancelled or rejected, restore the last authoritative resting orientation; concurrent/stale submissions cannot start duplicate spins. Clear animation and capture on unmount or turn loss. The spin button uses the same authoritative path and shared resting angle.

### Presentation and interaction

- Use the agreed mockups below as the visual targets. The large wheel takes over the main board on both desktop and mobile during the spin and landing, within the double border. Remove the hub star and pointer sparkle. Orient cash labels outward. Render the chosen wedge as part of the actual wheel, zoom toward it after the wheel stops, and draw its highlight on the full wedge edges above adjacent tiles, just touching the central circle. Reset for the next spin; support every cash and special wedge. Honor reduced motion with a clear static result, no forced zoom and unchanged rules/timing.
- Render the fixed tapered flipper above the outer rim. Center circular pegs across the rim at every tile boundary and two evenly spaced pegs inside each tile. Keep each peg visible at contact. Rotate the flipper as each peg passes, driven by the same wheel angle and timing rather than an unrelated timer; stop cleanly on pause, landing, reduced motion, cancellation and unmount. No sounds in this change; keep a seam for adding sound later.
- Use the reference board’s green patterned unused spaces, white phrase spaces and centered letters. Reveal matching letters in board order: a tile briefly turns dark blue without showing the letter, then turns white with the letter, with one second between successive letters. Drive presentation from authoritative reveal identity, positions and timing so spectators, late joiners, pause/resume and reconnects converge without exposing unguessed letters or replaying stale reveals. Delay further gameplay until the reveal completes; completion must remain visible before the result view.
- Remove the phrase title, counter, vowel-choice oval and connection status from the main area. Keep ping only in the scoreboard when supplied by the host; retain its existing no-ping fallback. Chat, Spectators and Scoreboard must be obvious buttons. Give eight player cards the approved distinct colors, legible text and small matching gaps above and below the board. Match the approved thin rounded board outline and separated horizontal lines at each viewport.
- Show the category only on the phrase board, in a rounded footer inside the main box. Its whole background smoothly changes green → purple → blue → green, with white category text and the approved subtle shine. When no unrevealed vowels remain, show the approved curved white “No more vowels” text and rounded, layered rays above the footer, without lighting the footer itself. Animate the rays subtly and change their colors; the static no-vowels mockups are the appearance target, not timing evidence. Honor reduced motion with readable static alternatives. Avoid repeated announcements on every state update.
- Keep controls keyboard accessible and expose useful status text for spins, results, purchases, reveals and turn changes. Allow ordinary Tab and Shift+Tab navigation through game controls and dialogs; keep the scoreboard accessible via its button and restore focus when it closes. Preserve chat, settings and spectator behavior. No answer or future unguessed letter may leak via state, DOM, events or accessibility text.

### Verification and integration

- Add meaningful engine/session tests for all wedge outcomes, weighted/index consistency, free-play choices and missed solve protection, vowel costs/eligibility/repetition, disconnect/pause/reconnect and exactly-once transitions, cash spins with no consonants remaining, reveal timing/privacy, and simultaneous or invalid actions; drag input bounds and cancellation, shared resting angles across turns/reconnects, and button fallback. Add client tests for event/state ordering, synchronized reveals, no-vowels and purchase announcement, flipper/peg geometry and cleanup, reduced motion, responsive wheel takeover, touch/mouse drag and keyboard/button fallback and normal Tab navigation, drag-to-spin continuity and shared angle. Run `npm run check`, `npm test`, and `npm pack --dry-run`.
- Test the completed package against freshly fetched GameHub main, recording host commit and SDK version. Pack the game, install a locked local tarball in a disposable GameHub `vendor/` checkout, add the game to its config, then run `npm run build` and `npm run verify:packages`. Start a disposable local host and exercise two players and spectators on desktop and mobile: drag and button spin, shared resting position across turns, landing highlight, each special wedge, vowel purchase and announcement, letter-by-letter reveal, solve, pause/resume and reconnect. Extend `tests/browser-client.cjs` as needed; run it with `GAMEHUB_URL` pointing to that disposable host and Playwright available. Inspect rendered captures and animation timing, including the actual flipper meeting each peg, full wedge outline, text centering, footer color changes, and the no-vowels effect. Record any environment limitation rather than claiming an unrun live check passed.
- Update README.md, docs/design.md and docs/implementation.md for the new rules, messages, synchronized state and host/SDK compatibility. Preserve existing SDK contract or update peer/development version only if required by the verified current host; do not change GameHub itself in this PR.

### Mockups

Agreed visual target: desktop and mobile `mockup-{desktop,mobile}-{spin,landing,vowel,reveal}-v24.html` (1280 × 800 desktop; 390 × 844 mobile), with desktop landing superseded by `mockup-desktop-landing-v76.html`, mobile spin and landing superseded by `mockup-mobile-spin-v93.html` and `mockup-mobile-landing-v88.html`, and `mockup-{desktop,mobile}-no-vowels-v72.html` at the same respective sizes, all under `docs/plans/wheel-gameplay/artifacts/`. The ray and category animations must be exercised in the build; static frames do not establish their timing. The no-vowels v72 effect supersedes the earlier cue mockups.

## Accepted Risks

| Risk | Why accepted | Round |
|------|--------------|-------|

## Check Once Built

| # | What to check | Round |
|---|---------------|-------|

## Review Rounds

### Round 1 — 2026-12-04

**Lanes:** gpt; cross-family: no.

**Changed since the last round:** n/a (first round — whole Spec in scope).

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|
| gpt | major | Cash spin with no unused consonants can trap the turn. | upheld: the cash path requires a consonant and current engine blocks solve while pending. | Clear the result and return to turn choices. |
| gpt | major | Disconnect cancellation conflicts with applying special outcomes. | upheld: current disconnect advances and clears the spin. | Cancel unapplied effects on disconnect or turn change; pause delays application. |
| gpt | major | Existing Tab interception blocks normal navigation. | upheld: client key handler opens scoreboard on Tab from controls. | Restore normal Tab navigation and retain the scoreboard button. |

### Round 2 — 2026-12-05

**Lanes:** gpt; cross-family: no.

**Changed since the last round:** Specify cash spins with no consonants, disconnect cancellation and special effects, and normal keyboard navigation.

No findings.

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|

## Prior Work

| Spec item | State | Evidence (file:line) | Confidence |
|-----------|-------|----------------------|------------|
| Authoritative gameplay and server regression tests | this run | src/engine.ts, src/session.ts; reports/T1.md | verified |
| Gameplay and protocol documentation | this run | README.md, docs/design.md, docs/implementation.md; reports/T3.md | verified |

## Implementation Tasks

| # | Objective | Ownership boundary | Lane | Session id | Validation | Status |
|---|-----------|--------------------|------|-----------|------------|--------|
| T1 | Authoritative gameplay, synchronization and engine tests | src/, engine and session tests | Critical (gpt-6.1-sol; approved after consonant rule discrepancy) | wc-a3868ea29cd9-worker-10 | npm run check; npm test | done |
| T2 | Wheel, board and accessible client presentation | public/, client tests | Critical (gpt-6.2-sol; lead approved) | wc-a3868ea29cd9-worker-15 | npm run check; npm test | done |
| T3 | Document gameplay and synchronization | README.md, docs/design.md, docs/implementation.md | Standard (gpt-6-luna) | wc-a3868ea29cd9-worker-11 | npm run check; npm test; npm pack --dry-run | done |
| T4 | Verify completed package in GameHub | tests/browser-client.cjs | Heavy xhigh (gpt-6.1-terra; player detection retry) | wc-a3868ea29cd9-worker-19; sub-lead follow-up | npm run check; npm test; npm pack --dry-run; host build and verify | done |

## Log

- 2026-12-03 — Pause checkpoint: idea and visual feedback are recorded through Decision Log item 11. Designer-2 is preparing revised mockups; no-vowels v12/v13 drafts are currently untracked. Compatibility research is waiting. Next: collect those results, replace drafts with final agreed mockups, settle remaining gameplay rules, then finish the Spec and review it.

- 2026-12-04 — Resumed planning. Revised desktop and mobile mockups are available for review. GameHub compatibility remains unverified because current main was inaccessible; the available Loaded Roulette zoom was examined.

- 2026-12-04 — Mason says the revised designs still miss his feedback: remove the vowel-choice/reveal oval; color the player cards themselves; make the entire category bar change together through green, purple and blue; center the A; use a thinner reveal highlight and a darker blue; restore the green box background from the reference; remove connection status except ping in the scoreboard; and make Chat, Spectators and Scoreboard clear buttons. Revised v15 mockups await review.

- 2026-12-04 — Mason asks to remove the corner boxes and correct their proportions, keep the main board wide, add a polished effect to the rounded category bar and raise it, brighten player cards and prevent clipped text, spread the three navigation buttons, highlight the winning tile, remove the shared-game footer text, and place the entire no-more-vowels effect below the tiles.

- 2026-12-04 — Mason requests board corners match the background; two adjustable thin lines above and below the tiles, slightly shorter than the inner tiles; the blue reveal hides the letter until the tile turns white; center the A in the letter-choice button; restore the no-more-vowels effect below the boxes; and use the space around the board for player cards so the screen fits better.

- 2026-12-04 — Mason asks for a thin curved outline around the box area; hide the category while the wheel is displayed; restore light rays around the no-more-vowels message with a gentler pulse; and attach the player cards along the full width above and below the main box.

- 2026-12-04 — Mason noted that one side of the winning tile did not light up in the desktop landing mockup, at x=574, y=359 of mockup-desktop-landing-v17.html. Make the whole winning wedge visibly light up and check both edges.

- 2026-12-04 — Mason says the winning highlight clips into the wheel center; player cards should remain rounded, near but clear of the board, and match its width; and the wrapping line should follow the inset corners shown in the supplied reference.

- 2026-12-04 — Mason provided a no-more-vowels reference image: the white curved message sits above the category bar with a fan of blue-white light rays rising behind it. Reference: /home/mason/.local/state/wheelchair/uploads/a3868ea29cd9/4-pasted-20261203-231651.png.

- 2026-12-04 — Mason asks for a small, matching gap between the player cards and the board above and below, smaller than the previous bottom gap.

- 2026-12-04 — Mason asks for a thicker wrapping line and space between it and the horizontal lines above and below the boxes.

- 2026-12-04 — Mason says the thicker wrapping line is slightly too thick, especially on mobile; use a lighter mobile weight.

- 2026-12-04 — Mason approved the thinner board outline shown in the v24 reveal mockups. The rest of the complete design still needs agreement.

- 2026-12-04 — Mason says the no-more-vowels effect still needs improvement. Revise the curved white text and light fan using the supplied reference.

- 2026-12-04 — Mason asks for more light rays, tapering shorter near the sides of the no-more-vowels cue.

- 2026-12-04 — Mason clarified the light rays should form a pointed, spade-like shape, with shorter lines toward the sides rather than a rounded fan. The light must not affect the category bar.

- 2026-12-04 — Mason says the no-more-vowels text is too high and the rays still do not match the reference; he supplied the reference again. Lower the text and refine the light fan.

- 2026-12-04 — Mason asks to lower the cue text further and make the rays progressively shorter farther out.

- 2026-12-04 — Mason points out that the angled outer rays became longer; shorten their actual line lengths progressively toward the edges.

- 2026-12-04 — Mason asks for a second, dimmer layer of rays that stretches farther behind the shorter rays.

- 2026-12-04 — Mason asks that the dimmer rays start at the center and fade more as they spread outward from vertical.

- 2026-12-04 — Mason asks that the dimmer rays do not fade; keep their brightness consistent across the fan.

- 2026-12-04 — Mason clarifies that only the normal rays should fade as they angle outward; the dimmer rays should remain even.

- 2026-12-04 — Mason says both ray layers must share one origin and the normal rays need visibly stronger dimming as they spread outward.

- 2026-12-04 — Mason asks for the no-more-vowels text to curve more.

- 2026-12-04 — Mason asks to move the light effects down while leaving the text in place.

- 2026-12-04 — Mason says the previous downward movement of the rays was not visible; move the light layer farther while keeping the text fixed and the category bar unaffected.

- 2026-12-04 — Mason asks to make the brighter rays longer and double their number.

- 2026-12-04 — Mason asks to lower the no-more-vowels text so the space between it and the board and category bar is balanced.

- 2026-12-04 — Mason asks for the brighter rays to be 1.5 times longer.

- 2026-12-04 — Mason asks for the center rays to be slightly longer, making the light shape taller in the middle like an upward oval.

- 2026-12-04 — Mason asks for a little more length in the center rays and color variation across the light from left to right.

- 2026-12-04 — Mason says the center rays became much too tall; reduce their height while retaining the color variation.

- 2026-12-04 — Mason says the center rays remain far too tall. Cap their visible height and restore the fade that was lost when the colors were added.

- 2026-12-04 — Mason asks for some rays to remain visible above the words rather than cutting off immediately above them.

- 2026-12-04 — Mason likes the improved shape and asks for brighter original rays, with the longer rays in the dim layer becoming dimmer as their length increases.

- 2026-12-04 — Mason asks for the original rays to be much brighter without changing their length.

- 2026-12-04 — Mason asked to revert the latest brightness increase; the v49 cue restores v47 brightness.

- 2026-12-04 — Mason asks to try a broader blue glow concentrated near the ray origin behind the existing rays.

- 2026-12-04 — Mason says the extra glow was not visible. Its center was clipped below the effect area; move it into the visible area and check the rendered result.

- 2026-12-04 — Mason says the visible glow is better and asks for the main rays to curve more.

- 2026-12-04 — Mason says the curved rays look dark. The fade made the visible parts too faint; brighten that fade without changing the ray geometry.

- 2026-12-04 — Mason asked to revert the latest change to the curved ray fade; v54 restores v52.

- 2026-12-04 — Mason also asks to revert the ray-curving change; v55 restores the straight rays and visible glow from v51.

- 2026-12-04 — Mason asks for more darker rays spreading outward at flatter angles.

- 2026-12-04 — Mason asks to make the main center rays smaller so they are visible only beneath the letter boxes.

- 2026-12-04 — Mason marked x=489, y=507 on the desktop mockup as the height both ray layers should reach, just below the board.

- 2026-12-04 — Mason says the ray shape is right and asks to remove the background glare because its color looks odd.

- 2026-12-04 — Mason asks to shorten only the dim rays that extend above the lit rays to the same height, keeping the other dim rays unchanged.

- 2026-12-04 — Mason asked to undo the dim-ray shortening; v61 restores the v59 effect.

- 2026-12-04 — Mason clarified that the dim rays to shorten are the ones near x=433, y=511 of the desktop mockup, above the bright rays; leave the other dim rays alone.

- 2026-12-04 — Mason clarifies that the extra set of rays above the words extends too far; shorten that set while preserving the light rays and the dim rays.

- 2026-12-04 — Mason says the wrong ray layer was shortened and asks to revert that change and shorten the light rays above the words instead.

- 2026-12-04 — Mason confirmed the light rays were the right ones and asks for a rounded top, taller at the center to the point x=488, y=510 on the desktop mockup.

- 2026-12-04 — Mason says the rounded ray transition is too abrupt; soften the upper edge with a gentler variation in ray lengths.

- 2026-12-04 — Mason says the light-ray edge is not curved correctly; reshape the taper as a rounded arc.

- 2026-12-04 — Mason approves the rounded rays and asks for them to appear to move, with their color changing. Preserve the whole-bar green–purple–blue category transition, and verify both animations in the build.

- 2026-12-04 — Mason says the design looks good, but asks to lower the no-more-vowels text only so it nearly touches the farthest light rays.

- 2026-12-04 — Mason approves the text position and asks for slightly longer light rays at the edges so they almost touch the text, while keeping the rounded shape and adding a small text shadow.

- 2026-12-04 — Mason marked x=350, y=586 on the desktop mockup as the desired outer reach of the light rays.

- 2026-12-04 — Mason says the outer rays extended a tiny bit too far; bring them back slightly.

- 2026-12-04 — Mockups agreed. Settle Free Play behavior and complete the gameplay and compatibility plan.

- 2026-12-04 — Mason asks to fix the landing zoom and highlight before continuing gameplay planning. Revised landing mockups await agreement.

- 2026-12-04 — Mason says the highlight does not go around the winning tile correctly. Trace the actual wedge boundaries and keep the full outline visible over neighboring tiles.

- 2026-12-04 — Mason asks that the winning-tile outline reach the tile edges and remain above the adjacent tile.

- 2026-12-04 — Mason asks for the lower edge of the winning highlight to only slightly touch the wheel’s center circle.

- 2026-12-04 — Mason approved the v76 landing highlight, including its edge alignment and slight contact with the center circle.

- 2026-12-04 — Mason chose the protected-choice Free Play if it matches the show. Historical Free Play did: a free vowel, a $500-per-occurrence consonant, or a protected solve attempt; a miss does not end the turn. The show retired this wedge in 2021, but it is included here as requested.

- 2026-12-04 — Mason asks why mobile has a separate wheel box and requests the wheel use the main board instead. Revise mobile spin and landing mockups so the wheel takes over that area.

- 2026-12-04 — Checked GameHub main 5162f938 (1.2.0, SDK 1.1.0). The current Wheel of Fortune package installed in a temporary host checkout, GameHub build passed, and `npm run verify:packages` passed with a locked local archive. No live room was exercised; repeat against the completed change.

- 2026-12-04 — Mason notes that the old board lines remained in the mobile wheel view; remove them during spin and landing.

- 2026-12-04 — Mason likes the double border on mobile; retain it and contain the spinning and zoomed wheel inside its inner line.

- 2026-12-04 — Mason says the mobile layout looks good but the landing zoom is too strong; reduce it while retaining the double border.

- 2026-12-04 — Mason asks to move the mobile landing view upward and make the pointer long enough to reach the wheel pegs.

- 2026-12-04 — Mason says the mobile landing view moved in the wrong direction and the pointer should not be shaped like an arrow; move the view the other way and use a long rounded pointer.

- 2026-12-04 — Mason supplied a wheel reference: the pointer is a tapered flipper above the rim that reaches the small pegs on the outer rim. Check their placement and movement in spin and landing views.

- 2026-12-04 — Mason asks for a more faithful flipper shape and non-circular pegs, centered between the rim edges and aligned with the tile boundaries like the reference.

- 2026-12-04 — Mason clarifies that the pegs should appear circular and each tile has two additional inner pegs between its boundary pegs.

- 2026-12-04 — Mason approved the mobile flipper and peg layout in v85: pegs on the boundaries plus two within each tile. Apply the same arrangement on desktop.

- 2026-12-04 — Mason asks to move the flipper closer to the pegs.

- 2026-12-04 — Mason asks for a slightly shorter flipper so each peg remains fully visible as the flipper meets it.

- 2026-12-04 — Mason says the shortened flipper no longer reaches the peg. Extend it to make contact and draw pegs above the flipper so they remain visible as it hits each one.

- 2026-12-04 — Mason approves the flipper placement and requires it to rotate when each peg passes. Leave sound effects for later and keep the implementation open to adding them.

- 2026-12-04 — Completed the first buildable Spec and moved the remaining live GameHub exercise into verification of the completed change. Baseline package compatibility was checked against host 5162f938; no live room has been tested.

- 2026-12-04 — Mason says the depicted wheel spins too fast. The prior 2.3-second repeating mockup is not a suitable motion target; try a slower, decelerating 8-second spin and settle its timing before review.

- 2026-12-04 — Mason says the 8-second spin is still too fast and should decelerate slightly faster. Try a slower 10-second preview with earlier deceleration.

- 2026-12-04 — Mason prefers the earlier starting speed but says it decelerates too slowly. Try that starting speed with a quicker six-second stop.

- 2026-12-04 — Mason says the wheel should be slower and decelerate much faster; as a medium-spin reference he gives 80% of one revolution over eight seconds. Preview that motion.

- 2026-12-04 — Mason asks for the medium spin to take seven seconds and confirms the flipper should move when it hits each peg; the preview is a timing target and the actual flipper movement is required in the build.

- 2026-12-04 — Mason requested plan review and proposed dragging the wheel with touch or a cursor, with varied spins and the wheel retaining its last shared resting position. Settle this possible scope change before launching that review.

- 2026-12-04 — Mason chose to add dragging, varied motion and a shared resting position; IDEA.md and the Spec now include it. A visible “drag to spin” affordance is a small addition to the already-agreed wheel screen, so no new mockup is needed. The requested plan review should cover the expanded Spec.
- 2026-12-04 — Mason clarified that the button is an automatic-spin suggestion. The plan now describes it as the suggested automatic option alongside manual dragging.

- 2026-12-05 — Plan review completed with no remaining findings. Ready check: machine and hub reachable; Codex preflight passed. The app checks readiness again when build approval is posted.

- 2026-12-05 — T1 first attempt failed npm test twice; retrying with a clarified brief and high effort. An initial xhigh start was stopped before edits to follow the configured escalation order. Its draft interface was not accepted.

- 2026-12-05 — T1 second attempt stopped after repeated TypeScript check failures; clarified the gate setup and raised effort to xhigh for a fresh attempt.

- 2026-12-05 — T2 first attempt failed npm test twice, used an unaccepted draft server interface, and did not capture the built visuals. A fresh attempt will follow the accepted server interface.

- 2026-12-05 — T1 third fresh attempt reached its repeated check-failure guardrail; escalated to Heavy with a sharpened brief. No server attempt has been accepted.

- 2026-12-05 — T1 Heavy attempt passed its gates but reported incomplete regression coverage and a stale-action ambiguity. The next brief specifies a server-issued action revision and retains existing coverage.

- 2026-12-05 — T1 candidate passed checks, but bigger-scout review found missing pre-existing session regressions and overstated concurrency coverage. A fresh brief names those cases and uses the next effort rung.

- 2026-12-05 — T1 Heavy xhigh passed checks and restored named regression cases, but bigger-scout review found it clears cash when all consonants in the hidden phrase have been guessed, rather than when all alphabet consonants have been guessed as the Spec states. Awaiting approval for the next escalation rung.

- 2026-12-05 — Lead authorized Critical for T1 and confirmed cash clears only when the entire consonant alphabet has been guessed; the new brief includes a regression.

- 2026-12-05 — Choice: T1, wheel: ordered distribution of nine cash wedges and three specials.
- 2026-12-05 — Choice: T1, drag: clockwise only, minimum 8 degrees, cap 180 degrees and duration bounds 100–3000 ms.
- 2026-12-05 — Choice: T1, motion: cubic ease-out with medium 288 degrees before alignment.
- 2026-12-05 — Choice: T1, orientation: normalize on landing and restore prior rest on cancellation.
- 2026-12-05 — Choice: T1, reveal: one-second blue tiles and one-second completed-board hold.
- 2026-12-05 — Choice: T1, disconnect: an accepted reveal continues; unapplied spins cancel.
- 2026-12-05 — Choice: T1, revisions: invalidate on accepted actions, presentation transitions, pause/resume and membership callbacks.
- 2026-12-05 — Choice: T1, schemas: reject unknown fields and incomplete drag pairs; retain trimmed case-insensitive solves.
- 2026-12-05 — Choice: T1, Free Play: reuse letter, vowel and solve actions.
- 2026-12-05 — Choice: T1, events: add spin-landed, vowel-purchase and reveal-complete.
- 2026-12-05 — Choice: T1, exports: retain SPIN_VALUES and alias WHEEL_VALUES to the typed wheel.
- 2026-12-05 — Choice: T1, public reads: avoid incidental membership transitions.
- 2026-12-05 — T1 accepted (band: self): 62 tests and type checking passed; alphabet exhaustion and unused absent consonants verified.

- 2026-12-05 — Choice: T3, docs/design.md: condensed interaction design to approved gameplay and synchronization.
- 2026-12-05 — Choice: T3, docs/implementation.md: documented the accepted payload schemas and revision invalidation.
- 2026-12-05 — Choice: T3, README.md: retained a concise summary linking detailed contracts.
- 2026-12-05 — T3 accepted (band: bigger-scout): validation passed; client preview statement is being checked against T2, whose current draft uses the documented bounds.

- 2026-12-05 — T2 second attempt failed npm test twice (one sequential reveal assertion remains), and visual comparisons/animation cadence remain unverified. A clarified xhigh attempt was queued; the hub reports it is waiting for capacity until 2026-12-06 08:21 UTC.

- 2026-12-07 — Resume reconciliation: T1 and T3 commits and reports are present; T2 remains assigned to live worker-12, whose checkout exists at the hub-listed path and has no committed changes yet. T4 awaits the completed client.

- 2026-12-07 — T2 worker-12 stopped after npm test failed twice (52/54 on the second run); visual checks were incomplete and its branch changed PLAN.md outside its ownership. The branch was not accepted. A sharpened fresh brief proceeds at Heavy, the next configured rung.

- 2026-12-07 — T2 Heavy first attempt stopped after one failed test run, mistakenly counting the preceding worker’s failures against its own guardrail. Its partial branch was not accepted. Clarified that two failures are counted within the fresh attempt and raised effort to xhigh.

- 2026-12-07 — T2 Heavy xhigh stopped after the second npm test failure; the worker reports an SVG peg assertion mismatch in the fake DOM and incomplete visual inspection. The candidate was not accepted. Next escalation to Critical requires lead approval.

- 2026-12-07 — Lead approved Critical for T2; the fresh brief specifies a faithful SVG peg test, preservation of regression coverage, and inspection of all approved visual and animation targets.

- 2026-12-07 — Choice: T2, client presentation: monotonic elapsed samples and same-revision request lock.
- 2026-12-07 — Choice: T2, client presentation: first newer spin event starts presentation; public state controls eligibility and reveal.
- 2026-12-07 — Choice: T2, client presentation: drag preview has cancel and automatic controls; board receives focus on submission.
- 2026-12-07 — Choice: T2, client presentation: whole words centered over two broad rows and public letters uppercase.
- 2026-12-07 — Choice: T2, client presentation: first available vowel preselected with explicit confirmation.
- 2026-12-07 — Choice: T2, client presentation: six consonant shortcuts ordered R, S, T, L, N then unused consonants.
- 2026-12-07 — Choice: T2, client presentation: 320 ms elapsed-clock zoom and rim-phase flipper capped at 14 degrees.
- 2026-12-07 — Choice: T2, client presentation: first four players above board and remaining players below with status copy.
- 2026-12-07 — Choice: T2, client presentation: mobile rest preview uses wheel artwork and single-column layout through 850 px.
- 2026-12-07 — Choice: T2, client presentation: two rounded ray layers with 170 and 440 paths, eight-second pulse and 14-second category cycle.
- 2026-12-07 — Choice: T2, client presentation: scoreboard makes game inert and restores previous focus with opener fallback.
- 2026-12-07 — Choice: T2, client presentation: markup-derived fake DOM and controllable monotonic clock for client tests.
- 2026-12-07 — T2 accepted (band: self): independently reran type check and 60 tests; inspected the implementation and browser comparisons. Worker reports the documented visual differences and isolated SDK fixture scope; live host remains T4.

- 2026-12-07 — T4 first attempt passed host build and package verification on GameHub 5162f938, SDK 1.1.0, but browser checks failed twice before gameplay on masked room code and randomized first player. Fresh brief addresses both and raises effort to xhigh.

- 2026-12-07 — T4 Standard xhigh passed package and host checks, but both browser runs failed before gameplay because active-player detection did not succeed. Fresh Heavy brief requires distinguishing fixture error from a reproducible host/client defect, and retaining diagnostic artifacts.

- 2026-12-07 — T4 Heavy diagnosed the player marker failure as a case-sensitive fixture comparison against CSS-uppercase text. Its retry reached reconnect and two spectators but failed before gameplay; the next fresh brief specifies normalized labels and raises effort to xhigh.

- 2026-12-07 — T4 Heavy xhigh passed package and host checks and reached live drag, pause/resume, reveal and vowel announcement; two browser failures stopped it. Two captures 1.22 seconds apart show the same A reveal step, requiring focused diagnosis. Special wedges, automatic spin, solve and no-vowels remain unchecked; Critical escalation requires lead approval.

- 2026-12-07 — No-vowels cue visual correction: compared updated desktop 1280×800 and mobile 390×844 Chromium captures side by side with the approved v72 mockups. Adjusted the message scale and position, widened and brightened the two ray fans, and tuned separate mobile placement. T4 live-host verification remains blocked; this visual pass used the committed mounted-client fixture.

### Pause checkpoint — 2026-12-07

- Paused at feature HEAD `4ad6be7` after Mason requested an immediate stop for usage. No workers are live; T2 workers 12–15 and T4 workers 16–19 are stopped. The lead and this sub-lead are the only live sessions. No worker changes are pending in a live checkout.
- Accepted implementation on the feature branch: T1 server/gameplay and regressions, T2 client presentation, and T3 documentation. T4 remains blocked. The last T4 candidate is `e5af61b` in worker-19's branch and is unmerged; earlier reports/branches are `03449ee` (worker-16), `160f5a1` (worker-17), and `a3aeedb` (worker-18). Their reports are under `docs/plans/wheel-gameplay/reports/T4.md` on their respective branches; the latest diagnostic report says the live browser fixture failed before fully completing verification. Do not treat any of these candidates as accepted.
- Verified so far: package `npm run check`, 60 tests, and `npm pack --dry-run`; disposable GameHub main `5162f938dcfe0a8ca20024a7803c877df1d1d96b`, SDK 1.1.0, `npm run build` and `npm run verify:packages`. Live browser attempts reached drag, pause/resume, reconnect, spectators, a cash reveal and paid-vowel announcement, then failed the reveal-step assertion. The two screenshots about 1.22 seconds apart showing the same A step still require diagnosis. Special wedges, automatic spin, solve and live no-vowels behavior remain unverified.
- No-vowels feedback: Mason saw a mismatch against approved v72, especially the effect. Commits `8188af7`, `24f1e23`, and `4ad6be7` prioritize this cue. Actual Chromium mounted-client captures at 1280×800 and 390×844 were compared side by side with the approved desktop/mobile v72 mockups. The correction moves and resizes the curved message so it clears the category bar, and broadens/brightens the layered rays; mobile placement is adjusted independently. The latest screenshots were posted as paired image cards in the thread; comparison files are `/tmp/w15/compare-desktop-no-vowels.png` and `/tmp/w15/compare-mobile-no-vowels.png`. These are mounted-client fixture captures, not live-host captures.
- Preserve the four existing untracked v12/v13 no-vowels mockup drafts; they were not edited or committed.
- Resume steps: (1) inspect this checkpoint and `reports/T4.md` on worker-19's branch; (2) diagnose whether the stalled reveal is a fixture timing assertion or client defect using its screenshots/state evidence; (3) complete the live GameHub room checks, including special outcomes, automatic spin, solve and no-vowels cue; (4) rerun package/host checks if any code changes; (5) finish T4 acceptance and build verification, then send the lead the final commit/result. Do not resume automatically until Mason or the lead requests it.

### Safe shutdown checkpoint — 2026-12-07 (Mason requested no further work)

- Current source edits are committed and preserved: `public/client.js` at `8188af7`, with cue styling in `public/style.css` included in `24f1e23`; the visual comparison note is in `4ad6be7`. Latest branch HEAD before this checkpoint: `2e97cf7`.
- Mason asked to stop pursuing the remaining v72 image/CSS mismatch for now. Do not make further visual edits or start workers/checks during this pause. The paired desktop/mobile comparisons are already attached to the thread; resume the v72 investigation only if requested.
- T4 is still blocked. Latest worker-19 report commit `e5af61b` is unmerged. Package checks and GameHub build/package verification passed against `5162f938` / SDK 1.1.0. The live-browser run still has an unresolved reveal timing assertion; special wedges, automatic spin, solve and live no-vowels remain unverified.
- `wc.js session list` at this checkpoint showed all workers stopped; only lead-4 and sub-lead-2 were live. Four untracked mockup drafts remain untouched: desktop/mobile no-vowels v12 and v13.
- Resume only on an explicit request. First inspect this section and `reports/T4.md` from worker-19's branch, then decide whether to diagnose reveal timing and complete the listed T4 room checks. Current code edits are already committed; preserve them while resuming.

### Resume checkpoint — 2026-12-14

- Reconciled session list: previous workers stopped, no live or waiting worker; T1–T3 remain done and T4 blocked. Four untracked mockup drafts are untouched.
- `f2142b7` corrects the stale no-vowels ray-count test without visual edits. Package check and 60 tests pass; pack dry run, GameHub build and package verification pass on host `5162f938` / SDK 1.1.0.
- Live rooms exercised drag, automatic spin, pause/resume, reconnect, spectators, A/M reveals, Bankrupt, Lose a Turn, Free Play, shared position, no-vowels visibility and a separate successful solve. The full live gate still fails intermittently at a timed reveal assertion; a subsequent O failure and the old ray count assertion were confirmed fixture issues. No product defect is established. See `reports/T4-resume.md` for evidence and remaining checks. Full independent verification remains outstanding.

### Reveal follow-up — 2026-12-14

- Session reconciliation found no live workers; an orphaned scratch browser run completed and was collected. Prior T4 candidate branches were not accepted. The four untracked mockup drafts remain untouched.
- A boundary-crossing regression exposed a real reveal scheduling race; `bad284d` fixes it and `f5f5c96` adds the reproducing test. The original A screenshot failure is not conclusively attributed to the race. Type checking, 61 tests, package dry run, current GameHub build and package verification passed.
- A full deterministic live-room run and a separate mobile touch-drag smoke passed. The reusable browser check and test-only host preload are committed. See `reports/T4-reveal-followup.md` for exact coverage and limits. A subsequent live mobile touch spin sampled deflection at all 36 peg positions, and the saved full-room test passed again. T4 checks are accepted; full independent build verification remains outstanding because this session cannot dispatch a verifier.

- 2026-12-14 — T4 accepted after live integration and all-peg samples. Full verification is pending a permitted independent verifier; see COMPLETION.md.
