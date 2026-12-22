# Artifact Breeder v0.1 — Automated Testing Report

This report is assembled by `scripts/make-test-report.mjs` from the log files in `docs/test-logs/`. The counts below are parsed from those logs, and the logs are reproduced in full at the end. Nothing here is typed in by hand except the commentary.

## Result

| Suite | Runner | Passed | Failed | Runner's own summary |
|---|---|---:|---:|---|
| Unit and integration (core modules) | Vitest 2.1.9 | 70 | 0 | `Test Files  4 passed (4)` · `Tests  70 passed (70)` |
| Browser (the built application) | Playwright 1.65.1 | 18 | 0 | `18 passed (1.3m)` |

## Environment

- Linux 6.18.44-fc-v553 x86_64
- Node v22.23.4, npm 10.9.9
- Browser: Google Chrome for Testing 153.0.8010.12 (headless, driven by Playwright through the `chrome` channel)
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

## What is covered

| Requirement | Where it is tested |
|---|---|
| Valid genome generation | `genome.test.ts` › valid genome generation (500 random draws, range checks, repair of malformed input) |
| Connectivity and joint constraints | `genome.test.ts` › connectivity and joint constraints (300 genomes: one tree, joint per segment, anchors on both bodies; broken plans are detected) |
| Motor parameter limits | `genome.test.ts` › gene limits; `physics.test.ts` › motors and joints (applied torque ≤ limit and joint angle within limits on every step of 25 runs) |
| Mutation and crossover | `evolution.test.ts` › mutation, crossover (validity over 400 mutations, identity at zero rate, structural change, children built only from parental limbs) |
| Collision and ground contact | `physics.test.ts` › collision and ground contact (passive organism rests on the ground, no body below the surface in 60 runs, contacts exist, rough terrain bounds) |
| Fitness calculation | `evolution.test.ts` › fitness calculation (hand calculation term by term, disqualification penalty, weights, spawn-forward exploit) |
| Initial-condition consistency | `genome.test.ts` › initial-condition consistency; `physics.test.ts` › initial conditions (centre of mass at x = 0, same clearance, zero velocity, same step count, body masses equal plan masses) |
| Seeded reproducibility | `evolution.test.ts` › seeded reproducibility; browser test "the same seed reproduces the same experiment" |
| Genome serialisation | `genome.test.ts` › genome serialization (exact round trip, readable errors, clamping) |
| Save/load integrity | `exports.test.ts` › archive save/load integrity; browser tests "saves an artifact, keeps it across a reload…" and "an exported experiment file loads back to the same state" |
| Export consistency | `exports.test.ts` › genome export, SVG and geometry export consistency, experiment export; browser test "exports genome JSON, geometry JSON, SVG and experiment JSON…" (including a real file download) |
| Evolutionary bookkeeping | `evolution.test.ts` › evolutionary bookkeeping (population size, unique ids, statistics recomputed independently, elites, champion, lineage, immigrants, interventions) |
| Essential interactions in the running app | `e2e/app.spec.ts`: start-up, play/pause/step/reset, replay equals the scored evaluation, overlays and zoom, evolve one generation, run ten generations, Stop, editing a gene, raw JSON validation, archive, exports, phone layout |
| Offline build | Browser test "dist/index.html runs from file:// with all network access blocked" (no requests attempted, bundled fonts present) |
| Guards against numerical failure | `physics.test.ts` › numerical guard rails (forced disqualification; 150 random organisms stay finite) |

## Defects the tests found during development

These were real failures on the way to the result above. Each was fixed in the code, not by relaxing the test, except where noted.

1. **Simulated mass did not match the reported mass.** A capsule was built as a box plus two full discs at full density, so the half of each disc that overlaps the box was counted twice. Segment bodies were heavier than the build plan, the exports and the centre-of-mass placement assumed: 17 % in the failing case, and about 39 % for the shortest, thickest segment the genome allows. The spawn centre of mass was off by 9 mm in the failing case. Found by "gives the physics bodies the masses the build plan predicts" and "starts every organism at rest, at x = 0". Fixed by giving the end discs half density. All experiment results in this package were produced after the fix.
2. **Negative zero in fitness terms.** A zero weight produced a −0 term, which JSON writes as 0, so a reloaded evaluation was not bit-equal to a fresh one. Found by "reloads exactly what was saved". Fixed in the fitness calculation.
3. **A missing favicon caused a 404 request** in every page load, which also meant the page was not strictly self-contained. Found by the start-up browser tests, which fail on any console error. Fixed with an inline icon.
4. **Inspector number fields showed three decimals for two-decimal genes.** Found by "editing a gene creates a new, valid, freshly evaluated candidate". Fixed in the field formatter.

## Unresolved limitations of the testing

