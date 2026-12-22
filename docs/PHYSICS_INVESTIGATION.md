# Artifact Breeder v0.2 — Physics Investigation Report

**Question.** v0.1 reported that Champion B loses about 74 % of its displacement at a quarter of the timestep, and Champion A about 10 %. Why, and what should change?

**Short answer.** The timestep was a symptom. The cause was the constraint solver: v0.1 ran 8 velocity iterations per step, which leaves joints, motors and contacts far from solved. Evolution found mechanisms that travel on that leftover error. Champion B is one of them. Champion A is a real mover whose single reported score happened to be a lucky draw from a noisy evaluation.

Every number below comes from a script in `scripts/` and a log in `investigation/`. The scripts pin the v0.1 settings and read the preserved v0.1 champions from `baseline/v0.1/`, so they keep reproducing these logs after the v0.2 changes.

## 1. Reproduction

`scripts/investigate-1.ts` → `investigation/01-reproduce-v0.1.log`, unmodified v0.1 physics.

| Timestep | Champion A [m] | Champion B [m] | Champion C [m] |
|---|---:|---:|---:|
| 1/60 s | 4.86 | 8.49 | 11.75 |
| 1/120 s (v0.1) | 13.59 | 12.70 | 12.67 |
| 1/240 s | 11.55 | 5.18 | 8.30 |
| 1/480 s | 12.17 | 3.32 | 10.44 |
| 1/960 s | 10.91 | 2.43 | 9.98 |

Champion B: 12.70 m → 3.32 m at a quarter timestep, a loss of 74 %, as reported. At an eighth it keeps 19 %.

The same log shows something v0.1 never measured: at 1/120 s the two anchor points of a joint were pulled up to 18 mm (A), 33 mm (B) and 28 mm (C) apart. These are supposed to be rigid pins.

## 2. Audit

| Item | Finding | Evidence |
|---|---|---|
| Motor commands tied to frame count? | No. The target angle is a function of physical time since actuation began. At 1/60 to 1/960 s the commanded waveform agrees to 1.5 × 10⁻¹⁴ rad and has the same 32 zero crossings. | `03-timing-iterations-settle.log` (a); regression test "motor commands follow physical time" |
| Physical duration preserved when the timestep changes? | Yes. 12.0000 s simulated and 10.0000 s scored at every timestep; step counts scale exactly. | same |
| Evaluation conditions otherwise identical? | Yes. Only `dt` changes; gravity, friction, controller gain, ramp and guards are the same objects. | code inspection; `benchmark-*.ts` |
| Controller | Proportional position control through a velocity motor with torque and speed limits. Gain 12 s⁻¹ is far from the discrete stability limit at any tested timestep. Not a source of timestep dependence by itself. | code inspection |
| Solver effort | 8 velocity and 3 position iterations per step (the Box2D defaults for games). **This is the main problem**; see section 3. | `02`, `03` (b), `05`, panel benchmark |
| Time-of-impact (TOI) sub-stepping | On by default in Planck. TOI sub-steps resolve contacts only and ignore joints. **It is what pulled joints centimetres apart.** | `02`; panel benchmark |
| Contact model | Contacts are created only once shapes overlap, then pushed apart by position correction with a 5 mm tolerance. A fast limb can sink for one step. Not the cause of B's behaviour. | `02` (slop row); BENCHMARKS §5 |
| Settling | 2 s was too short. 80 of 300 random organisms were still moving when scoring began. | `03` (c), `06` |
| Fitness evaluator | Computes what it says. It had no way to notice numerical trouble. | unit tests; code inspection |
| Energy bookkeeping | Solver-created energy is small (≈ 1 J against ≈ 2000 J of motor work for B). The exploit is not free energy; the motors do real work on a mis-solved system. | `01` |

## 3. Diagnosis

### 3.1 The solver was under-converged, and velocity iterations are the controlling variable

Champion B at 1/120 s with TOI off, varying one iteration count at a time (`03` b):

