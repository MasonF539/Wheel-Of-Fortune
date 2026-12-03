# Wheel gameplay map

## Flow

The player sends a spin action; the session selects an authoritative cash value and creates a spin id. The engine stores the value and one matching wedge index, then the session emits the result and public state. Every client animates from that state, shows the selected wedge at the pointer, holds the guess lock for five seconds, and then returns to the phrase with the result available for one letter guess. See [wheel-game map](../../maps/wheel-game.md) for source references and current rules.

```text
spin -> authoritative cash wedge -> shared timed presentation -> landing -> guess unlock
                                                               | hit: score per occurrence, keep turn
                                                               | miss: next player
```

## Findings for the requested gameplay changes

- The visible star is baked into the spin SVG's central hub; the pointer-adjacent sparkle is a separate `click-mark` element. Both currently appear during spins (`public/template.html:13,16`). Clarify whether the request removes one or both.
- The landing currently draws a separate three-sector mini wheel over the board. It enlarges neighboring wedges and marks the center result, but does not transform the main wheel or zoom the selected tile in place (`public/template.html:19`; `public/client.js:100-124,218-220`).
- The main puzzle board is the flexible middle grid column, bordered by the player rail and the 300px action/chat rail; it expands with available desktop width. Mobile stacks it and uses smaller tiles (`public/style.css:16-25,105-119,644-719`). A wider box likely means changing the desktop column proportions and checking board height on mobile.
- Cash labels currently follow a twelve-angle presentation sequence adjusted for the selected landing (`public/client.js:26-28,203-210`). Mason's request for outward-facing numbers needs a definition of radial vs. upright-readable orientation.
- Existing rules permit solving before spinning, but a spin locks play until one unused letter is guessed. Vowels are ordinary letters; hits score the selected cash value for each occurrence, and misses pass the turn. There are no purchases, repeat buys/spins in the same pending turn, or special wedges (`src/engine.ts:65-69`; `docs/design.md:23-27`). A $250 vowel purchase and allowed follow-up actions therefore change authoritative engine/session rules and UI controls, not only the wheel.
- `WHEEL_VALUES` is cash-only. Bankrupt, Lose a Turn, and Free Play each need explicit server-side outcome semantics before wedge indexing, score/turn changes, and presentation can be mapped to implementation (`src/engine.ts:3-4,66`; `src/session.ts:15-17`). Future held items are absent from public state; item grants and use should be modeled as authoritative state/actions if planned (`src/engine.ts:23-28,64`).
- The current presentation already synchronizes spectators and reconnects through spin identity, sequence, elapsed time, pause state, and a five-second server lock. It reconciles event/state ordering, cancels discarded spins, supports reduced motion and disposes timers (`src/engine.ts:10-28,62-68,75-76`; `src/session.ts:15-24`; `public/client.js:70-94,311-366`). Preserve this boundary if special tiles or purchased actions are added.

## Integration

This plugin targets GameHub's embedded client contract via `@masonf539/game-sdk` 1.0.1, with peer range `^1.0.1 || ^1.1.0-beta.0`; its manifest binds the template, client, and stylesheet (`package.json:37-43`; `src/definition.ts:1-8`). The GameHub host integration is documented separately in [gamehub map](../../maps/gamehub.md); this mapping did not fetch or verify the current host checkout.

## Not checked

Did not run tests or browser exercises, render the screen, inspect the live GameHub checkout, or determine the requested purchase/special-tile/item semantics or visual interpretation of “outward.”