- **One browser engine.** Browser tests ran only in headless Chrome. Firefox and Safari were not tested. Touch input was not tested; the phone tests use a phone-sized viewport with mouse events.
- **Cross-engine reproducibility is untested.** Seeded runs are verified bit-identical within V8 (Node and Chrome). Other engines may round `Math.sin`, `Math.cos` and `Math.log` differently and diverge.
- **Hosted-page download path.** When the app runs as a claude.ai artifact, file saving goes through the host's download capability. That path could not be exercised by the automated tests; the ordinary browser download and the Copy button are tested.
- **Physical accuracy is not validated.** The tests check internal consistency (limits respected, masses consistent, determinism, no tunnelling). They do not compare the simulation with measurements of a real mechanism.
- **Results depend on solver settings.** This is a property of the model rather than a test failure, and it is recorded in the dossier: an example champion loses up to 74 % of its distance when the timestep is reduced. No test asserts robustness, because the current system does not have it.
- **Joint limits are soft at the solver level.** The limit test allows 0.15 rad of overshoot, because Box2D corrects limit violations over several steps.
- **Rendering is checked only coarsely.** Tests confirm that the arena and charts paint pixels and that screenshots are produced; they do not compare images.
- **Long runs.** Nothing longer than about 200 simulated generations (stopped early) was exercised in the browser.

## Characterisation run

`npx tsx scripts/characterize.ts` — not a pass/fail test; these are the measurements quoted in the dossier.

```
random genomes: N=1000, disqualified=0 (0.0 %), reasons=[]
fitness quantiles 5/25/50/75/95/max: -5.48 / -1.39 / -0.01 / 1.25 / 5.80 / 14.95
distance quantiles 5/50/95: -4.08 / 0.07 / 4.84 m; forward movers: 36 %
mean evaluation cost: 39.2 ms for 1440 steps (Node v22.23.4)
A-go-far champion distance vs timestep → 1/60s: 4.86, 1/120s: 13.59, 1/240s: 11.55, 1/480s: 12.17
B-efficient champion distance vs timestep → 1/60s: 8.49, 1/120s: 12.70, 1/240s: 5.18, 1/480s: 3.32
C-steady-rough champion distance vs timestep → 1/60s: 11.75, 1/120s: 12.67, 1/240s: 8.30, 1/480s: 10.44
```

## Full log: unit and integration tests

```
RUN  v2.1.9 /home/claude/artifact-breeder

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
 ✓ tests/evolution.test.ts > fitness calculation > is deterministic: the same genome evaluates to bit-identical results
 ✓ tests/evolution.test.ts > seeded reproducibility > reproduces an entire experiment from its seed 1078ms
 ✓ tests/evolution.test.ts > seeded reproducibility > produces a different initial population for a different seed, identical for the same
 ✓ tests/evolution.test.ts > seeded reproducibility > continues identically after save and restore mid-run 1015ms
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > starts from a valid, fully random population of the configured size
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > keeps the population size constant and ids unique
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > records one history entry per generation with correct statistics
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > copies elites unchanged, so the best individual is never lost
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > tracks a best-so-far champion that never decreases
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > records lineage for every individual, with parents that exist
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > really changes the mechanisms from one generation to the next
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > includes the configured number of random immigrants
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > refuses to breed before the generation is evaluated
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > logs hand-edited genomes as interventions and evaluates them
 ✓ tests/evolution.test.ts > evolutionary bookkeeping > sanitises unreasonable configuration values
 ✓ tests/exports.test.ts > genome export > re-imports to exactly the same genome and records units and a disclaimer 861ms
 ✓ tests/exports.test.ts > genome export > a re-imported genome evaluates to the exported result
 ✓ tests/exports.test.ts > SVG and geometry export consistency > draws one outline per part and one marker per joint
 ✓ tests/exports.test.ts > SVG and geometry export consistency > exports geometry in millimetres that matches the simulated build plan
 ✓ tests/exports.test.ts > SVG and geometry export consistency > outlines enclose the area the mass model uses
 ✓ tests/exports.test.ts > experiment export > contains configuration, full history, population and lineage 325ms
 ✓ tests/exports.test.ts > experiment export > says so when a run includes manual interventions
 ✓ tests/exports.test.ts > experiment export > rejects files that are not experiments
 ✓ tests/exports.test.ts > experiment export > ships three distinct, valid example experiments
 ✓ tests/exports.test.ts > archive save/load integrity > reloads exactly what was saved
 ✓ tests/exports.test.ts > archive save/load integrity > renames, deletes and persists those changes
 ✓ tests/exports.test.ts > archive save/load integrity > exports and imports between archives without duplicating entries
 ✓ tests/exports.test.ts > archive save/load integrity > survives corrupted or unavailable storage
 ✓ tests/genome.test.ts > random number generator > is deterministic for a seed and differs between seeds
 ✓ tests/genome.test.ts > random number generator > can save and restore its state
 ✓ tests/genome.test.ts > random number generator > turns text and numbers into 32-bit seeds
 ✓ tests/genome.test.ts > valid genome generation > produces only valid genomes across 500 random draws
 ✓ tests/genome.test.ts > valid genome generation > generates real morphological variety (limb and segment counts differ)
 ✓ tests/genome.test.ts > valid genome generation > keeps every motor and joint gene inside its documented limits 449ms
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
 ✓ tests/physics.test.ts > initial conditions in the physics world > uses the same duration and step count for every organism 458ms
 ✓ tests/physics.test.ts > collision and ground contact > rests a passive organism on the ground without sinking or drifting
 ✓ tests/physics.test.ts > collision and ground contact > never lets any body pass below the ground surface in 60 random runs 895ms
 ✓ tests/physics.test.ts > collision and ground contact > makes contact with the ground: contacts exist after settling
 ✓ tests/physics.test.ts > collision and ground contact > falls under gravity before touching down
 ✓ tests/physics.test.ts > collision and ground contact > builds rough terrain that is flat at the spawn point and bounded elsewhere
 ✓ tests/physics.test.ts > motors and joints > keeps joint angles inside their limits and motor torque under its limit 2277ms
 ✓ tests/physics.test.ts > motors and joints > commands targets that respect amplitude, bias, ramp and limits
 ✓ tests/physics.test.ts > motors and joints > moves an actuated walker but not its unpowered twin
 ✓ tests/physics.test.ts > motors and joints > wraps angles into (−π, π]
 ✓ tests/physics.test.ts > numerical guard rails > disqualifies a run that breaks the speed guard instead of scoring it
 ✓ tests/physics.test.ts > numerical guard rails > keeps every state finite and under the guards for 150 random organisms 1899ms
 ✓ tests/physics.test.ts > numerical guard rails > is unaffected by spawn geometry: the plan and the world agree

 Test Files  4 passed (4)
      Tests  70 passed (70)
   Start at  12:35:09
   Duration  13.51s (transform 195ms, setup 0ms, collect 1.29s, tests 11.54s, environment 1ms, prepare 182ms)
```

