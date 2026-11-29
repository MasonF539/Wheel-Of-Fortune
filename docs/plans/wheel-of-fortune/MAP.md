# Wheel of Fortune project map

## Revisions checked

- GameHub: `17be8e606ed710af7e87299ad2a3348054d820b0` (`/tmp/wc-game-hub`).
- Egyptian War reference: `b47eaaa8e0b7f559a87a0c6eb57ec6db0f421ce7` (`/tmp/wc-game-reference`).
- Game package template: `d967d37f0220d148ede23e809ec69aebefb4a7b7` (`/tmp/wc-game-template`).

## Integration flow

GameHub loads trusted npm game packages named in `gamehub.config.json` (or `GAMEHUB_GAME_PACKAGES`), validates their manifests, and offers each definition in the picker (`/tmp/wc-game-hub/src/server.ts:71-128`). A selected game starts a package-owned server session; GameHub routes generic actions to that session and distributes public state/events to the browser client (`/tmp/wc-game-hub/src/server.ts:1629-1745,1921-1965`; SDK contract `/tmp/wc-game-hub/packages/game-sdk/src/plugin.ts:49-93`).

```text
configured package -> manifest and picker -> host starts session
          |                                      |
          v                                      v
 declared browser assets <- mounted client <-> authoritative session
                                  actions ->       |
                                  <- public state/events
```

The SDK supports game definition metadata, settings, previews and keybinds (`/tmp/wc-game-hub/packages/game-sdk/src/gameDefinition.ts:37-66`), and package exports provide the manifest, public asset directory and server plugin (`/tmp/wc-game-hub/packages/game-sdk/src/manifest.ts:23-34`). Wheel of Fortune fits this boundary as its own package; sensitive phrase answers and outcome calculations belong in the server session, because GameHub's architecture requires server authority (`/tmp/wc-game-hub/docs/game-plugin-architecture.md:96-104`).

Egyptian War is the concrete reference: its root export bundles manifest, public directory and server plugin (`/tmp/wc-game-reference/src/index.ts:37-41`); its manifest declares package assets (`/tmp/wc-game-reference/src/definition.ts:172-181`); session setup translates hub settings/members into engine state (`/tmp/wc-game-reference/src/session.ts:97-127`); and the browser client registers a mount module (`/tmp/wc-game-reference/public/client.js:1170-1201`).

The supplied template packages the same boundary as a private TypeScript package: `src/index.ts` exports the manifest, public directory and session plugin (`/tmp/wc-game-template/src/index.ts:6-20`), while `package.json` exports compiled `dist` files and includes docs/public assets (`/tmp/wc-game-template/package.json:5-20,24-28,30-43`). Its SDK peer range accepts GameHub's installed SDK `1.0.1` (`/tmp/wc-game-template/package.json:36-43`; `/tmp/wc-game-hub/package.json:28-33`). The README calls for completing `docs/design.md` and `docs/implementation.md` (`/tmp/wc-game-template/README.md:15-28`), then local package verification with `npm install`, `npm run check`, `npm test`, and `npm pack --dry-run` (`/tmp/wc-game-template/README.md:47-54`). For GameHub installation it documents packing to a tarball, copying it into `vendor/`, installing with `npm install --save-exact ./vendor/<archive>.tgz`, adding the package to `gamehub.config.json`, then running `npm run build` and `npm run verify:packages` (`/tmp/wc-game-template/README.md:64-77`). The detailed template map is [game-package-template.md](../../maps/game-package-template.md).

## Integration caveat

The reference clone is revision `b47eaaa...` with package version `1.0.0` and SDK `1.0.0`, but GameHub pins published Egyptian War `1.0.1-beta.5` and SDK `1.0.1` (`/tmp/wc-game-reference/package.json:2-5,44-46`; `/tmp/wc-game-hub/package.json:28-33`). The clone is therefore architectural reference material, not an exact snapshot of the integrated release. GameHub's current configured plugin list contains only Egyptian War (`/tmp/wc-game-hub/gamehub.config.json:1-5`), so a new package requires both dependency/config integration and package verification (`/tmp/wc-game-hub/docs/game-plugin-architecture.md:5-19`).

## Not checked

Did not inspect detailed lobby workflows, the full Egyptian War engine or UI, GameHub's package verification script, or deployment configuration. Did not run the template or local installation commands. The plan's IDEA describes a playable proof of concept, but PLAN.md is still an unfilled planning template; this map does not decide Wheel of Fortune rules or presentation.
