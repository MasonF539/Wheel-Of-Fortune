---
slug: wheel-gameplay
status: planning
created: 2026-12-03
---

# Improve the wheel and turns

**Idea:** `IDEA.md`

## Open Questions

None currently.

## Watch List

| # | Noticed | What needs looking into | Raised to user? | Outcome |
|---|---------|-------------------------|-----------------|---------|
| 1 | GameHub and related projects were updated. | Check the latest host and SDK compatibility and Loaded Roulette's zoom. | Yes | Loaded Roulette’s zoom was reviewed. GameHub main 5162f938 uses SDK 1.1.0; the current game package built and passed GameHub’s package verification in a temporary checkout. A live two-player test and a repeat with the finished change remain. |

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

## Spec

Work in progress; see the confirmed idea and map.

Free Play uses the show’s historical protected choice: the player may call a consonant for $500 per occurrence, call a free vowel, or attempt to solve. A wrong letter or solve does not end the turn. It is a one-action protection, not a held item. Sources: https://www.gameshows.com/wheel-of-fortune/how-to-play and https://newrepublic.com/article/116732/wheel-fortune-strategy-how-win-gameshow; protected solve also described at https://wofgamerrecap.blogspot.com/2014/04/how-to-play.html.

### Mockups

Agreed visual target: desktop and mobile `mockup-{desktop,mobile}-{spin,landing,vowel,reveal}-v24.html` (1280 × 800 desktop; 390 × 844 mobile), with desktop landing superseded by `mockup-desktop-landing-v76.html`, mobile spin and landing superseded by `mockup-mobile-{spin,landing}-v88.html`, and `mockup-{desktop,mobile}-no-vowels-v72.html` at the same respective sizes, all under `docs/plans/wheel-gameplay/artifacts/`. The ray and category animations must be exercised in the build; static frames do not establish their timing. The no-vowels v72 effect supersedes the earlier cue mockups.

## Accepted Risks

| Risk | Why accepted | Round |
|------|--------------|-------|

## Check Once Built

| # | What to check | Round |
|---|---------------|-------|

## Review Rounds

## Prior Work

| Spec item | State | Evidence (file:line) | Confidence |
|-----------|-------|----------------------|------------|

## Implementation Tasks

| # | Objective | Ownership boundary | Lane | Session id | Validation | Status |
|---|-----------|--------------------|------|-----------|------------|--------|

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
