# How long do simulated gaits agree?

A return to the same travel distance can hide a different limb path and contact history. For B3, four one-factor numerical comparisons all passed the displacement-and-fitness criterion. All four failed the sampled trajectory criterion. In the fixed-clock 1920 Hz comparison, the endpoints differed by 4.02 cm and at least one body separated by 4.30 cm at a recorded instant. The historical native-feedback experiment reached 10.2 cm on its integration grid. A four-world follow-up measured both protocols on every physics tick and isolated the effect of the feedback clock.

## Study design and reproduction

The study ran 58 worlds and evaluated 58 pairs on four historical genomes. Every world completed its four-second settle and ten-second scored phase. Recorded quantities include 120 Hz limb and motor states, every solved contact episode, displacement, fitness, work, speed and validity. The comparison uses the same 960 Hz feedback-update schedule at both 960 and 1920 Hz. Wrapped angles, root-relative shape and common-time alignment are defined in the specification. The independent execution reproduced 63 compressed study files. Timings are separate host measurements.

The v0.3.3 freeze reproduced all 55 primary files and all eight original/instrumented solver pairs. The stock-engine recorder for this release also matched 1,681 sampled stock states per organism, including body velocities and motor speeds, and all four full evaluations. The integrated ground-facing normal vectors on the four flat references satisfy independent vertical momentum budgets to within 8.9e-12 N·s. This checks measured force direction and impulse accounting on flat ground.

## Results by genome

| Genome | Nominal m | Numerical distance range, m | Numerical endpoints | Mechanical endpoints | Holdout endpoints | Numerical trajectories | DQ worlds |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | 12.343 | 11.662–12.343 | 4/4 | 4/5 | 3/3 | 0/4 | 0 |
| B | 0.800 | 0.627–2.445 | 0/4 | 0/5 | 0/3 | 0/4 | 0 |
| B2 | 4.847 | 4.814–6.223 | 2/4 | 2/5 | 1/3 | 0/4 | 0 |
| B3 | 3.658 | 3.647–3.687 | 4/4 | 5/5 | 2/3 | 0/4 | 0 |

Numerical ranges span only the four primary configurations. The five mechanical probes use paired height, orientation, velocity, friction and terrain changes. Positive roughness is compared with a flat mesh of the same topology. The three pre-existing compound holdouts were never used for selection or threshold tuning here. They have been tested historically. Endpoint bands are symmetric in the two values being compared. All counts describe deterministic cases.

## Predictability horizons

The table uses the 256 versus 512 velocity-sweep pair at 960 Hz. Times are seconds from spawn. Scoring begins at 4 s. A persistent departure starts at the first sampled point of an uninterrupted 50 ms above-band span. An em dash denotes no observed crossing before phase end. The contact time is the retrospective landmark of a material local event difference under the specified matcher.

| Genome | Settling body persistent | Scored body first | Scored body persistent | Scored root persistent | Scored COM persistent | Scored shape persistent | Contact difference | Scored body RMS, m |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1.425 | 4.633 | 4.633 | 4.708 | 4.817 | 5.750 | 0.023 | 0.050 |
| B | — | 4.233 | 4.233 | 4.242 | 4.258 | 4.242 | 4.439 | 0.256 |
| B2 | — | 4.942 | 4.942 | 4.942 | 5.358 | 4.842 | 0.205 | 0.586 |
| B3 | 0.367 | 4.000 | 4.000 | 4.083 | 4.083 | 4.142 | 0.362 | 0.027 |

The first persistent B2 departure occurs at different times for limb shape, absolute body position and COM. B3 already exceeds the body band at the beginning of scoring in this comparison. B first exceeds the body persistence band before the first qualifying contact-history difference. A departs during settling, returns inside the body band by 4 s, then departs again during scoring. A horizon therefore identifies a threshold crossing with a specified duration; it does not guarantee permanent loss of agreement.

![B2 and B3 on the same refinement comparison. Values below 10 nm are omitted from the logarithmic plot and retained in the evidence.](horizons.png)

