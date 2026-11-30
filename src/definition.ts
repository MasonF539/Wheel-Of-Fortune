import { gameHubGameApiVersion, type GameDefinition, type GamePluginManifest } from "@masonf539/game-sdk";
export const packageVersion = "0.1.0";
export const wheelOfFortuneDefinition = {
  id: "wheel-of-fortune", name: "Wheel of Fortune", description: "Spin, reveal letters, and solve a shared phrase.", isPlayable: true, chatEnabled: true,
  rules: ["Take turns spinning and guessing one unused letter.", "Correct letters earn the spin value for each occurrence and keep the turn; a miss passes the turn.", "Solve the phrase for 1,000 points or win with the highest score when every letter is revealed."],
  minPlayers: 2, maxPlayers: 8, settings: []
} satisfies GameDefinition;
export const wheelOfFortuneManifest = { apiVersion: gameHubGameApiVersion, packageVersion, definition: wheelOfFortuneDefinition, client: { delivery:"embedded", markupPath:"template.html", entryPaths:["client.js"], stylePaths:["style.css"] } } satisfies GamePluginManifest;
