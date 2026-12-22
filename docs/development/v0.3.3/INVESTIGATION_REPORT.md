# Contact-event robustness in evolved locomotion

At nominal height, B2 is poised at the creation threshold for a cap–ground contact. An extra 256 solver sweeps on its first loaded step at 960 Hz changed final displacement by 1.655 m. Raising B2 by 20 or 60 µm made it land later. With the usual closed-loop controller, applying the same extra sweeps **when the cap actually landed** changed displacement by at most 1.11 mm across those two heights and two integration rates. Yet deleting the next cap contact at 60 µm lift changed displacement by more than a metre at both rates.

These interventions distinguish reliance on a contact for locomotion from sensitivity to the solver iteration count. B2 exhibits both at the nominal 960 Hz start. The coincidence does not extend across the tested heights, timesteps and other genomes. The release preserves the existing production physics and optimizer.

## Experimental frame

Four historical genomes were recovered from the original saved populations. Every panel run used the same selected genome, four seconds of unscored settling and ten seconds of scored movement. Runs were deterministic. The raw archive contains each genome, settings, validity, fitness, SI metrics and timed ground and joint episodes. The baseline verification checked the v0.3.2 raw measurements before this comparison. Tests, provenance and exact reproduction commands are in the appendices.

## Two contact boundaries

The probe examined B2's b7f0 circular end cap against the flat ground. The first two digits below indicate whether that fixture entered pre-solve on steps one and two. The nominal position has about 10 mm of geometric clearance to the ground's polygon face. Planck's polygon collision radius is also 10 mm. Their difference yields the signed contact-creation margin. A picometre-scale margin in the following tables is a numerical distance to that discrete threshold.

All short probes received the same 960 Hz donor motor speeds over 1/240 s, held constant on finer substeps. Signed heights from −3 to +60 µm were sampled and observed transitions bisected to ≤1e−14 m. Brackets establish local changes in the computed predicate; stable-ended unsampled subintervals could contain other transitions.

| Setting | Hz | Velocity sweeps | Zero-lift touch | Step-two margin (nm) | 11→10 lift (nm) | 01→00 lift (µm) |
| --- | --- | --- | --- | --- | --- | --- |
| base | 960 | 256 | 11 | -0.030718 | — | 10.644531 |
| v512 | 960 | 512 | 10 | 0.381093 | -0.381093 | 10.644531 |
| v1024 | 960 | 1024 | 10 | 0.163360 | -0.163356 | 10.644531 |
| fine | 1920 | 256 | 11 | -0.007988 | — | 2.661133 |
| fine512 | 1920 | 512 | 10 | 0.094835 | -0.094837 | 2.661133 |
| finer | 3840 | 256 | 11 | -0.002016 | — | 0.665283 |
| p12 | 960 | 256 | 11 | -0.030718 | — | 10.644531 |
| cold | 960 | 256 | 11 | -0.030718 | — | 10.644531 |
| scalar | 960 | 256 | 11 | -0.030718 | — | 10.644531 |
| toi | 960 | 256 | 11 | -0.030718 | — | 10.644531 |

The positive 01→00 boundary falls from 10.644531 to 2.661133 to 0.665283 µm when the timestep halves. Each value matches the gravity-only first semi-implicit free-flight drop $g h^2$ at that timestep ($g=9.81$ m/s²). The velocity update gives $v_1=-gh$ and the position update then uses this new velocity, giving a drop $gh^2$. Exact continuous free fall from rest would cover $gh^2/2$ during that interval. The observed boundary predicts which **numbered update** first sees contact. It is one part of a time-discretization effect.

The second boundary lies on the loaded side of nominal height. At 960 Hz, 512 sweeps produced a narrow sampled 10 interval extending to approximately −0.3811 nm, while 1024 sweeps moved its lower boundary to approximately −0.1634 nm. The 256-sweep history retained the contact at zero. Position sweeps (3→12), cold starting, scalar contact solving and enabling TOI gave the same two-digit boundaries as the base setting in these samples. Cold starting still changes later motion. In particular, a cold first solve has no pre-existing cached impulse to remove.