Thinning the same 16 numerical pairs from 120 to 30 Hz changed finite persistent body horizons by up to 25.0 ms. The censoring status changed in 0 of 32 phase comparisons. The result concerns these saved histories; short excursions can fall entirely between samples. The horizon table and figure have different purposes: RMS and the plotted paths show recurrence after the first crossing.

## B2 contact onset and loaded-contact persistence

| Physics rate, Hz | Measured threshold, µm | Prediction g/f², µm | Step-two load at zero lift (N·s), 256 / 512 sweeps |
| --- | --- | --- | --- |
| 960 | 10.644531 | 10.644531 | 0.0364088 / 0.0000000 |
| 1920 | 2.661133 | 2.661133 | 0.0182045 / 0.0000000 |
| 3840 | 0.665283 | 0.665283 | 0.0091022 / 0.0000000 |
| 7680 | 0.166321 | 0.166321 | 0.0045511 / 0.0000000 |
| 15360 | 0.041580 | 0.041580 | 0.0022756 / 0.0000000 |

At positive lift, the two-step narrow-phase decision tracks the first semi-implicit gravity displacement from rest, gΔt². The 7,680 and 15,360 Hz results extend the fourfold decrease by two halvings. The predicted threshold tends to zero for this discrete decision. At the finest tested rate it is still positive, about 42 nm. The experiment resolves no positive limiting offset at the bracket resolution. Contact skin, floating-point representation and machine precision eventually limit extrapolation. The analytic free-fall distance over a physical interval from rest is gΔt²/2.

At zero lift the cap is initially loaded. Across all five rates it was present in step two with 256 sweeps and absent with 512 and 1,024. The protocols distinguish new contact onset from solver-dependent contact persistence. An episode-based matcher can tolerate a one-step shift or merge consecutive solves under one identity. For B2 its first local difference in the nominal iteration comparison was at 0.205 s, although the reproduced v0.3.3 intervention resolved a step-two discrepancy much earlier. The previous full feedback and identical-donor replay at +20 µm reproduced changes of −0.000842 and −0.735937 m. Those command replays were baseline reproductions; this release’s refinement study uses state-dependent feedback on a common clock.

## B3 and the role of the controller clock

Four additional B3 worlds isolate the feedback clock. Both iteration counts were replayed at 1920 Hz physics with either 1920 Hz or 960 Hz feedback. Every physics tick supplied a corresponding-body position error. The table thins the same histories to the two coarser observation grids. Both reference endpoints and both refined endpoints reproduced their respective archived values. The four-world control reproduced byte for byte in a second execution.

| Feedback, Hz | Peak at 60 Hz, cm | Peak at 120 Hz, cm | Peak at every physics tick, cm |
| --- | --- | --- | --- |
| 1920 | 10.1082 | 10.1957 | 10.1957 |
| 960 | 4.2935 | 4.3041 | 4.3050 |

Changing the feedback clock reduced the all-tick peak by 5.891 cm in this one iteration contrast. At 120 Hz the largest missed peak was less than 0.01 mm. The historical 10.2 cm and the held-feedback 4.3 cm peak therefore chiefly reflect different feedback protocols here. Both retain endpoint agreement and both exceed the sampled trajectory band. This case does not establish that less frequent feedback generally improves agreement.

The 12-position-sweep control and the scalar-contact control produced identical sampled states, solved-contact episodes and evaluations to the references for both B2 and B3. These particular controls did not discriminate trajectories. Disabling warm starting did. No iteration count, warm-start setting or contact solver is established as universally preferable.

## Mechanical envelopes and time-averaged observables

| Genome | Range of paired physical Δ distance, m | Nominal mean speed, m/s | Mean motor power, W | Loaded starts/s | Median duration, s | Motor saturation fraction |
| --- | --- | --- | --- | --- | --- | --- |
| A | -1.373 to +0.056 | 1.234 | 45.9 | 3.9 | 0.152 | 0.078 |
| B | -0.401 to +3.451 | 0.080 | 144.7 | 7.4 | 0.104 | 0.222 |
| B2 | -1.687 to +1.694 | 0.485 | 228.8 | 6.8 | 0.214 | 0.311 |
| B3 | -0.100 to +0.074 | 0.366 | 230.3 | 4.3 | 0.349 | 0.334 |

