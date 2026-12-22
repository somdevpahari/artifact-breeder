# Why two B2 trajectories diverged

Giving B2 an extra 256 velocity sweeps on the first settling step at 960 Hz changed scored displacement from **4.847111 to 6.502066 m**. All subsequent steps used 256 sweeps. The first differing fixture contact appeared one step later. Suppressing only that cap–ground contact for that step moved the control endpoint to **6.463459 m**. Raising the initial pose by just 20 µm removed the first-step load and the effect of the extra first-step sweeps.

This establishes a causal pathway in the pinned discrete model at one starting pose. B2 under continuous 512-sweep integration follows a different intervention and reaches 6.223 m. The study cannot identify a physically correct endpoint. B3 illustrates why a slowly converging solve alone is insufficient to diagnose unreliable displacement.

## Baseline and observation

The four fixed genomes used the original body geometry, torque limits, four seconds of settling and ten seconds of scored motion. Runs used three position sweeps, warm starting and block solving, with TOI off. Ordinary comparisons share target angle histories and the control law. The identical-command experiment below additionally fixes the actual motor speeds requested after the states diverge.

Eight complete stock–observer pairs covered all four genomes at both 256 and 512 sweeps. Binary digests of every integration step matched, including ordered body transforms and velocities, joint commands, torque and impulse caches, contact ordering, touching states, manifold feature IDs and impulses. Each run also matched every archived 60 Hz sample, contact event and final evaluation metric. A forced B2 disqualification matched across both engines. The equations, units, solver ordering and scope of noninterference are given in the appendix.

## Earliest differences

One-based step numbers below can be divided by 960 for elapsed seconds at the end of that step. Position and angle refer to the worst corresponding body. A feature can change within a persistent touching fixture pair.



| Genome | First body bit | Touch pair | Contact feature | Saturation | Limit | Position >1 mm | Angle >0.01 rad | Peak position (m) |
|---|---|---|---|---|---|---|---|---|
| A | 1 | 23 | 23 | 1862 | none | 1364 | 5182 | 0.1410 |
| B | 1 | 4170 | 4008 | 268 | 4520 | 4062 | 5716 | 0.5734 |
| B2 | 1 | 2 | 2 | 4 | 4215 | 4739 | 5354 | 1.4035 |
| B3 | 1 | 201 | 201 | 4 | 4195 | 345 | 4732 | 0.0634 |



B2's touching set differs during settling several seconds before its first millimetre-scale difference. B's feature disagreement precedes its millimetre crossing. Its first differing fixture pair at step 4170 carries zero normal impulse. B3's first differing cap carries 0.03012 N·s. Touching alone cannot establish a dynamical cause.

## Identical-history interventions

Each treatment regenerated its full prefix in a fresh world, including solver caches. Eight distinct states per genome cover spawn, initial contact activation, actuation, sustained saturation and the first full-history differences. The 32 states each received five treatments. The control, one-step 512 pulse and sustained 512 arms agreed exactly at the retained sweeps through iteration 256 on the branch solve. Other arms reversed joint velocity traversal or disabled warm starting for one step. Measured horizons were 1, 8, 77 and 480 steps. The following table follows the spawn pulse through the original endpoint.



| Genome | First step (µm) | After 0.5 s (mm) | Control (m) | Pulse (m) | Difference (m) |
|---|---|---|---|---|---|
| A | 2.4355 | 0.00028 | 12.343375 | 11.342656 | -1.000719 |
| B | 0.4267 | 0.00001 | 0.799950 | 0.861821 | +0.061870 |
| B2 | 1.7810 | 0.13636 | 4.847111 | 6.502066 | +1.654955 |
| B3 | 1.4249 | 0.00027 | 3.657590 | 3.657504 | -0.000086 |



B2's initial position difference was 1.78 µm. It reached about 0.136 mm at half a second and changed the final displacement by 1.655 m. In B3, a comparable initial difference led to an endpoint change below 0.1 mm. Branching at the first millimetre crossing from the 256-sweep history gave negligible half-second differences. A full-history threshold crossing can identify a late consequence. For comparison, the following half-second separations in mm arose from branching at the sustained-saturation observation.



| Genome | Step | 512 pulse | Sustained 512 | Reverse order | Cold start |
|---|---|---|---|---|---|
| A | 4544 | 4.0206e-06 | 0.13928 | 3.3853e-07 | 0.0003041 |
| B | 3952 | 7.774e-07 | 2.2948 | 5.7832e-07 | 0.00013459 |
| B2 | 3856 | 6.4578e-05 | 1.24 | 8.3442e-06 | 0.0029893 |
| B3 | 3856 | 2.828e-05 | 0.13106 | 2.7186e-06 | 0.0012883 |