At 960 Hz immediately before the second update, the 256-sweep cap had angle −1.01393205 rad, upward speed 2.61e−9 m/s and tangential speed 1.42e−5 m/s at its low point. The 512-sweep values were −1.01393160 rad, 3.55e−9 m/s and 6.82e−6 m/s. grazing.json.gz preserves the initial centres, radii, pre/post-step body velocities, begin/end updates, normals and applied impulses, motor and joint states and internal residuals. The world-space floor normal is upward. The sweep trace uses the solver's directed A/B normal.

## Refining only the first solve

All later updates used 256 velocity sweeps. Each row reports the fixed-solve equality residual, the cap margin before the next update, the next actual normal impulse and the final scored displacement. These branches include subsequent closed-loop feedback. They test the consequences of one local calculation.

| Hz | First sweeps | Max anchor residual (mm/s) | Next margin (nm) | Next impulse (N·s) | Displacement (m) |
| --- | --- | --- | --- | --- | --- |
| 960 | 256 | 0.84145 | -0.030718 | 0.036436 | 4.8471110 |
| 960 | 512 | 0.54631 | 0.381093 | 0.000000 | 6.5020657 |
| 960 | 1024 | 0.22459 | 0.163360 | 0.000000 | 6.5048034 |
| 960 | 2048 | 0.037933 | 0.030713 | 0.000000 | 6.4877777 |
| 960 | 4096 | 0.0010821 | 0.004529 | 0.000000 | 6.4549889 |
| 960 | 8192 | 8.8051e-07 | 0.003760 | 0.000000 | 6.4549889 |
| 1920 | 256 | 0.42073 | -0.007988 | 0.018211 | 4.7983921 |
| 1920 | 512 | 0.27315 | 0.094835 | 0.000000 | 5.0523003 |
| 1920 | 1024 | 0.1123 | 0.040251 | 0.000000 | 5.0523003 |
| 1920 | 2048 | 0.018967 | 0.006994 | 0.000000 | 5.0523003 |
| 1920 | 4096 | 0.00054104 | 0.000428 | 0.000000 | 5.0523003 |
| 1920 | 8192 | 4.4025e-07 | 0.000235 | 0.000000 | 5.0523003 |

The 4096- and 8192-sweep first solves yield very similar endpoints at each rate. The limiting-looking results at the two rates differ by about 1.40 m. Since later steps are fixed at 256 sweeps and the contact margin is extremely small, this local plateau cannot certify whole-trajectory or continuous-time convergence.

![B2 displacement with first-solve refinement and the size of the loaded-step pulse effect. Lines connect discrete experiments.](b2-refinement.png)

## Landing from a raised start

The first loaded step is the first update with a b7f0 post-solve normal impulse above 1e−9 N·s. Each of five arms regenerated and checked the same prefix at that height and rate. The pulse doubles iterations on the loaded step only. The next-step intervention switches off only that cap on the following update in both histories. Last column is a distinct intervention that deletes the first loaded contact. Values in the three difference columns are signed metres. The raw record includes both impulses and configurations before and after the interventions.

| Hz | Lift (µm) | Loaded step | Control (m) | Pulse − control | Delete next − control | Pulse contrast after deletion | Delete landing − control |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 960 | 0 | 1 | 4.8471 | +1.654955 | +1.616348 | +0.038607 | +0.155598 |
| 960 | 20 | 3 | 4.8553 | -0.000842 | -0.010033 | +0.006684 | +0.115151 |
| 960 | 60 | 4 | 4.8250 | +0.001005 | +1.342715 | +0.021260 | +0.049750 |
| 1920 | 0 | 1 | 4.7984 | +0.253908 | +1.352827 | -1.098919 | +0.221205 |
| 1920 | 20 | 5 | 5.0865 | -0.001100 | -0.085898 | +0.000133 | -0.268945 |
| 1920 | 60 | 8 | 5.0812 | +0.000550 | +1.122647 | +0.025227 | -0.206685 |

