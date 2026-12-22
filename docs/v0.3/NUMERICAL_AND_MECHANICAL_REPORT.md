# Artifact Breeder v0.3 — Numerical convergence and mechanical robustness

This is numerical evidence for a simplified planar rigid-body model. There is no hardware validation. The most refined setting is a comparison point, not ground truth.

## Protocol

The supplied v0.2 archive was preserved byte for byte (SHA-256 `dd24cfe2968d32614998a47096a683811c592472ed4c8676184805c7d8bf4fa4`). All 117 baseline unit tests passed. The original nine-organism, eight-setting convergence table reproduced every printed entry exactly. Its 2 s settling protocol is historical; the new sweep below uses 4 s settling plus 10 s scored actuation everywhere. Motor targets use physical time at the start of each integration step; the continuous target function is identical, while the feedback controller is sampled at each chosen timestep.

Seven organisms: legacy champions A and B, evolved B2 and B3, a reference biped, unselected random-06, and the shipped v0.2 robust champion D. Each numerical setting uses the same four initial-height offsets: 0, 20, 40, 60 μm. These deterministic neighboring starts are sensitivity probes, not independent random samples from a population. Means and sample SD describe this finite ensemble. DQ runs are counted explicitly and omitted only from conditional distance means. Do not infer convergence from a mean of survivors alone.

The grid spans 1/240, 1/480 and 1/960 s, 32–512 velocity iterations, 3/6/12 position iterations, TOI on/off, warm starting on/off and contact block solving on/off. All other settings are held fixed within each comparison. No genome is altered or re-optimized during these tests.

## Velocity-iteration sensitivity at 1/240 s

| Organism | 64 iterations | 128 | 256 | 512 | 1/960 s, 256 | 1/960 s, 512 |
|---|---|---|---|---|---|---|
| champion-A | 12.210 ± 0.641 | 12.173 ± 0.713 | 11.654 ± 0.389 | 11.578 ± 0.299 | 11.971 ± 0.391 | 12.284 ± 0.169 |
| champion-B | 1.012 ± 0.240 | 3.771 ± 0.267 | 0.472 ± 0.379 | 3.775 ± 0.184 | 0.902 ± 0.230 | 1.235 ± 0.952 |
| evolved-B2 | 8.336 ± 0.097 | 6.779 ± 0.192 | 5.493 ± 0.845 | 5.218 ± 0.939 | 4.836 ± 0.018 | 5.881 ± 0.618 |
| evolved-B3 | 4.952 ± 0.141 | 3.926 ± 0.179 | 3.729 ± 0.124 | 3.824 ± 0.026 | 3.657 ± 0.028 | 3.649 ± 0.016 |
| random-06 | 0.851 ± 0.268 | 0.888 ± 0.084 | 1.008 ± 0.116 | 1.001 ± 0.240 | 0.575 ± 0.100 | 0.493 ± 0.078 |
| biped | -0.103 ± 0.005 | -0.113 ± 0.002 | 0.134 ± 0.004 | 0.133 ± 0.006 | -0.026 ± 0.058 | -0.039 ± 0.066 |
| v02-robust-D | 11.029 ± 0.891 | 11.978 ± 0.858 | 12.235 ± 0.426 | 12.718 ± 0.941 | 13.153 ± 0.777 | 12.432 ± 0.671 |

The B3 mechanism falls from 4.952 ± 0.141 m at nominal settings to 3.657 ± 0.028 m at 1/960 s, 256 iterations and 3.649 ± 0.016 m at 512 iterations. Its fine-grid iteration results agree much better than its nominal score. B2 still changes from 4.836 ± 0.018 m to 5.881 ± 0.618 m when iterations double at 1/960 s. Champion B remains strongly non-monotonic even up to 512 iterations. These results do not justify any universal fixed iteration count. Champion A is comparatively stable in overall distance, although neighboring trajectories and intermediate settings differ.

All entries are displacement in metres, mean ± sample SD. A small joint separation is not a certificate that the coupled motor/contact velocity constraints have converged. Non-monotonic performance with increased iterations remains unresolved; this release does not retune fitness to conceal it.

![Numerical refinement](convergence.png)

## Contact and joint diagnostics

