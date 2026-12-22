# Artifact Breeder v0.2 — Automated Testing Report

This report is assembled by `scripts/make-test-report.mjs` from the log files in `docs/test-logs/`. The counts below are parsed from those logs, and the logs are reproduced in full at the end. Nothing here is typed in by hand except the commentary.

## Result

| Suite | Runner | Passed | Failed | v0.1 baseline | Runner's own summary |
|---|---|---:|---:|---:|---|
| Unit and integration (core modules) | Vitest 2.1.9 | 117 | 0 | 70 passed | `Test Files  6 passed (6)` · `Tests  117 passed (117)` |
| Browser (the built application) | Playwright 1.65.1 | 25 | 0 | 18 passed | `25 passed (2.9m)` |

Unit tests by file: `tests/integrity.test.ts` 31, `tests/evolution.test.ts` 26, `tests/robust.test.ts` 16, `tests/exports.test.ts` 13, `tests/genome.test.ts` 16, `tests/physics.test.ts` 15.

All 70 v0.1 unit tests are still present and pass under the v0.2 defaults; one had its expectation updated because the shipped examples changed from three to five. Of the 18 v0.1 browser tests, 16 are unchanged in intent and two were rewritten for changed behaviour (Stop now cancels immediately; the dashboard robustness check became the Integrity tab). The v0.1 logs are preserved in `baseline/v0.1/docs/test-logs/`.

## Environment

- Linux 6.18.44-fc-v553 x86_64, 2 cores
- Node v22.23.4 (V8 12.4.254.21-node.57), npm 10.9.9
- Browser: Google Chrome for Testing 153.0.8010.12 (headless, driven by Playwright through the `chrome` channel, started with `--js-flags=--expose-gc` for the memory test)
- TypeScript 5.9.3, Vite 6.4.6, Planck.js 1.4.2

Browser tests run against the production build (`dist/index.html`) served by `vite preview`, and once directly from `file://` with all network requests blocked. They click the real controls and then read the live experiment state from the page to check what the interface did.

## How to run

```
npm ci
npm test                 # unit and integration tests
npm run build            # type-check and build dist/index.html
npm run test:e2e         # browser tests (needs Google Chrome; set PW_CHANNEL=chromium to use Playwright's own browser)
npm run test:report      # run both, capture logs, regenerate this report
```

## What v0.2 added to the tests

| Requirement | Where it is tested |
|---|---|
| Reproduce the v0.1 failures | `integrity.test.ts` › "champion B travels 12.7 m under v0.1 numerics and under 5 m under v0.2"; "reproduces the v0.1 failure: an unpowered organism travels metres and its motors do work"; "champion A's joints separate by over 15 mm under v0.1 numerics…"; browser test "exposes the v0.1 champion B as a solver artefact" |
| Every physics change has a regression test | `integrity.test.ts` › findings 1–3 (iterations and timestep, settling, TOI and the joint guard); table in `PHYSICS_INVESTIGATION.md` §5 |
| Motor control follows physical time | `integrity.test.ts` › "simulates the same duration and commands the same waveform at every timestep" (1/60 to 1/960 s) |
| v0.1 results stay reproducible | `integrity.test.ts` › backward compatibility (stored evaluation of champion B, the whole v0.1 experiment A history, continuing a v0.1 file); browser test "a v0.1 experiment file loads, is flagged as legacy and reproduces its v0.1 numbers" |
| Integrity measurements | `integrity.test.ts` › integrity measurements (recorded on every run, do not alter the run, energy bookkeeping, spawn lift, warnings) |
| Validation conditions and held-out test | `integrity.test.ts` › "each validation condition changes exactly one thing…", "the held-out test differs from the nominal run and from every validation condition", cost model, summary, verdict, check suite |
| Robust evolution | `robust.test.ts` (screening then validation, held-out never optimised against, leaders validated throughout, score = worst run, honest re-simulation, elites and champion validated, cost accounting, order independence, stale results, save/restore, original objective unchanged, standing still not rewarded); browser test "robust mode screens everyone, validates the leaders…" |
| Web Workers: same results | Browser test "evaluations run in workers and give exactly the main-thread results" (whole serialized experiment state compared as text) |
| Web Workers: responsive interface | Browser test "the interface keeps animating while a generation is evaluated". Measured in this run: `frame gaps while evolving: frames 67, median 16.7 ms, 95th pct 16.7 ms, max 16.8 ms` |
| Web Workers: cancellation and progress | Browser test "Stop cancels at once, keeps finished results, and the run can be resumed" |
| Web Workers: memory | Browser test "memory does not grow without bound over 25 generations". Measured in this run: `main-thread heap after gc: generation 5 5.5 MB, generation 25 5.7 MB, growth 0.1 MB (gc exposed: true)` |
| Web Workers: offline and local server | Every browser test runs against a local server; "dist/index.html runs from file:// with all network access blocked" asserts workers are active there and runs an integrity check |
| Physics Integrity panel | Browser tests "checks the selected organism under other numerical settings and reports a verdict" and "exposes the v0.1 champion B as a solver artefact" |

