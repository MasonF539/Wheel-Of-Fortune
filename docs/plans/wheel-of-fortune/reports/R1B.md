# R1B — GameHub package verification

## Outcome

The unmodified GameHub `npm run verify:packages` gate cannot pass while retaining the approved unpublished local archive installation. The dependency is `file:vendor/masonf539-wheel-of-fortune-0.1.0.tgz`; the verifier requires its dependency value to match an exact-version regular expression before it attempts to pack or inspect any package. The archive exists locally, but that `file:` spec is not a version string. Replacing it with `0.1.0` would satisfy the syntax check, but the registry lookup confirms that version is unpublished and therefore unavailable by that package spec.

I ran the original gate once in this task. The prior verifier log already recorded the same failure, so I stopped after this second observed failure as required. No GameHub files, verification scripts, gates, package metadata, or publication state were changed. The approved local archive remains installed.

## Evidence

Prior verifier invocation (from `/tmp/wof-verifier/hub-verify.log`):

```text
> gamehub@1.0.0 verify:packages
> node scripts/verify-package-artifacts.mjs

AssertionError [ERR_ASSERTION]: @masonf539/wheel-of-fortune must be an exact version in GameHub dependencies.
  actual: 'file:vendor/masonf539-wheel-of-fortune-0.1.0.tgz',
  expected: /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
  operator: 'match'
```

First and only gate invocation in this task:

```sh
cd /tmp/wof-verifier/gamehub && npm run verify:packages > /tmp/wof-verifier/R1B-gate-1.log 2>&1; echo "exit $?"; tail -n 80 /tmp/wof-verifier/R1B-gate-1.log
```

Output:

```text
exit 1
> gamehub@1.0.0 verify:packages
> node scripts/verify-package-artifacts.mjs

AssertionError [ERR_ASSERTION]: @masonf539/wheel-of-fortune must be an exact version in GameHub dependencies.
    at file:///tmp/wof-verifier/gamehub/scripts/verify-package-artifacts.mjs:52:10
    at Array.map (<anonymous>)
    at file:///tmp/wof-verifier/gamehub/scripts/verify-package-artifacts.mjs:50:43
    at ModuleJob.run (node:internal/modules/esm/module_job:561:25)
    at async onImport.tracePromise.__proto__ (node:internal/modules/esm/loader:665:26)
    at async asyncRunEntryPointWithESMLoader (node:internal/modules/run_main:107:5) {
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: 'file:vendor/masonf539-wheel-of-fortune-0.1.0.tgz',
  expected: /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
  operator: 'match',
  diff: 'simple'
}
```

Exact resolution and verifier-pattern check (run in the pinned GameHub checkout):

```sh
cd /tmp/wof-verifier/gamehub && node -e 'const p=require("./package.json"); const s=p.dependencies["@masonf539/wheel-of-fortune"]; const re=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/; console.log(JSON.stringify({dependency:s, archiveExists:require("fs").existsSync("vendor/masonf539-wheel-of-fortune-0.1.0.tgz"), fileSpecPassesVerifierPattern:re.test(s), registryVersionPassesVerifierPattern:re.test("0.1.0")},null,2))'
```

Output:

```json
{
  "dependency": "file:vendor/masonf539-wheel-of-fortune-0.1.0.tgz",
  "archiveExists": true,
  "fileSpecPassesVerifierPattern": false,
  "registryVersionPassesVerifierPattern": true
}
```

Registry lookup for the semver-form alternative:

```sh
cd /tmp/wof-verifier/gamehub && npm view @masonf539/wheel-of-fortune@0.1.0 version --json > /tmp/wof-verifier/R1B-registry.log 2>&1; echo "registry exit $?"; tail -n 40 /tmp/wof-verifier/R1B-registry.log
```

Output:

```text
registry exit 1
npm ERR! code E404
npm ERR! 404 Not Found - GET https://registry.npmjs.org/@masonf539%2fwheel-of-fortune - Not found
npm ERR! 404  '@masonf539/wheel-of-fortune@0.1.0' is not in this registry.
```

## Changes

- `docs/plans/wheel-of-fortune/reports/R1B.md`: records the incompatibility and command evidence.
- Scratch logs: `/tmp/wof-verifier/R1B-gate-1.log` and `/tmp/wof-verifier/R1B-registry.log`.

## Choices

none
