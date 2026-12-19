# Verification 2 remediation

Checked commit: `687731a2130f4e4746008ff6fea51bafd7798f92`.

## Gap

- GAP: Wheel release speed — A faster hand release can produce exactly the same ensuing animation as a slower one. From a fresh wheel at 0°, submit a 90° drag in 300 ms and, separately, a 90° drag in 1,500 ms with server-selected wedge 4 ($1,000): both produce travelDegrees: 585 and spinDurationMs: 7000. The client therefore animates the same 495° after release in both cases. The target rounding at src/engine.ts:507 and the interpolation at public/client.js:44 make the animations identical despite a fivefold speed difference.

## Task

T10 — Make ordinary hand release speeds visibly distinct while preserving authoritative wedge and synchronized outcome. Own `src/engine.ts`, `public/client.js`, relevant engine/session/client tests and `reports/T10.md`. Verify `npm run check`, `npm test`, and targeted browser or equivalent animation evidence for fast and slow drags including the 90° / 300 ms and 1,500 ms / wedge 4 case, plus authoritative landing and reconnect/pause behavior.