## Full log: browser tests

```
Running 18 tests using 1 worker

  ✓   1 e2e/app.spec.ts:60:3 › laboratory start-up › loads with an evaluated random population and no script errors (1.8s)
  ✓   2 e2e/app.spec.ts:73:3 › laboratory start-up › page does not scroll sideways on a phone and shows the population tab (1.8s)
  ✓   3 e2e/app.spec.ts:88:3 › physics arena › steps real physics: time advances, pause freezes, step moves one timestep, reset restarts (2.8s)
  ✓   4 e2e/app.spec.ts:112:3 › physics arena › bodies move continuously under the solver, and the replay reproduces the scored evaluation (4.7s)
  ✓   5 e2e/app.spec.ts:145:3 › physics arena › overlay toggles, zoom and speed controls work without errors (2.5s)
  ✓   6 e2e/app.spec.ts:175:3 › evolution › evolving one generation replaces the population with new, evaluated mechanisms (2.6s)
  ✓   7 e2e/app.spec.ts:194:3 › evolution › runs 10 generations of 16 organisms and reports the real statistics (10.5s)
  ✓   8 e2e/app.spec.ts:226:3 › evolution › Stop ends a long run after the current generation (4.8s)
  ✓   9 e2e/app.spec.ts:244:3 › evolution › the same seed reproduces the same experiment; a new seed does not (5.6s)
  ✓  10 e2e/app.spec.ts:272:3 › evolution › example experiments start from their documented seeds (4.5s)
  ✓  11 e2e/app.spec.ts:287:3 › inspecting and editing organisms › selecting a card loads that organism into the arena and dashboard (2.4s)
  ✓  12 e2e/app.spec.ts:301:3 › inspecting and editing organisms › editing a gene creates a new, valid, freshly evaluated candidate (2.0s)
  ✓  13 e2e/app.spec.ts:327:3 › inspecting and editing organisms › structural edits and raw JSON are validated (2.1s)
  ✓  14 e2e/app.spec.ts:359:3 › archive and exports › saves an artifact, keeps it across a reload, shows it in the arena and deletes it (6.3s)
  ✓  15 e2e/app.spec.ts:395:3 › archive and exports › exports genome JSON, geometry JSON, SVG and experiment JSON that match the live state (2.3s)
  ✓  16 e2e/app.spec.ts:440:3 › archive and exports › an exported experiment file loads back to the same state (3.8s)
  ✓  17 e2e/app.spec.ts:460:3 › offline build › dist/index.html runs from file:// with all network access blocked (2.5s)
  ✓  18 e2e/app.spec.ts:493:1 › phone layout screenshot after evolution (visual record) (10.8s)

  18 passed (1.3m)
```
