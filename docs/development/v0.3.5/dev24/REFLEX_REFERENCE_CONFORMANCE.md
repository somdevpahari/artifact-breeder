# Reflex reference conformance

Provenance: drafted by the dev.24 execution session at 06:41 KST on 2 December 2026, shortly before that session ended without closure; reviewed during recovery against the recovered evidence and the independent re-analysis (`RECOVERY_AND_COST.md`), with which every value below agrees.

The JavaScript controller (`scripts/e1/reflex.mjs`) was tested against the reviewed Python reference (`scripts/e1/e1_reflex_reference.py`, unchanged) and against the archived recordings. Python-reference passes were not accepted as JavaScript passes; every item below exercised the JavaScript code in the matched runtime.

- Command composition: 800 non-zero-offset cases recorded from the installed wrapper on real compiled joints (rigidly rotated child bodies, random actuation times, both designs, both rates) equal `command()` bitwise.
- State machine: 40 random sequences of 900 ticks each (36,000 ticks; random impulses, upward loads, Jacobians near the 0.05 m abstention threshold and a non-scoring prefix) give identical offsets and event codes in `LimbState.tick` and `LimbReflex.tick`.
- Trigger-only load gate: on tick 1 a backward impulse at threshold, no upward load and J = +0.3 m give +0.50 rad; on tick 2 zero backward impulse and upward load 2θ give +0.50 rad again, with event code 10 (response, no event). A sequence with 119 further loaded ticks and a reversed Jacobian sign keeps +0.50 rad for exactly 120 ticks and then enters the refractory state.
- Archived replay: the JavaScript sensor and state machine replayed on the twelve dev.21 open-loop recordings (endpoint poses and solved points, no stepping) reproduce the reviewed Python replay: first trigger times and Jacobians agree to 5e−5 for all 48 limb records, including limb 1's −1 lift sign in the crossing world.

During the 44 E1 worlds, the instantaneous Jacobian never disagreed in sign with the fixed response sign on any applied response tick (`PAIRED_REFLEX_EFFECTS.md`). That is an observation for these worlds, not a property guaranteed by the controller.
