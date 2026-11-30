# Spinning wheel feature map

## Existing game flow

The approved [Wheel of Fortune plan](../wheel-of-fortune/PLAN.md) specifies server-owned random results and public state/events. In the built game, the client submits `spin`; the server picks a cash amount, emits `spin-result`, and publishes `pendingSpin`. The client shows the result and accepts a letter; hits score and retain the turn, misses pass it. See [wheel-game map](../../maps/wheel-game.md) for the end-to-end flow and source references.

```text
spin action -> server random amount -> event and public pendingSpin -> wheel display
                                                                  |
letter action -> hit scores and retains turn / miss advances player
```

## Integration points and constraints

- `public/template.html:4-11` puts the phrase in `.board` and the 76px wheel in a separate `.playcard` on the right. Move or enlarge the existing `[data-wheel-value]` presentation within the phrase box rather than changing how phrase answers are masked. `public/client.js:25-30,32-45` separately renders phrase and wheel/action status.
- `src/engine.ts:3,45-46` and `src/session.ts:11-15` define the authoritative result and event boundary. The client sends no value; it only presents the result. Current spin resolution is immediate, with no automatic spin source or animation timing event. If “automatic spin” means a game-triggered spin rather than automatically animating each player spin, the server needs an explicit trigger path; client-only spinning cannot choose the result.
- Add animation state in `public/client.js` around `receiveEvent()` / `receiveState()` at lines 80-82, and keep the landing amount coupled to the server result. The current 250/500/750/1000 values need to label four cash wedges; the reference photos suggest colored wedges, perimeter pegs, and a fixed pointer that clicks between wedges. Loaded Roulette's SVG wheel and animation code (`/tmp/wc-loaded-roulette/public/client.js:1509-1576,1653-1687`) is a structural example, but its roulette pockets and rolling ball are not reusable game rules.
- `.board` and `.right` use a three-column desktop grid, while the mobile breakpoint changes the whole game to a vertical stack and shrinks phrase tiles (`public/style.css:105-119,206-213,644-699,714-718`). A larger wheel must coexist with legible phrase tiles at both layouts. The current wheel and pointer have no motion or peg treatment (`public/style.css:231-276`), and no reduced-motion wheel handling exists.
- The spin button is the keyboard-accessible action; the graphic itself is presentation. Preserve outcome announcements through the existing polite outcome area or an equivalent live announcement, and consider reduced motion plus non-color value labels (`public/template.html:7,10`; `public/client.js:74`). Existing server, client and browser tests cover value/state, phrase, controls and real room flow, but none assert wheel animation, pegs, clicking pointer, reduced motion or automatic spin behavior (`src/engine.test.ts:6-13`; `src/session.test.ts:71-93`; `src/client.test.ts:177-202,244-270`; `tests/browser-client.cjs:233-290`).

## References

- Approved game plan: [PLAN.md](../wheel-of-fortune/PLAN.md).
- Local implementation map: [wheel-game.md](../../maps/wheel-game.md).
- Loaded Roulette checked at `03996fe4aa41c35e29f52c91314b7e5837b911a0` for vector wheel construction and animation structure.
- Mason's supplied reference images show (1) a large multicolor money wheel with raised edge pegs and a stationary pointer, and (2) the existing dark phrase puzzle panel and layout context.

## Not checked

Did not inspect runtime GameHub source, run the existing tests, or render a redesigned wheel. No decision is made here about whether “automatic spins” means an automatic animation for every server result or a new game-triggered spin path.