Contact durations are clipped to the ten-second scoring window, and ongoing episodes can end at the observation boundary. The median is over loaded solved episodes overlapping that window. Power is the simulator’s absolute mechanical work per scored second. Saturation is the fraction of joint-updates at their torque bound during scoring. The raw reports contain these quantities and DQ reasons in every condition. All 58 runs completed validly; the experiment does not estimate a population failure probability.

A retained its endpoint agreement on three compound holdouts. B failed the endpoint band on all numerical, mechanical and holdout pairs. B2 passed two of five physical probes and one of three holdouts. B3 passed all five small physical probes, then failed the low-friction/tilt/lift holdout. This illustrates the limit of transferring apparent robustness to a wider mechanical envelope.

## Feasibility for evolutionary selection

The sequential panel used 163.85 measured process CPU seconds for 58 captures and 0.68 CPU seconds to compare the stored pairs in memory. Compression, disk output, verification and replication are excluded from those timers. These were single-process Node runs. The application uses one diagnostic worker, separate from population workers. Its elapsed time is shown in the UI. A browser CPU cost was unavailable.

| Genome | Stock CPU, s (two runs) | Recorded CPU, s (two runs) | Normal-load redistribution at 960 Hz |
| --- | --- | --- | --- |
| A | 1.54, 0.97 | 1.25, 0.98 | 0.63% |
| B | 1.92, 2.01 | 1.87, 1.88 | 0.90% |
| B2 | 2.33, 2.11 | 2.03, 2.19 | 13.68% |
| B3 | 2.24, 2.51 | 2.32, 2.39 | 0.79% |

Recorder overhead changed sign across counterbalanced measurements. Two measurements per order pair cannot establish a speed advantage. The additional simulated world dominates pair assessment cost. Coarse load redistribution sums the absolute per-anatomical-fixture change in total normal impulse and divides by mgT. B3 redistributes less than 1% on this measure despite differing event timelines; B2 redistributes about 14%. Endpoint screening would flag B but miss the wider B3 holdout. A strict trajectory screen would flag all four historical genomes on the primary ladder, including useful movers. This selected panel provides no prospective ranking accuracy, worker-budget improvement or reason to change fitness. A prospective selection study with fresh seeds, independent validation and task-boundary accounting remains open.

## All paired assessments

Numbers are comparisons of saved evidence. Times are absolute seconds. The geometry control and flat-to-rough holdout use noncorresponding terrain fixtures and receive INCONCLUSIVE on event identity. Coarse anatomical load differences remain in resolution.json.

### champion-A

| Pair | Domain | Δ m | Endpoint | Path | Final state | Contacts | Body horizon | Contact landmark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| reference → iter512 | numerical | -0.065 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.633 | 0.023 |
| reference → fine | numerical | -0.681 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.692 | 0.028 |
| fine → fine512 | numerical | 0.088 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.558 | 0.018 |
| iter512 → fine512 | numerical | -0.529 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.383 | 0.018 |
| reference → height | mechanical | -0.452 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 5.050 | 0.035 |
| reference → angle | mechanical | -0.102 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.525 | 0.000 |
| reference → vx | mechanical | -1.373 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 1.924 |
| reference → friction | mechanical | -0.139 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 2.056 |
| reference → mesh0 | geometry control | -0.015 | AGREEMENT | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.592 | — |
| mesh0 → bump | mechanical | 0.056 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.300 | 0.000 |
| reference → holdout-low | historical holdout | -0.083 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.000 |
| reference → holdout-high | historical holdout | -1.209 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.298 |
| reference → holdout-terrain | historical holdout | 0.824 | AGREEMENT | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.000 | — |

### champion-B

