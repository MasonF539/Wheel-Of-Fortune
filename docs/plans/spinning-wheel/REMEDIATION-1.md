# Verification attempt 1 remediation

## Gaps

- GAP: Winning-wedge mockups — Apply the approved yellow-green illuminated fill to the landing wedge. The built wedge remains green with a pale outline — style.css; see both win comparisons below.
- GAP: Pointer clicks over the pegs — Synchronize pointer movement with pegs passing beneath it. It currently oscillates on a fixed 160 ms loop while the wheel decelerates independently — client.js.
- GAP: Zoom the winning tile — Render the selected wedge and its neighbors in the zoom lens. The lens graphic is fixed for every result; only the amount text changes — style.css, client.js.

## Tasks

| # | Objective | Ownership | Lane | Validation | Status |
|---|-----------|-----------|------|------------|--------|
| R1 | Match landing wedge fill | public/style.css; reports/R1.md | standard / gpt | Node 24 npm run check and npm test; Chromium desktop and mobile win comparison | done |
| R2 | Synchronize pointer and pegs | public/client.js, src/client.test.ts; reports/R2.md | heavy / gpt-6.1-terra retry; previous attempt failed pause and reduced-motion tests twice | Node 24 npm install, npm run check and npm test, meaningful timing test | dispatched |
| R3 | Show actual selected wedge and neighbors in zoom | public/client.js, public/style.css, public/template.html, src/client.test.ts; reports/R3.md | standard / gpt | Node 24 npm run check and npm test; Chromium desktop and mobile win comparison | pending R1 and R2 |
