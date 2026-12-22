# Changelog

## v0.2.0 — Physics integrity and robust evolution

v0.2 continues v0.1; nothing was rebuilt. The complete v0.1 source archive, offline build, experiment results, documents and test logs are preserved unchanged in `baseline/v0.1/` (checksums in `baseline/v0.1/SHA256SUMS`).

### Why

v0.1 reported that one champion lost 74 % of its distance at a quarter of the timestep. The investigation (`PHYSICS_INVESTIGATION.md`) found the cause: 8 solver iterations per step left the constraints unsolved, and evolution exploited the residual. Under v0.1 settings, 54 of 300 random organisms travelled more than 10 cm, and one of them 5.5 m, with their motors only holding a pose.

### Physics changes

| Setting | v0.1 | v0.2 | Reason |
|---|---|---|---|
| Velocity iterations per step | 8 | 64 | Under-converged solver was the main source of inflated and exploitable scores |
| Timestep | 1/120 s | 1/240 s | Better accuracy at equal iterations; smaller joint and contact error |
| Time-of-impact sub-stepping | on | off | It ignored joints and pulled them up to 63 mm apart |
| Settling before scoring | 2 s | 4 s | 80 of 300 organisms were still moving at 2 s |
| Joint-separation guard | none | 20 mm → disqualified | A mechanism whose pins come apart is not the one in the genome |

Not changed: genome, controller, motor model, friction model, joint-limit handling, fitness formula, objective presets, energy definition, evolutionary operators.

Cost: one evaluation takes about 94 ms in Node 22, against about 40 ms in v0.1.

### Backward compatibility

- **Fitness values from v0.1 and v0.2 are not comparable.** v0.1 scores were computed by a solver that overstated displacement by 0.7 m on average and by up to 10 m on the benchmark panel. The three v0.1 example champions re-measured at a fine reference: A 13.59 → 12.14 m, B 12.70 → 2.50 m, C 12.67 → 10.23 m.
- **v0.1 files still work.** A v0.1 experiment file, configuration or archived artifact has no `continuousPhysics` field. It is recognised by that, completed with the v0.1 behaviour, and reproduces its v0.1 numbers in the runtime that wrote it. The interface flags it as legacy. Unit tests replay the entire v0.1 experiment A history and the stored evaluation of champion B.
- **Example experiments A–C** keep their seeds and objectives but now use v0.2 numerics, so `experiments/RESULTS.md` has new numbers. The v0.1 results are in `baseline/v0.1/experiments/`. Example E runs the v0.1 "Efficient traveller" configuration unchanged.
- **Experiment file format** is now version 2 (adds robust mode, validation results, physics-run and cost counters). Version 1 files load. v0.1 cannot read version 2 files.
- **Metrics** gain an optional `integrity` block. Results saved by v0.1 do not have it and are reported as such.
- **Stop** now cancels immediately and can leave a generation partly evaluated; Evolve or Run completes it. In v0.1 Stop waited for the generation to finish.
- **Dashboard "robustness check"** is replaced by the Integrity tab.

### Correction to v0.1 documentation

v0.1's documents said seeded runs were bit-identical in Node and Chrome because both use V8. That was an assumption and it is wrong. Node 22 and Chrome 153 agree to within 0.2 µm on single evaluations but not to the last bit, and two of three example experiments follow a different evolutionary history in the two runtimes after 3–4 generations. Reproducibility is guaranteed within one runtime only.

### Added

- **Integrity measurements** on every evaluation: widest joint gap, joint-limit overshoot, deepest ground penetration, energy created by the solver, contacts begun, peak spin, speed when scoring starts. Warnings are derived from them.
- **Robust scoring** (optional; Experiment tab). Each generation is screened with one run per organism; the leaders are re-run with half the timestep, double the solver iterations and a 1 mm higher start, and ranked by their worst fitness. Elites and the champion are always validated organisms. The original single-run objective remains the default.
- **Held-out test.** A finer configuration (quarter timestep, double iterations, 0.5 mm higher start) that is never used for selection.
- **Physics Integrity tab.** For the selected organism: scored run, the three validation runs, the held-out test, a timestep convergence curve, an unpowered-twin control, the v0.1 solver for comparison, a verdict (consistent, sensitive, not credible), nominal against robust fitness, and numerical warnings. It states that it checks the simulation, not a physical machine.
- **Web Workers.** Evaluation runs off the main thread, with progress, immediate cancellation and automatic fallback. Works in the single-file build from `file://`. Results are identical to main-thread evaluation.
- **Budget accounting.** Physics runs and cost in nominal-run equivalents, shown on the dashboard and exported.
- **Experiment tab:** scoring mode, leaders validated per generation, numerical-settings preset (v0.2 / v0.1 legacy / custom), velocity iterations, TOI switch, a warning when legacy numerics are selected.
- **Examples:** D (robust scoring) and E (v0.1 solver, for comparison).
- **Scripts:** `investigate-1…8`, `benchmark-panel`, `benchmark-champions`, `compare-evolution`, `cross-runtime`, `cross-runtime-evolution`, `measure-cost`, and report generators.
- **Documents:** `PHYSICS_INVESTIGATION.md`, `BENCHMARKS.md`, `ROBUST_EVOLUTION.md`, this changelog.
- **Tests:** unit tests 70 → 117, browser tests 18 → 25 (logs in `TESTING_REPORT.md`).

### What the validation showed

- Under v0.2 numerics, no unpowered twin among 300 moved more than 2 cm.
- 16-seed comparison at equal budget (`ROBUST_EVOLUTION.md`): champions evolved under v0.1 numerics overstated their independent test fitness by a median of 2.91 m; under v0.2 numerics with single-run scoring by 0.61 m; with robust scoring by −0.19 m.
- Robust scoring did **not** produce better mechanisms at equal budget: it completed about 5 generations instead of 12 and its champions had lower median test fitness (15.26 against 20.45). It produced scores that can be trusted.
- Converged numerics do not make a gait robust: the single-run champion of example C (rough ground) keeps 20 % of its distance when started 1 mm higher.

### Known issues

See `ENGINEERING_DOSSIER.md` §12 and `TESTING_REPORT.md`.

## v0.1.0

First release: Planck.js physics, mechanical genome, seeded genetic algorithm, arena, gallery, dashboard, genome inspector, experiment lab, discovery archive, JSON/SVG/geometry exports, 70 unit tests, 18 browser tests, single-file offline build.