| Pair | Domain | Δ m | Endpoint | Path | Final state | Contacts | Body horizon | Contact landmark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| reference → iter512 | numerical | -0.173 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.233 | 4.439 |
| reference → fine | numerical | 1.645 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.258 | 4.257 |
| fine → fine512 | numerical | -0.871 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.483 | 4.447 |
| iter512 → fine512 | numerical | 0.947 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.250 | 4.258 |
| reference → height | mechanical | 0.201 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 5.650 | 5.669 |
| reference → angle | mechanical | 3.451 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.900 | 4.471 |
| reference → vx | mechanical | 1.094 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.242 | 4.439 |
| reference → friction | mechanical | 0.499 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.233 | 4.448 |
| reference → mesh0 | geometry control | 2.105 | SENSITIVE | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.083 | — |
| mesh0 → bump | mechanical | -0.401 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 5.150 | 4.227 |
| reference → holdout-low | historical holdout | -0.614 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.147 |
| reference → holdout-high | historical holdout | 2.033 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.142 |
| reference → holdout-terrain | historical holdout | 2.664 | SENSITIVE | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.000 | — |

### evolved-B2

| Pair | Domain | Δ m | Endpoint | Path | Final state | Contacts | Body horizon | Contact landmark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| reference → iter512 | numerical | 1.376 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.942 | 0.205 |
| reference → fine | numerical | -0.004 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.092 | 0.163 |
| fine → fine512 | numerical | -0.029 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.092 | 0.163 |
| iter512 → fine512 | numerical | -1.408 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.108 | 0.167 |
| reference → height | mechanical | 0.008 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.117 | 0.002 |
| reference → angle | mechanical | 0.016 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 5.492 | 0.000 |
| reference → vx | mechanical | 1.315 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.108 | 0.205 |
| reference → friction | mechanical | 1.694 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.067 | 0.352 |
| reference → mesh0 | geometry control | 1.576 | SENSITIVE | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.050 | — |
| mesh0 → bump | mechanical | -1.687 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.275 | 0.002 |
| reference → holdout-low | historical holdout | 2.292 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.000 |
| reference → holdout-high | historical holdout | -0.140 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.002 |
| reference → holdout-terrain | historical holdout | 1.543 | SENSITIVE | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.000 | — |
| reference → position | numerical | 0.000 | AGREEMENT | AGREEMENT | AGREEMENT | AGREEMENT | — | — |
| reference → cold | numerical | 0.307 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.205 |
| reference → scalar | numerical | 0.000 | AGREEMENT | AGREEMENT | AGREEMENT | AGREEMENT | — | — |

### evolved-B3

| Pair | Domain | Δ m | Endpoint | Path | Final state | Contacts | Body horizon | Contact landmark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| reference → iter512 | numerical | 0.011 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.362 |
| reference → fine | numerical | 0.030 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.083 | 0.165 |
| fine → fine512 | numerical | -0.040 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.075 | 0.206 |
| iter512 → fine512 | numerical | -0.021 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.166 |
| reference → height | mechanical | 0.038 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 5.708 | 0.001 |
| reference → angle | mechanical | -0.027 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.117 | 0.000 |
| reference → vx | mechanical | 0.001 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.315 |
| reference → friction | mechanical | 0.074 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.362 |
| reference → mesh0 | geometry control | 0.073 | AGREEMENT | SENSITIVE | SENSITIVE | INCONCLUSIVE | 5.708 | — |
| mesh0 → bump | mechanical | -0.100 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.001 |
| reference → holdout-low | historical holdout | 0.408 | SENSITIVE | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.000 |
| reference → holdout-high | historical holdout | -0.330 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.001 |
| reference → holdout-terrain | historical holdout | -0.062 | AGREEMENT | SENSITIVE | SENSITIVE | INCONCLUSIVE | 4.000 | — |
| reference → position | numerical | 0.000 | AGREEMENT | AGREEMENT | AGREEMENT | AGREEMENT | — | — |
| reference → cold | numerical | -0.048 | AGREEMENT | SENSITIVE | SENSITIVE | SENSITIVE | 4.000 | 0.258 |
| reference → scalar | numerical | 0.000 | AGREEMENT | AGREEMENT | AGREEMENT | AGREEMENT | — | — |

## Limits of inference

This framework characterizes finite simulations on selected settings. Body paths are sampled, thresholds are engineering conventions, and contact identity is only meaningful where the compared geometry supports it. Event-level summaries can tolerate differences that might prove causally important in a branch intervention. Neither contact timing nor a persistent separation proves chaos. An independent model or physical experiment would be needed to establish which motion better represents a built mechanism. Longer-time convergence is unresolved.
