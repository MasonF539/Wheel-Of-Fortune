# Wheel of Fortune Implementation Notes

## Package and source map

This private GameHub plugin implements the phrase-game engine, server session lifecycle, and embedded browser client. The client uses the host SDK context for actions, chat, spectators and notifications; it does not open another connection.

| Responsibility | Source |
| --- | --- |
| Identity, rules, manifest | [src/definition.ts](../src/definition.ts) |
| Typed wheel, rules, state transitions, phrase list | [src/engine.ts](../src/engine.ts) |
| Action validation, event/state broadcast, lifecycle and clocks | [src/session.ts](../src/session.ts) |
| Plugin export | [src/index.ts](../src/index.ts) |
| Client rendering and interactions | [public/client.js](../public/client.js), [public/template.html](../public/template.html), [public/style.css](../public/style.css) |
| Engine and session tests | [src/engine.test.ts](../src/engine.test.ts), [src/session.test.ts](../src/session.test.ts) |
| Client tests | [src/client.test.ts](../src/client.test.ts), [tests/browser-client.cjs](../tests/browser-client.cjs) |

## Engine and public state

The engine privately stores the phrase and category, seated players and scores, phase, turn, guesses, pending choice, spin and reveal clocks, and result. `publicState` omits the answer and internal completion flag. It returns detached state objects so consumers cannot mutate engine state through a snapshot. Before completion, the masked phrase shows punctuation and spaces but only already-revealed letters. `noMoreVowels` is a boolean and does not disclose which vowels remain.

The public state includes `revision`; `choice` (`null`, `cash`, `vowel`, or `free-play`); `pendingSpin`; typed `wheel`; current `spin`/`spinSequence`; current `reveal`/`revealSequence`; normalized shared `wheelAngle`; pause state; viewer-specific `canAct`/`canGuess`; players, turn, phase and result. The 12-entry wheel order is $250, $500, Bankrupt, $750, $1,000, Lose a Turn, $250, $750, Free Play, $500, $1,000, $750. Wedges use `{type:"cash",value}` or a special discriminant (`bankrupt`, `lose-turn`, `free-play`). `WHEEL` is the shared typed table; `WHEEL_VALUES` aliases it, and `SPIN_VALUES` retains the cash denomination export.

## Actions and revision protocol

Actions use SDK envelopes `{type, payload}`. Every gameplay payload must contain the safe integer `revision` from the latest authoritative state. The exact action shapes are:

| Action | Other fields | Accepted phase and effect |
| --- | --- | --- |
| `spin` | Optional pair `dragDistanceDegrees`, `dragDurationMs` | Ordinary choices; starts one server-selected spin |
| `buy-vowel` | None | Ordinary choices with at least $250 and an unguessed vowel in the phrase; announces purchase |
| `guess-letter` | `letter` | Landed cash or Free Play; unused consonant only |
| `choose-vowel` | `letter` | Announced purchase or Free Play; unused vowel only |
| `solve` | `phrase` | Ordinary choices or landed Free Play |

Payloads reject unknown fields, malformed data, unsupported actions, missing or stale revisions, wrong actors, spectators, disconnected actors, paused sessions and wrong phases. A rejection changes no gameplay state or revision, emits no event, broadcasts no state and consumes no random wheel draw. The client does not send a wedge, index, value, or another player's identity. It restores a rejected local drag to the authoritative `wheelAngle`; a cancelled or subthreshold pointer gesture submits nothing.

Accepted actions execute synchronously and increment revision once. Landing and reveal completion each increment it once. Pause/resume and processed membership callbacks also invalidate older revisions. This makes concurrent actions from the same revision compete for one acceptance, including replay after a full cycle of turns. The client must use the latest broadcast state after rejection rather than generating a revision or retrying an old intent. Snapshot reads do not run transitions or draw randomness.

The engine's wheel-index injection is only for trusted server/test use. The session calls `context.randomInteger(12)` only after validating the spin action; phrase selection continues to use `context.randomInteger(22)`.

## Spin, landing and shared orientation

The session assigns each spin a UUID, monotonically increasing sequence, selected typed wedge, player, start/elapsed/pause clocks, stage and trajectory parameters. The spin runs for 7,000 ms and the landing for 1,000 ms. A clock reaching 8,000 ms does not unlock actions until the server processes the landing transition and broadcasts the new state/revision. No score or special effect is applied while spinning or landing.

