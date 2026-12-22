# E1 preflight acceptance (dev.24)

Provenance: drafted by the dev.24 execution session at 06:41 KST on 2 December 2026, shortly before that session ended without closure; reviewed during recovery against the recovered evidence and the independent re-analysis (`RECOVERY_AND_COST.md`), with which every value below agrees.

All critical admission conditions passed before slot 01 was claimed. Nothing in the preflight integrated a world: `World.step` and `Simulation.step` were replaced by functions that throw.

## Runtime restoration

| Item | Result |
|---|---|
| Node.js | v24.22.3 from nodejs.org, `node-v24.22.3-linux-x64.tar.xz` SHA-256 4f2b175a…5fcfb verified against the official SHASUMS256.txt; the `bin/node` binary (a7ec1b37…ac01) is byte-identical to the npm-registry `node-linux-x64@24.22.3` copy |
| V8, arch, endianness | 13.6.233.17-node.63, x64, LE |
| Dependencies | `npm ci --offline` from the supplied v0.3.4 cache (archive 19a7593d…9cca); 67 packages; planck 1.4.2 with the lockfile integrity; `package-lock.json` 76008387…ce66 equals the production lock |
| dev.21 non-stepping preflight | re-run output byte-identical to the archived `nonstepping.json` (04fc0375…1369) |
| Production source | `src/core` identical to v0.3.4 (19 overlapping files compared byte for byte); `dist/index.html` 77683aac…6218 |
| Analysis runtime | Python 3.12.3, NumPy 2.3.5; the dev.21 offline replay passed in this environment. Python 3.12.14 was not obtainable; the zero-shift analyzer test below shows identical results. |

## Preflight of record (run from the frozen tree)

| Test | Checks | Result |
|---|---|---|
| T1 zero-offset command identity, composition and holds | 16 | pass: production controller loop at 400 actuation times per design and rate gives `Object.is`-identical motor commands with and without the wrapper; the wrapper hands the received double (including −0) to the inner setter unchanged; synthetic and real-joint holds of exactly 2 steps at 960 Hz and 4 at 1920 Hz |
| T2 construction and translated geometry | 40 | pass: `constructE1(k0)` deep-equals dev.21 `construct()` for both designs at both rates; all nine placements have obstacle vertices within 1e−10 of [x_o, x_o + 0.40] × [0, 0.10]; spawn front ≤ x_o − 0.02 |
| T3 rate invariance and causal timing | 3 | pass: identical tick count (6,721), event codes and offsets at 960 and 1920 Hz for one physical force history; a one-step spike and the same impulse spread over an interval give the same decision; first trigger on tick 3169 |
| T4 normal convention and provenance | 6 | pass: real initialized Planck contacts, box core and end circle, both fixture orders: recorded n_x = −1 for a face ahead of the segment, n_y = +1 for the floor; every emitted point reaches the sensor |
| T5 state machine, reset, final tick, invalid evidence | 8 | pass: trigger-only gate witness (+0.50 on trigger; +0.50 persists when upward load returns); fixed sign for 120 ticks; retrigger every 240 ticks; non-scoring reset; m0 = 1920; final tick clears offsets; NaN, negative or non-unit evidence rejected |
| T6 compiled lift Jacobians | 4 | pass: x_tip − x_anchor equals central differences (max error < 1e−6) over 9 proximal angles per limb; `getAnchorA` equals the parent pose applied to `la` within 1e−12 |
| T7, T8 boundaries and floor silence | 5 | pass |
| Reference conformance | 2 | pass: 800 non-zero-offset command vectors bitwise equal to `e1_reflex_reference.command`; 36,000 random ticks give identical offsets and events |
| T9 archived replay | 2 | pass: the JavaScript sensor replayed on the twelve dev.21 recordings reproduces the reviewed Python replay for all 48 limb comparisons; no candidate before first obstacle contact |
| T10 translated analyzer | 3 | pass: zero shift reproduces all twelve archived `result.json` files exactly; 46 translated copies (shifts 0.1 to 28.0 m) give identical AB21-M and E1-T classifications (largest numeric difference 8.9e−15) |
| T11 E1-T witnesses | 20 | pass at both rates (256 versus 255, 512 versus 511 support steps; clearance and posture lost at single endpoints; geometry and sweep classes; window sizes) |
| T12 resources | 4 | pass: worst-case 62,053,888 B per 960 Hz world and 121,001,728 B per 1920 Hz world; local free 30.0 GB (≥ 16 GiB and ≥ 4 × worst-case raw); hosted capacity above 8 GiB, but only as the free space the filestore mount reports (a nominal 1 PiB), which is not an authoritative quota |

Totals: 78 JavaScript and 31 Python checks, all passed. Two limitations found in recovery: the hosted-capacity check (above) is nominal, and the cross-world assessment script `scripts/e1/assess_e1.py` was written after the freeze; its results were replaced by the independent re-analysis. A non-stepping dry run of the worker (stepping blocked) created every output file and logged the first control tick before stopping at the first `world.step`.

## Publication

Frozen source `AB24-frozen-source.zip` (524e06a0…36c0), preflight `AB24-preflight.zip` (17f1f2b1…9b8b) and activation `AB24-activation.zip` (6463888c…e4a0) were each created exclusively on the evidence host and read back byte-identical before the next stage.
