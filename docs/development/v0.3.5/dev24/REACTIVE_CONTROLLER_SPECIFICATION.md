# Reactive controller specification (research-only, frozen)

The controller is the revised E1 reflex with the dev.24 trigger-only load gate. It is implemented in `scripts/e1/reflex.mjs`; the Python reference is `scripts/e1/e1_reflex_reference.py` (SHA-256 c3b88c1b…f7b7, unchanged from review). Production code, genomes, morphology, joint limits, torque and speed limits, and numerical mechanics are unchanged.

## Sensor

Per limb, all solved contact points emitted by the dev.21 observer whose organism part is the limb's distal segment (core box and both end circles), against any terrain fixture. The terrain tag is not read. Distal parts for G3 and G4: limb 0 → body 1, limb 1 → body 2, limb 2 → body 4, limb 3 → body 5. Proximal joints: 0, 1, 2, 4. Each point contributes its final normal impulse N and the stored terrain-to-organism unit normal n. Every emitted point passes through the sensor (the count is asserted at the end of each world). A non-finite value, a negative impulse or a non-unit normal aborts the world.

## Aggregation and threshold

For tick m at physics step n = m·r (r = 2 at 960 Hz, 4 at 1920 Hz), over completed steps n − r + 1 to n: J_n = Σ N; J_h = Σ N·max(0, −n_x); J_up = Σ N·n_y over points with n_y ≥ 0.9. θ = 0.05 · M · 9.81 / 480 N·s (G3 0.0044463 N·s, G4 0.0047982 N·s).

## Decision (once per tick, never per physics step)

1. Before scoring (n < 4·hz): reset to idle and emit no offset.
2. Candidate if J_h ≥ θ and J_h ≥ 0.70·J_n.
3. A candidate in response or refractory is ignored and logged. A candidate while idle is gated if J_up ≥ θ; otherwise it abstains if |J| < 0.05 m; otherwise it triggers with sign s = sign(J).
4. Emit offset s · 0.50 rad while in response.
5. Count the tick: the response lasts 120 ticks including the trigger tick, then a 120-tick refractory period, then idle (a new trigger is possible 240 ticks after the previous one).

J = x_tip − x_anchor: tip = distal segment centre plus (L/2)(cos a, sin a) at the endpoint pose after step n; anchor = proximal joint `getAnchorA()` (parent-side, world frame). The sign is fixed for the response and not recomputed. Upward load reacquired during an active response does not end it.

## Command composition

On each physics step the production controller computes its speed and calls `setMotorSpeed`. The wrapper (installed outside `applyClock`) forwards that value unchanged when the limb's offset is zero. Otherwise it computes target = min(limitHi, max(limitLo, targetAngle(gene, f, τ, ramp) + offset)), error = target − joint angle, speed = min(maxSpeed, max(−maxSpeed, kp · error)), and forwards that. `applyClock` passes it to Planck only on tick steps, so each command is held for r physics steps. Maximum motor torque is unchanged.

## Modes

Active (R arm) applies offsets. Shadow (O arm) runs the same sensor, Jacobian and state machine and logs would-be events, but the offset map stays zero. A shadow log is a valid open-loop counterfactual only until its first would-be trigger.

## Final tick

After the last physics step, an observation-only tick m = 6720 is logged; it clears every offset and no physics follows it.