Angles are clockwise degrees. Wedge index `i` centers at `(-30*i-15) mod 360`. The server chooses the result independently from the submitted drag. A drag must provide both finite clockwise distance and duration; accepted distance is clamped to 8–180 degrees and duration to 100–3000 ms. Automatic spin omits both, using the medium strength path. The trajectory uses cubic ease-out over seven seconds, a nominal 180–396 degrees of remaining travel (288 degrees at medium strength), then bounded forward correction to align the chosen wedge. Client preview uses the same bounds and formula so the pointer drag transitions continuously into authoritative motion. Final `wheelAngle` is normalized and committed only on landing.

`wheelAngle` persists across turns, misses, special results, pause and reconnect. Unlanded cancellation preserves the previous rest angle. Pause freezes elapsed time; resume shifts the clock rather than restarting the animation. Late viewers reconstruct the current frame from state and elapsed time. Spin IDs and sequences prevent stale events from replaying or applying an outcome twice. A disconnect or turn change before landing cancels the unapplied result; reconnect does not revive it.

## Scoring, vowel choices and reveal clocks

A cash consonant earns its wedge value for each occurrence; a hit keeps the turn, a miss passes. If all 21 consonants have already been guessed, the cash result is cleared after landing and the active player returns to ordinary choices. An unused consonant absent from the phrase remains legal. Bankrupt clears current game winnings and passes; Lose a Turn passes without clearing winnings. These effects apply exactly once after landing, with pause delaying them.

`buy-vowel` announces the purchase without charging. A valid `choose-vowel` charges exactly $250 once, reveals all occurrences, and retains the turn on a hit; a miss passes after payment. A free-play vowel has no charge. Invalid/repeated letters do not charge or consume a choice. Free Play supports one consonant at $500 per occurrence, one free vowel, or one solve; a valid letter or solve consumes the protection, and an incorrect Free Play action retains the turn. A normal wrong solve passes; a correct solve uses the existing $1,000 bonus and completes immediately.

A reveal identity includes sequence, player, the already-selected letter, ordered board positions, start/pause clocks, elapsed time and one-second step duration. It never includes the phrase or an unguessed letter. For each matching position, the tile is blank blue for the first second and then displays its letter; the next position begins its blue step. `maskedPhrase` reflects only completed reveal steps. The fully revealed board holds for one additional second before gameplay unlocks or a final-letter win is completed. Pause freezes both steps and hold. Authoritative state clocks let late joiners and reconnects render the same partial reveal. An accepted letter's score/payment and reveal are committed once; a later disconnect does not undo them.

## Events, ordering and completion

Events precede their corresponding state broadcast and are informational. Consumers reconcile against state and presentation identities; they never score, charge or pass a turn from an event. Events are:

| Event | Payload |
| --- | --- |
| `spin-result` | Full initial spin (`elapsedMs: 0`, `stage: "spinning"`) |
| `spin-landed` | Spin id/sequence/player, typed wedge, index and resting angle |
| `vowel-purchase` | Player id; public state retains `choice: "vowel"` for late viewers |
| `letter-guessed` | Player, selected letter, hit count, points, optional spin/reveal identities |
| `reveal-complete` | Reveal id and sequence |
| `solution-attempted` | Player id and correctness; never submitted text |

Disconnected players are skipped. If everyone is offline, the session remains in play with no current player until an eligible player returns. Identity replacement preserves seating and score. Removed players keep their displayed score but cannot win; removing all players completes without a winner. A completed result remains stable during the result display. The existing 15-second finish timer pauses/resumes with the session and calls host `finish` once. Disposal clears spin, reveal and result timers and makes subsequent callbacks inert. Lifecycle remains `{isPaused,isBusy:false}`.

## SDK and host compatibility

The package declares `@masonf539/game-sdk` 1.0.1 as its development dependency and peer range `^1.0.1 || ^1.1.0-beta.0`. Its manifest uses the embedded-client contract and enables GameHub chat for 2–8 players. Room membership, spectators, randomness, event/state broadcasts, finish and lifecycle callbacks are provided by the SDK. The SDK's `GameMember` type does not include per-player ping or a ping event; the scoreboard uses the supplied finite `pingMs` value when present, otherwise its disconnected-plug fallback.

The completed package was installed from a locked local archive into a disposable GameHub checkout at main commit `5162f938dcfe0a8ca20024a7803c877df1d1d96b` (host 1.2.0, SDK 1.1.0). Host build, `verify:packages`, and live multi-player browser checks passed; see `docs/plans/wheel-gameplay/reports/T4-reveal-followup.md` in the source repository for coverage and limits. No GameHub host changes are included.

## Local verification

Run `npm run check`, `npm test`, and `npm pack --dry-run` from the package root. See the gameplay plan's T1 and T3 reports for command output. T4 records the host commit, SDK version and any environment limits for integrated compatibility validation.