| Organism | Setting | Distance [m] | Max gap [mm] | Max depth [mm] | Max anchor velocity mismatch [m/s] |
|---|---|---|---|---|---|
| champion-A | hz240-vi64 | 12.210 ± 0.641 | 0.723 | 0.000 | 0.147 |
| champion-A | hz960-vi256 | 11.971 ± 0.391 | 0.014 | 0.000 | 0.021 |
| champion-A | toi | 12.210 ± 0.641 | 0.723 | 0.000 | 0.147 |
| champion-A | position12 | 12.210 ± 0.641 | 0.723 | 0.000 | 0.147 |
| champion-A | noWarm | 11.718 ± 0.226 | 0.454 | 0.000 | 0.154 |
| champion-A | noBlock | 12.175 ± 0.597 | 0.552 | 0.000 | 0.147 |
| champion-B | hz240-vi64 | 1.012 ± 0.240 | 0.344 | 0.752 | 0.112 |
| champion-B | hz960-vi256 | 0.902 ± 0.230 | 0.103 | 0.000 | 0.021 |
| champion-B | toi | 1.019 ± 0.328 | 14.781 | 0.000 | 5.051 |
| champion-B | position12 | 1.005 ± 0.162 | 0.344 | 0.752 | 0.105 |
| champion-B | noWarm | 2.139 ± 1.321 | 0.507 | 0.000 | 0.097 |
| champion-B | noBlock | 1.138 ± 0.138 | 0.345 | 0.434 | 0.165 |
| evolved-B2 | hz240-vi64 | 8.336 ± 0.097 | 0.545 | 6.621 | 0.118 |
| evolved-B2 | hz960-vi256 | 4.836 ± 0.018 | 0.007 | 0.000 | 0.015 |
| evolved-B2 | toi | 8.294 ± 0.072 | 5.565 | 5.785 | 2.657 |
| evolved-B2 | position12 | 8.336 ± 0.097 | 0.545 | 6.621 | 0.118 |
| evolved-B2 | noWarm | 4.607 ± 0.018 | 0.452 | 3.662 | 0.174 |
| evolved-B2 | noBlock | 8.336 ± 0.097 | 0.545 | 6.621 | 0.118 |
| evolved-B3 | hz240-vi64 | 4.952 ± 0.141 | 0.343 | 0.977 | 0.161 |
| evolved-B3 | hz960-vi256 | 3.657 ± 0.028 | 0.007 | 0.000 | 0.013 |
| evolved-B3 | toi | 4.952 ± 0.141 | 0.343 | 0.977 | 0.161 |
| evolved-B3 | position12 | 4.952 ± 0.141 | 0.343 | 0.977 | 0.161 |
| evolved-B3 | noWarm | 3.729 ± 0.074 | 0.397 | 5.141 | 0.130 |
| evolved-B3 | noBlock | 4.952 ± 0.141 | 0.343 | 0.977 | 0.161 |
| random-06 | hz240-vi64 | 0.851 ± 0.268 | 0.729 | 5.609 | 0.391 |
| random-06 | hz960-vi256 | 0.575 ± 0.100 | 0.041 | 0.000 | 0.038 |
| random-06 | toi | 0.833 ± 0.275 | 8.133 | 0.896 | 3.098 |
| random-06 | position12 | 0.866 ± 0.211 | 0.643 | 5.609 | 0.393 |
| random-06 | noWarm | 0.779 ± 0.067 | 0.635 | 6.234 | 0.284 |
| random-06 | noBlock | 0.555 ± 0.249 | 0.582 | 5.338 | 0.390 |
| biped | hz240-vi64 | -0.103 ± 0.005 | 0.027 | 1.497 | 0.022 |
| biped | hz960-vi256 | -0.026 ± 0.058 | 0.000 | 0.000 | 0.004 |
| biped | toi | -0.103 ± 0.005 | 0.027 | 1.497 | 0.022 |
| biped | position12 | -0.103 ± 0.005 | 0.027 | 1.497 | 0.022 |
| biped | noWarm | 0.108 ± 0.003 | 0.049 | 0.308 | 0.027 |
| biped | noBlock | -0.103 ± 0.005 | 0.027 | 1.497 | 0.022 |
| v02-robust-D | hz240-vi64 | 11.029 ± 0.891 | 0.382 | 2.198 | 0.134 |
| v02-robust-D | hz960-vi256 | 13.153 ± 0.777 | 0.012 | 0.000 | 0.039 |
| v02-robust-D | toi | 11.029 ± 0.891 | 0.382 | 2.198 | 0.134 |
| v02-robust-D | position12 | 11.029 ± 0.891 | 0.382 | 2.198 | 0.134 |
| v02-robust-D | noWarm | 10.760 ± 0.712 | 0.366 | 1.595 | 0.072 |
| v02-robust-D | noBlock | 11.029 ± 0.891 | 0.382 | 2.198 | 0.134 |

