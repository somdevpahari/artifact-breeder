# Artifact Breeder v0.2 — Engineering Dossier

Artifact Breeder evolves articulated 2D mechanisms that try to move forward across the ground without wheels. This document records how the genome, physics, scoring and evolution work in v0.2, how to reproduce a run, and what the results do and do not show.

v0.2 exists because v0.1's physics could be exploited. The evidence is in `PHYSICS_INVESTIGATION.md`, the measurements in `BENCHMARKS.md`, the evaluation of robust scoring in `ROBUST_EVOLUTION.md`, and the list of differences in `CHANGELOG.md`. Sections changed since v0.1 are marked **(v0.2)**.

All quantities are SI: metres, kilograms, seconds, radians. Numbers quoted from runs come from `docs/test-logs/`, `investigation/` or `experiments/`, which are written by the scripts named beside them.

## 1. Architecture

| Module | File | Responsibility |
|---|---|---|
| Random numbers | `src/core/rng.ts` | Seeded mulberry32 stream; the only source of randomness |
| Genome | `src/core/genome.ts` | Types, gene ranges, random generation, repair, validation, serialisation, diversity metric |
| Morphology | `src/core/morphology.ts` | Genome → build plan (parts and joints in world coordinates), structural validation |
| Physics | `src/core/physics.ts` | Planck.js world, joint controller, fixed-step integration, guards, metrics, integrity measurements **(v0.2)** |
| Diagnostics | `src/core/diagnostics.ts` | On-demand detail: traces, motor saturation, contact statistics **(v0.2)** |
| Integrity | `src/core/integrity.ts` | Validation conditions, held-out test, check suite, warnings, verdict, robust score, cost model **(v0.2)** |
| Fitness | `src/core/fitness.ts` | Weighted objective, presets, evaluation of one genome |
| Evolution | `src/core/evolution.ts` | Selection, elitism, crossover, mutation, statistics, lineage, two-stage robust evaluation, task interface **(v0.2)** |
| Exports | `src/core/exports.ts` | Genome JSON, experiment JSON, SVG diagram, 2D geometry table |
| Persistence | `src/core/persistence.ts` | Discovery archive with injectable storage |
| Examples | `src/core/examples.ts` | The five shipped experiment configurations |
| Interface | `src/ui/*` | Arena, gallery, dashboard, Physics Integrity panel, inspector, lab, archive, export dialog |
| Workers | `src/ui/evalWorker.ts`, `src/ui/workerPool.ts` | Off-main-thread evaluation with main-thread fallback **(v0.2)** |

`src/core` has no DOM dependency and runs unchanged in Node and in the browser. The build is a single `index.html` with scripts, styles, fonts and the worker script inlined.

## 2. Genome

Unchanged from v0.1. One rigid box chassis carries 1–6 limbs. A limb is a serial chain of 1–3 capsule segments. Each segment hangs from its parent on one revolute joint with hard travel limits and a motor.

| Gene | Range | Unit | Meaning |
|---|---|---|---|
| `chassis.length` | 0.5 – 2.0 | m | Chassis length |
| `chassis.height` | 0.12 – 0.5 | m | Chassis height |
| `chassis.density` | 2 – 10 | kg/m² | Areal density |
| `chassis.friction` | 0.1 – 1.5 | – | Coulomb coefficient |
| `frequency` | 0.25 – 2.5 | Hz | Base actuation frequency shared by all motors |
| `limb.attachX` | −1 – 1 | – | Attachment along the chassis (rear to front) |
| `limb.attachY` | −1 – 1 | – | Attachment across the chassis (bottom to top) |
| `segment.length` | 0.2 – 0.9 | m | Distance between capsule end centres |
| `segment.width` | 0.05 – 0.16 | m | Capsule thickness |
| `segment.density` | 2 – 10 | kg/m² | Areal density |
| `segment.friction` | 0.1 – 1.5 | – | Coulomb coefficient |
| `segment.restAngle` | −2.2 – 2.2 | rad | First segment: direction from straight down, CCW positive. Later segments: bend relative to the parent |
| `segment.limitLo` | −1.4 – −0.05 | rad | Lower joint limit relative to rest |
| `segment.limitHi` | 0.05 – 1.4 | rad | Upper joint limit relative to rest |
| `segment.amplitude` | 0 – 1.2 | rad | Commanded oscillation amplitude |
| `segment.bias` | −0.8 – 0.8 | rad | Offset of the oscillation centre; kept inside the joint travel |
| `segment.phase` | 0 – 2π | rad | Phase offset (wraps) |
| `segment.harmonic` | 1 or 2 | – | Frequency multiplier |
| `segment.maxTorque` | 2 – 60 | N·m | Motor torque limit |
| `segment.maxSpeed` | 0.5 – 8 | rad/s | Motor speed limit |
| `segment.direction` | +1 or −1 | – | Sign of the commanded oscillation |