| Velocity / position iterations | 4/3 | 8/3 | 16/3 | 32/3 | 64/3 | 128/3 | 8/1 | 8/12 | 8/24 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Distance [m] | 13.17 | 12.23 | 6.22 | 4.25 | 2.15 | 3.77 | 12.53 | 12.55 | 12.37 |

Raising velocity iterations from 8 to 64, with the timestep unchanged, removes 82 % of the distance. Position iterations make no difference.

A smaller timestep does not substitute for iterations. Organism B3 (another member of run B) travels 10.08 m under v0.1 settings and 3.71 m at the reference; at 1/960 s with 8 iterations it still shows 8.07 m (BENCHMARKS §4). Halving the timestep helps only because it doubles the iterations per second of simulated time.

On the 37-organism panel (3 v0.1 champions, 9 other evolved organisms, 24 unselected random genomes, 1 hand-made biped), against a reference at 1/960 s and 64 iterations:

| Setting | Median \|error\| | 90th pct \|error\| | Max \|error\| | Mean bias | Rank correlation | Cost |
|---|---:|---:|---:|---:|---:|---:|
| 1/120 s, 8 it, TOI on (v0.1) | 0.65 m | 4.13 m | 10.19 m | +0.71 m | 0.865 | 40 ms |
| 1/960 s, 8 it | 0.22 m | 0.93 m | 4.35 m | +0.20 m | 0.973 | 145 ms |
| 1/120 s, 64 it, TOI off | 0.20 m | 1.31 m | 1.81 m | +0.18 m | 0.985 | 46 ms |
| 1/240 s, 64 it, TOI off (v0.2) | 0.08 m | 0.99 m | 2.49 m | +0.15 m | 0.994 | 85 ms |
| 1/480 s, 64 it, TOI off | 0.03 m | 0.45 m | 1.58 m | −0.04 m | 0.996 | 161 ms |

The bias is positive at every cheap setting: an under-converged solver overstates displacement on average. Sixty-four iterations at the v0.1 timestep cost about the same as the v0.1 settings, because TOI was expensive, and are three times more accurate at the median.

### 3.2 Organisms travelled with their motors only holding a pose

`03` (c), `04`, `08`. Take 300 random genomes, set every oscillation amplitude and bias to zero, and evaluate. The motors now only hold the rest pose; nothing should travel.

| | v0.1 numerics | v0.2 numerics |
|---|---:|---:|
| Twins moving more than 0.10 m | 54 of 300 | 0 of 300 |
| Twins moving more than 0.50 m | 18 of 300 | 0 of 300 |
| Largest displacement | 5.48 m | 0.018 m |

The worst case travelled 5.48 m while its motors did 688 J of work, and never came to rest in 20 s. With 64 iterations at the same timestep it moves 0.00 m and its motors do 0 J.

Interpretation: with too few iterations the joint, motor and contact constraints disagree at the end of each step. The position servo sees that disagreement as an error and corrects it, every step, indefinitely. The result is a numerically driven vibration, and uneven friction turns vibration into travel. That reading fits the evidence (work is done, it vanishes with iterations, it does not need a commanded gait) but the mechanism itself was not isolated further.

This is the "possible exploitation of the simulation" the brief asked about, confirmed. Roughly one random organism in six had access to it, so selection found it readily.

### 3.3 TOI sub-stepping pulled joints apart

`02`, panel benchmark. With everything else at v0.1 values:

| | TOI on | TOI off |
|---|---:|---:|
| Worst joint separation, panel median | 18.2 mm | 2.6 mm |
| Worst joint separation, panel maximum | 63.2 mm | 29.1 mm |
| Deepest ground penetration, panel median | 5.8 mm | 18.3 mm |
| Champion B distance | 12.69 m | 12.42 m |

