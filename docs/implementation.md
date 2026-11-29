# Wheel of Fortune Implementation Notes

## Implementation scope

This package implements the Wheel of Fortune GameHub plugin, authoritative rules, server session lifecycle, package identity, and server tests. The browser board is retained from the tracked starter as scaffolding for T2 and is not the final client implementation.

## Source map

| Responsibility | Source |
| --- | --- |
| Identity, rules, manifest | [src/definition.ts](../src/definition.ts) |
| Rules, state transitions, phrase list | [src/engine.ts](../src/engine.ts) |
| Session actions, lifecycle, countdown | [src/session.ts](../src/session.ts) |
| Plugin export | [src/index.ts](../src/index.ts) |
| Server rules tests | [src/engine.test.ts](../src/engine.test.ts), [src/session.test.ts](../src/session.test.ts) |
| Browser scaffold, to be replaced | [public/client.js](../public/client.js), [public/template.html](../public/template.html), [public/style.css](../public/style.css) |

## Authoritative state and viewer-safe state

The engine stores the phrase and category, room-order players, scores, connection/left flags, current turn, phase, pending spin, guesses, revealed letters, and result. `publicState` returns a masked phrase and all shared gameplay fields, never the answer field. Spin result events contain only the acting player and point value; letter events contain the guessed letter, hit count, and points earned; solution events reveal only whether the attempt was correct. The completed public state reveals the phrase through the mask becoming complete.

## Actions and validation

`spin` accepts no client-selected result: the session uses the GameHub server random source to choose one of four point values. The following `guess-letter` action accepts one ASCII letter not previously guessed. A correct guess scores each occurrence and retains the turn; a miss advances to the next connected, nonremoved player. `solve` accepts a nonempty phrase of at most 120 characters; comparison trims outer whitespace and ignores case. Correct solutions add 1,000 points and finish; incorrect solutions pass the turn. The engine rejects spectators, disconnected/removed members, noncurrent players, wrong phases, malformed values, duplicates, and unsupported actions without changing state.

## Timers, pause, and completion

The ordinary win or tie display uses a 15-second timer. It starts after broadcast, uses the SDK context clock to account for elapsed time, pauses with the session, resumes with remaining duration, and is cleared on disposal. If every player is permanently removed, the session broadcasts the no-winner result and finishes immediately. `finish` is called with a single winner ID only for a sole winner; ties and no-winner completions use `winnerId: null`. There is no game-level busy lock or turn timer.

## Reconnects, removal, and host lifecycle

Disconnecting the active player clears their pending spin and selects the next connected player. If all players are temporarily offline, the current turn is null and the session waits; the first returning eligible player begins a fresh turn. Reconnection can remap a member ID while preserving score, room order, and turn identity. Permanent removal retains the player's displayed score and marks them as having left, excludes them from winning, and advances an active turn. Removing all players completes without a winner. Disconnect, reconnect, and removal callbacks during a completed result display do not revise its winner or scores. Pause and resume follow the SDK lifecycle, and actions are rejected while paused or after completion.

## SDK and platform integration

The package uses `@masonf539/game-sdk` 1.0.1 for development and declares the template-compatible peer range `^1.0.1 || ^1.1.0-beta.0`. The manifest enables GameHub chat, allows 2–8 players, and uses the embedded client contract. Room membership, spectators, random values, events, state broadcasts, finish, and lifecycle all use SDK callbacks. The SDK does not expose per-player ping measurements, so the client must use supplied real measurements when available and otherwise show the specified fallback. No platform changes are included.

## Verification

Engine tests cover spin scoring, missed turns, solutions, privacy, invalid actions, reconnects, removal eligibility, and completion. Session tests cover package manifest validation, use of server randomness, public state privacy, role/turn checks, pause, reconnect, and disposal. Required commands and their captured output are recorded in `docs/plans/wheel-of-fortune/reports/T1.md`. The locally packed GameHub install and browser integration are outside this task's validation commands.

## Known limitations and unresolved decisions

The public client remains starter scaffolding until T2. The SDK has no per-player ping telemetry, so ping values can only be displayed if GameHub supplies them through client-visible member data.
