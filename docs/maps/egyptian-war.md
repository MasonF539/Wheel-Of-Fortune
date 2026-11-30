# Egyptian War reference map

Checked against Egyptian War `b47eaaa8e0b7f559a87a0c6eb57ec6db0f421ce7` (clone at `/tmp/wc-game-reference`). Covers `README.md`, `package.json`, `src/{definition,index,engine,session}.ts`, and `public/{template.html,client.js,register.js}`.

## Flow

The package exports `gameHubPlugin` with a manifest, public directory, and server session (`src/index.ts:37-41`). The definition describes the game and its assets/settings/keybinds; the manifest declares embedded markup, classic scripts, and CSS (`src/definition.ts:35-64,86-181`). The session builds game state from members and shared settings, exposes public state, receives `play-card` or `slap` actions, and reports lifecycle/state/events through the SDK (`src/session.ts:97-150,161-180,706-710`; action application is in `src/engine.ts:782-810`).

GameHub injects the HTML fragment into a package root. The client registers its module by game ID, mounts on that root, receives state/events, and removes subscriptions and timers on destroy (`public/client.js:6-9,1170-1201`). Package audio is registered through the shared audio service and package asset URLs (`public/register.js:1-27`).

```text
manifest and package export -> GameHub creates session -> public state/events
                 |                      ^                         |
                 v                      | actions                 v
       markup/scripts/styles -> mounted browser client <- player input
```

## What matters for Wheel of Fortune

- Egyptian War keeps rules/engine, authoritative session, browser presentation, package assets, and tests together; GameHub owns rooms, networking, shared services, and hosting (`README.md:11-26`). This is a useful structural reference, not a code dependency.
- It separates rule/state transitions (`src/engine.ts`) from session timing and hub callbacks (`src/session.ts`), and only returns public state to viewers (`src/session.ts:140-151`).

## Revision caveat

This checkout is not the release currently pinned by GameHub: its package is `1.0.0` and depends on SDK `1.0.0` (`package.json:2-5,44-46`), while GameHub pins Egyptian War `1.0.1-beta.5` and SDK `1.0.1` (`/tmp/wc-game-hub/package.json:28-33`; architecture doc says the same at `/tmp/wc-game-hub/docs/game-plugin-architecture.md:25-29`). Treat this clone as a reference for the architecture and implementation pattern, not as an exact representation of the installed artifact. The README's installation-preparation note says a lockfile will be generated after publication, but the checked-in lockfile already resolves SDK `1.0.0` from npm (`package-lock.json:227-231`); that note is stale (`README.md:62-68`).

## Not checked

Did not inspect the full rules engine, every session action/lifecycle path, visual styling, media contents, or test cases.
