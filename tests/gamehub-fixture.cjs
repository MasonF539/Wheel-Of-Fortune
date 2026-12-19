// Test-only deterministic outcomes for a disposable GameHub process.
// GameHub 1.2 loads crypto through node:crypto; older hosts may use crypto.
// Patch both CommonJS requests and sync the built-in ESM named exports.
const Module = require("node:module");
const crypto = require("node:crypto");
const originalRandomInt = crypto.randomInt;
const wedges = [4, 2, 5, 8, 4, 8, 4, 8, 4, 8, 4, 8, 4];

function deterministicRandomInt(...args) {
  const callback = typeof args.at(-1) === "function" ? args.pop() : null;
  const [min, max] = args.length === 1 ? [0, args[0]] : args;
  const range = max - min;
  let offset;

  if (range === 22) {
    // Keep the first selected phrase at PHRASES[21] in each fresh game.
    offset = 21;
  } else if (range === 12) {
    // Current Wheel of Fortune games draw from twelve wheel positions.
    if (wedges.length === 0) throw new Error("The deterministic wheel fixture ran out of outcomes.");
    offset = wedges.shift();
  } else {
    return originalRandomInt.apply(this, callback ? [...args, callback] : args);
  }

  const value = min + offset;
  if (callback) {
    queueMicrotask(() => callback(null, value));
    return undefined;
  }
  return value;
}

function patchCryptoExports(exports) {
  if (exports && typeof exports.randomInt === "function") {
    exports.randomInt = deterministicRandomInt;
  }
  return exports;
}

patchCryptoExports(crypto);
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  const exports = originalLoad.call(this, request, parent, isMain);
  if (request === "crypto" || request === "node:crypto") return patchCryptoExports(exports);
  return exports;
};
Module.syncBuiltinESMExports();