At 960 Hz and zero lift, deleting the second contact reduces the pulse contrast from +1.654955 to +0.038607 m. At 1920 Hz, deletion changes it from +0.253908 to **−1.098919 m**. The same intervention can amplify the contrast and reverse its sign. The lifted runs demonstrate that a contact with a large deletion effect may have a small first-solve refinement effect.

For zero-lift B2 at 960 Hz, the next controls kept the same state before step two. Clearing only the target's warm-start cache preserves its active row; setting the friction coefficient to zero preserves its normal response and the usual coefficient is restored immediately after that step. Deletion removes the whole contact response for that step, including position projection.

| Step-two arm | Cached normal (N·s) | Applied normal (N·s) | Applied tangent (N·s) | Distance (m) |
| --- | --- | --- | --- | --- |
| control | 0.031783 | 0.036436 | -0.024954 | 4.84711100 |
| coldCap | 0.031783 | 0.036292 | -0.024697 | 4.84711103 |
| frictionlessCap | 0.031783 | 0.018964 | 0.000000 | 4.85089526 |
| disabledCap | 0.031783 | 0.000000 | 0.000000 | 6.46345856 |

### Replaying exactly the same motor commands

| Hz | Lift (µm) | Loaded step | First difference (µm) | Closed-loop Δ (m) | Donor-command Δ (m) | Replay peak separation (m) |
| --- | --- | --- | --- | --- | --- | --- |
| 960 | 0 | 1 | 1.7810 | +1.654955 | -2.280294 | 2.9827 |
| 960 | 20 | 3 | 5.3429 | -0.000842 | -0.735937 | 0.9020 |
| 960 | 60 | 4 | 7.1239 | +0.001005 | -0.463257 | 0.6792 |
| 1920 | 0 | 1 | 0.4452 | +0.253908 | -3.646265 | 4.4247 |
| 1920 | 20 | 5 | 1.3038 | -0.001100 | -0.761934 | 1.1209 |
| 1920 | 60 | 8 | 0.0652 | +0.000550 | -0.118890 | 0.1488 |

In each preparation a stock 256-sweep donor supplied the same motor-speed requests at every step to two replicas. The 256-sweep self-replay matched every recorded donor state. A 512-sweep pulse at the first loaded step reproduced exactly the immediate state difference of its closed-loop counterpart. Its later trajectory often changed substantially when it had to follow the donor's speed history. At 960 Hz and 20 µm lift, closed-loop displacement changed by −0.000842 m while the same perturbation with identical commands changed it by −0.735937 m. At zero lift and 960 Hz the sign reverses between feedback conditions. Thus the millimetre-scale raised-start result depends on allowing normal feedback. The replay is a diagnostic control policy, not a candidate replacement.

The zero-cache and zero-friction endpoints remain close to control, despite a substantial impulse change in the latter. In a separate preparation test, dwell times of 3.5, 4.0 and 4.5 s preceded the same ten-second donor-command stream. The nominal replay matched the unmodified evaluation exactly. All three displacements agreed within 2e−9 m. Shorter preparation truncates the donor's holding commands, while longer preparation repeats the last holding command. This is evidence about an already settled nominal trajectory.

**Interpretation.** The tested branch combines a geometric inequality, finite-step sampling and dependence on coupled-solver history. Geometry accounts for the local contact decision at a known pose. Discretization moves the first free-flight landing boundary. On the loaded side, solver differences can determine which constraint exists on the next step. The data do not establish physical chaos, a universally resolved grazing boundary, or a correction to the production contact law.

## Does the B2 explanation generalize?

For each genome we located the earliest step where an entire fixture pair was present and carried >1e−5 N·s normal impulse in one full 256/512 trajectory and was absent in the other. Each arm was replayed from its own cached history, with and without suppressing that single fixture on that step. An absent-side sham reproduced the control evaluation exactly. The 512 comparison here uses 512 on **all** steps. The B2 first-step-only pulse experiment is distinct.

| Genome | Step | Fixture | Loaded solver | Normal (N·s) | Deletion effect (m) | Peak body separation (m) |
| --- | --- | --- | --- | --- | --- | --- |
| A | 23 | b5f0 | 256 | 0.023892 | -0.491242 | 1.1433 |
| B | 4267 | b3f2 | 512 | 0.007612 | +0.313887 | 0.4197 |
| B2 | 2 | b7f0 | 256 | 0.036436 | +1.616348 | 1.6502 |
| B3 | 201 | b7f0 | 512 | 0.030121 | -0.005319 | 0.0105 |

