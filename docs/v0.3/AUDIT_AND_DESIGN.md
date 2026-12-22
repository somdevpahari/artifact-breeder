# v0.3 audit and engineering decisions

## Baseline provenance

The input is `artifact-breeder-v0.2-source.zip`, SHA-256 `dd24cfe2968d32614998a47096a683811c592472ed4c8676184805c7d8bf4fa4`. It is included unchanged as `baseline/v0.2-source.zip`. The original extracted tree was made read-only outside the working tree, and the starting source was committed before edits. Existing v0.1 data remain unchanged. Historical reports under `docs/` describe their releases; this directory supersedes their broad reliability claims.

The baseline build succeeded and all 117 unit/integration tests passed. The original nine-organism eight-setting convergence table reproduced every printed mean and SD exactly. The baseline Playwright attempt could not launch Chromium: host policy denied its process-singleton socket. This is an execution-environment failure, not evidence that the 25 browser assertions passed or failed. The raw logs are preserved under `release-v03/baseline/`.

## Source audit

| Area | Finding and action |
|---|---|
| Genome and geometry | Version-1 bounded genome: box chassis, up to six serial limbs, up to three capsules per limb. Repair, validation and compilation already share geometry with rendering and export. Kept the representation. Compound fixtures approximate a capsule mass distribution; self-collision is deliberately disabled. |
| Motors and timing | Torque-limited velocity motors track sinusoidal angle targets with proportional gain. Waveforms use physical time, not frame count. Timestep refinement changes feedback sampling, so it is a convergence test of the coupled controller and engine. All new comparison durations are exactly divisible by their timestep. General user durations are still rounded to the nearest step. |
| Constraint solver | The engine performs a fixed number of sequential velocity iterations. Small position residuals do not imply velocity-solver convergence. No residual-driven iteration heuristic was added without evidence. |
| TOI and contacts | Planck TOI substeps do not solve articulated joints. Keep TOI off nominally; measure its failure modes in the controlled panel. Discrete penetration remains a limitation. No engine upgrade or global contact-setting mutation was introduced. |
| Terrain diagnostic | v0.2 compared penetration against an analytic smooth curve while the engine built polygon columns. v0.3 samples the piecewise-linear top surface and finite terrain bounds. The probe itself is not exact full-shape collision geometry. |
| Settling diagnostic | v0.2 used only horizontal COM displacement. v0.3 samples the full velocity vector and mass/inertia-weighted RMS body speed at scoring start, including zero-settle runs. This detects falling and counter-moving limbs. Fixed 4 s settling remains. |
| Energy diagnostic | The energy balance uses a motor-work approximation. Positive residual increases are not proof of solver-created energy. UI/report claims were narrowed; numerical values and the original energy fitness term were not artificially adjusted. |
| Fitness and DQ ordering | DQ uses a numeric sentinel −100, but valid weighted fitness can be below −100. v0.3 ranks DQ status separately, so a valid very negative score is not placed below invalid organisms; champion eligibility checks validity rather than `fitness > −100`. |
| Evolution | Nominal screening followed by validation of the top group already existed. v0.3 adds one-condition-at-a-time validation using a measured partial minimum as an upper bound for valid candidates. Same objective, no guessed fitness. |
| Workers and cancellation | Tasks remain plain data evaluated through the existing inline-worker pool. The coordinator decides the next batch after all current results; completion order does not change selection. Cancel/resume retains completed partial validation. Unknown condition IDs, including holdouts, cannot be applied as selection results. |
| Persistence | Version-1 and version-2 experiments load. New experiments use format version 3 so old applications reject, rather than silently misinterpret, adaptive semantics. Genome and archive formats stay at version 1. Existing saved evaluations are retained; old settling diagnostics are explicitly flagged. Continuing old files may change future selection in the corrected extreme-negative-fitness/DQ edge case. |
| Offline build | Same Vite single-file output, bundled fonts and inline Web Workers. No new runtime dependency or remote asset. Browser execution in this host is separately qualified in the test report. |
| Cost accounting | Keep the inherited model for comparability, label it modeled, and report actual CPU/wall time plus integrated steps and requested solver-iteration work. Cost proxy matching is not actual CPU-budget matching. |

## Adaptive policy

After nominal evaluation of the population, rank by the worst observed valid score for adaptive mode, or the full robust score for completed robust validations. For each competitive incomplete candidate, request exactly one next condition: +1 mm height, double velocity iterations, then half timestep. Re-rank after the batch. If an organism's partial minimum falls below enough fully validated leaders, skip the remaining conditions until it becomes competitive again. A DQ is a separate terminal rejection. The first K valid leaders must have all checks; champions must be fully validated. An incomplete candidate never claims a validated score.

This preserves the exact top-K robust ranking for a fixed deterministic population, up to the existing stable ID tie-break, while it can leave losers partially evaluated. It does **not** guarantee identical evolutionary trajectories, because tournaments still include those candidates and can rank them differently from full robust mode. It also does not guarantee a speedup: small populations or uniformly robust candidates offer little early rejection. The comparison reports that outcome rather than assuming benefit.

## Scientific boundaries

Numerical agreement is checked symmetrically over nominal, double iterations, fourfold iterations, half timestep/fourfold iterations, and quarter timestep/fourfold iterations. A large increase fails just as a large decrease does. The declared distance tolerance is max(0.10 m, 10% of finest distance), with 5 mm joint-gap and 30 mm penetration diagnostic limits. These are engineering criteria, not error estimates.

Mechanical probes run at the strict reference and are labeled separately. The batch study crosses them with a second resolution and several neighboring starts. Divergent trajectories cannot alone identify numerical instability: a physical perturbation or a numerical perturbation can move a contact system onto a different trajectory. The reports therefore retain per-run results, ensemble spread, DQ incidence and residuals, and mark unresolved cases without inferring a unique cause.

The independent holdouts are fixed before the comparison and never passed to the optimizer. No policy or threshold is tuned on their results. They are independent of selection, not statistically independent random samples of every physical environment.