TOI resolves contact substeps without the articulated joints in this Planck version; the local `node_modules/planck/src/dynamics/Solver.ts` implementation and [Planck limitations](https://piqnt.dev/planck.js/docs/limitations.html) agree on this limitation. TOI stays disabled in the nominal configuration. Discrete contacts can still penetrate on impact. The terrain depth probe now evaluates the actual polygon top edges; it remains a geometric sampling diagnostic, not an exact all-shape collision error bound. The new anchor-velocity residual is also a diagnostic: it is measured after position correction, so it is not the solver's internal convergence norm.

## Mechanical robustness

Six controlled changes: starting pitch ±1°, ground friction ±20%, 40 mm rough terrain (phase 0.7, bumps beginning at spawn), and restitution 0.05. Tilt rotates the full articulated pose about the COM and raises it only as necessary to maintain at least 1 cm clearance plus spawn lift. Thus tilt and necessary clearance restoration are coupled; this is not an orientation-only trajectory intervention.

The tilt data shown here were rerun after correcting a spawn-angle reference-wrap bug. Superseded data are retained for audit and excluded from these results.

Each physical perturbation is run at **both** 1/480 and 1/960 s with 256 iterations, using three height offsets 0/20/40 μm. Numerical settings otherwise match. The table reports the lower and upper mean across the six conditions at each resolution, plus the largest paired-condition mean change between resolutions. Large physical spread with unresolved numerical differences is confounded, not evidence for pure mechanical fragility.

| Organism | 1/480 range [m] | 1/960 range [m] | Max resolution shift [m] | DQ / 36 |
|---|---|---|---|---|
| champion-A | 11.728–12.264 | 11.465–12.503 | 0.400 | 0 |
| champion-B | 1.111–2.870 | 0.602–2.738 | 1.587 | 0 |
| evolved-B2 | 4.810–6.720 | 4.752–6.799 | 0.441 | 0 |
| evolved-B3 | 3.444–4.022 | 3.363–3.924 | 0.098 | 0 |
| random-06 | 0.607–0.926 | 0.479–0.625 | 0.438 | 0 |
| biped | -0.188–0.105 | -0.138–0.069 | 0.182 | 0 |
| v02-robust-D | 11.746–13.307 | 12.043–14.160 | 1.611 | 0 |

![Mechanical perturbations](mechanical.png)

## Controls and unresolved work

| Organism | Pose-holding, 64 iterations [m] | Pose-holding, 256 [m] | Max initial RMS motion [m/s] |
|---|---|---|---|
| champion-A | 0.000 | -0.000 | 0.000 |
| champion-B | 0.000 | -0.000 | 0.000 |
| evolved-B2 | 0.000 | 0.000 | 0.000 |
| evolved-B3 | 0.000 | 0.000 | 0.000 |
| random-06 | -0.000 | -0.000 | 0.000 |
| biped | -0.000 | -0.000 | 0.000 |
| v02-robust-D | 0.000 | 0.000 | 0.000 |

These controls retain active position-holding motors. They are not zero-torque passive machines. The historically named “unpowered twin” can consume motor work. Energy residuals include quadrature and solver error; they no longer claim direct measurement of artificial energy creation.

The default remains 1/240 s, 64 velocity/3 position iterations, TOI off, four seconds settling and a 20 mm rejection guard. It is a screening setting, not a guarantee. The UI's numerical agreement rule requires all five ladder distances to lie within max(0.10 m, 10% of the finest distance) of the finest result, with gap ≤5 mm and depth ≤30 mm. These are explicit engineering thresholds, not estimated confidence intervals or a proof. The rule is symmetric: unexpectedly large increases fail too. Mechanical probes are evaluated at the strict reference; their own convergence is not certified by the nominal ladder.

Remaining work: isolate solver/contact/controller interactions behind non-monotonic cases; test larger and genuinely randomized perturbation ensembles; quantify actual shape-level penetration; implement a validated adaptive settling criterion; evaluate alternative joint solvers or full-world substepping; and compare with hardware. No engine fork or adaptive solver iteration heuristic is presented as a solved convergence problem.

## Reproduce

`npm ci`, then `npm run benchmark:v03` and `npm run report:v03`. Raw settings, genomes, run metrics, CPU and wall times are in `release-v03/physics.json`; progress is in `release-v03/physics.log`. Runtime: v24.22.1.