The v0.1 coverage (genome validity, connectivity, motor limits, mutation and crossover, ground contact, fitness calculation, initial conditions, seeded reproducibility, serialisation, save/load, exports, bookkeeping, essential interactions, offline build) is unchanged and listed in `baseline/v0.1/docs/TESTING_REPORT.md`.

## Defects and surprises the tests found during v0.2 development

1. **Node and Chrome are not bit-identical.** A browser test expected Chrome to reproduce a distance computed in Node exactly; it differed in the 13th significant digit. Follow-up measurements (`investigation/09-cross-runtime.log`, `10-cross-runtime-evolution.log`) showed that single evaluations agree within 0.2 µm but whole experiments can follow different histories after a few generations. This contradicts a statement in the v0.1 documents and is corrected in the changelog and dossier. The test now asserts agreement within 1 µm, and the app's replay note distinguishes "exactly" from "to within 0.01 mm".
2. **An unpowered twin still moved 0.16 m under v0.2 numerics.** A unit test asserting that no unpowered twin moves more than 0.1 m failed on 1 of 40 organisms. It was a slow fall still in progress when scoring began, not solver-driven travel: it vanishes with a longer settle. The test now asserts the true property (organisms at rest stay at rest; any mover carries the "not settled" warning), and the residual rate is reported in the investigation.
3. **A test's own sampling loop dropped the last step** (off by one in the waveform comparison). Fixed in the test.
4. **A v0.1 test hard-coded "three example experiments".** Updated for five; the examples changed deliberately.

No defect was fixed by relaxing a physics assertion. Where an assertion changed, the reason is one of the four above.

## Unresolved limitations of the testing

- **One browser engine.** Browser tests ran only in headless Chrome. Firefox and Safari were not tested, including their Web Worker behaviour under `file://`. Touch input was not tested.
- **Few cores.** The test machine has 2 cores, so the pool ran one worker. Order-independence of results is covered by a unit test that shuffles arrival order, but true multi-worker races were not exercised in a browser.
- **Worker memory.** The memory test measures the main-thread heap only; worker heaps were not measured.
- **Cross-runtime reproducibility is absent**, as described above. It is tested and documented as a limitation, not fixed.
- **Frame-interval numbers come from a headless browser** with no real display; they show the main thread was not blocked, not what a user's frame rate will be.
- **Hosted-page download path.** When the app runs as a claude.ai artifact, file saving goes through the host's download capability, which the automated tests cannot exercise. Whether Web Workers start inside that host frame was not tested either; the pool falls back to the main thread if they do not.
- **Verdict thresholds are conventions.** Tests check that the verdict follows its definition, not that 80 % and 50 % are the right cut-offs.
- **Physical accuracy is not validated.** Tests check internal consistency, convergence behaviour and regression against known failures. Nothing compares the simulation with a real mechanism.
- **Long runs.** Nothing longer than 25 generations was exercised in the browser.

