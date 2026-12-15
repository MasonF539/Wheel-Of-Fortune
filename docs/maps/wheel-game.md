# Wheel of Fortune gameplay map

Checked against Wheel of Fortune `3cbf6fb7ae00692c33bdce75687762dfede2331c` (`origin/main`). Covers `src/{engine,session,definition,index}.ts`, `public/{template.html,client.js,style.css}`, `docs/{design,implementation}.md`, and relevant engine/session/client tests.

## Flow

GameHub creates the package session; the session chooses one phrase and initializes player scores to zero (`src/index.ts:5-6`; `src/session.ts:31-39`; `src/engine.ts:138-167`). The client sends actions with the current revision. The engine validates the active player and action, mutates authoritative state, and returns an event; the session emits it and broadcasts public state (`src/engine.ts:326-373`; `src/session.ts:56-79`). Spins and letter reveals advance through server timers and `transition`; when the phrase is solved or all letters are revealed, the session calls the host finish callback immediately for no winner or after a 15-second result display (`src/engine.ts:521-537,539-595`; `src/session.ts:87-114,116-153`). The embedded client mounts into the host root, renders state/events and sends player/chat input (`src/definition.ts:8`; `public/client.js:83-100,654-681,811-825`).

```text
GameHub -> package session -> one phrase and player scores
                   ^                   |
                   | actions           v
             embedded client <- public state and events
                   |                   ^
                   +-> actions -> engine transitions
                                      |
                                      v
                           phrase result -> host finish
```

## What matters for gameplay-testing-fixes

- **Game length and end:** one random phrase is selected in the engine constructor; session settings are accepted but ignored, and the definition has no settings (`src/engine.ts:138-142`; `src/session.ts:31-39`; `src/definition.ts:3-8`). Correct solve or completion of all phrase letters marks the engine complete (`src/engine.ts:521-537,474-490,577-595`); the session has a host finish path with a 15-second display (`src/session.ts:116-153`). This supports the requested phrase-count game as a missing feature. It does not establish why a game end was not observed in the earlier play test: this checkout has no evidence of that specific run, and its tests were not run here.
- **Wheel input/timing:** the client has pointer drag handling and also an explicit “Automatic spin” button (`public/client.js:97-99,775-802`; `public/template.html:69-72`). The server clamps drag distance/duration, picks the wedge, and sets a seven-second spin plus one-second landing; session timers apply the landing (`src/engine.ts:22-24,374-435,539-576`; `src/session.ts:87-114`). There is no inactivity timer that starts a spin after the user chooses Spin. The plan's delay should attach to that choice, preserving the existing authoritative action/timing path.
- **No-vowels cue:** the engine computes `noMoreVowels` from vowels present in the phrase that remain unguessed, and sends the flag in public state (`src/engine.ts:218-222,316-324`). The client reveals the SVG when that flag is set (`public/client.js:265-300`); the SVG contains the curved label and generated ray layer (`public/template.html:14-27`). Several later CSS rules override earlier v72-matching values: final desktop placement is `bottom:15%`, and final max-500px placement is `bottom:10%` with `height:27%` (`public/style.css:740-791`). The approved v72 mockups are the explicit target in the plan; the effective cascade should be compared to them during implementation.
- **Chat:** GameHub supplies chat events and the package client keeps only the latest eight, rendering all messages as plain paragraphs (`public/client.js:720-732`). It does not apply local/remote classes or alignment. The client has `context.memberId` for identifying the local player (`public/client.js:140-143`), while the CSS makes desktop messages a centered wrapping flex row and mobile messages a short, wrapping row (`public/style.css:400-405,730-738`). The message identity must be retained in rendered elements to place local messages left and others right; the current mobile max-height of 58px is an observed chat-space constraint (`public/style.css:486-490`).
- **Board and Windows sizing:** the embedded root and game use `width/height:100%`, with a 640px minimum game height; the desktop grid reserves 300px for controls/chat and gives the rest to the stage (`public/style.css:1-24`). At widths up to 850px it changes to a vertical flex layout and makes the right rail flexible (`public/style.css:419-426,452-490`). This is a plausible source of small or cramped layouts when the host supplies a short or narrow embedded viewport, but no Windows host viewport or live reproduction was inspected, so it is a hypothesis, not an observed cause. The game header is part of the embedded markup, while GameHub's title/information reservation is outside this package (`public/template.html:1-5`; integration boundary `src/definition.ts:8`). Host-side title spacing cannot be diagnosed from this checkout.
- **Spinning layout:** the board contains the full-size spin view; the right rail separately contains the action card and guess box (`public/template.html:8-48,51-84`). CSS makes the spin view fill the board and sets a fixed minimum height for the desktop action card (`public/style.css:103-114,229-250,261-273`). The user-reported extra gap under the consonant box was not reproduced; host viewport and actual rendered state are needed to determine whether it comes from these constraints or host sizing.
- **Integration boundary:** the package exports a GameHub plugin with embedded markup, script and stylesheet (`src/index.ts:5-8`; `src/definition.ts:8`). The existing [GameHub integration map](gamehub.md) describes host loading and callback contracts, but it refers to a separate GameHub checkout and was not revalidated against that repository in this mapping pass.

## Not checked

Did not inspect a live GameHub checkout or Windows rendering, reproduce either reported visual issue, render the approved no-vowels mockups, run tests, or inspect every test assertion and host lifecycle path. The finish callback wiring is present in the package code; the earlier report that completion was not observed remains unexplained from available evidence.