TOI keeps limbs from sinking into the ground, at the price of stretching the joints by centimetres. It is **not** the cause of Champion B's distance, which is unchanged without it. Turning TOI off trades joint stretch for impact-step penetration; at the v0.2 timestep and iteration count both are small (panel: joint separation median 0.3 mm, maximum 3.3 mm; penetration median 1.0 mm, maximum 23.9 mm). Tunnelling is not a risk without TOI: the ground is a 5 m slab and the speed guard limits travel to 0.125 m per step.

### 3.4 Evaluation is chaotic, so one run is a noisy sample

`02`. Champion A at v0.1 settings, eight runs whose spawn heights differ by 10 µm: 11.09 ± 3.91 m. The 13.59 m that v0.1 reported was one draw from that spread. With a converged solver the spread shrinks (12.20 ± 0.54 m at v0.2 settings; 12.26 ± 0.24 m at 1/960 s) but does not vanish, and it will not: legged contact dynamics depend sensitively on initial conditions. Selecting the best of many noisy scores then biases the winner's score upward. This is why v0.2 adds validation runs and a held-out test, and does not stop at better solver settings.

### 3.5 Settling was too short

`06`. Under converged numerics, 266 of 300 unpowered organisms are at rest within 2 s and 295 within 4 s. With a 2 s settle, 10 of 300 still move more than 0.10 m afterwards (largest 0.43 m, a continuing fall); with 4 s, none of 300 does (largest 0.05 m).

## 4. Do the mechanisms converge?

`05-iteration-convergence.log`; BENCHMARKS §1–2. At 64 or more iterations, across 1/240 to 1/960 s:

| Organism | Range of mean distance | Reading |
|---|---:|---|
| Champion A | 11.9 – 12.4 m | Converges. About 12.1 m. |
| A2 (runner-up of run A) | 15.6 – 16.2 m | Converges. Better than the v0.1 champion; v0.1 scored it 11.3 m. |
| B1 | 8.7 – 10.0 m | Converges to about 9.2 m; v0.1 scored it 12.6 m. |
| B3 | 3.7 – 4.9 m | Converges to 3.7 m, but only from 128 iterations; v0.1 scored it 10.1 m. |
| Champion C (rough ground) | 9.3 – 12.1 m | A real mover with a wide chaotic spread (sd about 1 m). |
| Champion B | 0.5 – 3.8 m | **Does not converge.** No setting agrees with the next. Certainly not 12.7 m. |
| B2 | 4.8 – 8.3 m | Does not converge. |

So the answer to "do they converge or stay sensitive" is: both kinds exist. The run-A lineage converges. The run-B lineage was built on the solver artefact; some of its members settle at a fraction of their v0.1 score and others, including Champion B, remain sensitive at every setting tested. Decreasing the timestep did not make everything converge, and for B3 it was beside the point.

## 5. Changes made, and their regression tests

All in `tests/integrity.test.ts` unless noted. Each test fails on the v0.1 behaviour it replaces.

| Change | Justification | Regression test |
|---|---|---|
| Velocity iterations 8 → 64 | §3.1, §3.2 | "champion B travels 12.7 m under v0.1 numerics and under 5 m under v0.2"; "velocity iterations alone remove most of champion B's distance" |
| Timestep 1/120 → 1/240 s | Panel accuracy at equal iterations; smaller impact-step penetration and joint error | "uses the v0.2 defaults chosen by the convergence benchmark"; "champion A is a real mover" |
| TOI sub-stepping off | §3.3 | "joints separate by over 15 mm under v0.1 numerics and under 5 mm under v0.2"; "turning TOI off is what fixes it" |
| Settling 2 s → 4 s | §3.5 | "an unpowered twin moves only if it was still falling, and that is flagged" |
| Joint-separation guard (20 mm → disqualified) | A mechanism whose pins come apart is not the mechanism described by the genome | "disqualifies a run whose joints separate beyond the guard" |
| Integrity measurements on every run: joint gap, limit overshoot, penetration, solver-created energy, contacts begun, peak spin, speed at scoring start | Numerical trouble was invisible in v0.1 | "are recorded on every evaluation…"; "observe without changing the run"; "account for energy" |
| Warnings derived from those measurements | Detection of numerical instability short of disqualification | "raises warnings for v0.1 numerics, pulled joints and unsettled starts" |
| `spawnLift` setting | Needed to probe initial-condition sensitivity | "spawnLift raises the spawn pose by exactly that much" |
| Robust scoring, validation conditions, held-out test | §3.4 | `tests/robust.test.ts` (16 tests); "validation conditions and the held-out test" and "the integrity check suite" in `tests/integrity.test.ts` |

