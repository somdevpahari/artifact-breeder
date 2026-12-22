# Artifact Breeder v0.3 — Actual verification results

Date: 17 November 2026. Runtime: Node 24.22.1; Planck 1.4.2; TypeScript/Vite versions pinned in `package-lock.json`.

| Check | Result | Evidence |
|---|---|---|
| Unchanged v0.2 unit suite | **117 passed**, six files | `release-v03/baseline/unit.log` |
| v0.2 production build | Passed | `release-v03/baseline/build.log` |
| Historical convergence table | All nine organisms × eight settings × four starts reproduced; log identical to the shipped table | `release-v03/baseline/convergence.log` and `investigation/05-iteration-convergence.log` |
| v0.3 unit/integration suite | **134 passed**, seven files | `release-v03/unit-final.log` |
| Full-budget deterministic replay | Seed 11 adaptive: champion, cost, run count and numerical holdout reproduced exactly | `release-v03/reproduction.log` |
| Repeated production build | Identical SHA-256 hashes in two successive builds | `release-v03/build-first.sha256`, `build-second.sha256` |
| v0.3 TypeScript and production build | Passed | `release-v03/build-final.log` |
| Controlled v0.3 physics/mechanics study | **714 evaluations completed** | `release-v03/physics.json`, `physics.log` |
| Evolution comparison | **24 searches completed**, eight seeds × three policies, plus 96 held-out evaluations | `release-v03/evolution.json`, `evolution.log` |
| Baseline Playwright suite | **Blocked before page load**: all 25 attempts failed at browser launch | `release-v03/baseline/browser.log` |
| Final Playwright suite | **Blocked before page load**: first launch failed; 26 tests not run after fail-fast stop | `release-v03/browser-final.log` |
| Supported-browser smoke check | Adaptive generation completed; four evaluation workers shown; replay reproduced scored 6.32 m exactly; all 21 integrity runs completed; evidence export contained all 21 settings and results | Observed through the supported browser, recorded below |
| Actual file:// execution with network blocked | **Not reverified in this environment** because the automated browser cannot launch | Existing test retained in `e2e/app.spec.ts` |

## New regression coverage

Seventeen tests in `tests/v03.test.ts` cover articulated pose rotation preserving anchors, zero-valued compatibility settings, vertical and internally counter-moving settling states, polygon terrain heights, equal physical durations and waveform samples, invalid integration parameters, holdout isolation, symmetric numerical agreement, DQ-aware summaries, bounded adaptive promotion, worker-completion-order independence, partial resume, duplicate results, rejected holdout injection, DQ/negative-fitness ordering, and real-physics deterministic breeding.

A final-review regression found that rotating already-created Planck joints across the ±π angle branch could introduce a spurious ±2π joint angle and false DQ. Spawn rotation now occurs before joint construction, so reference angles are initialized on the correct branches. A new regression checks both tilt signs across the complete legacy B population, including anchor closure and first-step limit/gap residuals. All orientation-dependent physics data and all mechanical holdouts were rerun; superseded data are retained in `release-v03/superseded-orientation-bug/`. Search trajectories and numerical-only data were unaffected. This was an implementation error, not physical fragility.

Two additional browser tests were added to the existing 25 for adaptive worker evaluation and evidence export. They are checked by TypeScript but **not claimed to have executed**. Existing tests were updated for format version 3 and 21 integrity rows. Unit expectations changed where diagnostics intentionally changed: full 2D speed recognizes three unsettled starts instead of at most two in the fixed 40-organism panel; the extra body-motion warning is now expected.

The initial implementation run had 113 passes and four failed assertions, all preserved in `unit-initial.log`: one obsolete horizontal-only settling count, one new warning absent from the old expectation, and two old nine-row suite expectations. The final suite passes after the intended behavior was specified and independent regression tests were added. An initial report-rendering attempt also failed on all-DQ cells; plots now leave them undefined and annotate DQ rather than replacing missing distances with invented values.

## Browser restriction

Chromium failed before test navigation with `socket() failed: Operation not permitted` in its process-singleton initialization. No browser security or host restrictions were bypassed. The baseline run attempted the suite with the available system Chromium and a local configuration; the final attempt stopped after the same infrastructure failure. This does not establish a browser application failure, but also does not establish a passing full browser suite.

The supported browser successfully opened the built v0.3 preview. An adaptive generation completed and the gallery marked its leaders validated. Dashboard showed four workers. The selected organism replay reported exact distance agreement (6.32 m). All 21 diagnostic rows completed. The page separately showed numerical agreement, six physical perturbations (6.17–6.34 m), and three mechanical holdouts (6.08–6.23 m), with no DQ for that organism. The export dialog's JSON was inspected: appVersion 0.3.0, 21 suite entries, 21 results, including the new terrain holdout. This is a targeted smoke check, not a replacement for all automated browser tests, phone layout coverage, offline networking interception or memory profiling.

A second smoke check on the final angle-corrected production build completed all 21 runs for seed 1, generation 0, g0-07. It correctly reported unresolved numerical agreement and confounded mechanical sensitivity (six probes and three holdouts, no DQ in those groups). Evidence export contained version 0.3.0, 21 settings and 21 results including the terrain holdout. This later check verifies the final build; the adaptive/replay check above preceded the final orientation correction.

## How to finish browser verification elsewhere

Run `npm ci`, `npm run build`, and `npm run test:e2e` on a host that allows Chrome to launch. The default configuration uses the Chrome channel. For installed Playwright Chromium, set `PW_CHANNEL=chromium`; install its browser in the normal supported environment if needed. `playwright.host.config.ts` records this restricted host's system-Chromium attempt and reuses the managed preview; it is not the default user configuration.

## Remaining release limitations

- No full browser-suite pass or renewed file:// offline-runtime verification in this host.
- Numerical non-convergence persists for some organisms even at refined settings.
- Adaptive validation is implemented and deterministic; an actual efficiency advantage was **not demonstrated** in the eight-seed study.
- No statistical population-wide robustness guarantee, cross-runtime bitwise guarantee, adaptive settling, solver replacement or physical hardware validation.
