# GameHub plugin integration map

Checked against GameHub `17be8e606ed710af7e87299ad2a3348054d820b0` (clone at `/tmp/wc-game-hub`). Covers `gamehub.config.json`, `package.json`, `src/server.ts`, `public/client.js`, `docs/game-plugin-architecture.md`, and `packages/game-sdk/src/{manifest,gameDefinition,plugin}.ts`.

## Flow

At startup, GameHub reads its configured package names (or the environment override), requires each package's `gameHubPlugin`, and builds a registry from their manifests (`src/server.ts:71-128`). The manifest supplies a definition for the picker plus declared client assets (`packages/game-sdk/src/manifest.ts:23-34`, `gameDefinition.ts:54-66`). GameHub injects markup, styles, and scripts, and serves each package's public directory below `/games/<gameId>` (`src/server.ts:159-200,294-306`).

The host selects a playable game and starts it; GameHub checks player limits and calls the package's `createSession` with room members, state/event/finish callbacks, clock/random functions, and shared settings (`src/server.ts:1629-1745`). GameHub sends public state to viewers and forwards their generic actions to the active session, which validates and updates authoritative state (`src/server.ts:1921-1965`; SDK `plugin.ts:49-93`). The browser host mounts the registered client module, then passes state and events to it (`public/client.js:1777-1795`).

```text
config -> load package and manifest -> picker selection -> host starts session
                                                   |                    |
                                                   v                    v
                                  inject and serve client assets   state/events
                                                   |                    ^
                                                   v                    |
                                       browser module -> actions -> server session
```

## What matters for Wheel of Fortune

- A game is an independently packaged trusted npm dependency, pinned exactly in GameHub's dependencies and enabled in `gamehub.config.json`; `verify:packages` checks the packed artifacts (`docs/game-plugin-architecture.md:5-21`). The current allowlist contains only Egyptian War (`gamehub.config.json:1-5`); dependencies pin Egyptian War `1.0.1-beta.5` and SDK `1.0.1` (`package.json:28-33`).
- Keep answers and authoritative scoring/timers on the server; clients request actions and display viewer-safe public state (`docs/game-plugin-architecture.md:96-104`; SDK `plugin.ts:64-85,111-145`).
- The generic contract supports package-owned settings, keybinds, preview assets and chat capability in the game definition (`packages/game-sdk/src/gameDefinition.ts:37-66`).

## Not checked

Did not inspect all lobby UI, socket lifecycle handlers, build/deploy scripts, or the package artifact verifier implementation.
