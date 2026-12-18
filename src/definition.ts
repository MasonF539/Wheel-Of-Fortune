import { gameHubGameApiVersion, type GameDefinition, type GamePluginManifest } from "@masonf539/game-sdk";
export const packageVersion = "0.1.0";
export const PHRASE_COUNT_SETTING = "phraseCount";
export const DEFAULT_PHRASE_COUNT = 3;
export const MIN_PHRASE_COUNT = 1;
export const MAX_PHRASE_COUNT = 10;

export function validatedPhraseCount(value: unknown): number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= MIN_PHRASE_COUNT &&
    value <= MAX_PHRASE_COUNT
    ? value
    : DEFAULT_PHRASE_COUNT;
}

export const wheelOfFortuneDefinition = {
  id: "wheel-of-fortune", name: "Wheel of Fortune", description: "Spin, reveal letters, and solve a shared phrase.", isPlayable: true, chatEnabled: true,
  rules: ["Play the selected number of distinct phrases, taking turns spinning and guessing one unused letter.", "Correct letters earn the spin value for each occurrence and keep the turn; a miss passes the turn.", "Solve a phrase for 1,000 points or reveal every letter; scores carry between phrases, and the highest total wins the game."],
  minPlayers: 2, maxPlayers: 8, settings: [{
    type: "number",
    control: "select",
    key: PHRASE_COUNT_SETTING,
    label: "Phrases per game",
    description: "Choose how many distinct phrases to play.",
    defaultValue: DEFAULT_PHRASE_COUNT,
    options: Array.from(
      { length: MAX_PHRASE_COUNT - MIN_PHRASE_COUNT + 1 },
      (_, index) => MIN_PHRASE_COUNT + index,
    ),
  }]
} satisfies GameDefinition;
export const wheelOfFortuneManifest = { apiVersion: gameHubGameApiVersion, packageVersion, definition: wheelOfFortuneDefinition, client: { delivery:"embedded", markupPath:"template.html", entryPaths:["client.js"], stylePaths:["style.css"] } } satisfies GamePluginManifest;