Not changed: the controller, the motor model, the friction model, the joint-limit handling, the energy definition used in fitness, the genome. The audit found no fault in them that the evidence could tie to the sensitivity. Joint limits overshoot by at most 0.026 rad on the benchmark organisms at v0.2 settings, inside Box2D's own 0.035 rad tolerance.

No displacement or fitness value is adjusted, clamped or smoothed anywhere. The fixes change how the physics is solved; the scores are whatever the solver then produces.

## 6. Comparison with the v0.1 baseline

| Organism | v0.1 score (distance) | v0.2 nominal | Fine reference (1/960 s, 64 it) |
|---|---:|---:|---:|
| Champion A | 13.59 m | 12.39 m | 12.14 ± 0.16 m |
| Champion B | 12.70 m | 1.02 m | 2.50 ± 0.76 m |
| Champion C | 12.67 m | 11.81 m | 10.23 ± 0.84 m |
| A2 | 11.26 m | 15.66 m | 16.19 ± 0.30 m |
| B3 | 10.10 m | 4.95 m | 3.71 ± 0.05 m |

(v0.2 nominal values from the position-iteration rows of BENCHMARKS §2, 2 s settle; the 4 s settle of the shipped default changes them slightly.)

**Historical fitness values are not comparable with v0.2 values.** A v0.1 fitness was computed by a solver that overstated displacement by 0.7 m on average and by up to 10 m. v0.1 experiment files still load, are completed with the v0.1 behaviour, are flagged as legacy in the interface, and reproduce their v0.1 numbers (tests "v0.1 results stay reproducible"). They should be read as records of what v0.1 computed, not as measurements of the mechanisms.

## 7. What remains unreliable

- **64 iterations is not fully converged.** B3 needs 128. v0.2 nominal still overstates it by about 30 %. The "double solver iterations" validation run exists for this reason.
- **Chaos is irreducible.** Even at the reference, some organisms vary by 0.3 to 1.1 m between starts 20 µm apart. A single evaluation remains a sample.
- **Impact-step penetration.** Up to 24 mm at v0.2 settings on the panel and up to 34 mm among 1000 random genomes (99th percentile 23 mm). Flagged as a warning above 30 mm.
- **Slow fallers.** 17 of 1000 random organisms are still moving faster than 0.05 m/s after 4 s of settling (`docs/test-logs/characterization.log`). They are flagged ("not settled"), not excluded. Their unpowered twins rarely travel far: none of 300 moved more than 0.10 m in one sample, and 1 of 40 moved 0.16 m in another.
- **Cross-runtime differences.** `09-cross-runtime.log`: Node 22 and Chrome 153 are **not** bit-identical. On the 37-organism panel none of the results matched to the last bit; all agreed within 0.2 µm. The v0.1 documentation assumed bit-identity across the two because both use V8; that was not tested then and is false. Because the dynamics are chaotic, the gap is enough to change whole experiments: two of three example experiments followed a different evolutionary history in Chrome than in Node from generation 3 or 4 onward (`10-cross-runtime-evolution.log`). Runs are bit-reproducible within one runtime only, and the browser gives the same results with or without Web Workers.
- **None of this is physical validation.** A numerically reliable result in a 2D rigid-body model with ideal motors says nothing yet about a built machine.
