---
title: "E1 (revised): encounter-placement and contact-reflex pilot"
subtitle: "Prospective protocol for independent approval · Artifact Breeder v0.3.5 research branch · 2 December 2026"
---

# Status and scope

This is a proposal. No mechanical world has been executed, no physical draw or seed has been generated, no reflex exists in any project source, and nothing here touches dev.23, which must finish under its own frozen protocol. Activation needs independent approval and the matched runtime of dev.21 (Node v24.22.3, V8 13.6.233.17-node.63, x64, planck 1.4.2). The roster is capped at 44 mechanical worlds.

Supporting work done for this revision, all read-only or synthetic: a portable re-implementation of the original forensics run against the dev.21 and dev.22 archives; an offline replay of the proposed contact sensor on the twelve archived dev.21 worlds; a Python reference of the reflex semantics with synthetic tests; and full reads of [Forssberg 1979](https://doi.org/10.1152/jn.1979.42.4.936) and [Righetti 2008](https://doi.org/10.1109/ROBOT.2008.4543306) from the copies supplied with the review. The corrections to the original assessment are in the separate correction note.

# 1. Revised scientific hypotheses

All four questions are descriptive pilot questions about two frozen sibling designs (G3-05, G4-02) on one fixed set of nuisance parameters. None is a population estimate.

Q1, placement dependence. With the production open-loop controller, does the traversal outcome of a design change when only the obstacle's position changes? Obstacle placement is an intervention on encounter conditions as a whole (approach duration, which part arrives first, gait phase on arrival). A placement effect, if seen, is not evidence that oscillator phase alone causes failure; measured phases are reported as covariates.

Q2, controller effect. At matched design and placement, does one pre-registered research-only contact reflex change the traversal outcome relative to the open-loop controller, and in which direction (gains and regressions)?

Q3, numerical concordance. In eight pairs refined from 960 to 1920 Hz, do the outcome classes agree? This is a small concordance check, not a convergence study.

Q4, baseline and terminal-support attainability. On flat ground (obstacle placed out of reach), does the reflex stay silent, is the reflex arm then byte-identical to the open-loop arm, and can these gaits satisfy the terminal support rules of the dev.21 mission and of the alternative criterion at all?

The proposal makes no claim about mechanical impossibility, about other feedback architectures, or about robustness to environmental variation.

# 2. Exact prospective mechanical roster

Factors: design D ∈ {G3-05, G4-02}, identified by the SHA-256 values asserted in `scripts/dev21/engine.mjs` (485d4099…3dffb and 03a06361…e685); controller C ∈ {O (production open-loop), R (open-loop plus the reflex of section 4)}; leading-face position x_o = 2.00 + 0.10·k m for k = 0 to 7, or x_o = 30.00 m for the flat control; numerics B960 (dt 1/960 s, 256 velocity and 3 position iterations) or H1920 (dt 1/1920 s, 256 and 3). Everything else as dev.21: continuous physics off, warm starting and block solving on, 480 Hz held commands, 14 s per world (4 s settle, 10 s scored), production guards.

| Slots | Block | Worlds | Content |
|---|---|---|---|
| 01 to 02 | Replication gate G0 | 2 | O, k = 0, B960, G3 then G4 |
| 03 to 06 | Flat control F | 4 | x_o = 30.00 m, B960: G3-O, G3-R, G4-O, G4-R |
| 07 to 36 | Primary sweep P | 30 | the remaining 30 of {G3, G4} × {O, R} × k = 0 to 7 at B960, in order k = 0 to 7, within k G3-O, G3-R, G4-O, G4-R, skipping slots 01 and 02 |
| 37 to 44 | Numerical check N | 8 | {G3, G4} × {O, R} × k ∈ {0, 4} at H1920, same order |

Slots 01, 02 and 07 to 36 together form the full 32-world primary sweep. Total: 36 worlds at 960 Hz, 8 at 1920 Hz, 44 overall. There are no replacements, extensions, adaptive additions or dynamic smoke worlds. Slot identifiers are `e1-{design}-{C}-{k|far}-{B960|H1920}`. The roster is deterministic; it needs no seed.

# 3. Encounter-condition design

Nuisance parameters are held fixed across all 44 worlds at the exact archived doubles of dev.21 common draw 0: friction 0.9510752390928578 (floor and obstacle), spawn lift 0.0018734493693190095 m, spawn angle −0.0018227061480745894 rad, initial horizontal velocity −0.005783154283681256 m/s. Reusing archived values creates no new draw. Holding them fixed means the only differences between worlds of the same design and controller are the obstacle position and, for the check arm, the timestep.

It also gives the protocol a strong integrity anchor. Slots 01 and 02 (O, k = 0, B960) are by construction the same worlds as dev.21 `d0-g3-05-B` and `d0-g4-02-B`. Their raw arrays must reproduce the archived SHA-256 values byte for byte (gate G0, section 8).

Placement spacing. If arrival at the obstacle were a pure time shift of steady flat-ground motion, moving the obstacle by δ would shift encounter phase by δ/s cycles, where s is the stride. In the archive, the stride over the last full cycle before the first obstacle contact of any part is 0.78 to 0.81 m for G3 and 0.69 to 0.74 m for G4 [verified, `approach_support_and_stride.csv`]. Under that model, eight placements 0.10 m apart leave a largest circular phase gap of 0.125 to 0.145 cycles for strides between 0.69 and 0.81 m. The model is only a planning aid. Arrival is not a pure time shift: the front limb (or, once, the chassis) touches the obstacle 0.6 to 0.95 s before limb 2 does, and those interactions change the timing. Coverage is therefore judged from measured phases, not from the placement schedule.

Measured for every world: time, part, face class (normal thresholds of section 7) and base-oscillator phase φ = frac(f·(t − 4 s)) of (a) the first obstacle point of any part, (b) the first obstacle point of limb 2's distal segment, (c) the first side-, corner- and top-classified points of that segment, and (d) the first reflex trigger (R) or would-be trigger of the shadow sensor (O). Points with zero normal impulse are reported separately; in the archive they change the first corner-classified time by up to 0.18 s while leaving the other first times unchanged.

Causal comparisons versus robustness. Within a design and controller, differences across placements are effects of the placement intervention under one fixed nuisance vector and one numerical setting. A count such as "PASS at 3 of 8 placements" describes this sweep. It is not an estimate of a success probability for any distribution of environments, because placements are deterministic, equally spaced and few, and only one nuisance vector is used. Environmental robustness is outside this pilot.

Alternative considered. A balanced blocked design (two nuisance vectors × four placements, same 32 primary worlds) would avoid confounding by blocking, but halves the placement resolution to 0.20 m (largest predicted gap about 0.25 to 0.29 cycles) while still saying little about environmental robustness with two vectors. Per-offset independent draws, as in the original Section 14, would confound placement with nuisance at every offset. Both are rejected for this pilot.

# 4. Research-only reflex specification

Scope. The production controller (`targetAngle`, `Simulation.step`), genome representation, compiled morphology and numerical mechanics are unchanged and hash-checked as in dev.21 (`production.sha256`). The reflex lives in a new research folder (`scripts/e1/`) as a wrapper of the kind already used by `applyClock`. Its exact semantics are fixed by `portable/e1_reflex_reference.py`, which a JavaScript implementation must match on the synthetic vectors of section 5.

1. Distal contact sensor. For each limb ℓ, the set of solved contact points reported by the dev.21 observer whose organism body is the limb's distal segment (all three fixtures: core box and both end circles) against any terrain fixture, floor or obstacle. Terrain tags are not read, so the sensor has no access to obstacle identity or position. For G3 and G4 the distal bodies are 1, 2, 4 and 5 for limbs 0 to 3. Each point supplies its final normal impulse N (post-solve, N·s) and its unit normal n.
2. Normal convention. The observer's stored normal points from terrain into the organism (`observer.mjs`, `nx = sign·v_normal.x`). A vertical face ahead of a foot gives n ≈ (−1, 0); the floor gives n ≈ (0, +1). This is checked on real initialized Planck contacts in both fixture orders (test T4).
3. Aggregation over fixed 480 Hz control intervals. Control tick m occurs at physics step index n = m·r with r = hz/480 (2 at 960 Hz, 4 at 1920 Hz), before the production command is computed. Interval I_m contains the completed steps k = n − r + 1 to n; a recorded step k belongs to tick ceil(k/r). Per limb and interval: J_n = Σ N; J_h = Σ N·max(0, −n_x), the impulse opposing travel along +x; J_up = Σ N·n_y over points with n_y ≥ 0.90.
4. Physical normalization. θ = 0.05·M·g/480 N·s, with M the compiled total mass and g = 9.81 m/s². This is a mean backward force of 5 % of body weight over one control interval: θ = 0.004446 N·s for G3 (M = 4.3511 kg) and 0.004798 N·s for G4 (M = 4.6955 kg). Because J_h is an impulse summed over a fixed physical interval, it does not scale with the physics rate.
5. Trigger condition. A tick is a candidate when J_h ≥ θ and J_h ≥ 0.70·J_n (predominantly backward-horizontal contact). A candidate triggers only if the limb is idle, scoring has begun, the load gate is open (J_up < θ) and the lift Jacobian is not near zero (item 8).
6. Trigger direction. Only contact opposing the travel direction (+x for every design in the project) can trigger. Contacts pushing the segment forward, upward or downward cannot.
7. Distal-tip lifting direction. The tip is the distal end of the distal segment's centre line, at local (+L/2, 0); the joint anchor lb on that segment is at local (−L/2, 0). The anchor is the proximal joint's parent-side anchor la transformed by the parent's pose. Poses are the endpoint poses after step n. With the joint angle q = θ_child − θ_parent − ref (positive counterclockwise, as Planck and `analyze.py` use) and the parent held fixed, ∂y_tip/∂q = x_tip − x_anchor. The lift sign is s = sign(x_tip − x_anchor).
8. Near-zero Jacobian. If |x_tip − x_anchor| < 0.05 m the limb abstains: no response and no refractory period start, the event is logged, and the next tick is evaluated afresh.
9. Fixed or updated direction. s is fixed at the trigger tick for the whole response; it is not recomputed.
10. Response and refractory durations. The response lasts 120 ticks (0.25 s), starting with the trigger tick. A refractory period of 120 ticks follows. The limb is idle and may trigger again from tick m + 240. Candidates during response or refractory are ignored and logged.
11. Command composition and joint-limit clipping. During a response the proximal joint target becomes clip(targetAngle(gene, f, τ, ramp) + s·0.50 rad, limitLo, limitHi), using the exported production `targetAngle` unchanged. The clipped effective offset is logged. Other joints of the limb and of the body are unaffected.
12. Actuator preservation. The motor speed command is min(maxSpeed, max(−maxSpeed, kp·(target − angle))) with the production kp = 12 s⁻¹, the gene's maxSpeed and the unchanged maxMotorTorque. The command is computed once per tick from the joint angle at step n and is held by `applyClock` for steps n + 1 to n + r.
13. Zero-gain compatibility. When the offset is zero the wrapper passes the production speed value through untouched, so the arithmetic is bitwise identical (test T1). An R world in which the reflex never triggers must therefore be byte-identical to its O twin. A frozen gain of zero is not used as a separate arm.
14. Retriggering and reset. One independent state machine runs per limb (idle, response, refractory). All states reset to idle at the first scoring tick; the reflex is inactive during the 4 s settle. A response that runs past the deadline is truncated.
15. Rate invariance. Decisions occur only at the 6,721 control ticks of a world, at 960 and 1920 Hz alike. A faster physics rate adds integration steps to each interval but no decision opportunities (test T3).
16. Shadow mode. In O worlds the same sensor and state machine run in read-only shadow mode and log would-be triggers without changing any command. Shadow logs are a valid open-loop counterfactual only up to the first would-be trigger.
17. Logging. Per tick and limb: J_n, J_h, J_up, Jacobian, state, event code, applied offset and effective clipped offset (4 limbs × 8 doubles × 6,721 ticks = 1,720,576 B per world).

Parameter values (0.05, 0.70, 0.05 m, 0.50 rad, 120 and 120 ticks, load gate on) are engineering choices fixed before any E1 world, not tuned. They are one point in a large parameter space.

Load gate and the risk of lifting a supporting limb. In the cat study, non-noxious stimuli to the dorsum of the paw during swing (touch, an air puff or a weak electrical pulse) evoked short-latency flexion that lifted the paw over the obstacle; a weak pulse early in swing lifted the paw to 163 % of its normal swing height. The same stimuli during support produced extensor inhibition followed by excitation without changing the extension, and sometimes a brisker flexion in the following swing. A painful stimulus during support instead withdrew the supporting limb, disrupted locomotion, and gave no extra paw elevation because the pelvis dropped [Forssberg 1979](https://doi.org/10.1152/jn.1979.42.4.936). The load gate is the minimal engineering counterpart of that distinction: no lift while the same distal segment bears upward load of at least θ in the interval. It is a single condition inside the one primary intervention, not a second architecture. The reflex remains an engineering hypothesis, not a model of the stumbling corrective reaction. It has no neural latency (the effective delay is at most one 2.08 ms control interval, against roughly 10 ms to reflex EMG onset and 42 to 54 ms to visible movement in the cat), no crossed-extensor response, no dependence on oscillator phase, and no later-swing modulation.

[Righetti 2008](https://doi.org/10.1109/ROBOT.2008.4543306) used foot-touch feedback to shape the timing of swing and stance in an oscillator CPG on three simulated quadrupeds. On stairs, robots still fell when feet landed on edges; the authors write that their phase-modulation feedback could not cope with such events and name stereotyped reflexes, such as raising the foot when it hits an object mid-swing, as future work. That supports testing a lift reflex as a separate mechanism, and it says nothing about whether this particular reflex will help.

Offline sensor replay (prediction, not a result). Replaying items 1 to 10 on the twelve archived open-loop dev.21 recordings [verified, `sensor_replay_archived_worlds.csv`]:

- No limb produced a candidate tick before the first obstacle contact of any part, in any world.
- Limbs 0 and 3 never produced a candidate. Limb 1 produced candidates only in the crossing world, from 8.67 s, after limb 2 had passed; there its lift sign was −1 because its foot was behind its hip.
- Limb 2 would first trigger within one control tick of its first side-classified obstacle contact (6.60 to 6.74 s), with |x_tip − x_anchor| = 0.25 to 0.46 m and lift sign +1 in all twelve worlds.
- The load gate suppressed 22 to 121 candidate ticks per world but not the first candidate, except in `d0-g4-02-C`, where the first candidate was gated and the first trigger came 2 ms later.

These replays say what the reflex would sense at the jam. They say nothing about the mechanics after the first trigger.

# 5. Synthetic and non-stepping preflight tests

No test advances a world. "Run here" means it passed on the Python reference or the archives during this revision; every test must be re-run on the JavaScript implementation in the matched runtime and published before activation.

| ID | Test | Pass criterion | Status |
|---|---|---|---|
| T1 | Zero-gain command identity | wrapper with zero offset returns the production speed bitwise for 20,000 synthetic (target, angle, limits, maxSpeed) states; non-zero offset matches the reference formula | run here on reference (pass) |
| T2 | Construct with placement | obstacle vertices equal [x_o, x_o + 0.40] × [0, 0.10] for all nine positions; at x_o = 2.00 the constructed world, plan and assembly metadata equal dev.21 `construct()` exactly; spawn front ≤ x_o − 0.02 | to run on implementation |
| T3 | Rate invariance | an identical physical force history sampled at 960 and 1920 Hz gives identical per-tick sums (to rounding), triggers and offsets; a single-step spike gives the same decision as the same impulse split across one interval | run here on reference (pass) |
| T4 | Normal convention | real initialized Planck contacts between a capsule and a vertical box face, in both fixture orders, give recorded n_x < 0 for a face ahead of the segment (dev.21 probe method, no world step) | to run on implementation |
| T5 | State machine | 120 response ticks; retrigger spacing 240 ticks under persistent contact; ignored, gated and abstain events logged; sign fixed at trigger; reset at scoring start | run here on reference (pass) |
| T6 | Lift Jacobian | finite-difference ∂y_tip/∂q on compiled G3/G4 static kinematics equals x_tip − x_anchor (|error| < 1e−6) for every limb over the joint-limit grid | reference chain test pass; compiled-plan test to run |
| T7 | Boundary vectors | J_h = θ triggers and θ(1 − 1e−6) does not; horizontal share 0.71 triggers and 0.69 does not; J_up ≥ θ gates; |J| = 0.049 m abstains | run here on reference (pass) |
| T8 | Floor silence | vertical-normal floor impulses of any size never trigger | run here on reference (pass) |
| T9 | Archived sensor replay | zero candidates before first obstacle contact in all twelve dev.21 worlds; first limb-2 candidate time reproduced from the published replay | run here on archives (pass) |
| T10 | Translated mission analyzer | with δ = 0 the parametrized dev.21 analyzer reproduces the archived per-world JSON for all twelve dev.21 worlds exactly; with archived trajectories and points shifted by +δ in x it returns identical classifications for each δ in the roster | to run |
| T11 | E1-T classifier witnesses | synthetic pass and fail cases at both rates: support 255 versus 256 steps (960 Hz) and 511 versus 512 (1920 Hz); clearance lost at one endpoint; upright lost at one endpoint; depth 2.0 versus 2.000001 mm | to run |
| T12 | Resource assertions | worst-case bytes per world below the reserved ceilings in section 9 | to run |

A test failure stops activation and leads to a revised protocol. It consumes no world.

# 6. Sensor and controller timing diagram

Shown at 960 Hz (r = 2). At 1920 Hz each interval holds four physics steps; ticks, sums and decisions are otherwise identical.

```
time  ->   tick m-1                         tick m                            tick m+1
step index n-2 ------------------------ n = m*r ------------------------ n+2
             |  step n-1   |   step n   |  step n+1   |  step n+2  |
observer:      pts k=n-1     pts k=n       pts k=n+1     pts k=n+2
               \______ interval I_m ______/ \_____ interval I_m+1 _____/

At tick m, before step n+1 (all inputs are from completed steps):
  1  sum distal-segment points of I_m per limb      -> Jn, Jh, Jup
  2  read endpoint pose after step n                -> tip, anchor, Jacobian
  3  per-limb state machine                         -> trigger | ignore | gate | abstain
  4  production step(): targetAngle(tau_n) per joint; wrapper adds s*0.5 rad to the
     proximal target of limbs in response, clips to limits, applies kp and maxSpeed
  5  applyClock forwards the command (n mod r == 0); held for steps n+1 .. n+r
Contact solved in step k is acted on at tick ceil(k/r): delay <= 1/480 s.
```

# 7. Outcome definitions

Two outcomes are computed for every world and reported side by side. Neither replaces the other.

O-1, the dev.21 step-resolved mission (identity AB21-M, translated). The dev.21 contract and analyzer (`scripts/dev21/analyze.py`, `retention.py`) unchanged except that every obstacle-referenced x coordinate is shifted by δ = x_o − 2.00 m: obstacle box, ideal gap, start check (front ≤ 1.98 + δ), M1 (front ≥ 1.90 + δ and chassis x ≥ 1.00 + δ), crest support band (2.00 + δ to 2.40 + δ), M2 (rear ≥ 2.42 + δ, floor x ≥ 2.40 + δ), M3 (rear ≥ 3.02 + δ, floor x ≥ 3.00 + δ). At δ = 0 it is the dev.21 contract (test T10). Classes PASS_STEP_RESOLVED, FAIL, UNRESOLVED and the eligible tuple are reported exactly as dev.21 defines them. The terminal hold is the final 0.5 s: 481 endpoints and 480 consecutive supported steps at 960 Hz, 961 and 960 at 1920 Hz.

O-2, terminal traversal with a one-period window (identity E1-T, new in this protocol). Same evidence rules, start, posture and integrity checks as O-1, with the terminal hold replaced as follows.

- Window: the final 512 control ticks (1.0667 s). The gait period is 1.06561 s, which is 511.50 ticks, 1022.99 steps at 960 Hz and 2045.98 steps at 1920 Hz. Rounding is up to whole control ticks so the window covers at least one full period at both rates. At 960 Hz this is steps k = 12,417 to 13,440 (1,024 steps) and endpoints 12,416 to 13,440 (1,025); at 1920 Hz, steps 24,833 to 26,880 (2,048) and endpoints 24,832 to 26,880 (2,049).
- Clearance: whole-body ideal rear extent ≥ x_o + 1.02 m (tolerance 1e−10) at every endpoint of the window, and the chassis upright (wrapped angle ≤ π/3) at every endpoint of the window. Over the whole scored interval, at least 90 % of endpoints must be upright, as in dev.21.
- Support: qualifying far-floor support, by the dev.21 M3 support predicate translated by δ (floor fixture, n_y ≥ 0.90, proximity ≤ 0.025 m, |y| ≤ 0.025 m, x ≥ x_o + 1.00 m, Σ n_y·N ≥ 0.05·M·g/hz), on at least 25 % of window steps: at least 256 of 1,024 at 960 Hz and 512 of 2,048 at 1920 Hz. Steps need not be consecutive.

Why a separate criterion, stated before any E1 world. The dev.21 hold needs 0.5 s of consecutive supported steps, which is shorter than one gait period, so for a periodic gait its outcome can depend on where the deadline falls in the cycle. More importantly, on the archived flat approach the longest run of consecutive steps with qualifying floor support was only 0.22 to 0.37 s, and only 48 to 71 % of steps were supported [verified upper bounds; proximity check omitted; approach windows of only 1.1 to 1.5 s; `approach_support_and_stride.csv`]. These gaits may therefore be unable to satisfy the O-1 hold even after a clean crossing. E1-T asks a different engineering question: is the whole body past the obstacle and walking on the far floor for a full gait period? The 25 % support fraction and the window length are carried forward unchanged from the original Section 14, were fixed before the archive check above, and will not be adjusted using any E1 observation. E1-T does not reinterpret any dev.21 result.

Per-world classes for E1-T. E1T_PASS: all criteria met, ideal depth ≤ 2 mm, no suspect sweep, evidence complete. E1T_FAIL: evidence complete and valid, and clearance, support or posture failure is established independently of any depth in (2, 6] mm. E1T_UNRESOLVED: would pass but has depth in (2, 6] mm or a suspect-sweep flag, or failure that depends on geometry within that band. E1T_INVALID: numerical guard, depth > 6 mm, joint separation > 20 mm, origin failure or incomplete run. MISSING: infrastructure failure with no usable evidence. Determinate means PASS or FAIL.

Face classes for contact timing: top if n_y ≥ 0.90; side if |n_x| ≥ 0.90; corner otherwise.

Secondary descriptors, reported without decisions: the dev.22 progress score S (descriptive only), number of parts fully past x_o + 0.42 m at the deadline, the first-contact table of section 3, reflex event counts and effective offsets, joint-2 torque saturation, ideal penetration depth, and actuator work.

# 8. Prespecified comparisons and decisions

Gate G0 (after slots 01 and 02). The four raw arrays of each world must equal the archived dev.21 `d0-*-B` arrays by SHA-256 (G3: endpoints bd4b8fbf…, points 7ef6f21c…, counts fa0ad2aa…, sparse c22195b7…; G4: bf5479ac…, f83019ca…, 5b31d6d2…, 7012470e…). If either fails, suspend before slot 03. The research harness is then presumed to have altered the mechanics, and no E1 outcome is interpreted.

Gate G1 (after slots 03 to 06). If an R flat world records zero triggers, its four dev.21-format raw arrays (endpoints, sparse, counts, points) must equal its O twin's; a mismatch suspends the roster, because it means the wrapper is not inert. If an R flat world records triggers, the roster continues, but every Q2 statement for that design carries the qualifier "reflex active on flat ground".

Q1, placement effect (per design and controller, B960 sweep). Classify the eight E1-T outcomes as placement-dependent (at least one PASS and one FAIL among determinate placements), uniform FAIL, uniform PASS, or not assessable (fewer than 6 determinate placements). The same classification is reported for O-1. Phase coverage is 1 minus the largest circular gap among measured limb-2 first-contact phases of determinate placements. If that gap exceeds 0.50 cycles, a uniform outcome is reported as "uniform within a narrow sampled phase range" and is not read as phase-independence. If limb 2 never touches the obstacle at a placement, that placement's phase is undefined and listed.

Q2, paired controller effect (per design, matched placements, B960). For each placement where both worlds are determinate: gain (R PASS, O FAIL), regression (O PASS, R FAIL), concordant PASS, concordant FAIL. Pairs where R never triggered are listed separately and must be byte-identical to O; any difference voids that pair. Pilot readings per design:

- favourable signal if gains ≥ 3 and regressions = 0;
- unfavourable signal if regressions ≥ 2 or regressions > gains;
- no clear signal otherwise.

The reflex is called consistently favourable only if both designs are favourable and G1 passed without flat-ground activity. No reading authorizes adopting the reflex in production or in a search genome; that needs its own approval.

Q3, numerical concordance (eight H1920 worlds against their B960 twins). Count discordant pairs D among pairs determinate at both rates, separately for E1-T and O-1. If D = 0: "no discordance in 8 pairs", with no convergence claim. If D ≥ 1: every Q1 or Q2 statement involving an affected design and controller at k ∈ {0, 4} is marked numerically unresolved. If D ≥ 2: all Q1 and Q2 readings are labelled provisional pending refinement. Shifts in contact times and first-trigger ticks between rates are reported descriptively.

Q4, flat control. Report trigger counts; and, using the dev.21 support predicate with its x restriction removed (any floor point), the longest run of consecutive supported steps in the final 0.5 s against the 480 needed by O-1, and the supported fraction of the final 512 ticks against 25 %. If a design cannot meet the O-1 hold on flat ground, its O-1 FAILs in obstacle worlds are labelled "support-continuity-limited" and are not read as traversal failures. If a design cannot meet the E1-T support fraction on flat ground, its E1-T outcomes are labelled "support-limited", and Q1 and Q2 for that design use clearance alone as a secondary descriptor.

Ineligible, unresolved and missing observations. UNRESOLVED, INVALID and MISSING worlds are excluded from determinate counts and listed. For every count above (PASS counts per arm, gains, regressions) the report gives the observed value and two bounds, with all non-determinate worlds counted as favourable or as unfavourable. A pilot reading is stated only if it holds at both bounds; otherwise it is "indeterminate because of missing or unresolved observations".

Discordance between O-1 and E1-T. A cross-table is reported for every world. E1-T PASS with O-1 FAIL is attributed to the hold rule that failed (consecutive support, window length or clearance timing).

Interpretation when every controller fails at every placement. "No traversal was observed for either design under either controller at any tested placement." This does not show mechanical impossibility: two sibling designs, one nuisance vector, one reflex setting and eight placements form a finite panel. It would argue for searching for capable designs over further dissection of these two.

Interpretation when every world succeeds. This is impossible for the O arm if G0 passes, because slots 01 and 02 replicate known dev.21 failures. If every R world passes: "the reflex sufficed at every tested placement for this setting". This is not a robustness claim.

All readings are descriptive pilot conclusions sized to the sample. None estimates a probability, a convergence order or numerical robustness.

# 9. Resource ledger

Prospective limits are hard ceilings that suspend the roster when exceeded. Estimates come from dev.21 `cost.json` and the archived file sizes and are not commitments.

| Item | Per world, 960 Hz | Per world, 1920 Hz | Roster total (36 + 8) |
|---|---|---|---|
| Physics steps (14 s) | 13,440 | 26,880 | 698,880 (dev.21: 134,400) |
| Endpoint rows | 13,441 | 26,881 | |
| Control ticks | 6,721 | 6,721 | 295,724 |
| Worst-case raw bytes, ceiling (dev.21 formula, 44-point cap, plus 1,720,576 B reflex log) | 62,053,888 | 121,001,728 | 3,201,953,792 (2.98 GiB) |
| Expected raw bytes (archived 960 Hz maximum, points doubled at 1920 Hz) | 11.1 MB | 19.7 MB | 558 MB (0.52 GiB) |
| Worker CPU, ceiling | 60 s | 120 s | 3,120 s |
| Worker wall, ceiling | 120 s | 240 s | 6,240 s |
| Worker CPU, estimate (1.98e−4 s per step including node start-up; reflex overhead unmeasured) | about 2.7 s | about 5.3 s | about 140 s |
| First-pass analysis CPU, ceiling / estimate | | | 600 s / about 115 s |
| Unmetered preflight and administration, conservative charge (dev.21 precedent) | | | 540 s |
| Total CPU ceiling | | | 4,260 s |

Recording capacity and evidence copies. Before activation, reserve local storage of at least 12 GiB: the worst-case raw total (2.98 GiB), plus per-world ZIPs (at most the raw size), the final release (at most the raw size) and its download for readback (at most the raw size). Expected use is about 2.1 GiB. Hosted storage needs about twice the raw total (per-world ZIPs plus the final release): at most 6.4 GB, about 1.1 GB expected. Three copies are required before closure: the local working copy; the hosted immutable per-world and release archives, each verified by download and byte comparison; and one independently held offline copy of the final release, verified against its external SHA-256. dev.21 could not confirm the last of these.

The original Section 14 gave a total ceiling of 600 CPU s including analysis, which contradicted its own per-world ceiling (44 × 60 s). The ledger above replaces it.

# 10. Evidence-preservation procedure

This follows the dev.21 procedure (`docs/development/v0.3.5/dev21/PRESERVATION.md`, `RECOVERY_AND_COST.md`), with per-world preservation mandatory.

1. Freeze. One ZIP containing this protocol, the research sources (`scripts/e1/`: placement-parametrized constructor, reflex wrapper, shadow logger, worker, unchanged dev.21 codec and observer), the Python analyzers for O-1 (translated) and E1-T, the reference semantics and test vectors, `roster.json` (44 slots, deterministic), the nuisance vector, `production.sha256`, and runtime pins (Node, V8, planck SHA-512). Publish, download, compare bytes and record the readback before anything else.
2. Preflight. Run T1 to T12 in the matched runtime; publish the output JSON and read it back. Any failure stops activation.
3. Activation. Publish an activation record citing the freeze hash, the preflight hash and the approval reference, and read it back.
4. Claims. For each slot in roster order, write an immutable, write-once `claim.json` (slot, design and hash, controller, x_o, hz, iterations, nuisance doubles, freeze and roster hashes). Publish the claim archive carrying the cumulative inventory and read it back before dispatch.
5. Execution and settlement. The worker writes raw files with exclusive-create flags. Record a receipt (CPU, wall, exit), raw lengths and SHA-256, and a settlement with first-pass decoding and both outcome classifications. Write the per-world `SHA256SUMS`, publish the world ZIP, download it and compare bytes. Only then may the next claim be admitted.
6. Gates. Evaluate G0 after slot 02 and G1 after slot 06; on failure, suspend.
7. Uncertainty. An uncertain claim consumes its slot. No slot is repeated or replaced. Recovery reads delivered manifests only.
8. Suspension. Suspend on observer failure, missing evidence, a failed readback, a failed gate or a breached ceiling.
9. Closure. Publish a release with every manifest, readback identifier, receipt and cost; give it an external SHA-256; verify the independent offline copy. No dynamic smoke worlds or unallocated simulations occur at any stage.

# 11. Changes from the original Section 14 proposal

| Topic | Section 14 | Revised |
|---|---|---|
| Nuisance parameters | one fresh dev.21-law draw per offset | one fixed vector: dev.21 draw 0 doubles; no new draws or seeds |
| Encounter phase | eight offsets "cover one gait cycle" | placement is an intervention on encounter conditions; spacing justified by a stated model; actual phases measured and coverage judged from them |
| Control block | 0.05 m "positive control" (4 worlds) | flat control at x_o = 30 m (4 worlds), testing reflex silence, O/R identity and terminal-support attainability; success detection covered by synthetic witnesses |
| Integrity gate | none | G0 byte-identical replication of two dev.21 worlds; G1 wrapper inertness |
| Reflex sensor | per physics step, 0.01·m·g·dt per step | per 480 Hz interval, physical threshold 0.05·M·g/480 N·s, backward share ≥ 0.70, any terrain |
| Reflex safety | none | load gate on the same distal segment; near-zero-Jacobian abstention |
| Reflex semantics | partly specified | all items of section 4, Python reference and synthetic tests |
| Primary outcome | "TRAVERSED" | O-1 dev.21 mission (translated) and E1-T reported separately; exact counts and rounding at both rates |
| Decisions | H_A as mechanical impossibility; reflex adoption | descriptive pilot readings with missingness bounds; no impossibility claim; no adoption |
| Numerical check | 2 flips mark 960 Hz unresolved | discordance reported; no convergence claim |
| Resources | ≤ 600 CPU s total (inconsistent) | ledger of section 9 |
| Preservation | per-world publication optional | mandatory, as in dev.21 |
| Unchanged | | 44 worlds, two frozen designs, 0.10 m obstacle, k = 0 to 7 at 0.10 m spacing, 960/256 primary, 1920/256 check at k ∈ {0, 4}, reflex magnitude 0.5 rad and 0.25 s durations |

# 12. Remaining scientific limitations

- Two sibling designs, one nuisance vector, one reflex parameter set and one obstacle geometry. A placement effect may not transfer to other designs or environments, and a null reflex result says nothing about phase resetting, learned feedback, other gains or other sensors.
- Placement changes several things at once (approach duration, first-contacting part, gait phase). Q1 cannot isolate phase as a cause.
- The sensor reads solver impulses with no noise and essentially no latency, unlike any physical sensor. Real tactile reflexes act after tens of milliseconds.
- The load gate may suppress the reflex in exactly the states where lifting would help. The replay suggests it does not suppress the first trigger in these designs, but that holds only up to the first trigger.
- E1-T is a new criterion. Its 25 % support fraction and one-period window are judgements, justified prospectively but not validated against any external engineering standard.
- Eight refinement pairs at two placements cannot characterize numerical sensitivity of outcomes. Grazing contacts may behave differently elsewhere in the sweep.
- One engine (Planck 1.4.2). No cross-engine or hardware check.
- The flat control places the obstacle out of reach instead of removing it, to keep the construction code path identical. It tests silence and support only on flat ground.
- Gate G0 depends on the archived runtime being available. Without it the protocol should be revised, not run.
- The archive's approach windows are short (1.1 to 1.5 s), so the support-continuity concern of section 7 is an upper-bound observation from early gait, not a steady-state measurement.

# References

- Forssberg H (1979). Stumbling corrective reaction: a phase-dependent compensatory reaction during locomotion. J Neurophysiol 42:936. [doi:10.1152/jn.1979.42.4.936](https://doi.org/10.1152/jn.1979.42.4.936)
- Righetti L, Ijspeert AJ (2008). Pattern generators with sensory feedback for the control of quadruped locomotion. ICRA 2008. [doi:10.1109/ROBOT.2008.4543306](https://doi.org/10.1109/ROBOT.2008.4543306)

Project sources: `src/core/physics.ts`, `src/core/evolution.ts`, `scripts/dev21/engine.mjs`, `observer.mjs`, `worker.mjs`, `codec.mjs`, `preflight.mjs`, `analyze.py`, `retention.py`; `docs/development/v0.3.5/dev21/*.md`; `release-v035-dev21/cost.json` and world manifests.

Supporting files: `portable/ab_forensics.py`, `portable/e1_reflex_reference.py`, `portable/reflex_reference_test_results.csv`, `portable/sensor_replay_archived_worlds.csv`, `portable/contact_timing_three_definitions.csv`, `portable/approach_support_and_stride.csv`, `portable/frequency_mutation_correlations.csv`, and the portable notebook.