A's cap at step 23 has a material deletion effect even though its unmodified 960 Hz endpoints are close. B's first differing touching pair at step 4170, documented in v0.3.2, was unloaded. The present impulse criterion selects the segment polygon at step 4267 and its deletion changes displacement by +0.314 m. B2 supplies the strongest documented early branch on this panel. B3's loaded cap has a much smaller endpoint deletion effect (−0.0053 m). Saturation and angular-limit histories diverge later or elsewhere, depending on the genome. Timeline order and endpoint shifts establish local effects but cannot identify a single dominant gait-wide cause for A, B or B3. Integration accumulation and feedback remain possible contributors.

## Numerical reliability at zero lift

Each genome received four one-factor numerical comparisons: iteration refinement at each rate and timestep refinement at each iteration count. All use equal physical durations and the same feedback law. Endpoint agreement tests both scored displacement and fitness; pose agreement additionally tests world positions, wrapped body angles and wrapped joint angles at every common integration tick. Joint modes and load-bearing event histories are checked separately. The appendix specifies tolerances and INCONCLUSIVE handling.

| Genome | Endpoint /4 | Trajectory /4 | Loaded events /4 | Joint modes /4 | Mechanical endpoints /5 |
| --- | --- | --- | --- | --- | --- |
| A | 4 | 0 | 0 | 0 | 4 |
| B | 0 | 0 | 0 | 0 | 0 |
| B2 | 2 | 0 | 0 | 0 | 2 |
| B3 | 4 | 0 | 0 | 0 | 5 |

| Genome | Settings | Δ distance (m) | Δ fitness | Peak position (m) | RMS position (m) | Peak angle (rad) | Peak joint (rad) | Unmatched loaded episodes | Pair rating |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | reference → iter512 | -0.0651 | -0.1286 | 0.1410 | 0.0326 | 0.1471 | 0.1386 | 50 | endpoint_only |
| A | reference → fine | -0.3334 | -0.2064 | 0.9404 | 0.3023 | 0.5703 | 0.4527 | 89 | endpoint_only |
| A | fine → fine512 | -0.8246 | -1.3034 | 1.0833 | 0.3072 | 0.5744 | 0.3370 | 76 | endpoint_only |
| A | iter512 → fine512 | -1.0929 | -1.3812 | 1.3605 | 0.5255 | 0.6194 | 0.4847 | 109 | endpoint_only |
| B | reference → iter512 | -0.1728 | -0.1799 | 0.5734 | 0.1985 | 0.3031 | 0.2234 | 118 | endpoint_sensitive |
| B | reference → fine | +0.9003 | +0.9306 | 0.9447 | 0.4638 | 0.2710 | 0.2478 | 137 | endpoint_sensitive |
| B | fine → fine512 | +0.5107 | +0.6473 | 0.7941 | 0.3312 | 0.2907 | 0.2471 | 135 | endpoint_sensitive |
| B | iter512 → fine512 | +1.5838 | +1.7578 | 1.7494 | 0.9484 | 0.2813 | 0.2724 | 128 | endpoint_sensitive |
| B2 | reference → iter512 | +1.3756 | +2.0860 | 1.4035 | 0.4683 | 0.3059 | 0.3245 | 123 | endpoint_sensitive |
| B2 | reference → fine | -0.0487 | -0.0515 | 0.0682 | 0.0379 | 0.0658 | 0.0825 | 92 | endpoint_only |
| B2 | fine → fine512 | +0.1213 | +0.1918 | 0.1356 | 0.0686 | 0.0868 | 0.0979 | 114 | endpoint_only |
| B2 | iter512 → fine512 | -1.3030 | -1.9456 | 1.3301 | 0.4335 | 0.3076 | 0.3261 | 135 | endpoint_sensitive |
| B3 | reference → iter512 | +0.0106 | +0.0142 | 0.0634 | 0.0197 | 0.0748 | 0.1105 | 57 | endpoint_only |
| B3 | reference → fine | +0.0081 | +0.0127 | 0.0579 | 0.0157 | 0.0717 | 0.0983 | 65 | endpoint_only |
| B3 | fine → fine512 | -0.0416 | -0.0455 | 0.1020 | 0.0327 | 0.0631 | 0.0955 | 68 | endpoint_only |
| B3 | iter512 → fine512 | -0.0440 | -0.0469 | 0.0514 | 0.0298 | 0.0860 | 0.1064 | 68 | endpoint_only |

