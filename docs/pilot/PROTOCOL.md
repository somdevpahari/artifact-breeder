# Do evolved abilities survive a more accurate simulation? Pilot protocol

Approved by Somdev Pahari on 22 December 2026, before any run. This file, the runner and the analysis program are frozen together: `FREEZE.sha256` lists their checksums, and the runner refuses to start if one of them has changed. The first run needs a separate go-ahead.

The section [Details settled while writing the code](#details-settled-while-writing-the-code) was added after the approval. It changes no decision.

## The question

When the same evolved machine is simulated more accurately, how often does its pass or fail change, beyond the changes that tiny differences in the start already cause?

Three things are known, and the paper must not claim them as new:

- Evolution exploits simulator errors. [Lehman and others](https://arxiv.org/abs/1803.03453) collect many cases.
- Success verdicts can flip when solver settings change. [SimuGuard](https://arxiv.org/abs/2610.41857) shows it for trained robot-arm policies, with 32 solver iterations instead of 10. It does not refine the timestep, study evolved bodies, or subtract the flips between repeats.
- The measure used here is a form of energy distance, an existing statistic.

What no study found so far reports is this measurement over a population of evolved bodies, with ordinary run-to-run flips subtracted. The search was not exhaustive, so the paper should say "to our knowledge".

### What the project's own records suggest

The archived 16-seed comparison re-ran 16 single-run champions at a finer setting (960 Hz, 128 iterations).

- 19% of those runs fell below 90% of the distance the champion was selected for. Three of the 16 champions lost more than 10% on average, and one fell from 27.3 m to about 17.9 m.
- A fixed-distance verdict hardly moves. In a separate archived panel of 33 machines on flat ground, the excess flip rate was between 0 and 6 points at 11 different distances, and 2 points or less at nine of them.

So a verdict such as "travels at least 10 m" would probably fail the plan's 5-point gate. This protocol uses two verdicts that can show the effect if it exists.

## Design at a glance

| Part | Choice |
|---|---|
| Champions | 40 newly evolved, one per seed. 60 more if the first 40 do not settle it |
| Main comparison | The setting evolution uses (240 Hz, 64 iterations) against the finest (1920 Hz, 512 iterations) |
| Other settings | 7 more, first 40 champions only |
| Controller | Updates 240 times a second at every setting |
| Repeats | The same 10 tiny changes to the start, at every setting |
| Verdict 1 | Keeps at least 90% of the distance it was selected for |
| Verdict 2 | Gets completely past a low step, tried at 8 positions |
| Measure | Excess flip rate, with a 95% interval |
| Computing time | 3 to 6 CPU hours, plus 3 to 5 if the 60 are needed |

## Champions

Each champion is the best organism from one search with the app's own settings: "Go far" goal, 16 organisms, 184 evaluations, 240 Hz with 64 iterations. This matches the archived v0.2 comparison.

- Pilot seeds: 1001 to 1040. Extension: 1041 to 1100. Step-height calibration: 2001 to 2010.
- Every seed counts. No champion is replaced for being slow, odd or unstable.
- None of these champions may be used in the Phase 2 paper.

## Accuracy settings

| Rate (Hz) | Solver iterations | Used for |
|---|---|---|
| 240 | 64 | Both verdicts, main comparison |
| 1920 | 512 | Both verdicts, main comparison |
| 480 | 128 | Both verdicts |
| 960 | 256 | Both verdicts |
| 960 | 64 | Both verdicts, the candidate setting for Phase 4 |
| 480 | 64 | Verdict 1 only |
| 1920 | 64 | Verdict 1 only |
| 3840 | 64 | Verdict 1 only |
| 960 | 16 | Verdict 1 only |

From 240/64 through 480/128 and 960/256 to 1920/512, rate and iterations double together. This path shows whether results settle.

In the app, the controller updates at every physics step, so a finer timestep also gives a faster controller. Here it updates every 1/240 s and holds its command in between, so only the physics changes. Everything else stays at the app's default, including 3 position iterations.

## Repeats

Ten sets of small changes are drawn once, from seed 20270111, and reused for every champion and setting:

- starting height: 0 to 1 mm higher
- starting tilt: up to 0.1° either way
- ground friction: up to 0.5% either way

These are smaller than anyone could control when building such a machine. Verdict 1 uses all ten, and verdict 2 uses the first four at each step position.

One side check: the first 10 champions repeat the main comparison for verdict 1 with changes ten times smaller. The size of the changes affects how often repeats disagree, so the paper has to show how much that matters.

## The two verdicts

**Verdict 1: keeps its claim.** The run is valid and covers at least 90% of the distance the champion was selected for. That distance comes from its single scoring run at 240/64, with none of the small changes. The 80% and 95% limits are reported too, but they do not decide anything.

**Verdict 2: crosses the step.** The run is valid, and at the end every part of the machine is beyond the far side of the step. The step is 0.40 m long, as in dev.21 to dev.24. Its near side is 1.000, 1.125, 1.250 … 1.875 m ahead of the machine's front at the start, which gives 8 positions.

A run that the app's safety guards disqualify counts as a fail for both verdicts.

### Choosing the step height

These champions evolve on flat ground, so 0.10 m may stop them all. The 10 calibration champions try 0.02, 0.04, 0.06, 0.08 and 0.10 m at all 8 positions, at 240/64 only. The height whose pass rate is closest to 50% is used, and a tie goes to the lower one. If no height gives between 20% and 80%, verdict 2 is still reported but cannot decide the gate.

## The measure

The excess flip rate is how often two runs disagree when they use different settings, minus how often they disagree at the same setting. If a machine passes with probability p at one setting and q at the other, it equals (p − q)². It is zero when accuracy changes nothing.

For one champion with n repeats, let D be 1 if repeat i passes only at the first setting, −1 if it passes only at the second, and 0 otherwise. The estimate is:

$$\hat{e} = \frac{\left(\sum_i D_i\right)^2 - \sum_i D_i^2}{n(n-1)}$$

This form is unbiased, so noise alone does not create an effect. It can come out slightly below zero.

- Verdict 2 is averaged over the 8 positions, then over champions.
- The 95% interval comes from resampling whole champions 10,000 times.
- If three or fewer champions cause all the flips, that interval is too narrow. The exact binomial interval for the share of flipping champions is then reported beside it.

Also reported, without deciding anything: raw flips between and within settings, the direction of the change (p − q), the change in metres, the same measure for all other settings against 1920/512, and fixed distances of 5, 10 and 15 m.

## The gate

The smallest effect worth a paper is set now at 5 points, which matches a shift of about 22 points (root mean square) in a machine's chance of passing.

1. **After 40 champions.** Go to Phase 2 if, for at least one verdict, the whole interval is above zero and its upper end reaches 5 points. Otherwise run the 60 extra champions, at the two main settings only.
2. **After 100 champions.** Go under the same rule. Otherwise skip this paper and move to Phase 4.

Forty champions can say "go" but never "stop". If no champion out of 40 flips, up to 7% of machines could still be affected. With 100, that falls to 3%.

The rule was tried on 1,000 made-up data sets for each case below. These are statistical trials, not simulations of machines.

| True situation | Go after 40 | Go after 100 | Stop |
|---|---|---|---|
| No effect | 0% | 0% | 100% |
| 2 points, in a few machines | 5% | 24% | 72% |
| 2 points, spread evenly | 5% | 0% | 95% |
| 5 points, in a few machines | 26% | 56% | 18% |
| 5 points, spread evenly | 96% | 3% | 1% |
| 10 points, in a few machines | 68% | 32% | 0% |

A wrong "go" would cost time but could not mislead a reader, because Phase 2 starts again with 200 fresh champions.

## Checks and stopping rules

Before the runs start:

- At 240/64 with no small changes, the new runner must give exactly the same result as the app, for every champion.
- With the step placed far out of reach, a run must be identical to the flat-ground run.
- The analysis program is written and tested on made-up data, then frozen with the protocol.

During and after:

- 5% of runs, chosen in advance, are repeated and must match exactly.
- If any check fails, everything stops, and nothing is analysed until the cause is found and written down.
- A crashed run is repeated once with the same inputs. If it crashes again, that champion is left out of that comparison and named in the report.
- Results are analysed only when a stage is complete.
- Computing stops at 8 CPU hours for the first stage and 7 for the extension. If it stops early, the report says so and the gate is not decided.

All results, including failures, go into one archive with checksums.

## Limits

- The finest setting is not the truth. This engine corrects overlaps once per step, so a finer timestep also changes the model slightly. The pilot measures whether verdicts depend on settings, not which verdict is right.
- One engine, flat-ground evolution and controllers that sense nothing. Other machines may behave differently.
- Limb segments turn 0.5% to 24% too easily in this app. That is the same at every setting, so it does not affect the comparison, but it does affect how realistic the machines are.
- The computing time is estimated from older runs that had no step in them.

## What was approved

1. The two verdicts. They replace the fixed distance in the plan, which the records suggest would rarely flip.
2. The gate. It replaces the plan's rule of 5 points go, 2 to 5 extend, below 2 stop. That rule used a single estimate and ignored its uncertainty.
3. The size of the small changes: 1 mm, 0.1° and 0.5% friction.
4. Where it runs: the author's own computer.

## Details settled while writing the code

The approved text left these points open. They were settled before any pilot run.

- **Step position.** The machine's front is measured before the small changes are applied, so the step stands in the same place for all repeats.
- **Raw flips.** Flips between and within settings are counted over pairs of different repeats. Their difference is then exactly the estimate above.
- **A champion that flips** is one whose own estimate is above zero. One stray disagreement in ten repeats gives zero and does not count.
- **Interval.** The 2.5% and 97.5% points of the 10,000 resampled averages, with seed 20270120.
- **Repeated runs.** The 5% are drawn with seed 20270113 for the first stage and 20270114 for the extension. "Match exactly" means the same position, angle and speed of every part, 240 times a second.
- **CPU hours** include evolving the champions, their checks and the step-height calibration.
- **One computer.** A stage continues only with the Node version and the type of computer it began with, because results can differ between them.
- **Rehearsal.** The whole program is first tried with seeds 9001, 9002 and 9101, which are not part of the pilot. The rehearsal also times 16 archived champions, keeps only the times, and estimates the CPU hours. The pilot does not start if the estimate is over the limit.
- **Number of workers.** Workers that share a processor core slow each other down, which costs CPU hours. The rehearsal therefore halves their number until both stages need at most 70% of their limits, and the pilot may not use more workers than that. The margin is needed because machines differ in size, so the real total can be about 30% above the estimate. The number of workers has no effect on the results: rehearsals with one and two workers gave identical ones.
- **Computing time.** Four rehearsals on a cloud machine predicted 8.0 to 8.6 CPU hours for the first stage and 7.5 to 8.0 for the extension, more than the 3 to 6 and 3 to 5 given above. The author's computer first predicted 10.8 and 10.1, with 31 workers on 32 threads. The limits of 8 and 7 are unchanged.
- **Nothing is shown early.** The runner prints progress and time, never results, until a stage is complete.

## Sources

- [SimuGuard](https://arxiv.org/abs/2610.41857), Zhou and others, 2026, preprint. Read in full with an AI research tool.
- [The Surprising Creativity of Digital Evolution](https://arxiv.org/abs/1803.03453), Lehman and others, 2018. Read in part.
- [Energy statistics](https://doi.org/10.1016/j.jspi.2013.03.018), Székely and Rizzo, 2013. Abstract only.
- [The role and interpretation of pilot studies](https://doi.org/10.1016/j.jpsychires.2010.10.008), Leon, Davis and Kraemer, 2011. Abstract only. It advises against sizing the main study from a pilot's effect estimate.
- Project records: the v0.2 comparison and panel data in [`investigation/data/`](../../investigation/data/).