## Characterisation run

`npm run characterize` — not a pass/fail test; 1000 random genomes at the v0.2 defaults.

```
v0.2 default settings: 1/240 s, 64 velocity iterations, TOI off, 4 s settle + 10 s scored
random genomes: N=1000, disqualified=0 (0.0 %), reasons=[]
fitness quantiles 5/25/50/75/95/max: -5.41 / -1.31 / -0.01 / 1.16 / 5.03 / 17.20
distance quantiles 5/50/95: -3.97 / 0.05 / 4.27 m; forward movers (> 0.5 m): 36 %
widest joint gap [mm], 50/90/99/max: 0.31 / 0.97 / 2.44 / 3.72
deepest ground penetration [mm], 50/90/99/max: 0.0 / 11.0 / 23.2 / 34.4
largest joint-limit overshoot [rad], 50/90/99/max: 0.000 / 0.020 / 0.048 / 0.075
energy created by the solver [J], 50/90/99/max: 0.06 / 0.22 / 0.64 / 6.51
runs with no numerical warning: 979 of 1000; warnings raised: [["not-settled",17],["limit-overshoot",3],["penetration",1]]
mean evaluation cost: 93.8 ms for 3360 steps (Node v22.23.4, includes warning checks)
```

## Full log: unit and integration tests

