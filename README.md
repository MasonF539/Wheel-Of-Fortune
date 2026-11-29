# Wheel of Fortune

A private, independently packaged GameHub game plugin. GameHub provides rooms, networking, membership, spectators, and chat; this package owns the phrase game rules and server-authoritative state.

## Rules

Two to eight players take turns. On a turn, spin for 250, 500, 750, or 1,000 points, then guess one unused letter. Correct guesses reveal every occurrence, score once per occurrence, and keep the turn; a miss passes the turn. Players may instead try a complete phrase solution: a correct solution earns 1,000 points and completes the game, while an incorrect solution passes. When all letters are revealed, the highest score wins. Ties share the win.

The server selects the phrase and spin outcome. Public state contains only the category, masked phrase, guesses, revealed letters, scores, turn, and result until the answer is revealed at completion. The game supports GameHub pause/resume, disconnect recovery, and a 15-second completed-result display.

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