`repairGenome` clamps every gene and always yields a genome that passes `validateGenome`; `validatePlan` checks the compiled mechanism is one connected tree with every joint anchored on both bodies. Joint travel is at most 2.8 rad, so no joint rotates continuously. Parts of one organism do not collide with each other; read each limb as lying in its own plane. Densities are areal because the model is planar.

## 3. Initial conditions

Every organism is compiled in its rest pose and shifted so its centre of mass is at x = 0 and its lowest point is 0.01 m above the ground, with zero velocity. On rough terrain the pose is lifted by the highest ground point beneath it. **(v0.2)** An optional `spawnLift` raises the pose further; it is zero for scoring and non-zero only in validation and test runs that probe sensitivity to initial conditions.

## 4. Physics

**Engine.** Planck.js 1.4.2, a TypeScript port of Box2D 2.3: rigid bodies, convex polygon and circle fixtures, revolute joints with limits and motors, sequential-impulse solver.

**Integration.** Semi-implicit Euler at a fixed timestep Δt:

```
v ← v + Δt · (F/m + g)        ω ← ω + Δt · τ/I
(velocity iterations: joints, motors, limits, contacts, friction)
x ← x + Δt · v                θ ← θ + Δt · ω
(position iterations: remove penetration and joint drift)
```

The velocity stage is iterative. Each iteration improves the agreement between all constraints; stopping early leaves a residual. **(v0.2)** That residual is what v0.1 champions exploited, so the iteration count is now treated as a physical-fidelity parameter, not a performance knob.

**Contact.** Normal impulses prevent penetration (restitution 0). Friction is Coulomb, |f_t| ≤ μ·f_n, with μ = √(μ_ground · μ_part). Contacts exist only once shapes overlap; position correction then separates them, tolerating 5 mm.

**Mass.** A capsule is a box plus two end discs at half density, so its mass is exactly ρ·(L·w + π·(w/2)²).

**Actuation.** Each joint motor is a velocity motor with a torque limit. Each step:

```
τ_act   = t − t_settle                                  physical time since actuation began
r       = min(1, τ_act / t_ramp)
θ*      = clamp( r · (bias + direction · A · sin(2π · harmonic · f · τ_act + φ)), limitLo, limitHi )
ω_cmd   = clamp( k_p · (θ* − θ), −maxSpeed, +maxSpeed )
```

The command depends on physical time, never on step count (audited: `PHYSICS_INVESTIGATION.md` §2). The simulator never sets a body's position or velocity.

**Energy.** Fitness uses E = Σ |τ_motor · ω_joint| · Δt over the scored window, as in v0.1. **(v0.2)** The integrity measurements separately track signed motor work with the trapezoid rule and compare it with the change in mechanical energy.

**Default simulation parameters (v0.2)** — `DEFAULT_SIM`. The v0.1 values are kept as `LEGACY_SIM_V01`.

| Parameter | v0.2 | v0.1 | Unit | Meaning |
|---|---|---|---|---|
| `dt` | 1/240 | 1/120 | s | Fixed timestep |
| `velocityIterations` | 64 | 8 | – | Velocity solver iterations per step |
| `positionIterations` | 3 | 3 | – | Position solver iterations per step |
| `continuousPhysics` | off | on | – | Box2D time-of-impact sub-stepping |
| `settleTime` | 4 | 2 | s | Unscored time holding the rest pose |
| `evalTime` | 10 | 10 | s | Scored actuation time |
| `maxJointSeparation` | 0.02 | none | m | Guard: disqualify above this |
| `spawnLift` | 0 | – | m | Extra spawn height |
| `gravity` | 9.81 | 9.81 | m/s² | Downward |
| `groundFriction` | 0.9 | 0.9 | – | Ground Coulomb coefficient |
| `rampTime` | 0.5 | 0.5 | s | Ramp-in of the commanded oscillation |
| `kp` | 12 | 12 | 1/s | Position controller gain |
| `terrain` / `roughness` | flat / 0.06 | same | – / m | Ground profile and bump height |
| `uprightAngle` | π/3 | π/3 | rad | Tilt threshold for "upright" |
| `maxLinearSpeed` / `maxAngularSpeed` | 30 / 80 | same | m/s, rad/s | Guards |
| `warmStarting`, `blockSolve` | on | on | – | Solver options (Box2D defaults) |