## What the velocity solver resolves

Largest anchor velocity residual in mm/s at the same first-step geometry as the number of completed sweeps increases.



| Genome | 256 | 512 | 2048 | 4096 |
|---|---|---|---|---|
| A | 0.861286 | 0.343955 | 0.00139927 | 9.08733e-07 |
| B | 0.0674506 | 0.00196804 | 1.21311e-12 | 1.22663e-15 |
| B2 | 0.841454 | 0.546306 | 0.037933 | 0.00108207 |
| B3 | 0.857006 | 0.60371 | 0.0666809 | 0.00353047 |



![Fixed-state residual decay and matched B2 endpoints. The log plot floors values below 1e−15 m/s for display. Each line in the right panel tracks one start height.](fixed-state-and-grid.png)

The following values are maximum body linear-velocity differences in mm/s immediately after the first step, comparing the two iteration counts. The difference disappears to roundoff when either the ground contact or the motors are disabled. Removing friction alone leaves a measurable discrepancy. All motor rows were inside their torque bounds at spawn. Holding-motor constraints can participate before the first saturation difference.



| Genome | Original | Ground disabled | Friction zero | Motors disabled |
|---|---|---|---|---|
| A | 2.341 | 0 | 0.2187 | 0 |
| B | 0.4101 | 0 | 0.2896 | 2.304e-16 |
| B2 | 1.709 | 0 | 0.6511 | 0 |
| B3 | 1.367 | 0 | 0.7153 | 6.776e-18 |



The dimensionless singular-value ratios below describe the coupled, row-normalized, mass-weighted Jacobian at sweep 256. Omitting selected rows is an algebraic intervention at frozen geometry. Local anchor-block ratios were approximately three, while including motors and contacts gave much larger coupled ratios. These ratios and the residual decay characterize the solve at spawn. They do not diagnose the entire gait.



| Genome | All included rows | Omit motors | Omit contacts |
|---|---|---|---|
| A | 43.13 | 4.02 | 20.37 |
| B | 21.30 | 2.86 | 13.45 |
| B2 | 61.00 | 2.79 | 30.37 |
| B3 | 67.20 | 2.79 | 32.30 |



Maximum projected angular-limit residual in rad/s at the first active limit of the 256 history. B2 reached its upper limit at joint 6 and the local angular residual fell to roundoff by sweep 256. A had no active limit during this history.



| Genome | Step | Warm start | 256 | 512 |
|---|---|---|---|---|
| A | none | — | — | — |
| B | 4521 | 1.96 | 2.16e-12 | 0 |
| B2 | 4142 | 3.05 | 7.42e-15 | 0 |
| B3 | 4147 | 3.61 | 7.26e-10 | 3.71e-15 |



B2 first-step maxima after complete sweeps. Impulse increments compare adjacent sweeps. A small normal residual just after the contact pass can coexist with remaining joint error. Derived summaries encode absent row maxima as zero. The primary records retain active-row masks, contact point counts and sweep-zero impulse caches.



| Sweep | Anchor (m/s) | Motor (rad/s) | Normal (m/s) | Tangent (m/s) | Anchor Δp (N·s) | Normal Δp (N·s) |
|---|---|---|---|---|---|---|
| 1 | 0.006926 | 0.0179 | 1.18e-18 | 0.007805 | 0 | 0.007513 |
| 16 | 0.001162 | 0.0101 | 0 | 0.0002445 | 0.0002452 | 0.0002353 |
| 64 | 0.0009823 | 0.006162 | 0 | 9.255e-05 | 0.0001102 | 8.908e-05 |
| 256 | 0.0008415 | 0.001832 | 0 | 1.423e-05 | 2.507e-05 | 1.37e-05 |



## B2 and the second-step contact

Querying Planck's narrow phase on the actual pre-update poses located circular end cap b7f0 0.030718 nm inside the contact-creation threshold after 256 sweeps and 0.381093 nm outside after 512. These signed margins refer to the skin/radius criterion. Swapping only the orientation between the two synthetic poses switched the decision each way. The hybrid poses have no dynamical history.

Under the 256 control the contact applied +0.036436 N·s normal and −0.024954 N·s tangential impulse on step two. Disabling that one contact for one step removed its velocity and position response together. Subsequent history evolved freely.



| First-step sweeps | Step-two contact | Post-solve callbacks | Endpoint (m) | Fitness |
|---|---|---|---|---|
| 256 | allow | 1 | 4.847111 | 5.490820 |
| 256 | suppress | 0 | 6.463459 | 7.853205 |
| 512 | allow | 0 | 6.502066 | 7.901939 |
| 512 | suppress | 0 | 6.502066 | 7.901939 |