```
RUN  v2.1.9 /home/claude/artifact-breeder

 ✓ tests/integrity.test.ts > v0.1 results stay reproducible (backward compatibility) > reads a v0.1 configuration as v0.1 physics and a v0.2 one as v0.2 physics
 ✓ tests/integrity.test.ts > v0.1 results stay reproducible (backward compatibility) > reproduces the stored v0.1 evaluation of champion B bit for bit
 ✓ tests/integrity.test.ts > v0.1 results stay reproducible (backward compatibility) > reproduces the whole v0.1 experiment A history from its configuration 4984ms
 ✓ tests/integrity.test.ts > v0.1 results stay reproducible (backward compatibility) > continues a v0.1 experiment file exactly as a fresh v0.1 run would 916ms
 ✓ tests/integrity.test.ts > finding 1: the v0.1 solver was under-converged (fix: 64 velocity iterations, 1/240 s) > champion B travels 12.7 m under v0.1 numerics and under 5 m under v0.2 numerics
 ✓ tests/integrity.test.ts > finding 1: the v0.1 solver was under-converged (fix: 64 velocity iterations, 1/240 s) > velocity iterations alone remove most of champion B's distance at the v0.1 timestep
 ✓ tests/integrity.test.ts > finding 1: the v0.1 solver was under-converged (fix: 64 velocity iterations, 1/240 s) > champion A is a real mover: it keeps its distance under v0.2 numerics and the held-out test 458ms
 ✓ tests/integrity.test.ts > finding 1: the v0.1 solver was under-converged (fix: 64 velocity iterations, 1/240 s) > uses the v0.2 defaults chosen by the convergence benchmark
 ✓ tests/integrity.test.ts > finding 2: organisms travelled with their motors only holding a pose (fix: converged solver, 4 s settling) > reproduces the v0.1 failure: an unpowered organism travels metres and its motors do work
 ✓ tests/integrity.test.ts > finding 2: organisms travelled with their motors only holding a pose (fix: converged solver, 4 s settling) > the same unpowered organism stays put under v0.2 numerics
 ✓ tests/integrity.test.ts > finding 2: organisms travelled with their motors only holding a pose (fix: converged solver, 4 s settling) > under v0.2 numerics an unpowered twin moves only if it was still falling, and that is flagged 3611ms
 ✓ tests/integrity.test.ts > finding 2: organisms travelled with their motors only holding a pose (fix: converged solver, 4 s settling) > builds an unpowered twin without touching the original
 ✓ tests/integrity.test.ts > finding 3: time-of-impact sub-stepping pulled joints apart (fix: TOI off, separation guard) > champion A's joints separate by over 15 mm under v0.1 numerics and under 5 mm under v0.2
 ✓ tests/integrity.test.ts > finding 3: time-of-impact sub-stepping pulled joints apart (fix: TOI off, separation guard) > turning TOI off is what fixes it, at the v0.1 timestep and iteration count
 ✓ tests/integrity.test.ts > finding 3: time-of-impact sub-stepping pulled joints apart (fix: TOI off, separation guard) > disqualifies a run whose joints separate beyond the guard, and has no guard in v0.1 mode
 ✓ tests/integrity.test.ts > finding 3: time-of-impact sub-stepping pulled joints apart (fix: TOI off, separation guard) > keeps joints together for 60 random organisms under v0.2 numerics 1492ms
 ✓ tests/integrity.test.ts > audit: motor commands follow physical time, not step count > simulates the same duration and commands the same waveform at every timestep 410ms
 ✓ tests/integrity.test.ts > audit: motor commands follow physical time, not step count > targetAngle depends only on actuation time
 ✓ tests/integrity.test.ts > integrity measurements > are recorded on every evaluation and are plausible for a well-behaved organism
 ✓ tests/integrity.test.ts > integrity measurements > observe without changing the run: a diagnosed run equals a plain one
 ✓ tests/integrity.test.ts > integrity measurements > account for energy: a resting organism dissipates energy and creates almost none
 ✓ tests/integrity.test.ts > integrity measurements > spawnLift raises the spawn pose by exactly that much and defaults to none
 ✓ tests/integrity.test.ts > integrity measurements > raises warnings for v0.1 numerics, pulled joints and unsettled starts, and none for old files without data
 ✓ tests/integrity.test.ts > validation conditions and the held-out test > each validation condition changes exactly one thing and keeps the simulated duration
 ✓ tests/integrity.test.ts > validation conditions and the held-out test > the held-out test differs from the nominal run and from every validation condition
 ✓ tests/integrity.test.ts > validation conditions and the held-out test > costs runs by steps × (35 + iterations)
 ✓ tests/integrity.test.ts > validation conditions and the held-out test > summarises validation as the worst fitness, and disqualifies on any failed condition
 ✓ tests/integrity.test.ts > validation conditions and the held-out test > classifies robustness in plain categories
 ✓ tests/integrity.test.ts > validation conditions and the held-out test > gives champion B the verdict "not credible" from its v0.1 score and champion A "consistent" from its v0.2 score 2121ms
 ✓ tests/integrity.test.ts > the integrity check suite > for a v0.2-scored organism compares against validation, held-out, convergence, control and the v0.1 solver
 ✓ tests/integrity.test.ts > the integrity check suite > for a v0.1-scored organism the first comparison is the v0.2 upgrade, and the world is kept
 ✓ tests/evolution.test.ts > mutation > always returns a valid mechanism, over 400 mutations
 ✓ tests/evolution.test.ts > mutation > is the identity when all rates are zero and changes the genome otherwise
 ✓ tests/evolution.test.ts > mutation > changes morphology, not just parameters, under structural mutation
 ✓ tests/evolution.test.ts > mutation > is reproducible for a given random state and logs what it did
 ✓ tests/evolution.test.ts > crossover > builds children only from parental limbs and chassis genes
 ✓ tests/evolution.test.ts > crossover > returns the parent when both parents are the same genome
 ✓ tests/evolution.test.ts > crossover > actually mixes two different parents
 ✓ tests/evolution.test.ts > fitness calculation > matches a hand calculation term by term
 ✓ tests/evolution.test.ts > fitness calculation > gives disqualified runs the fixed penalty regardless of their numbers
 ✓ tests/evolution.test.ts > fitness calculation > scores backwards motion negatively and responds to the weights
 ✓ tests/evolution.test.ts > fitness calculation > cannot be won by spawning further forward: displacement is measured after settling
 ✓ tests/evolution.test.ts > fitness calculation > is deterministic: the same genome evaluates to bit-identical results 548ms
 ✓ tests/evolution.test.ts > seeded reproducibility > reproduces an entire experiment from its seed 1990ms
 ✓ tests/evolution.test.ts > seeded reproducibility > produces a different initial population for a different seed, identical for the same
 ✓ tests/evolution.test.ts > seeded reproducibility > continues identically after save and restore mid-run 1759ms
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > starts from a valid, fully random population of the configured size
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > keeps the population size constant and ids unique
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > records one history entry per generation with correct statistics
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > copies elites unchanged, so the best individual is never lost 327ms
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > tracks a best-so-far champion that never decreases
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > records lineage for every individual, with parents that exist
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > really changes the mechanisms from one generation to the next
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > includes the configured number of random immigrants
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > refuses to breed before the generation is evaluated
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > logs hand-edited genomes as interventions and evaluates them 371ms
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > sanitises unreasonable configuration values
 ✓ tests/robust.test.ts > robust evaluation > screens everyone at nominal settings, then validates only the leaders
 ✓ tests/robust.test.ts > robust evaluation > never optimises against the held-out test
 ✓ tests/robust.test.ts > robust evaluation > leaves the leading group fully validated, so no unvalidated score outranks a validated one near the top
 ✓ tests/robust.test.ts > robust evaluation > scores a validated organism by its worst run and never above its nominal fitness
 ✓ tests/robust.test.ts > robust evaluation > validation runs are honest re-simulations under the stated conditions
 ✓ tests/robust.test.ts > robust evaluation > copies elites with their validation and keeps a validated champion
 ✓ tests/robust.test.ts > robust evaluation > accounts for every physics run and its cost
 ✓ tests/robust.test.ts > robust evaluation > is reproducible, and independent of the order in which results arrive 2524ms
 ✓ tests/robust.test.ts > robust evaluation > ignores duplicate and stale results
 ✓ tests/robust.test.ts > robust evaluation > saves and restores mid-run and continues identically 1255ms
 ✓ tests/robust.test.ts > robust evaluation > validates a hand-edited organism when it enters the leading group 668ms
 ✓ tests/robust.test.ts > the original objective stays available and unchanged > robust mode off: one run per organism, score equals nominal fitness, no validation 324ms
 ✓ tests/robust.test.ts > the original objective stays available and unchanged > the validateTop setting has no effect when robust mode is off 776ms
 ✓ tests/robust.test.ts > the original objective stays available and unchanged > both modes start from the same random population for the same seed
 ✓ tests/robust.test.ts > the original objective stays available and unchanged > keeps at least as many validated organisms as elites
 ✓ tests/robust.test.ts > robust scoring does not reward standing still > a real mover keeps a robust score far above a stationary organism 838ms
 ✓ tests/exports.test.ts > genome export > re-imports to exactly the same genome and records units and a disclaimer 1267ms
 ✓ tests/exports.test.ts > genome export > a re-imported genome evaluates to the exported result
 ✓ tests/exports.test.ts > SVG and geometry export consistency > draws one outline per part and one marker per joint
 ✓ tests/exports.test.ts > SVG and geometry export consistency > exports geometry in millimetres that matches the simulated build plan
 ✓ tests/exports.test.ts > SVG and geometry export consistency > outlines enclose the area the mass model uses
 ✓ tests/exports.test.ts > experiment export > contains configuration, full history, population and lineage 658ms
 ✓ tests/exports.test.ts > experiment export > says so when a run includes manual interventions
 ✓ tests/exports.test.ts > experiment export > rejects files that are not experiments
 ✓ tests/exports.test.ts > experiment export > ships at least three distinct, valid example experiments
 ✓ tests/exports.test.ts > archive save/load integrity > reloads exactly what was saved 558ms
 ✓ tests/exports.test.ts > archive save/load integrity > renames, deletes and persists those changes 508ms
 ✓ tests/exports.test.ts > archive save/load integrity > exports and imports between archives without duplicating entries 509ms
 ✓ tests/exports.test.ts > archive save/load integrity > survives corrupted or unavailable storage 500ms
 ✓ tests/genome.test.ts > random number generator > is deterministic for a seed and differs between seeds
 ✓ tests/genome.test.ts > random number generator > can save and restore its state
 ✓ tests/genome.test.ts > random number generator > turns text and numbers into 32-bit seeds
 ✓ tests/genome.test.ts > valid genome generation > produces only valid genomes across 500 random draws
 ✓ tests/genome.test.ts > valid genome generation > generates real morphological variety (limb and segment counts differ)
 ✓ tests/genome.test.ts > valid genome generation > keeps every motor and joint gene inside its documented limits 351ms
 ✓ tests/genome.test.ts > valid genome generation > repairs out-of-range and malformed genomes into valid ones
 ✓ tests/genome.test.ts > valid genome generation > reports problems in an invalid genome instead of accepting it
 ✓ tests/genome.test.ts > connectivity and joint constraints > compiles every random genome into one connected tree with a joint per segment
 ✓ tests/genome.test.ts > connectivity and joint constraints > detects disconnected parts, misplaced anchors and unordered limits
 ✓ tests/genome.test.ts > initial-condition consistency (geometry) > spawns every organism with centre of mass at x = 0 and the same ground clearance
 ✓ tests/genome.test.ts > initial-condition consistency (geometry) > does not let limb placement move the spawn point forward
 ✓ tests/genome.test.ts > genome serialization > round-trips exactly through JSON
 ✓ tests/genome.test.ts > genome serialization > rejects garbage and unsupported versions with a readable error
 ✓ tests/genome.test.ts > genome serialization > accepts an export envelope and clamps out-of-range values
 ✓ tests/genome.test.ts > diversity metric > is zero for clones, positive for different genomes and symmetric
 ✓ tests/physics.test.ts > initial conditions in the physics world > starts every organism at rest, at x = 0, just above the ground
 ✓ tests/physics.test.ts > initial conditions in the physics world > gives the physics bodies the masses the build plan predicts
 ✓ tests/physics.test.ts > initial conditions in the physics world > uses the same duration and step count for every organism 602ms
 ✓ tests/physics.test.ts > collision and ground contact > rests a passive organism on the ground without sinking or drifting
 ✓ tests/physics.test.ts > collision and ground contact > never lets any body pass below the ground surface in 60 random runs 1792ms
 ✓ tests/physics.test.ts > collision and ground contact > makes contact with the ground: contacts exist after settling
 ✓ tests/physics.test.ts > collision and ground contact > falls under gravity before touching down
 ✓ tests/physics.test.ts > collision and ground contact > builds rough terrain that is flat at the spawn point and bounded elsewhere
 ✓ tests/physics.test.ts > motors and joints > keeps joint angles inside their limits and motor torque under its limit 3456ms
 ✓ tests/physics.test.ts > motors and joints > commands targets that respect amplitude, bias, ramp and limits
 ✓ tests/physics.test.ts > motors and joints > moves an actuated walker but not its unpowered twin
 ✓ tests/physics.test.ts > motors and joints > wraps angles into (−π, π]
 ✓ tests/physics.test.ts > numerical guard rails > disqualifies a run that breaks the speed guard instead of scoring it
 ✓ tests/physics.test.ts > numerical guard rails > keeps every state finite and under the guards for 150 random organisms 4021ms
 ✓ tests/physics.test.ts > numerical guard rails > is unaffected by spawn geometry: the plan and the world agree

 Test Files  6 passed (6)
      Tests  117 passed (117)
   Start at  16:52:17
   Duration  46.77s (transform 285ms, setup 0ms, collect 3.90s, tests 41.84s, environment 2ms, prepare 286ms)
```

