# GameHub game package template map

Checked against template `d967d37f0220d148ede23e809ec69aebefb4a7b7` (clone at `/tmp/wc-game-template`). Covers `README.md`, `package.json`, `src/{index,definition,session}.ts`, `public/{template.html,client.js,style.css}`, and `docs/{design,implementation}.md`.

## Flow

The package entry exports `gameHubPlugin`, which supplies the validated manifest, public directory and server plugin (`src/index.ts:6-17`). The manifest defines the game, settings, keybinds and embedded browser assets (`src/definition.ts:9-53`); GameHub creates a session for a room, and the server session owns scoring, lifecycle and viewer-safe state (`src/session.ts:27-47,49-79,86-119,128-168`). Browser markup/styles and the client module live in `public/` (`package.json:14-20`; `README.md:7-11`).

```text
package export -> manifest and assets -> GameHub picker and room session
                                            |             |
                                   browser client <- state/events/actions
                                                  -> authoritative rules
```

## What matters for Wheel of Fortune

- This is a private, independently versioned TypeScript npm package. Build output and declarations are exported from `dist/`; packed files include `dist`, `docs`, `public`, README and license (`package.json:2-20,30-34`). Source responsibilities are entry/definition/session plus browser assets and tests (`src/index.ts:1-20`; `README.md:56-62`).
- The template pins SDK `1.0.1` for development and declares peer compatibility with `^1.0.1 || ^1.1.0-beta.0` (`package.json:36-43`). The inspected GameHub revision is `17be8e606ed710af7e87299ad2a3348054d820b0`; it pins SDK `1.0.1` (`/tmp/wc-game-hub/package.json:28-33`). The peer range includes that installed version. README calls out Node 24 for development and Node >=20 for production (`README.md:106-110`).
- Fill `docs/design.md` before replacing the starter, and keep `docs/implementation.md` current as technical decisions are made; both are shipped in the package (`README.md:15-28`; `docs/design.md:1-16`; `docs/implementation.md:1-19`).
- Template verification commands are `npm install`, `npm run check`, `npm test`, and `npm pack --dry-run` (`README.md:47-54`). For local GameHub testing, run `npm pack` in the game repo, copy the tarball into GameHub's `vendor/`, install it with `npm install --save-exact ./vendor/<archive>.tgz`, add the package name to `gamehub.config.json`, then run `npm run build` and `npm run verify:packages` in GameHub (`README.md:64-77`). Its current config only enables Egyptian War (`/tmp/wc-game-hub/gamehub.config.json:1-5`).

## Not checked

Did not run the template's npm commands, inspect every browser/session branch or test assertion, or install the archive into GameHub. The commands above are documented procedures, not commands verified in this mapping pass.