Why these values: on a 37-organism panel against a fine reference, the v0.1 settings had a median displacement error of 0.65 m, a 90th-percentile error of 4.13 m and a positive bias of 0.71 m; the v0.2 settings have 0.08 m, 0.99 m and 0.15 m, at about twice the compute (`BENCHMARKS.md` §4).

**Ground.** Flat ground is a 5 m slab. Rough ground is a row of 5 m columns following a fixed sum of sines, flat within 2 m of the origin. With TOI off, tunnelling is prevented by the slab thickness and the speed guard (at most 0.125 m per step).

**Guards.** A run is disqualified if any state is non-finite, any body exceeds the speed or spin guard, any body centre is more than 1 m below the surface, or **(v0.2)** a joint's two anchor points separate by more than 20 mm.

**Integrity measurements (v0.2).** Recorded on every run and stored with the metrics. They never enter the fitness.

| Measurement | Meaning | Warning above |
|---|---|---|
| Widest joint gap | Largest distance between the two anchor points of any joint | 5 mm |
| Limit overshoot | Largest excursion of a joint angle past a travel limit | 0.06 rad |
| Deepest penetration | Lowest point of any part below the ground surface | 30 mm |
| Energy created | Largest net rise of (mechanical energy − motor work) over any interval | 2 % of motor work + 0.5 J |
| Speed at scoring start | Centre-of-mass speed at the end of settling | 0.05 m/s |
| Peak speed | Fastest body | 15 m/s |
| Contacts begun, peak spin | Reported, no threshold | – |

Measured on 1000 random genomes at the defaults (`docs/test-logs/characterization.log`): 0 disqualified; widest joint gap median 0.31 mm, maximum 3.72 mm; deepest penetration median 0.0 mm, 99th percentile 23.2 mm, maximum 34.4 mm; limit overshoot 99th percentile 0.048 rad; 979 runs with no warning, 17 flagged as not settled, 3 for limit overshoot, 1 for penetration.

## 5. Evaluation and fitness

Protocol, identical for every organism in an experiment: build the world, place the organism, settle for `settleTime` with motors holding the rest pose, record the centre of mass, actuate for `evalTime`, record the metrics.

Metrics: net forward displacement d; displacement in the second half d_late; motor work E; mass m; upright fraction u; moving segments N; cost of transport E/(m·g·|d|); mean speed, peak speed, maximum height, settle drift; and the integrity measurements.

```
F = w_d·d + w_s·d_late − w_u·(1 − u) − w_e·E/(m·g) − w_c·N
```

Every term is in metres. A disqualified run scores −100. Presets are unchanged from v0.1:

| Preset | w_d | w_s | w_u [m] | w_e | w_c [m] |
|---|---:|---:|---:|---:|---:|
| Go far | 1 | 0.5 | 0.5 | 0.01 | 0 |
| Efficient traveller | 1 | 0.5 | 0.5 | 0.08 | 0.02 |
| Steady walker | 1 | 1 | 3 | 0.02 | 0 |
| Minimal mechanism | 1 | 0.5 | 0.5 | 0.02 | 0.3 |

Measures against reward exploitation:

| Exploit | Countermeasure |
|---|---|
| Spawning further forward | Centre of mass placed at x = 0; displacement measured after settling |
| Falling over at the start | 4 s unscored settle **(v0.2: was 2 s)**; "not settled" warning |
| Travelling on solver residual without a gait | 64 velocity iterations **(v0.2)**; unpowered-twin control in the integrity check |
| Stretching joints | TOI off and joint-separation guard **(v0.2)** |
| One lucky chaotic run | Robust scoring and the held-out test **(v0.2)** |
| Numerical explosion, passing through the floor | Guards |

## 6. Robust scoring (v0.2)

Single-run scoring ("original objective") remains the default and is unchanged in definition. Robust scoring is optional (`EvoConfig.robust`).

**Stage 1, screening.** Every organism gets one run at the nominal settings.

**Stage 2, validation.** The `validateTop` leading organisms (default 4) are re-run under three validation conditions, each changing one thing a real mechanism would not notice:

| Condition | Change | Cost (nominal runs) |
|---|---|---:|
| Half timestep | Δt / 2 | 2.00 |
| Double solver iterations | velocity iterations × 2 | 1.65 |
| Start 1 mm higher | `spawnLift` + 1 mm | 1.00 |