reference = 960 Hz/256, iter512 = 960 Hz/512, fine = 1920 Hz/256, fine512 = 1920 Hz/512. Both A and B3 pass all four zero-lift endpoint comparisons. In the fine iteration pair, the largest corresponding-body separations are about 1.083 m for A and 0.102 m for B3. B fails every numerical endpoint pair. B2 passes two and fails two. Each existing history is reproducible, and every genome has measured trajectory disagreement in this envelope. Convergence outside the tested comparisons remains **INCONCLUSIVE**.

### Timing tolerance and sustained support

The table uses the 960 Hz iteration pair. Counts include unmatched episodes on both sides. The impulse floor is 1% of one common step's body-weight impulse. The last column ignores event order and compares total normal load by anatomical fixture over the run, normalized by body weight × 14 s. Whole-run load redistribution and time agreement measure different aspects of a gait.

| Genome | 1 tick | 2 ticks | 8 ticks | 32 ticks | Normal redistribution | Friction redistribution |
| --- | --- | --- | --- | --- | --- | --- |
| A | 60 | 50 | 14 | 2 | 0.0063 | 0.0034 |
| B | 122 | 118 | 84 | 34 | 0.0090 | 0.0083 |
| B2 | 135 | 123 | 103 | 77 | 0.1368 | 0.1259 |
| B3 | 77 | 57 | 23 | 19 | 0.0079 | 0.0061 |

At two ticks B3 has 57 unmatched loaded episodes, although its integrated normal load redistribution is below 1% of body-weight impulse over the run. At 32 ticks, 19 remain unmatched. A, B and B3 each redistribute less than 1% on this coarse normal-load measure. B2 redistributes about 13.7%. A tightly timed event string is therefore a poor sole criterion for useful support. The raw sensitivity analysis also varies the impulse floor tenfold in either direction. Timing tolerance, selected observables and scientific purpose should accompany any reliability claim.

An independent stock-engine momentum check summed each archived flat-ground run's normal impulses and subtracted body weight × 14 s. The result agreed with the change in total vertical linear momentum to within 8.8e-12 N·s across the four reference runs. This checks the impulse accounting on flat terrain; it does not test event equivalence.

## Mechanical robustness

The following differences are perturbed minus matched control at 960 Hz/256. Height is +20 µm, angle is +0.1 mrad, uniform initial horizontal speed is +1 mm/s, and floor friction is 5% lower. The terrain change raises the amplitude of a segmented ground profile from zero to 0.5 mm. Both terrain arms share topology, phase and construction; the simulator applies its usual geometry-dependent spawn clearance. Rotation uses the application’s rigid-pose rotation and clearance adjustment. The extra mesh-only condition isolates changes due to substituting flat polygon columns for the single flat ground box. It is excluded from the five mechanical perturbation counts. Each deterministic comparison uses the same genome.

