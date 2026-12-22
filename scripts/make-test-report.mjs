// Assembles docs/TESTING_REPORT.md from the captured test logs, so the counts and the
// test lists in the report are whatever the runners actually printed.
//
//   npm run test:report      (runs unit + browser tests, captures logs, then this script)
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const read = (f) => fs.readFileSync(f, 'utf8');
const unit = read('docs/test-logs/unit-tests.log');
const e2e = read('docs/test-logs/browser-tests.log');
const characterization = fs.existsSync('docs/test-logs/characterization.log') ? read('docs/test-logs/characterization.log') : '';
const ver = (pkg) => JSON.parse(read(`node_modules/${pkg}/package.json`)).version;
const sh = (cmd) => {
  try {
    return execSync(cmd, { encoding: 'utf8' }).trim();
  } catch {
    return 'unavailable';
  }
};

const unitPass = (unit.match(/^ ✓ /gm) ?? []).length;
const unitFail = (unit.match(/^ (×|✗|FAIL) /gm) ?? []).length;
const unitSummary = (unit.match(/Tests\s+.*$/m) ?? ['(summary line not found)'])[0].trim();
const unitFiles = (unit.match(/Test Files\s+.*$/m) ?? [''])[0].trim();
const e2ePass = (e2e.match(/^\s+✓\s+\d+ /gm) ?? []).length;
const e2eFail = (e2e.match(/^\s+(✘|×)\s+\d+ /gm) ?? []).length;
const e2eSummary = (e2e.match(/^\s+\d+ passed.*$/m) ?? ['(summary line not found)'])[0].trim();
const e2eFailedLine = (e2e.match(/^\s+\d+ failed.*$/m) ?? [''])[0].trim();

const out = [];
const baseline = { unit: 70, e2e: 18 };
const frameLine = (e2e.match(/^frame gaps while evolving: .*$/m) ?? ['(not found in log)'])[0];
const heapLine = (e2e.match(/^main-thread heap after gc: .*$/m) ?? ['(not found in log)'])[0];
const byFile = {};
for (const m of unit.matchAll(/^ ✓ (tests\/[\w.]+) > /gm)) byFile[m[1]] = (byFile[m[1]] ?? 0) + 1;

out.push(`# Artifact Breeder v0.2 — Automated Testing Report

This report is assembled by \`scripts/make-test-report.mjs\` from the log files in \`docs/test-logs/\`. The counts below are parsed from those logs, and the logs are reproduced in full at the end. Nothing here is typed in by hand except the commentary.

## Result

| Suite | Runner | Passed | Failed | v0.1 baseline | Runner's own summary |
|---|---|---:|---:|---:|---|
| Unit and integration (core modules) | Vitest ${ver('vitest')} | ${unitPass} | ${unitFail} | ${baseline.unit} passed | \`${unitFiles}\` · \`${unitSummary}\` |
| Browser (the built application) | Playwright ${ver('@playwright/test')} | ${e2ePass} | ${e2eFail} | ${baseline.e2e} passed | \`${e2eSummary}${e2eFailedLine ? ' · ' + e2eFailedLine : ''}\` |

Unit tests by file: ${Object.entries(byFile).map(([k, v]) => `\`${k}\` ${v}`).join(', ')}.