**Robust score** = the lowest fitness over the nominal run and the three validation runs. A disqualification in any of them disqualifies the organism. Validated organisms are ranked by robust score; the rest by their screening fitness. Validation usually lowers a score, which can bring an unvalidated organism into the leading group; it is then validated too, until the leading group is validated throughout. Elites and the champion are always validated organisms.

The score is a worst case of fitness values, so it carries each run's stability and energy terms and penalises variability implicitly. It adds no extra penalty term: a mechanism that walks 10 m in its worst run still scores about 10, far above a stationary one near 0 (tested).

**Held-out test.** One further configuration is never used for selection: quarter timestep, double iterations, start 0.5 mm higher. It is finer than every validation condition. The Integrity panel, `npm run experiments` and the multi-seed comparison report it as the independent check.

**Budget accounting.** Runs are charged in nominal-run equivalents from the measured cost model time ∝ steps × (35 + velocity iterations) (`investigation/07-cost-model.log`). `Evolution.simRuns` and `Evolution.cost` accumulate both.

**What the comparison found** (`ROBUST_EVOLUTION.md`; 16 seeds, 184-unit budget): robust scores were calibrated (median optimism −0.19 m, none overstating by more than 2 m, against 4 of 16 for single-run scoring and 9 of 16 under v0.1 numerics). At equal budget robust evolution completed about 5 generations against 12 and its champions had lower median test fitness (15.26 against 20.45). Robust scoring bought trustworthy numbers, not better mechanisms, at this budget.

## 7. Evolutionary algorithm

A generational genetic algorithm, unchanged from v0.1 except that ranking and selection use the score defined above. Defaults: population 16, 10 target generations, 2 elites, tournament size 3, crossover probability 0.7, per-gene mutation probability 0.12, mutation step 0.12 of each gene's range, structural mutation probability 0.2, 1 random immigrant per generation, robust off, 4 leaders validated when robust is on.

- **Selection.** Tournament of k drawn with replacement.
- **Elitism.** Elites are copied with their evaluation and validation results.
- **Crossover.** Limb-level and uniform; limbs are kept in rear-to-front order so limb i is exchanged with limb i.
- **Mutation.** Gaussian step per gene scaled to its range, reflected at the bounds; flips of `harmonic` and `direction`; occasional structural change (add, duplicate, remove a limb; add or remove a distal segment).
- **Diversity.** Mean pairwise root-mean-square difference of range-normalised genome vectors.
- **Bookkeeping.** Id, origin, parents and operator log per individual; per-generation statistics; lineage for every individual; logged interventions; **(v0.2)** validated count, best robust score, physics runs and cost.
- **Task interface (v0.2).** `pendingTasks()` lists the physics runs still needed and `applyResult()` records one. Results may arrive in any order; the outcome is the same (tested), which is what allows evaluation in parallel workers.

Nothing guarantees improvement.

## 8. Web Workers (v0.2)

Evaluations run in up to 4 Web Workers (cores − 1). The worker script is inlined into the page and started from a `blob:` URL, so the single-file build works from `file://` with no extra files. If a worker cannot be started or fails, the pool falls back to the main thread and says so on the dashboard. Appending `#main-thread` to the address forces the fallback.

- **Reproducibility.** An evaluation is a pure function of genome, settings and weights. The random stream and all bookkeeping stay on the main thread. Worker and main-thread runs of the same experiment produce byte-identical state (browser test).
- **Cancellation.** Stop drops queued jobs and terminates running workers, which are replaced. Results already received are kept; the generation resumes on the next Evolve or Run.
- **Memory.** Each evaluation builds and discards its own world. Main-thread heap after garbage collection grew 0.1 MB over 20 generations in the browser test.
- **Responsiveness.** Median frame interval 16.7 ms while a generation was evaluating in the browser test.

## 9. Reproducibility

One seeded stream drives generation, selection, crossover and mutation. Evaluation uses no randomness.

**Within one runtime** (one Node version, or one browser build), the same seed and settings give byte-identical populations, statistics and state hashes. `npm run experiments` repeats each example and compares hashes.

**(v0.2, corrected)** **Across runtimes the guarantee does not hold.** v0.1 assumed Node and Chrome would agree because both use V8. Measured: on 37 organisms, Node 22 and Chrome 153 matched to the last bit in none; all agreed within 0.2 µm (`investigation/09-cross-runtime.log`). Because the dynamics are chaotic, that is enough for whole experiments to diverge: of three shipped examples, two followed a different history in Chrome from generation 3 or 4 onward (`investigation/10-cross-runtime-evolution.log`). An experiment file therefore reproduces exactly only in the runtime that wrote it. When the app replays a result saved by another runtime it reports agreement "to within 0.01 mm" where that holds.

