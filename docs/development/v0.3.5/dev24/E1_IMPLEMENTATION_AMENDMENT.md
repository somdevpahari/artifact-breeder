# E1 implementation amendment (dev.24)

Status: frozen with the dev.24 source before any E1 world. It supplements `E1_revised_protocol.md`, which remains the primary scientific contract. Where they differ, this amendment applies the independent reviewer's mandatory clarifications. Nothing here changes a dev.21, dev.22 or dev.23 observation or decision.

## 1. Load gate (reviewer clarification 4)

The load gate is trigger-only. The controller does not initiate a lifting response when the same distal segment satisfies the specified upward-load predicate (impulse-weighted upward normal impulse J_up ≥ θ in the control interval). It does not end a response that is already active when upward load is reacquired. Statements in the revised protocol that the controller "never lifts a weight-bearing limb" are withdrawn.

Recorded during every applied response, per limb and control tick (`reflex.f64`, section 5): J_n, J_h, J_up, instantaneous lift Jacobian, state and event code, applied offset, production target and applied target. Derived in the settlement: ticks with reacquired upward load (J_up ≥ θ while a response is applied), number of reacquisitions, ticks where the instantaneous Jacobian sign disagrees with the fixed response sign, minimum and maximum |Jacobian| during responses, ticks where joint-limit clipping reduced the offset, proximal-joint tracking error, and torque saturation and chassis posture during responses. The fixed sign is an instantaneous kinematic choice at triggering; it does not guarantee that the same sign continues to raise the foot during later articulated motion. No variant, gate change or post-observation modification is authorized.

## 2. Stride (reviewer clarification 5)

See `STRIDE_CALCULATION_CORRECTION.md`. The eight placements are unchanged; encounter phases are measured, and placement is not claimed to set oscillator phase.

## 3. Implementation layout

- `scripts/e1/engine_e1.mjs`: placement table (literal x_o and centre values). Placement k0 calls the unmodified dev.21 `construct()`; every other placement calls `constructE1()`, a copy differing only in the obstacle centre.
- `scripts/e1/reflex.mjs`: sensor, state machine (`LimbState`), wrapper and logger. Parameters are frozen in `PARAMS`.
- `scripts/e1/worker_e1.mjs`: the dev.21 worker contract plus `reflex.f64` and `reflex.json`. The wrapper is installed in both arms; in the O arm it runs in shadow mode and never applies an offset.
- `scripts/e1/analyze_e1.py`: AB21-M (translated dev.21 analyzer), E1-T and descriptive diagnostics.
- `scripts/e1/campaign_e1.py`: freeze, preflight publication, activation, claims, dispatch, settlement, gates, publication and readback.
- `scripts/e1/preflight_e1.mjs` and `preflight_e1.py`: T1 to T12 and reference conformance.

## 4. Timing decisions

- Control tick m happens at physics step index n = m·r, r = hz/480, before `Simulation.step()`; the sums cover completed steps n − r + 1 to n.
- Scoring starts at step 4·hz (tick m0 = 1920 at both rates). Every tick before m0 resets every limb and emits no offset; at m0 the state is idle and the interval I_m0 (the last r settle steps) is evaluated normally.
- After the last physics step a final observation-only tick (m = 6720) is logged. It cannot affect physics: no step follows it, and it clears every offset.
- The applied offset changes only at ticks; `applyClock` forwards commands only on tick steps, so commands are held for exactly r physics steps (2 at 960 Hz, 4 at 1920 Hz). The analyzer checks the hold at both rates.

## 5. Recording additions

`reflex.f64`: one row per logged tick, 4 limbs × 8 little-endian doubles: J_n, J_h, J_up, Jacobian, code (10 × state at emission + event: 0 none, 1 trigger, 2 ignored in response, 3 ignored in refractory, 4 gated, 5 abstained, 9 non-scoring reset), applied offset, production target, applied target. 6,721 rows = 1,720,576 bytes per completed world. `reflex.json`: mode, parameters, threshold, limb topology, tick count, whether the final tick was logged, points seen by the sensor, points emitted by the observer (must be equal), and the number of forwarded commands the wrapper modified.

