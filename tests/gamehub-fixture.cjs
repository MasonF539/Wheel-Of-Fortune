// Test-only deterministic outcomes for a disposable GameHub process.
const crypto = require('crypto');
const original = crypto.randomInt;
const wedges = [4,2,5,8,4,8,4,8,4,8,4,8];
crypto.randomInt = function(...args) {
 if (args.length === 1 && args[0] === 22) return 21;
 if (args.length === 1 && args[0] === 12) return wedges.shift() ?? 8;
 return original.apply(this,args);
};
