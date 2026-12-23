# How much do simulator settings change the verdict on evolved machines? Phase 2 protocol

Approved by Somdev Pahari on 23 December 2026, before any run. This file, the runner and the analysis program are frozen together: `FREEZE.sha256` lists their checksums, and the runner refuses to start if one of them has changed. The first run needs a separate go-ahead.

The section [Details settled while writing the code](#details-settled-while-writing-the-code) was added after the approval. It changes no decision.

## The question

A machine evolved in a coarse simulation is simulated again more accurately. How much more often does its pass or fail change than repeats at one setting already do, and is that extra part smaller than 5 points?

The pilot ([protocol](../pilot/PROTOCOL.md), 40 machines) said "go" and showed why the question needs this form:

- **Repeats explain most changes.** For "keeps 90% of its claim", runs at two settings disagreed 10.7% of the time. Repeats at one setting already disagreed 8.2% of the time. Accuracy added 2.5 points (95% interval 0.4 to 5.2).
- **Abilities mostly survived.** 91% of runs passed at the coarse setting and 92% at the finest.
- **A few machines carried the effect.** Two of the 40 made up two-thirds of it.

The pilot's 2.5 points are not used to set the number of machines, because an estimate from 40 machines is too rough for that. No pilot machine is used again.

## What is already known

Separating repeat noise from the effect of settings is an old idea in several fields. The paper has to present it as borrowed.

| Field | Closest work | What it did | What is different here |
|---|---|---|---|
| Molecular dynamics | [Vassaux and others, 2021](https://doi.org/10.1021/acs.jctc.1c00526) | Varied 14 inputs, time step and cutoff included, with 25 replicas each. Replicas alone gave a spread of 0.31 kcal/mol, inputs 0.45 | Binding energies, not pass or fail |
| Molecular dynamics | [Suter and others, 2025](https://doi.org/10.1021/acs.jctc.4c01364) | Compared simulation protocols with 20 replicas each. The protocols differed by 5 to 10 K, within replica noise | Temperatures, not pass or fail. No formula for the split |
| Molecular dynamics | [Knapp and others, 2018](https://doi.org/10.1021/acs.jctc.8b00391) | 100 replicas showed that comparing single runs can give false findings | No settings varied |
| Climate models | [Baker and others, 2015](https://doi.org/10.5194/gmd-8-2829-2015) (not read in full), [Mahajan and others, 2019](https://doi.org/10.1145/3324989.3325724) (not read in full) | Asked whether a change stands out from runs that differ only by a tiny change at the start. Mahajan used the energy test | Tests climate fields, not verdicts on designs |
| Turbulence | [Oliver and others, 2014](https://doi.org/10.1063/1.4866813) | Separated sampling error from grid error | Flow statistics, not pass or fail |
| Car crashes | [Thole and Mei, 2003](https://doi.org/10.24406/publica-fhg-344343) (not read in full) | The same crash model, run several times on a parallel computer, differed by up to 14 cm | Looks for causes of the scatter |
| Robot benchmarks | [SimuGuard, 2026](https://arxiv.org/abs/2610.41857) | Changed one solver setting and counted flipped verdicts | Exact replay removes repeat noise instead of measuring it. No evolved bodies |

**The paper must not claim:**

- a new principle or a new statistic
- that ignoring repeats overstates the effect of a setting, as if this were a discovery. It follows from the arithmetic

**The paper may claim:** "To our knowledge, this is the first measurement of this kind for pass or fail verdicts of a population of evolved bodies." Two searches found nothing earlier, but neither was exhaustive.

## Design at a glance

| Part | Choice | Change from the pilot |
|---|---|---|
| Machines | 200 newly evolved, one per seed | 40 |
| Main comparison | 240 Hz with 64 iterations against 1920 Hz with 512 | Same |
| Other settings | 480/128, 960/256 and 960/64, all machines | Fewer settings, more machines |
| Check of the finest setting | 3840/1024, first 40 machines | New |
| Repeats on flat ground | 20 new tiny changes to the start | 10 |
| Repeats on the step | 8 positions, 4 changes each | Same |
| Verdict 1 | Keeps at least 90% of the distance it was selected for | Same |
| Verdict 2 | Gets completely past a step | Counts from the start. Height chosen with 40 machines instead of 10 |
| Decision | Small, large or undecided, against 5 points | Replaces "go" or "stop" |
| Computing time | About 29 CPU hours, or 4 hours with 7 workers on the author's computer | 3.6 CPU hours estimated |

## Machines

Each machine is the best organism from one search with the app's own settings, as in the pilot: "Go far" goal, 16 organisms, 184 evaluations, 240 Hz with 64 iterations.

- Main study: seeds 3001 to 3200. Step-height calibration: seeds 4001 to 4040. Neither range has been used before.
- Every seed counts. No machine is replaced for being slow, odd or unstable.
- The results hold for machines chosen on one run at the coarse setting. Such a machine may owe part of its score to luck, so the study reports how well each one repeats its own score.

## Accuracy settings

| Rate (Hz) | Solver iterations | Machines | Used for |
|---|---|---|---|
| 240 | 64 | All 200 | Main comparison |
| 1920 | 512 | All 200 | Main comparison |
| 480 | 128 | All 200 | Do verdicts settle? |
| 960 | 256 | All 200 | Do verdicts settle? |
| 960 | 64 | All 200 | The cheap setting planned for Phase 4 |
| 3840 | 1024 | Seeds 3001 to 3040 | Has 1920/512 itself settled? |

The controller updates 240 times a second at every setting, so only the physics changes. Everything else stays at the app's default.

The finest setting is a reference, not the truth.

## Repeats

Twenty sets of small changes are drawn once, from seed 20270201, and reused for every machine and setting. The ranges are the pilot's: 0 to 1 mm higher, up to 0.1° of tilt and up to 0.5% friction either way. On the step, the first four sets are used at each position.

## The two verdicts

**Verdict 1: keeps its claim.** The run is valid and covers at least 90% of the distance the machine was selected for. That distance comes from its single scoring run at 240/64.

**Verdict 2: crosses the step.** The run is valid, and at the end every part of the machine is beyond the far side. The step is 0.40 m long and starts 1.000, 1.125, 1.250 … 1.875 m ahead of the machine's front.

A run that the app's safety guards disqualify counts as a fail for both.

### Choosing the step height

In the pilot, 10 calibration machines were too few: they passed the 0.10 m step 91% of the time, and the 40 pilot machines only 65%. Now 40 calibration machines try 0.08, 0.10, 0.12 … 0.20 m at all 8 positions, at 240/64 only.

The height whose pass rate is closest to 50% is used, and a tie goes to the lower one. If no height gives between 20% and 80%, verdict 2 is reported but gets no small, large or undecided label.

## The measure

The paper calls it **setting-attributable disagreement**: how often two runs disagree at different settings, minus how often they disagree at the same setting. The pilot called it the excess flip rate.

If a machine passes with probability p at one setting and q at the other, it equals (p − q)². It is not a new statistic. For pass or fail it is half the [energy distance](https://doi.org/10.1016/j.jspi.2013.03.018) (not read in full), and quality engineers make the same split between repeatability and reproducibility.

For one machine with n repeats, let D be 1 if repeat i passes only at the first setting, −1 if it passes only at the second, and 0 otherwise. The estimate is the pilot's, and noise alone does not create an effect:

$$\hat{e} = \frac{\left(\sum_i D_i\right)^2 - \sum_i D_i^2}{n(n-1)}$$

Verdict 2 is averaged over the 8 positions, then over machines. The 95% interval comes from resampling whole machines 10,000 times.

## The decision rule

The smallest effect that matters stays at 5 points, as in the pilot: one extra changed verdict in every 20 comparisons. Each verdict gets one label from its 95% interval:

- **Small:** the whole interval is below 5 points.
- **Large:** the whole interval is above 5 points.
- **Undecided:** the interval contains 5 points. The paper then reports the interval and says so.

If the interval is also above zero, the paper says that an effect exists, whatever its label.

The pilot's gate had a flaw: an uncertain result passed more easily than a precise one. This rule works the other way round, because a wide interval can only give "undecided". The paper is written whatever the labels are.

The rule was tried on made-up data for verdict 1, with 1,000 data sets for each case. "Concentrated" means that very few machines carry the whole effect, about 6 of 200 at 2.5 points.

| True effect | Small | Undecided | Large |
|---|---|---|---|
| None | 100% | 0% | 0% |
| 2.5 points, concentrated | 63% | 37% | 0% |
| 2.5 points, spread out | 100% | 0% | 0% |
| 5 points, concentrated | 5% | 94% | 2% |
| 5 points, spread out | 5% | 93% | 2% |
| 7.5 points, concentrated | 0% | 67% | 33% |
| 7.5 points, spread out | 0% | 16% | 84% |
| 10 points, concentrated | 0% | 18% | 82% |
| 10 points, spread out | 0% | 0% | 100% |

So a true effect of 5 points is wrongly called small about 1 time in 20. Similar trials for verdict 2, with 600 data sets each, did a little better: about 1 time in 33.

## Also reported

None of these decides a label:

- **Share explained by repeats:** average disagreement at one setting, divided by average disagreement between settings, with an interval from the same resampling.
- **Survival:** the pass rate at every setting, and its change from 240/64 to 1920/512.
- **Settling:** every other setting against 1920/512, and 1920/512 against 3840/1024.
- **Concentration:** the share of the total from the 10 machines with the largest estimates, and the range of results when one machine at a time is left out.
- **Own score:** how many of its 20 repeats each machine passes at 240/64.
- **Other limits:** 80% and 95% of the claim, fixed distances of 5, 10 and 15 m, and the change in metres.

## Checks and stopping rules

Before the runs start:

- At 240/64 with no small changes, the runner must give exactly the app's result, for every machine.
- With the step far out of reach, a run must be identical to the flat-ground run.
- The new parts of the analysis are tested on made-up data and by breaking the code on purpose, then frozen with this protocol.
- A rehearsal with other seeds must predict at most 70% of the computing limit.

During and after:

- 5% of runs, drawn in advance, are repeated and must match exactly.
- 100 runs, drawn in advance, are repeated on a second computer and must match exactly.
- If a check fails, everything stops, and nothing is analysed until the cause is found and written down.
- A crashed run is repeated once. If it crashes again, that machine is left out of that comparison and named in the report.
- There is one stage and no look at the results before it is complete. No machines are added afterwards.
- Computing stops at 50 CPU hours. If it stops early, no labels are given.

All results, including failures, go into one archive with checksums.

## Limits

- One engine, flat-ground evolution, and controllers that sense nothing. Other machines may behave differently.
- The engine corrects overlaps once per step, so a finer timestep also changes the model slightly. The study measures whether verdicts depend on settings, not which verdict is right.
- The size of the small changes affects how often repeats disagree. In the pilot, changes ten times smaller gave nearly the same repeat noise for 10 machines.
- Limb segments turn 0.5% to 24% too easily in this app, equally at every setting.
- The 95% interval is approximate when very few machines carry the effect. The table above shows the size of that problem.

## What was approved

1. The question: how large the part caused by settings is, not whether it exists.
2. The rule: small, large or undecided against 5 points, and a paper in every case.
3. The size: 200 machines, 20 repeats on flat ground and a limit of 50 CPU hours.
4. Leaving out the comparison of evolution at a coarse and a fine setting. Abilities mostly survived in the pilot, so it can wait until after this paper.
5. The date: protocol and code frozen by 10 January 2027, runs in January, writing in February.

## Details settled while writing the code

The approved text left these points open. They were settled before any Phase 2 machine was evolved.

- **Simulation code.** The runs use the pilot's simulation code without any change. The pilot's frozen files are part of this freeze too.
- **Disagreement within a setting** is averaged over the two settings being compared. All disagreements are counted over pairs of different repeats, so between minus within is exactly the estimate above.
- **Exactly 5 points.** An interval that touches 5 points counts as undecided.
- **Resampling** uses seed 20270203, and the interval runs from the 2.5% to the 97.5% point. The share explained by repeats is the ratio of the two averages in each resample, not an average of ratios.
- **Repeated runs.** The 5% are drawn with seed 20270202, and the 100 for the second computer with seed 20270204.
- **Second computer.** It evolves the machines again from their seeds, so evolution is checked too. It then repeats the 100 runs and sends back only fingerprints (SHA-256) of the results. The analysis starts only if every fingerprint matches, and nobody sees a distance or a verdict before that.
- **What must match.** All measured values of a run, and the position, angle and speed of every part, 240 times a second.
- **Rehearsal.** It uses seeds 9201, 9202 and 9301, which are not part of the study. It also times 16 archived machines and keeps only the times. If the estimate is too high, it tries fewer workers.
- **CPU hours** include evolving the machines, their checks and the step-height calibration, but not the second computer.
- **One computer.** The study continues only with the computer and the Node version it began with.

## Sources

Read in full or nearly so:

- [Vassaux and others, 2021](https://doi.org/10.1021/acs.jctc.1c00526), [Suter and others, 2025](https://doi.org/10.1021/acs.jctc.4c01364) and [Knapp and others, 2018](https://doi.org/10.1021/acs.jctc.8b00391), molecular dynamics. Read with an AI research tool
- [Oliver and others, 2014](https://doi.org/10.1063/1.4866813), turbulence, read as the [2013 preprint](https://arxiv.org/abs/1311.0828), with an AI research tool
- [SimuGuard, 2026](https://arxiv.org/abs/2610.41857), preprint, robot benchmarks. Read with an AI research tool

Not read in full, to finish before submission:

- [Baker and others, 2015](https://doi.org/10.5194/gmd-8-2829-2015), [Mahajan and others, 2019](https://doi.org/10.1145/3324989.3325724) and [Wan and others, 2017](https://doi.org/10.5194/gmd-10-537-2017), climate models
- [Thole and Mei, 2003](https://doi.org/10.24406/publica-fhg-344343), car crashes
- [Rizzi and others, 2020](https://doi.org/10.1007/s10822-020-00290-5), binding energies from different simulation programs
- [Elofsson and Nilsson, 1993](https://doi.org/10.1006/jmbi.1993.1551), and [Caves and others, 1998](https://doi.org/10.1002/pro.5560070314), early work on repeated molecular dynamics
- [Grebogi and others, 1983](https://doi.org/10.1016/0375-9601%2883%2990945-3), outcomes that flip after tiny changes, from chaos theory
- [Székely and Rizzo, 2013](https://doi.org/10.1016/j.jspi.2013.03.018), energy distance
- [Lakens, 2017](https://doi.org/10.1177/1948550617697177), testing against a smallest effect that matters

Project record: the pilot's [protocol](../pilot/PROTOCOL.md) and code.