## 6. Outcome fields (reviewer clarifications 8 and 9)

Each world carries separate fields: AB21-M mission outcome and eligibility list (dev.21 semantics, translated); E1-T outcome (PASS, FAIL, UNRESOLVED, INVALID, MISSING), E1-T scientific eligibility, failed E1-T requirements; numerical disqualification; unresolved geometry; suspicious motion; observation completeness; missingness (infrastructure). E1-T scientific eligibility excludes numerical disqualification, joint separation, origin failure, definite or unresolved penetration and suspect sweeps; posture is an E1-T outcome criterion, not an eligibility condition. A documented E1-T FAIL may coexist with unresolved geometry; it is then ineligible for primary pilot readings. Both outcomes use the dev.21 tolerance convention (1e−10). The 25 % support fraction is a prospectively frozen engineering choice, not evidence of continuous support, static stability or a limit cycle.

## 7. Paired missingness bounds (reviewer clarification 10)

For each design, each primary world is S (eligible E1-T PASS), F (eligible E1-T FAIL) or free (any other class). All 2^u completions assigning S or F to the u free worlds are enumerated, respecting matched placement pairs. For each completion the gains, regressions, concordant successes and concordant failures are computed jointly and the frozen reading (favourable: gains ≥ 3 and regressions = 0; unfavourable: regressions ≥ 2 or regressions > gains; otherwise no clear signal) is evaluated. A categorical reading is stated only if it is the same in every completion and at least 6 of 8 pairs are observed determinate; otherwise the reading is indeterminate. For placement effects, an observed mixture among eligible determinate placements is reported as observed mixed; a uniform reading is stated only if no free placement exists and at least 6 of 8 are determinate. Phase coverage is descriptive and lists undefined phases.

## 8. Numerical concordance (reviewer clarification 11)

All eight refinement pairs are retained. The report gives scheduled, complete, eligible, determinate, concordant, discordant and non-assessable pairs for E1-T and for AB21-M separately. The protocol's rules are applied to the possible discordance range [D, D + non-assessable]: an upper value ≥ 1 marks statements for the affected design, controller and placements as numerically unresolved; an upper value ≥ 2 labels all Q1 and Q2 readings provisional. Every conclusion states its denominator. No robustness or convergence claim is made.

## 9. Gates

G0 compares `endpoints.f64`, `counts.u16`, `points.bin` and `sparse.f64` of slots 01 and 02 with the complete SHA-256 values from the verified dev.21 manifests (bound in `activation.json`). A mismatch preserves the evidence and stops the roster.

Inertness: whenever an R world applied no offset (zero applied ticks and zero modified commands), its four raw arrays must equal its O twin's byte for byte. This applies to the flat controls and to every applicable primary and check pair. A mismatch is an integrity failure: evidence is preserved and dispatch is suspended. Shadow events (O arm), candidate events, triggers and applied command modifications are reported separately.

## 10. Evidence host

The previous campaigns used a hosted file library that is not available here. dev.24 publishes every frozen, preflight, activation, claim and world archive to this session's remote output filestore (an rclone-backed claude.ai store mounted at `/mnt/user-data/outputs`, which persists across container restarts), with exclusive creation, then reads the bytes back through the mount and compares length and SHA-256 before the next admission. The mount may serve a readback from a local cache, so readback during the session is not guaranteed to come from the remote object; the final delivered-copy replay is run from the hosted copies. Archives use ZIP STORED (no compression) so their bytes do not depend on a zlib implementation. An independently held offline copy cannot be confirmed from this environment.

## 11. Approved resource envelope

44 worlds, zero new draws, 698,880 integration steps, 3,120 worker CPU s, 600 CPU s first-pass analysis, 600 CPU s delivered-copy replay, 540 CPU s preflight and administration charge, 5,000 charged CPU s in total, 10,000 active wall seconds, at least 16 GiB local staging, at least 8 GiB hosted capacity, concurrency one, zero evolutionary searches. Per world: 60 CPU s and 120 wall s at 960 Hz; 120 and 240 at 1920 Hz. Resources are reserved before each dispatch; interrupted attempts are charged as measured.