The endpoint contrast shrank from 1.654955 m to 0.038607 m under suppression. The 512 arm already lacked this contact and produced the same endpoint with either switch. Nonlinear downstream interactions preclude assigning a universal percentage of divergence to the cap.

The preliminary intervention recorded a nonzero cached impulse for the disabled contact. It had no post-solve callback. The repeated experiment reproduced the endpoints and captured actual applied impulses. Use b2-contact-applied.json for this interpretation. The preliminary file is retained. An earlier v0.3.1 report also misidentified two shapes. b3f0 is a circular cap and b3f2 is the polygon. The original files are preserved.

At 1920 Hz the zero-lift spawn pulse changed the endpoint by 0.254 m. At heights of 20, 40 and 60 µm, the first step was contact-free and the pulse had exactly zero endpoint effect at both integration rates. The result bounds the mechanism to this loaded start. Later loaded contacts in the lifted cases remain open.

## Identical commanded motor speeds

At 960 Hz the 256-sweep donor supplied its actual requested motor speeds to two stock-engine worlds on every step. A 256 self-replay reproduced all 13,440 body, joint and contact snapshots and the full evaluation. The other replica used 512 sweeps and the same donor speeds and torque limits. Holding commands fixed removes state-dependent feedback as an explanation for residual differences between those two worlds. Open-loop outcomes describe that specific command sequence.



| Genome | Donor 256 (m) | Feedback 512 (m) | Replayed speeds 512 (m) | Peak body separation (m) | First pair change |
|---|---|---|---|---|---|
| A | 12.34338 | 12.27824 | 6.20564 | 7.74877 | 23 |
| B | 0.79995 | 0.62713 | 2.05413 | 1.75176 | 4262 |
| B2 | 4.84711 | 6.22267 | 0.61732 | 4.95962 | 2 |
| B3 | 3.65759 | 3.66814 | 0.71083 | 3.63482 | 201 |



B2 traveled 0.617 m under the refined donor-command replay, compared with 4.847 m for the donor and 6.223 m for the refined closed-loop run. Numerical divergence survived identical motor commands. Feedback strongly influenced its subsequent expression. This does not rank the replayed gait by physical accuracy.

## Matched numerical and mechanical perturbations

Four deterministic heights, two rates and two sweep counts give 64 nominal endpoints. The 32 historical 960 Hz endpoints were matched by full settings. The 32 endpoints at 1920 Hz and 16 additional model/controller perturbations were computed here. All 80 were valid. Means and sample standard deviations describe the four selected heights. They cannot quantify population uncertainty.



| Genome | Hz | Sweeps | 0 µm (m) | 20 µm | 40 µm | 60 µm | Mean (m) | SD (m) | Fitness range |
|---|---|---|---|---|---|---|---|---|---|
| A | 960 | 256 | 12.3434 | 11.8911 | 12.1911 | 11.4565 | 11.9705 | 0.3908 | 14.443–15.505 |
| A | 960 | 512 | 12.2782 | 12.4025 | 12.0474 | 12.4075 | 12.2839 | 0.1686 | 15.055–15.574 |
| A | 1920 | 256 | 12.0100 | 12.1537 | 12.0363 | 12.7787 | 12.2447 | 0.3615 | 15.299–16.492 |
| A | 1920 | 512 | 11.1854 | 11.7344 | 11.7211 | 11.7310 | 11.5930 | 0.2718 | 13.996–14.858 |
| B | 960 | 256 | 0.8000 | 1.0011 | 1.1672 | 0.6416 | 0.9025 | 0.2298 | 0.290–0.912 |
| B | 960 | 512 | 0.6271 | 1.2402 | 0.4953 | 2.5764 | 1.2348 | 0.9515 | 0.128–2.658 |
| B | 1920 | 256 | 1.7002 | 4.1654 | 1.7632 | 1.9887 | 2.4044 | 1.1806 | 1.426–4.978 |
| B | 1920 | 512 | 2.2109 | 2.2986 | 2.1248 | 2.2626 | 2.2242 | 0.0754 | 1.982–2.212 |
| B2 | 960 | 256 | 4.8471 | 4.8553 | 4.8179 | 4.8250 | 4.8363 | 0.0178 | 5.459–5.530 |
| B2 | 960 | 512 | 6.2227 | 6.2249 | 4.9563 | 6.1200 | 5.8810 | 0.6184 | 5.669–7.578 |
| B2 | 1920 | 256 | 4.7984 | 5.0865 | 4.7774 | 5.0812 | 4.9359 | 0.1711 | 5.419–5.866 |
| B2 | 1920 | 512 | 4.9197 | 4.8127 | 4.8505 | 4.8248 | 4.8519 | 0.0478 | 5.455–5.631 |
| B3 | 960 | 256 | 3.6576 | 3.6960 | 3.6388 | 3.6353 | 3.6569 | 0.0278 | 4.206–4.281 |
| B3 | 960 | 512 | 3.6681 | 3.6559 | 3.6339 | 3.6393 | 3.6493 | 0.0157 | 4.195–4.238 |
| B3 | 1920 | 256 | 3.6657 | 3.6427 | 3.6478 | 3.6503 | 3.6516 | 0.0099 | 4.211–4.236 |
| B3 | 1920 | 512 | 3.6241 | 3.6251 | 3.6030 | 3.5943 | 3.6116 | 0.0154 | 4.144–4.191 |



