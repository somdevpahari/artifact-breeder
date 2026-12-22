# Adaptive validation cost audit

Six repeated searches: seeds 11 and 101, three original policies, hard cap 192 modeled nominal-run equivalents, same population 16 / elites 2 / validateTop 4. All six champion records and run counts reproduced v0.3 exactly. No alternative optimizer, holdout tuning or fresh holdout evaluation was introduced. Seed 101 was selected because it was the sole prior adaptive improvement; these two seeds are an explanatory audit, not an unbiased efficacy sample.

| Seed | Method | Generation | Runs | Batches | Nominal / height / double iterations / half step | CPU [s] |
|---|---|---|---|---|---|---|
|11|single|13|192|14|192/0/0/0|22.495|
|11|robust|6|159|15|100/19/20/20|11.912|
|11|adaptive|7|160|32|102/20/19/19|12.481|
|101|adaptive|7|162|33|107/19/19/17|14.235|
|101|robust|7|160|17|103/19/19/19|14.740|
|101|single|13|192|14|192/0/0/0|15.669|

Adaptive saves only one half-step and one double-iteration validation on seed 11, and two half-step validations on seed 101, compared with the robust runs under the same proxy cap. Search trajectories differ, so these are run-count comparisons, not counterfactual per-candidate savings. Extra screening consumes the freed budget. Batch counts roughly double because checks are sequential; browser worker scheduling can incur additional overhead that this synchronous Node audit does not measure. Robust already validates only competitive leaders, leaving limited redundant validation for adaptive to avoid. The validation conditions also tend not to eliminate many of these leaders early.

Measured CPU changes have opposite signs across these two seeds. Process CPU includes JS/runtime overhead; per-condition CPU excludes coordinator work. Other processes ran concurrently during part of the audit, and CPU cache/JIT effects remain. These searches match modeled cost, not exact CPU time. They do not establish an efficiency advantage or an algorithm ranking at equal CPU budget. Original eight-seed holdout results remain the applicable broader evidence, with all their limitations.

Decision: retain existing strategies and label adaptive experimental. A future comparison should predeclare several actual CPU budgets, stop at task boundaries with recorded overshoot, rotate method order, use more seeds, and evaluate untouched new holdouts only after selection. This release does not add that new optimization study because unresolved mechanics remain higher priority.
