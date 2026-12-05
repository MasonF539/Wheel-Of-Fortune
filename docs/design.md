# Wheel of Fortune Design

Wheel of Fortune is a shared phrase game for 2–8 players. Players take turns spinning a twelve-wedge wheel, buying vowels, guessing consonants, or solving the phrase. The server owns the phrase, outcome selection, score changes, turn order and presentation clocks.

## Game mechanics

At game start, the server selects one bundled category and phrase. Scores begin at zero, and room order determines seating and turn order. A player can solve during ordinary turn choices. A correct solve earns the existing $1,000 bonus, reveals the phrase and completes the game; a wrong solve passes the turn. The highest score wins, and tied high scores share the win.

The wheel has twelve equal-probability wedges in a shared order: $250, $500, Bankrupt, $750, $1,000, Lose a Turn, $250, $750, Free Play, $500, $1,000, $750. Cash results are typed cash outcomes, not special outcomes represented as dollar amounts. A normal spin requires one unused consonant. A hit scores the wedge amount per occurrence and retains the turn; a miss passes. Once the full consonant alphabet has been guessed, a cash landing is cleared and the player returns to ordinary choices. An unused consonant absent from the phrase remains a legal guess.

Bankrupt clears the active player's current game winnings and passes the turn. Lose a Turn passes without clearing winnings. Both effects apply once after the one-second landing completes. A spin cancelled by active-player disconnect or turn change before its landing has no effect. Pause delays landing and effects.

On an ordinary turn, a player may announce a vowel purchase before selecting an unused vowel. The valid selection costs exactly $250 once and requires that balance and at least one unrevealed vowel in the phrase. A vowel hit reveals every occurrence and keeps the turn; a miss passes after payment. An invalid or repeated selection does not charge. The purchase announcement is shared with viewers before the choice.

Free Play protects exactly one action after landing: guess an unused consonant for $500 per occurrence, choose an unused vowel for free, or attempt a solve. A wrong letter or solution retains the turn. A valid letter consumes the protection whether it hits or misses; later actions have ordinary rules. Wild Card, Million Dollar wedge, held items, and a final one-player phrase are out of scope.

## Shared presentation and information

All viewers use the same selected wedge, spin identity and sequence, elapsed presentation clock, and resting wheel angle. A spin lasts seven seconds and decelerates toward the selected wedge, followed by a one-second landing. Dragging provides clockwise input within server bounds; an automatic spin button uses the same server-selected outcome and shared orientation. The resting angle persists between turns and reconnects. A pause freezes presentation time. A late viewer or reconnect reconstructs the current frame from authoritative state and elapsed time.

Matching letters reveal one at a time in board order. Each step spends one second on a blue blank tile before showing that letter. The completed reveal remains visible for another second before gameplay unlocks or a completed result is shown. Pause freezes reveal and hold time. These clocks and ordered positions are shared so spectators and late viewers see the same progression.

Public state contains the category, masked phrase, player scores and statuses, turn, accepted guesses, completed revealed letters, choice, typed wheel, shared angle, presentation metadata, revision, and result. It never includes the answer or unguessed letters. Vowel availability is exposed only as a boolean. Events notify viewers of spin, landing, purchase, guess/reveal, reveal completion, and solve outcomes; state remains the authority for scores, turns and choices. A submitted solution is never echoed in an event.

## Players, pause, and completion

Disconnected players are skipped while preserving identity and score. If all players are disconnected, the game waits with no active player; an eligible returning player starts a fresh turn. Reconnection can replace a member ID without changing seating or score. Permanently removed players remain visible with their score but cannot win. Removing everyone completes without a winner. Established results remain stable through later membership changes.

After a winner or tie, the result stays visible for 15 seconds before the host finishes the game. The timer pauses and resumes with the game. Chat, spectators, room membership and pause controls remain GameHub services.

## Controls and accessibility

The active player can drag the wheel with a pointer or use the automatic spin button. Keyboard users can perform all actions without a pointer. Ordinary Tab and Shift+Tab navigation remain available; the scoreboard is opened from its button and restores focus when closed. Spectators and inactive players cannot act. Reduced-motion presentation may show a static result while preserving authoritative timing and rules.

## Compatibility status

The package targets the GameHub embedded-client plugin contract and the SDK peer range documented in [implementation notes](implementation.md). The server gameplay implementation is documented from T1. Integrated live-host compatibility, package installation, and browser presentation checks are reserved for T4; this document does not claim those checks have passed.
