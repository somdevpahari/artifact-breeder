# Artifact Breeder v0.3 — Adaptive evolution comparison

## Design fixed before the runs

Eight seeds (11, 29, 47, 71, 101, 131, 173, 211), population 16, two elites, validation group four. Each method has a hard cap of 192 **modeled nominal-run equivalents**. The next task is refused if it exceeds the remaining allowance; final generations may be partial. Champions are updated using only eligible completed evaluations. Simulated time is always four seconds settling plus ten seconds actuation. Mode order rotates across seeds. No held-out score feeds selection or algorithm tuning.

Single mode uses one nominal run. Robust mode is the v0.2 policy: nominal screening and all three validation conditions for competitive leaders. Adaptive mode uses the **same** worst-of-four objective, testing raised start first, double iterations next, half timestep last. A partial minimum is an upper bound on the eventual minimum: once it falls out of the leading group, further checks can be deferred. Fully validated leaders are required; the algorithm resumes deferred candidates if they become competitive. Results are cached for unchanged elites. Both modes can use unvalidated or partially validated candidates in tournaments, so breeding trajectories can differ. This is deterministic bounded validation, not statistical confidence-bound selection, not an adaptive physics solver, and not shorter/coarser evaluation of each screened candidate.

The cost proxy is inherited from v0.2: steps × (35 + velocity iterations), normalized to nominal. It does not account for genome complexity, contact count, early disqualification or diagnostic overhead. Actual process CPU seconds, elapsed time, integrated steps and requested iteration-work are retained in the raw results. Physics benchmarks ran concurrently; wall time includes contention. Equal proxy budget is **not** equal CPU time, and no claim of a universally fair wall-clock speedup is made.

## Measured outcomes

| Method | Seeds | Mean proxy cost | Mean CPU [s] | Mean reached generation | Numerical holdout mean [m] | Mechanical worst-condition mean [m] | Holdout DQ / 32 |
|---|---|---|---|---|---|---|---|
| single | 8 | 192.000 | 22.086 | 13.000 | 16.670 | 14.425 | 0 |
| robust | 8 | 191.694 | 20.039 | 6.500 | 9.619 | 8.815 | 0 |
| adaptive | 8 | 191.400 | 20.308 | 6.750 | 9.712 | 8.909 | 0 |

The numerical holdout is the original quarter timestep / double iterations / +0.5 mm start. Three independent mechanical holdouts use quarter timestep and fourfold iterations, with different friction/tilt/restitution/terrain combinations from the diagnostic probes. All mechanical holdouts were rerun after correcting the orientation-reference bug, without changing any search or selection. Their exact settings are serialized in each row of `release-v03/evolution.json`. Holdout DQ distances are recorded as zero by the simulation and included in the performance summary; DQ counts accompany them. These finite predeclared holdouts are a generalization test, not hardware ground truth or a random sample of all operating conditions.

| Seed | Single numeric [m] | Robust numeric | Adaptive numeric | Single mechanical worst | Robust mechanical worst | Adaptive mechanical worst |
|---|---|---|---|---|---|---|
| 11 | 11.645 | 12.959 | 12.959 | 7.770 | 12.003 | 12.003 |
| 29 | 20.929 | 15.079 | 15.079 | 10.655 | 12.684 | 12.684 |
| 47 | 18.476 | 12.543 | 12.543 | 18.048 | 11.968 | 11.968 |
| 71 | 14.258 | 12.727 | 12.727 | 13.508 | 11.121 | 11.121 |
| 101 | 21.737 | 3.412 | 4.159 | 20.914 | 3.375 | 4.124 |
| 131 | 15.598 | 3.937 | 3.937 | 15.173 | 3.900 | 3.900 |
| 173 | 8.427 | 8.717 | 8.717 | 8.095 | 8.169 | 8.169 |
| 211 | 22.287 | 7.578 | 7.578 | 21.233 | 7.301 | 7.301 |

![Budget comparison](evolution.png)

## Paired uncertainty and interpretation

- Adaptive minus single, numerical holdout displacement: mean paired difference **-6.957 m**, seed-pair bootstrap 95% interval [-11.578, -2.603] m; positive in 2/8 seeds.
- Adaptive minus robust, numerical holdout displacement: mean paired difference **0.093 m**, seed-pair bootstrap 95% interval [0.000, 0.280] m; positive in 1/8 seeds.
- Adaptive minus single, worst mechanical holdout displacement: mean paired difference **-5.516 m**, seed-pair bootstrap 95% interval [-10.724, -0.520] m; positive in 3/8 seeds.
- Adaptive minus robust, worst mechanical holdout displacement: mean paired difference **0.094 m**, seed-pair bootstrap 95% interval [0.000, 0.281] m; positive in 1/8 seeds.

These intervals are exploratory with only eight seeds and one budget. They are not a broad performance ranking. No thresholds or conditions were changed after looking at holdout results. Adaptive validation can save work on candidates eliminated by early conditions; it need not produce better champions than full robust scoring or single-run search. Further experiments should include larger budgets, multiple independent terrains, more seeds and CPU-budget matched runs. The current optimizer does not train on friction, tilt or terrain variation; poor mechanical holdouts are a measured limitation, not a hidden rejection or corrected fitness.

## Reproduce

`npm run compare:v03`, then `npm run report:v03`. Raw per-run CPU/wall time, steps, iteration-work, genomes, histories, completed validation and holdouts are in `release-v03/evolution.json`. No randomized library routine is used in search; seeds and the repository RNG determine it within the same runtime. Node/Chrome agreement is not bitwise guaranteed.