| Genome | Change | Δ distance (m) | Δ fitness | Peak position (m) | Peak joint (rad) | Pair rating |
| --- | --- | --- | --- | --- | --- | --- |
| A | height | -0.4523 | -0.6964 | 0.7114 | 0.5080 | endpoint_only |
| A | angle | -0.1020 | -0.1901 | 0.1512 | 0.1200 | endpoint_only |
| A | vx | -1.3727 | -1.7714 | 1.5949 | 0.5383 | endpoint_sensitive |
| A | friction | -0.1387 | -0.2505 | 0.1492 | 0.0767 | endpoint_only |
| A | bump | +0.0555 | +0.1943 | 0.4943 | 0.4666 | endpoint_only |
| A | mesh0 | -0.0153 | +0.4365 | 1.1809 | 0.4805 | endpoint_only |
| B | height | +0.2012 | +0.3486 | 0.3441 | 0.2417 | endpoint_sensitive |
| B | angle | +3.4505 | +4.6214 | 3.5619 | 0.4587 | endpoint_sensitive |
| B | vx | +1.0943 | +1.2060 | 1.1697 | 0.2018 | endpoint_sensitive |
| B | friction | +0.4994 | +0.6975 | 0.5505 | 0.2636 | endpoint_sensitive |
| B | bump | -0.4005 | -0.6017 | 0.6199 | 0.2409 | endpoint_sensitive |
| B | mesh0 | +2.1047 | +2.5423 | 2.1703 | 0.3128 | endpoint_sensitive |
| B2 | height | +0.0082 | +0.0393 | 0.0709 | 0.0580 | endpoint_only |
| B2 | angle | +0.0161 | +0.0285 | 0.0240 | 0.0346 | endpoint_only |
| B2 | vx | +1.3153 | +2.0180 | 1.3307 | 0.3398 | endpoint_sensitive |
| B2 | friction | +1.6939 | +2.4402 | 1.7275 | 0.3163 | endpoint_sensitive |
| B2 | bump | -1.6867 | -2.4202 | 1.7453 | 0.3224 | endpoint_sensitive |
| B2 | mesh0 | +1.5761 | +2.3063 | 1.6337 | 0.3225 | endpoint_sensitive |
| B3 | height | +0.0384 | +0.0577 | 0.0498 | 0.0419 | endpoint_only |
| B3 | angle | -0.0267 | -0.0411 | 0.0651 | 0.0963 | endpoint_only |
| B3 | vx | +0.0005 | +0.0232 | 0.0750 | 0.0617 | endpoint_only |
| B3 | friction | +0.0740 | +0.1022 | 0.0763 | 0.0587 | endpoint_only |
| B3 | bump | -0.1003 | -0.1071 | 0.1353 | 0.1365 | endpoint_only |
| B3 | mesh0 | +0.0725 | +0.0717 | 0.1001 | 0.1093 | endpoint_only |

![Matched changes in scored distance under five mechanical perturbations. Each cell is one deterministic comparison.](mechanical-response.png)

All 40 panel evaluations finished valid. B3's five mechanical endpoints met the descriptive band. B's five failed it, including a +3.451 m response to the starting rotation. B2 was relatively insensitive in endpoint to the tested height and rotation, and sensitive to initial velocity, friction and roughness. A's 1 mm/s velocity perturbation changed displacement by −1.373 m. These are conditional responses of four selected genomes. A failure rate of zero in these particular runs supplies no population-level probability.

## Release decision and limits

The experiments provide actionable diagnostics for a *given organism*. They do not supply a validated cheap predictor for new genomes. High causal influence from deleting a real contact can coexist with low sensitivity to a small solver change. B3 can be a useful mover with reproducible displacement across this panel even when event timings and individual trajectories differ. An optimizer that penalizes every contact mismatch could reject such mechanisms. The release retains single-run, robust and adaptive policies and does not claim an efficiency improvement. A prospective screening test with held-out seeds and conditions is proposed in the roadmap.

Time-of-impact and scalar contacts were tested on the short B2 boundary probe. Their full-gait effects under the new panel are open. Every-step maxima are exact on the compared integration grids; downloadable pose samples are stored at 60 Hz. Contact deletion affects both velocity and position resolution. Classification thresholds are study conventions, and no independent contact law or hardware data establish which trajectory is physically correct.

## Evidence and traceability

release-v033 contains the raw first-step scans, first-solve refinements, loaded-step branches, motor commands, per-genome contact interventions, forty full-run records, per-pair comparisons, tolerance analysis, historical checks and test logs. Paired deltas in the tables are computed directly from those files. Four superseded preliminary comparison summaries are identified in preliminary/. Use the top-level files for the final analysis. The source archive includes reproducible checkpoints and instructions to recover them.
