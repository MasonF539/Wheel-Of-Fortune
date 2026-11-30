# Wheel of Fortune Implementation Notes

## Implementation scope

This package implements the Wheel of Fortune GameHub plugin, authoritative rules, server
session lifecycle, and browser game board. The board uses GameHub's embedded client context
for actions, chat, spectator updates, and notifications; it does not open a separate
connection.

## Source map

| Responsibility | Source |
| --- | --- |
| Identity, rules, manifest | [src/definition.ts](../src/definition.ts) |
| Rules, state transitions, phrase list | [src/engine.ts](../src/engine.ts) |
| Session actions, lifecycle, countdown | [src/session.ts](../src/session.ts) |
| Plugin export | [src/index.ts](../src/index.ts) |
| Client rendering and interactions | [public/client.js](../public/client.js), [public/template.html](../public/template.html), [public/style.css](../public/style.css) |
| Server rules tests | [src/engine.test.ts](../src/engine.test.ts), [src/session.test.ts](../src/session.test.ts) |
| Client behavior tests | [src/client.test.ts](../src/client.test.ts), [tests/browser-client.cjs](../tests/browser-client.cjs) |

## Authoritative state and viewer-safe state

The engine stores the phrase and category, room-order players, scores, connection/left flags,
current turn, phase, pending spin, guesses, revealed letters, and result. `publicState` returns
a masked phrase and all shared gameplay fields, never the answer field. Spin result events
contain only the acting player and point value; letter events contain the guessed letter, hit
count, and points earned; solution events reveal only whether the attempt was correct. The
completed public state reveals the phrase through the mask becoming complete.

## Actions and validation

`spin` accepts no client-selected result: the session uses the GameHub server random source to
choose one of four point values. The following `guess-letter` action accepts one ASCII letter
not previously guessed. A correct guess scores each occurrence and retains the turn; a miss
advances to the next connected, nonremoved player. `solve` accepts a nonempty phrase of at most
120 characters; comparison trims outer whitespace and ignores case. The engine rejects
spectators, disconnected/removed members, noncurrent players, wrong phases, malformed values,
duplicates, and unsupported actions without changing state.

## Client behavior

The board renders player cards, masked word groups with visible punctuation, phase-appropriate
spin/letter/solve controls, chat, and spectator updates. It sends actions through
`submitAction`, sends chat through `sendChat`, and consumes the SDK's `chat-message` and
`spectators` platform events. While mounted, it scopes two host Settings adjustments to
temporary body classes: the plugin stylesheet reveals the host label on mobile, and the
scoreboard-open class dims the host control until dismissal. The client removes both classes
on unmount; its rules do not target the host Settings dialog.

The scoreboard opens as a modal from the shared panel, moves focus to its close button,
restores focus on dismissal, and marks the scoreboard panel as selected. Plain Tab closes the scoreboard regardless of how it was opened; Shift+Tab navigates within
the modal without closing it. The shortcut is registered only while mounted. Modified or
already-handled keystrokes, text/editable targets, other dialogs, and targets outside the game
retain normal navigation.

The scoreboard displays a finite `pingMs` value if the host includes one in player data. The
pinned GameHub SDK's `GameMember` type has no ping field or per-player ping event, so the normal
current-SDK view shows the accessible separated-plug fallback. No measurement is inferred.

## Timers, pause, and completion

The ordinary win or tie display uses a 15-second timer. It starts after broadcast, uses the SDK
context clock to account for elapsed time, pauses with the session, resumes with remaining
duration, and is cleared on disposal. If every player is permanently removed, the session
broadcasts the no-winner result and finishes immediately. `finish` is called with a single
winner ID only for a sole winner; ties and no-winner completions use `winnerId: null`. There is
no game-level busy lock or turn timer.

## Reconnects, removal, and host lifecycle

Disconnecting the active player clears their pending spin and selects the next connected
player. If all players are temporarily offline, the current turn is null and the session
waits; the first returning eligible player begins a fresh turn. Reconnection can remap a member
ID while preserving score, room order, and turn identity. Permanent removal retains the
player's displayed score and marks them as having left, excludes them from winning, and
advances an active turn. Removing all players completes without a winner. Disconnect,
reconnect, and removal callbacks during a completed result display do not revise its winner or
scores. Pause and resume follow the SDK lifecycle, and actions are rejected while paused or
after completion.

## SDK and platform integration

The package uses `@masonf539/game-sdk` 1.0.1 for development and declares the template-
compatible peer range `^1.0.1 || ^1.1.0-beta.0`. The manifest enables GameHub chat, allows 2–8
players, and uses the embedded client contract. Room membership, spectators, random values,
events, state broadcasts, finish, and lifecycle all use SDK callbacks. The SDK does not expose
per-player ping measurements; the UI displays the specified fallback unless the host supplies
a real value with player data. No platform changes are included.

## Verification

Engine and session tests cover scoring, guesses, privacy, invalid actions, reconnects, removal,
pause, completion, and disposal. Client tests use a small DOM stand-in to cover action controls,
chat and spectator events, scoreboard ping/fallback and focus, keyboard scope, and listener
cleanup. `tests/browser-client.cjs` drives a disposable GameHub room with two players and two
spectators to check the board controls, shared chat, scoreboard, no-ping display, keyboard
focus, phrase solve, and unmount cleanup. It writes four mockup-sized screenshots plus desktop
and mobile spectator screenshots to `WOF_SCREENSHOT_DIR`.