**Backward compatibility.** A configuration that names a timestep but has no `continuousPhysics` field was written by v0.1. It is completed with the v0.1 behaviour and reproduces the v0.1 numbers in the same runtime (unit test: the full v0.1 experiment A history). v0.1 experiment files (format version 1) load, continue exactly, and are flagged as legacy. v0.2 writes format version 2.

**Historical fitness values are not comparable with v0.2 values.** See `CHANGELOG.md`.

## 10. Exports

Unchanged in format: genome JSON (re-importable), experiment JSON (re-loadable; now format version 2 with validation results, physics runs and cost), SVG diagram at 1:1 in millimetres, 2D geometry JSON for CAD reconstruction. None is a fabrication-ready assembly.

## 11. Measured behaviour

From `docs/test-logs/characterization.log` (Node v22.23.4, v0.2 defaults): 1000 random genomes, 0 disqualified; fitness quantiles 5 % / 25 % / 50 % / 75 % / 95 % / max: −5.41 / −1.31 / −0.01 / 1.16 / 5.03 / 17.20; 36 % moved more than 0.5 m forward; mean evaluation cost 93.8 ms for 3360 steps.

From `experiments/RESULTS.md` (Node; one run each, so these are illustrations, not statistics):

| Experiment | Score at generation 0 → final | Held-out test fitness | Random search, same budget (nominal fitness) | Integrity verdict of the champion |
|---|---:|---:|---:|---|
| A · Go far | 4.14 → 13.00 | 12.16 | 12.45 | Consistent (weakest setting keeps 93 %) |
| B · Efficient traveller | 3.98 → 14.53 | 15.78 | 10.22 | Sensitive (58 %) |
| C · Steady walker, rough ground | 10.78 → 25.07 | 18.67 | 19.97 | Not credible (20 %) |
| D · Go far, robust scoring | 3.81 → 13.82 (robust score) | 16.36 | 17.38 | Consistent (99 %) |
| E · v0.1 solver, for comparison | 3.12 → 13.12 | −0.43 | 11.45 | Not credible (6 %) |

Reading these honestly:

- E reproduces the v0.1 failure: 12.70 m as scored, 1.56 m on the held-out test.
- C shows that converged numerics do not make a gait robust. On rough ground the single-run champion travels 15.78 m as scored and 3.16 m when started 1 mm higher. That is chaotic sensitivity, not a solver artefact, and the integrity check reports it.
- In A and D, random search with the same budget found a nominal fitness close to or above the evolved score. Single runs prove little; the 16-seed comparison is the evidence, and there single-run evolution beat random search in 15 of 16 seeds while robust evolution did not separate from it.

## 12. Known limitations

- **2D.** No lateral balance. Self-collision is off.
- **Solver convergence.** 64 iterations is much better than 8, not exact. One benchmark organism needed 128 to converge and is still overstated by about 30 % at the defaults.
- **Chaos.** A single evaluation is a sample. Robust scoring uses four; that narrows but does not close the gap.
- **Contact.** One Coulomb coefficient per surface; overlap-then-correct contacts with up to a few centimetres of single-step penetration for fast limbs.
- **Actuators.** Ideal torque sources with hard limits; no rotor inertia, gearing, backlash, joint friction, heat or electrical model.
- **Energy.** Mechanical work only; no holding cost, no regeneration.
- **Structure.** Rigid bodies; no stress or fatigue.
- **Slow fallers.** 1.7 % of random organisms are still moving after 4 s of settling. Flagged, not excluded.
- **Robust mode cost.** At equal budget it runs fewer generations and, in the comparison, produced weaker champions.
- **Verdict thresholds** (80 % and 50 % of scored distance) and warning limits are conventions chosen from the benchmark data, not derived quantities.
- **Reproducibility.** Per runtime only.
- **No physical validation.** Nothing in this software has been compared with a built machine.

## 13. Novelty

A mechanism found here may look unusual, and may not have appeared before in this program. Neither makes it new to the world. No prior-art search has been done and nothing produced by Artifact Breeder is a novelty or patentability claim. Passing the integrity check means a simulated result is numerically reliable; it is a reason to study a design further, not evidence that it can be built or would walk.

## 14. Third-party components

- Planck.js 1.4.2 — MIT License (Erin Catto, Ali Shakiba). Bundled.
- Barlow Semi Condensed and IBM Plex Mono — SIL Open Font License 1.1, via Fontsource. Bundled as WOFF2.
- Build and test tools (not shipped in the app): TypeScript, Vite, vite-plugin-singlefile, Vitest, Playwright, tsx.