## Full log: browser tests

```
Running 25 tests using 1 worker

  ✓   1 e2e/app.spec.ts:60:3 › laboratory start-up › loads with an evaluated random population and no script errors (2.2s)
  ✓   2 e2e/app.spec.ts:73:3 › laboratory start-up › page does not scroll sideways on a phone and shows the population tab (2.2s)
  ✓   3 e2e/app.spec.ts:88:3 › physics arena › steps real physics: time advances, pause freezes, step moves one timestep, reset restarts (3.4s)
  ✓   4 e2e/app.spec.ts:112:3 › physics arena › bodies move continuously under the solver, and the replay reproduces the scored evaluation (5.4s)
  ✓   5 e2e/app.spec.ts:145:3 › physics arena › overlay toggles, zoom and speed controls work without errors (3.3s)
  ✓   6 e2e/app.spec.ts:175:3 › evolution › evolving one generation replaces the population with new, evaluated mechanisms (3.5s)
  ✓   7 e2e/app.spec.ts:194:3 › evolution › runs 10 generations of 16 organisms and reports the real statistics (17.1s)
  ✓   8 e2e/app.spec.ts:226:3 › evolution › Stop cancels at once, keeps finished results, and the run can be resumed (8.8s)
  ✓   9 e2e/app.spec.ts:267:3 › evolution › the same seed reproduces the same experiment; a new seed does not (9.4s)
  ✓  10 e2e/app.spec.ts:295:3 › evolution › example experiments start from their documented seeds (4.8s)
  ✓  11 e2e/app.spec.ts:310:3 › inspecting and editing organisms › selecting a card loads that organism into the arena and dashboard (3.9s)
  ✓  12 e2e/app.spec.ts:328:3 › inspecting and editing organisms › editing a gene creates a new, valid, freshly evaluated candidate (2.9s)
  ✓  13 e2e/app.spec.ts:354:3 › inspecting and editing organisms › structural edits and raw JSON are validated (2.8s)
  ✓  14 e2e/app.spec.ts:386:3 › archive and exports › saves an artifact, keeps it across a reload, shows it in the arena and deletes it (9.5s)
  ✓  15 e2e/app.spec.ts:422:3 › archive and exports › exports genome JSON, geometry JSON, SVG and experiment JSON that match the live state (3.0s)
  ✓  16 e2e/app.spec.ts:471:3 › archive and exports › an exported experiment file loads back to the same state (5.1s)
  ✓  17 e2e/app.spec.ts:491:3 › web workers › evaluations run in workers and give exactly the main-thread results (9.2s)
frame gaps while evolving: frames 67, median 16.7 ms, 95th pct 16.7 ms, max 16.8 ms
  ✓  18 e2e/app.spec.ts:514:3 › web workers › the interface keeps animating while a generation is evaluated (3.5s)
main-thread heap after gc: generation 5 5.5 MB, generation 25 5.7 MB, growth 0.1 MB (gc exposed: true)
  ✓  19 e2e/app.spec.ts:546:3 › web workers › memory does not grow without bound over 25 generations (21.0s)
  ✓  20 e2e/app.spec.ts:581:3 › robust evolution › robust mode screens everyone, validates the leaders and ranks them by their worst run (9.8s)
  ✓  21 e2e/app.spec.ts:633:3 › physics integrity panel › checks the selected organism under other numerical settings and reports a verdict (4.3s)
  ✓  22 e2e/app.spec.ts:671:3 › physics integrity panel › exposes the v0.1 champion B as a solver artefact (6.5s)
  ✓  23 e2e/app.spec.ts:702:3 › physics integrity panel › a v0.1 experiment file loads, is flagged as legacy and reproduces its v0.1 numbers (4.6s)
  ✓  24 e2e/app.spec.ts:739:3 › offline build › dist/index.html runs from file:// with all network access blocked (6.3s)
  ✓  25 e2e/app.spec.ts:781:1 › phone layout screenshot after evolution (visual record) (18.1s)

  25 passed (2.9m)
```
