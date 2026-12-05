# Wheel of Fortune

A private, independently packaged GameHub game plugin. GameHub provides rooms, networking, membership, spectators, and chat; this package owns the phrase game rules and server-authoritative state.

## Rules

Two to eight players take turns on a shared twelve-wedge wheel: nine cash wedges, Bankrupt, Lose a Turn, and Free Play. A cash landing allows one unused consonant; hits score per occurrence and keep the turn, while misses pass. Bankrupt clears current game winnings, Lose a Turn passes without clearing them, and Free Play protects one consonant, free vowel, or solve action. Players may buy an unused vowel for $250 when an unrevealed phrase vowel remains. A correct solve earns 1,000 points and completes the game; ties share the win.

The server selects the phrase and spin outcome. Spins, landings, shared wheel position, and one-letter-at-a-time reveals are synchronized for all viewers; gameplay actions use revisions from authoritative state. Public state contains only the category, masked phrase, guesses, revealed letters, scores, turn, and result until completion. The game supports GameHub pause/resume, disconnect recovery, and a 15-second completed-result display. Integrated live-host verification is assigned to T4 and is not claimed as complete here.

See [docs/design.md](docs/design.md) for player-facing rules and [docs/implementation.md](docs/implementation.md) for the server and SDK design.

## Develop and verify

Requires Node 24 for development; production runtime range is Node >=20.

```sh
npm install
npm run check
npm test
npm pack --dry-run
```

## Install into GameHub locally

Run `npm pack` here, copy the generated archive into GameHub's `vendor/` directory, install that archive with `npm install --save-exact ./vendor/<archive>.tgz`, then add `@masonf539/wheel-of-fortune` to `gamehub.config.json`. From the GameHub checkout run `npm run build` and `npm run verify:packages`. The package remains private and is not published.
