---
slug: spinning-wheel
status: verifying   # planning | ready-for-review | approved | implementing | verifying | done
created: 2026-11-29
# adopted-from: <path>   # only when adopted from an external document; omit otherwise
---

# Spinning wheel

**Idea:** `IDEA.md` — what this is for and why, in plain language. Read it first; it is
the north star this plan serves. Goal and Constraints live there, not here, so they don't
get buried as this file grows.

## Open Questions

Ordered by leverage; discussed one at a time. A settled question moves to the Decision
Log and is deleted from here.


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
| 1 | Use thorough planning. | Cover the complete wheel change. | user |
| 2 | Zoom in and highlight the winning tile after the wheel stops. | Requested alongside idea confirmation. | user |
| 3 | Keep spins player-triggered; do not add automatic spins. | Mason chose to ignore automatic spins. | idea-change |
| 4 | Present the server-selected result to all viewers, with reduced-motion support. | Preserve game integrity and accessibility. | defaulted |
| 5 | Use desktop spin v2 and win v5, and mobile spin v2 and win v5. | Mason agreed to the updated screens. | user |

## Spec

- Keep the existing player-triggered spin-or-solve rules, server-selected values and scoring; do not introduce automatic spins or a roulette ball. The wheel is presentation of the authoritative result, never a source of game randomness.
- During a spin, replace the phrase display in its board with a large, colorful wheel using the existing cash values. Arrange labeled wedges and perimeter pegs, with a fixed pointer that visibly clicks over the pegs. Stop with the server-selected amount under the pointer, zoom in and highlight the winning tile, then return to the phrase display. Preserve the result for the letter guess and announce it accessibly. Match the agreed mockups for desktop and mobile, except their helper copy: all unused letters including vowels are valid and solving is available before spinning, as in the existing rules.
- All players and spectators who receive the same spin should see its presentation; avoid duplicate animations when both event and state deliver the result. Handle late joining, reconnection, interruption, pause and unmount without stale animations, hiding the phrase indefinitely or showing a wrong result. Do not reveal the hidden phrase. Keep the letter controls unavailable until the landing and highlight have finished; enforce this on the server as well as in the client. Publish a unique spin identity and timing sufficient for viewers to derive the current presentation, including reconnects and pause/resume. Use a four-second spin followed by a one-second highlighted landing, then enable guessing and restore the phrase. A late viewer sees the current stage or the completed result, not a fresh full spin. Cancel the presentation if the server discards the pending spin. Respect reduced-motion preferences, retaining a clear result without requiring animation. Keep keyboard controls and existing scoreboard and chat behavior.
- Validate on Node 24 with `npm install`, `npm run check`, `npm test`, `npm pack --dry-run`, and the existing live GameHub browser exercise where available. Add meaningful coverage for authoritative landing values, event/state ordering, spin completion and interruption, reduced motion and responsive presentation.

```mermaid
flowchart TD
  A[Player starts a spin] --> B[Server selects the cash amount]
  B --> C[Wheel spins in the phrase box]
  C --> D[Winning wedge is highlighted]
  D --> E[Phrase returns and player can guess a letter]
```

### Mockups

- `artifacts/mockup-desktop-spin-v2.html` — spinning, 1280 × 800.
- `artifacts/mockup-desktop-win-v5.html` — winning wedge, 1280 × 800.
- `artifacts/mockup-mobile-spin-v2.html` — spinning, 390 × 844.
- `artifacts/mockup-mobile-win-v5.html` — winning wedge, 390 × 844.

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

**Lanes:** gpt / configured reviewer; cross-family: no.

Written for every round, including one where the table below stays empty. The table gets a row
per finding, so a clean round would otherwise leave no record of which gate ran — which is the
round where knowing it matters most.

<!-- Round 2+: list what changed since the previous round; that list scopes the reviewers. -->

**Changed since Round N-1:** n/a (first round — whole Spec in scope)

| Lane | Reported | Finding | Lead verdict | Resolution |
|------|----------|---------|--------------|------------|
| gpt | minor | Mockup helper text conflicts with valid letters and solving before spinning. | upheld | Preserve the existing rules and correct the helper text. |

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
| T1 | tricky: Implement authoritative timed wheel presentation and responsive screens | src/, public/, tests/, package files as needed; own report | heavy / gpt-6.1-terra retry (stale state and premature highlight found in review) | wc-d65d8ea2b070-worker-3 | Node 24: npm install, npm run check, npm test, npm pack --dry-run; live browser exercise where available | done |

Session id = the `thread_id` of a `codex exec` lane, so remediation can resume it.

## Log

Free-form running notes: deviations discovered mid-implementation, scope events,
anything a future session needs that fits nowhere above.

Ready check: machine service reachable, no project tool problems, and Codex preflight passed.

- 2026-11-29 — T1 first attempt failed: npm test twice; retry brief sharpened, effort raised to xhigh. Node 24 and visual comparison remain required.

- 2026-11-29 — T1 retry rejected after self review: stale same-sequence state can revive a cancelled presentation and winning wedge highlights before landing. Node 24 checks passed; retry escalated to heavy with specific reproductions.

- 2026-11-29 — Choice: T1, wheel sectors: twelve wedges, with each amount repeated three times and a matching wedge selected by sequence.
- 2026-11-29 — Choice: T1, session identity: UUID spin identifiers and completed spin retained until a guess.
- 2026-11-29 — Choice: T1, timing: clients derive the four-second boundary from server elapsed time; the server broadcasts at five seconds.
- 2026-11-29 — Choice: T1, reduced motion: show the static landing immediately while retaining the five-second server guess lock.
- 2026-11-29 — Choice: T1, client ordering: use the monotonic spin sequence as a cancellation tombstone.
- 2026-11-29 — T1 accepted (band: self): independently reviewed the diff and ran Node 24 install, check, 39 tests, and package dry-run; browser screenshots compared with mockups. Live GameHub URL not configured.

- 2026-11-29 — Choice: R1, landing style: solid #bdd16d fill; 9px rounded outline.
- 2026-11-29 — Choice: R1, screenshot fixture: $750 landing, two players.
- 2026-11-29 — R1 accepted (band: scout): Node 24 check and 39 tests passed; compared landing screenshots.

- 2026-11-29 — Choice: R2, pointer timing: 160ms one-shot clicks scheduled at rounded-up crossings; missed crossings collapse to one click.
- 2026-11-29 — Choice: R2, motion: reset on pause or reduced motion and resume at the next crossing; restart rotor at current elapsed time on render.
- 2026-11-29 — Choice: R2, tests: independently invert easing and use integer-millisecond deadlines.
- 2026-11-29 — R2 accepted (band: scout): Node 24 check and 42 tests passed independently.

- 2026-11-29 — Choice: R3, lens orientation: winning sector centered under pointer, preceding and following sectors on left and right.
- 2026-11-29 — Choice: R3, lens labels: show neighboring values and retain the larger central result.
- 2026-11-29 — R3 accepted (band: scout): Node 24 check and 43 tests passed independently; starter captured desktop and mobile landing comparisons in Chromium.

- 2026-11-30 — Choice: R4, label angles: use the v5 mockup's twelve-angle sequence and offset it by the authoritative landing rotation.
- 2026-11-30 — R4 accepted (band: scout): Node 24 check and 44 tests passed independently; desktop and mobile landing screenshots compared with mockups.