Paired displacement changes in m at 1920 Hz and 512 sweeps. Each case has its own same-height control. friction95 lowers ground friction from 0.9 to 0.855. gain105 raises proportional gain from 12 to 12.6.



| Genome | Change | 0 µm | 20 µm | 40 µm | 60 µm |
|---|---|---|---|---|---|
| B2 | friction95 | +1.3573 | +0.0613 | +0.0365 | +0.1994 |
| B2 | gain105 | +2.5730 | +2.6854 | +2.6371 | +2.6793 |
| B3 | friction95 | +0.0178 | +0.0171 | +0.0991 | +0.0732 |
| B3 | gain105 | +0.6317 | +0.6440 | +0.6609 | +0.6744 |



Fine-step trajectories either changed initial height from 0 to 20 µm or changed the sweep count at zero lift. Height comparisons align the known initial vertical translation. The last column is the fraction of steps with differing touching fixture sets.



| Genome | Changed input | Peak position (m) | Peak angle (rad) | First 1 mm (s) | Touching differs |
|---|---|---|---|---|---|
| B2 | lift20um | 0.1225 | 0.0913 | 5.9443 | 5.67% |
| B2 | iterations | 0.1356 | 0.0868 | 4.1146 | 4.57% |
| B3 | lift20um | 0.0193 | 0.0228 | 5.2552 | 1.20% |
| B3 | iterations | 0.1020 | 0.0631 | 0.3594 | 2.73% |



## Reliability and release decision

The endpoint agreement band is the larger of 0.10 m and 10% of the designated comparison endpoint. The trajectory envelope is 1 mm position and 0.01 rad orientation across all bodies at every common step. These are study-specific engineering tolerances without hardware calibration. Missing data, insufficient coverage, invalid or nonfinite outcomes give INCONCLUSIVE. A complete pair may show trajectory agreement, endpoint agreement only, or unresolved displacement. Residuals, contacts, limits, saturation and mechanical response remain separate evidence. The last two columns below refer to zero lift at 960 Hz.



| Genome | 960 Hz pair | 1920 Hz pair | Endpoint edges outside band | Touching differs | Saturation differs |
|---|---|---|---|---|---|
| A | endpoint agreement only | inconclusive | 1/16 | 2.53% | 2.22% |
| B | numerically unresolved | inconclusive | 16/16 | 11.64% | 22.90% |
| B2 | numerically unresolved | endpoint agreement only | 6/16 | 18.65% | 24.59% |
| B3 | endpoint agreement only | endpoint agreement only | 0/16 | 5.19% | 7.78% |



B3 met the endpoint tolerance on all 16 single-factor grid edges while its tested trajectories disagreed. B failed the endpoint criterion on every edge. B2 varied with start height and refinement. A passed the zero-height 960 Hz endpoint comparison and failed one edge elsewhere. Broad trajectory convergence remains **INCONCLUSIVE for all four**. The evidence identifies neither physical chaos nor a unique reference trajectory.

B2 and B3 both have slowly converging spawn constraints and very different pulse responses. There is no demonstrated screening benefit from a first-step residual threshold. The release preserves the original solver, controller, fitness and single-run, adaptive and robust selection policies. No new optimizer speedup is claimed. A future prospective test would require independent holdouts, measured worker CPU, validation overhead and budget overshoot.

## Raw evidence

release-v032 includes stock and observed hashes, internal sweeps, fixed-state extensions, active limits, coupling matrices, onset histories, branch results, activation controls, narrow-phase queries, contact suppression, command replays, matched ensembles and nearby trajectories. sweep-summary.csv.gz and spectra.json are derived from raw observations. The failed signed-zero comparison and superseded cached measurement remain available. The appendices document the solver measurements, test coverage, changelog and exact reproduction commands.
