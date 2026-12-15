---
slug: gameplay-testing-fixes
status: planning
created: 2026-12-15
---

# Fix issues found while playing

**Idea:** `IDEA.md`

## Open Questions

### Q1: How should scores work across phrases?
- **Context:** The current game ends after one phrase. A multi-phrase game needs a winner across rounds.
- **Options:** Keep a running total across phrases; reset scores for each phrase.
- **Recommendation:** Keep a running total and name the highest scorer at the end.

## Watch List

| # | Noticed | What needs looking into | Raised to user? | Outcome |
|---|---------|-------------------------|-----------------|---------|
| 1 | Game end was not observed in testing | Find why completion is not reaching the host and test the full game flow. | No | Open |
| 2 | Windows layout was unusually small | Reproduce the host layout and identify the source of the sizing and title spacing. | No | Open |
| 3 | Wheel speed and automatic spin | Check synchronization, input handling, and accessibility alongside the new behavior. | No | Open |

## Decision Log

| # | Decision | Rationale | Source |
|---|----------|-----------|--------|
| 1 | Use thorough planning. | Plan and review the complete set of fixes. | user |

## Spec

- Match the approved no-vowels references at `docs/plans/wheel-gameplay/artifacts/mockup-desktop-no-vowels-v72.html` and `docs/plans/wheel-gameplay/artifacts/mockup-mobile-no-vowels-v72.html`.
- Make hand spins reflect their speed; automatically spin after a couple of seconds without a hand spin, and remove the auto-spin button.
- Give chat room for messages and show the local player's messages on the left, others on the right.
- Allow setting how many phrases are played and finish the game after that number.
- Fix the extra space under the consonant box during a spin, and the main game area's title spacing and small Windows size.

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
