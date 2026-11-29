import path from "node:path";
import type { GamePluginPackage, GameServerPlugin } from "@masonf539/game-sdk";
import { wheelOfFortuneManifest } from "./definition.js";
import { WheelOfFortuneSession } from "./session.js";
const server = { manifest:wheelOfFortuneManifest, createSession(context,settings){return new WheelOfFortuneSession(context,settings);} } satisfies GameServerPlugin;
export const gameHubPlugin = { manifest:wheelOfFortuneManifest, publicDirectory:path.join(__dirname,"..","public"), server } satisfies GamePluginPackage;
export { wheelOfFortuneDefinition, wheelOfFortuneManifest } from "./definition.js";
export { WheelOfFortuneSession } from "./session.js";
export { WheelEngine, PHRASES, SPIN_VALUES, type EngineState, type PublicState } from "./engine.js";
