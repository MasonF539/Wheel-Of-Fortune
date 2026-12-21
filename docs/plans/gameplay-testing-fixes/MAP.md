# Gameplay testing fixes code map

## Flow

The host creates a Wheel of Fortune session, which chooses one phrase, creates zeroed player scores, and broadcasts public state. The browser sends revision-checked actions; the engine owns phrase, score, spin and reveal transitions, while the session emits events, broadcasts updates and eventually calls the host finish callback. See [wheel game map](../../maps/wheel-game.md) for line references and detailed boundaries.

```text
host -> session -> engine state -> public state/events -> embedded client
          ^              |                                |
          |              v                                v
          +------- finish callback <- completed game <- player actions
```

## Findings that shape implementation

- The engine currently models one phrase per session, and the package definition exposes no settings. Completion logic exists after a correct solve or revealing every phrase letter; the session calls the host finish callback, with a 15-second result display when there is a winner. The testing report that game ending was not observed is not explained by repository evidence, so diagnose against the actual host flow before attributing a cause.
- Hand drag and manual automatic-spin button both use the same authoritative spin action. The server controls wedge, timing and landing. There is no spin inactivity timer. Start a proposed delay only when the active player selects Spin, preserving the pre-spin choice to buy a vowel or solve.
- The no-vowels flag comes from the engine and reveals an SVG cue in the client. CSS contains later overrides after its v72 comment; compare the final effective desktop/mobile positions with the required approved mockups.
- Chat is GameHub platform chat rendered in the package client. It currently keeps eight messages, gives them no local/remote alignment and constrains the mobile message area to 58px. Retaining sender identity in DOM is required for the requested left/right alignment.
- The package controls its own root sizing, game grid, board and embedded header. Its 640px minimum height and 850px responsive breakpoint are visible sizing constraints. Windows sizing and the host title/information spacing cannot be confirmed without a live host viewport; treat those as reproduction questions, not established causes.
- The extra space under the consonant box is not reproduced from source alone. The board's spin view and the action/guess boxes are separate layout regions; inspect them in the failing embedded host state before choosing a CSS fix.

## Existing maps and limits

The existing wheel-game map covered the affected source files but was checked against an older commit; it has been refreshed for this map. The existing GameHub map is retained as an integration reference, but its separate host checkout was unavailable for this pass. No tests were run and no screenshots were rendered.