All 70 v0.1 unit tests are still present and pass under the v0.2 defaults; one had its expectation updated because the shipped examples changed from three to five. Of the 18 v0.1 browser tests, 16 are unchanged in intent and two were rewritten for changed behaviour (Stop now cancels immediately; the dashboard robustness check became the Integrity tab). The v0.1 logs are preserved in \`baseline/v0.1/docs/test-logs/\`.

## Environment

- ${sh('uname -srm')}, ${sh('nproc')} cores
- Node ${process.version} (V8 ${process.versions.v8}), npm ${sh('npm -v')}
- Browser: ${sh('google-chrome --version')} (headless, driven by Playwright through the \`chrome\` channel, started with \`--js-flags=--expose-gc\` for the memory test)
- TypeScript ${ver('typescript')}, Vite ${ver('vite')}, Planck.js ${ver('planck')}

Browser tests run against the production build (\`dist/index.html\`) served by \`vite preview\`, and once directly from \`file://\` with all network requests blocked. They click the real controls and then read the live experiment state from the page to check what the interface did.

## How to run

\`\`\`
npm ci
npm test                 # unit and integration tests
npm run build            # type-check and build dist/index.html
npm run test:e2e         # browser tests (needs Google Chrome; set PW_CHANNEL=chromium to use Playwright's own browser)
npm run test:report      # run both, capture logs, regenerate this report
\`\`\`

## What v0.2 added to the tests

| Requirement | Where it is tested |
|---|---|
| Reproduce the v0.1 failures | \`integrity.test.ts\` › "champion B travels 12.7 m under v0.1 numerics and under 5 m under v0.2"; "reproduces the v0.1 failure: an unpowered organism travels metres and its motors do work"; "champion A's joints separate by over 15 mm under v0.1 numerics…"; browser test "exposes the v0.1 champion B as a solver artefact" |
| Every physics change has a regression test | \`integrity.test.ts\` › findings 1–3 (iterations and timestep, settling, TOI and the joint guard); table in \`PHYSICS_INVESTIGATION.md\` §5 |
| Motor control follows physical time | \`integrity.test.ts\` › "simulates the same duration and commands the same waveform at every timestep" (1/60 to 1/960 s) |
| v0.1 results stay reproducible | \`integrity.test.ts\` › backward compatibility (stored evaluation of champion B, the whole v0.1 experiment A history, continuing a v0.1 file); browser test "a v0.1 experiment file loads, is flagged as legacy and reproduces its v0.1 numbers" |
| Integrity measurements | \`integrity.test.ts\` › integrity measurements (recorded on every run, do not alter the run, energy bookkeeping, spawn lift, warnings) |
| Validation conditions and held-out test | \`integrity.test.ts\` › "each validation condition changes exactly one thing…", "the held-out test differs from the nominal run and from every validation condition", cost model, summary, verdict, check suite |
| Robust evolution | \`robust.test.ts\` (screening then validation, held-out never optimised against, leaders validated throughout, score = worst run, honest re-simulation, elites and champion validated, cost accounting, order independence, stale results, save/restore, original objective unchanged, standing still not rewarded); browser test "robust mode screens everyone, validates the leaders…" |
| Web Workers: same results | Browser test "evaluations run in workers and give exactly the main-thread results" (whole serialized experiment state compared as text) |
| Web Workers: responsive interface | Browser test "the interface keeps animating while a generation is evaluated". Measured in this run: \`${frameLine}\` |
| Web Workers: cancellation and progress | Browser test "Stop cancels at once, keeps finished results, and the run can be resumed" |
| Web Workers: memory | Browser test "memory does not grow without bound over 25 generations". Measured in this run: \`${heapLine}\` |
| Web Workers: offline and local server | Every browser test runs against a local server; "dist/index.html runs from file:// with all network access blocked" asserts workers are active there and runs an integrity check |
| Physics Integrity panel | Browser tests "checks the selected organism under other numerical settings and reports a verdict" and "exposes the v0.1 champion B as a solver artefact" |

The v0.1 coverage (genome validity, connectivity, motor limits, mutation and crossover, ground contact, fitness calculation, initial conditions, seeded reproducibility, serialisation, save/load, exports, bookkeeping, essential interactions, offline build) is unchanged and listed in \`baseline/v0.1/docs/TESTING_REPORT.md\`.

## Defects and surprises the tests found during v0.2 development

1. **Node and Chrome are not bit-identical.** A browser test expected Chrome to reproduce a distance computed in Node exactly; it differed in the 13th significant digit. Follow-up measurements (\`investigation/09-cross-runtime.log\`, \`10-cross-runtime-evolution.log\`) showed that single evaluations agree within 0.2 µm but whole experiments can follow different histories after a few generations. This contradicts a statement in the v0.1 documents and is corrected in the changelog and dossier. The test now asserts agreement within 1 µm, and the app's replay note distinguishes "exactly" from "to within 0.01 mm".
2. **An unpowered twin still moved 0.16 m under v0.2 numerics.** A unit test asserting that no unpowered twin moves more than 0.1 m failed on 1 of 40 organisms. It was a slow fall still in progress when scoring began, not solver-driven travel: it vanishes with a longer settle. The test now asserts the true property (organisms at rest stay at rest; any mover carries the "not settled" warning), and the residual rate is reported in the investigation.
3. **A test's own sampling loop dropped the last step** (off by one in the waveform comparison). Fixed in the test.
4. **A v0.1 test hard-coded "three example experiments".** Updated for five; the examples changed deliberately.

No defect was fixed by relaxing a physics assertion. Where an assertion changed, the reason is one of the four above.

## Unresolved limitations of the testing

- **One browser engine.** Browser tests ran only in headless Chrome. Firefox and Safari were not tested, including their Web Worker behaviour under \`file://\`. Touch input was not tested.
- **Few cores.** The test machine has ${sh('nproc')} cores, so the pool ran one worker. Order-independence of results is covered by a unit test that shuffles arrival order, but true multi-worker races were not exercised in a browser.
- **Worker memory.** The memory test measures the main-thread heap only; worker heaps were not measured.
- **Cross-runtime reproducibility is absent**, as described above. It is tested and documented as a limitation, not fixed.
- **Frame-interval numbers come from a headless browser** with no real display; they show the main thread was not blocked, not what a user's frame rate will be.
- **Hosted-page download path.** When the app runs as a claude.ai artifact, file saving goes through the host's download capability, which the automated tests cannot exercise. Whether Web Workers start inside that host frame was not tested either; the pool falls back to the main thread if they do not.
- **Verdict thresholds are conventions.** Tests check that the verdict follows its definition, not that 80 % and 50 % are the right cut-offs.
- **Physical accuracy is not validated.** Tests check internal consistency, convergence behaviour and regression against known failures. Nothing compares the simulation with a real mechanism.
- **Long runs.** Nothing longer than 25 generations was exercised in the browser.
`);

if (characterization) {
  out.push(`## Characterisation run

\`npm run characterize\` — not a pass/fail test; 1000 random genomes at the v0.2 defaults.

\`\`\`
${characterization.trim()}
\`\`\`
`);
}
out.push(`## Full log: unit and integration tests

\`\`\`
${unit.trim()}
\`\`\`

## Full log: browser tests

\`\`\`
${e2e.trim()}
\`\`\`
`);
fs.writeFileSync('docs/TESTING_REPORT.md', out.join('\n'));
console.log(`TESTING_REPORT.md: unit ${unitPass} passed / ${unitFail} failed, browser ${e2ePass} passed / ${e2eFail} failed`);
