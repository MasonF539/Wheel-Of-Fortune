# Wheel of Fortune Design

Wheel of Fortune is a GameHub word puzzle for 2–8 players. Players take turns spinning for points, guessing a letter, or solving one shared phrase. The player with the highest score when the phrase is solved or fully revealed wins; tied high scores share the win.

## Game overview

- Game name: Wheel of Fortune
- Players: 2–8
- Typical length: not yet measured
- Objective: earn points by revealing letters and solving the phrase
- Winning condition: highest score at phrase completion; ties are shared

## Intended player experience and priorities

The game aims for quick, social turns with a clear risk/reward moment in each spin. The phrase stays hidden on the server, while the shared category, masked phrase, guesses, scores, and turn make progress easy to follow.

1. **Fast turns:** one spin and one letter guess resolves a turn decision.
2. **Shared information:** every player sees the same puzzle and score state.
3. **Fair recovery:** temporary disconnections preserve a player's identity and score.

## Game mechanics

At game start, the server randomly selects one bundled category and phrase. Scores begin at zero, and the first connected player in room order starts. Room order determines later turns too.

On a turn, the player may spin or submit a complete solution. A spin randomly awards 250, 500, 750, or 1,000 points and then requires one unused letter. Every letter, including vowels, is guessed the same way. A correct guess reveals every case-insensitive occurrence, awards the spin value per occurrence, and keeps the turn. A miss passes the turn. A player may solve instead of spinning; a correct solution awards 1,000 points and ends the game, while an incorrect solution passes the turn. Invalid and duplicate actions change nothing.

When all letters have been revealed, the game ends with the current high score. There are no teams, purchases, special vowel rules, or multiple rounds. The final state shows the phrase, scores, and all eligible high-scoring winners.

If every player is permanently removed, the game completes without a winner and GameHub finishes the session immediately. Once a result has been established, later disconnect or removal callbacks do not change its scores or winner during the result display.

## Hidden information and spectators

All viewers see category, masked phrase, revealed letters, guesses, player status, scores, current player, phase, and result. The answer is held in server state and is absent from public state and event payloads until completion. Spectators can follow but cannot act. GameHub controls room entry and spectator membership.

## Settings and preferences

There are no game-specific shared settings or personal preferences. GameHub presets and room settings remain platform-owned.

## Offline players, scoreboard, and social panel

A disconnect skips that player for turn selection and discards their pending spin if they held the turn. Their score and identity remain, and reconnecting restores them; if nobody is connected, the game waits for a returning player. A permanently removed player remains visible as having left, keeps their score, and is excluded from winner selection. If every player is removed, the game completes without a winner.

The board shows match scores. GameHub supplies chat and spectator services; the game does not create a separate connection or accumulate room totals. The agreed board layout puts player cards on the left and game/chat/spectator/scoreboard controls on the right. The scoreboard modal shows each player's emoji, name, score, and latest supplied ping; absent ping data uses the accessible disconnected-plug indicator.

## Controls, accessibility, and pacing

Players use visible controls to spin, choose an unused letter, or enter a complete solution. Controls are unavailable to spectators and players whose turn it is not. Tab toggles the scoreboard only while focus is on the game board; standard text editing, modified keystrokes, Shift+Tab, and other modals keep their normal behavior. Touch users use the same visible controls. The board adapts to desktop and phone layouts, and modal focus returns to its opener.

There is no turn timer. GameHub pause blocks actions and pauses the 15-second result display countdown. After an ordinary win or tie, the completed state remains visible for 15 seconds before GameHub finishes the session. Disposal clears the countdown.

## Example of play

Ada spins 500 and guesses G. Every G is revealed and Ada earns 500 per occurrence, then keeps her turn. She spins again, guesses Z, and misses, so Bo takes the next turn. Bo solves “Golden Gate Bridge,” receives 1,000 points, and the completed result is shown before the room returns to the lobby.

## Playtest questions

- Do players understand that a correct letter keeps their turn while a miss passes it?
- Is the board readable and usable on a narrow phone screen?
