/** Method tab: what is simulated, how organisms are scored, and what the results do not show. */
import { h } from './dom';
import { DQ_FITNESS } from '../core/fitness';
import { APP_VERSION } from '../core/exports';

export function buildNotes(): HTMLElement {
  return h(
    'section',
    { class: 'panel', id: 'panel-notes', 'aria-label': 'Method and limitations' },
    h(
      'div',
      { class: 'prose' },
      h('h2', null, `Method and limits · v${APP_VERSION}`),
      h('h3', null, 'Contact-event robustness study'),
      h('p', null, 'In Integrity, expand Trajectory reliability to compare a genome under two configurations. The v0.3.4 report distinguishes endpoint, pose and contact agreement, and measures the first sustained body departure during settling and actuation.'),
      h('h3', null, 'Validation and trajectory evidence'),
      h('p',null,'Adaptive mode uses measured partial minima as upper bounds, validates competitive candidates one condition at a time, and only accepts fully validated champions. It uses the same three validation conditions as robust mode; mechanical holdouts do not enter selection.'),
      h('p',null,'The Integrity tab separates a numerical refinement ladder from mechanical perturbations at stricter settings. Agreement means only the declared finite tests passed. A low joint gap alone does not prove convergence, and sensitivity to initial conditions can be physically real.'),
      h('p',null,'Scoring begins after a fixed four-second settling period. Both COM velocity and whole-body RMS motion are measured; adaptive settling is not implemented. The energy residual includes work-quadrature error and is not a direct measurement of solver-created energy.'),
      h('h3', null, 'What is simulated'),
      h(
        'ul',
        null,
        h('li', null, 'A planar rigid-body world (Planck.js, a Box2D port) with gravity, mass and inertia, Coulomb friction and ground contact, stepped at a fixed timestep of 1/240 s with 64 velocity iterations per step.'),
        h('li', null, 'Each organism is a box chassis with 1–6 limbs of 1–3 capsule segments. Every segment hangs from one revolute joint with hard travel limits and a motor with a torque limit and a speed limit.'),
        h('li', null, 'A proportional controller asks each motor to follow a sine wave of physical time. Nothing sets positions or velocities directly: all motion comes from motor torque and contact forces.'),
        h('li', null, 'Parts of one organism do not collide with each other. Read each limb as lying in its own plane beside the chassis.'),
      ),
      h('h3', null, 'How an organism is scored'),
      h('div', { class: 'formula' }, 'F = w_d·d + w_s·d_late − w_u·(1 − u) − w_e·E/(m·g) − w_c·N'),
      h(
        'ul',
        null,
        h('li', null, 'Every organism starts in its rest pose with its centre of mass at x = 0 and its lowest point 1 cm above the ground.'),
        h('li', null, 'It first settles for 4 s, unscored, with motors holding the rest pose. Displacement d is measured from where the centre of mass is when settling ends, so falling over at the start earns nothing.'),
        h('li', null, 'd_late is the displacement in the second half of the scored time, u the fraction of time the chassis stays within 60° of level, E the mechanical work done by the motors, m·g the weight and N the number of moving segments.'),
        h('li', null, `A run is disqualified (fitness ${DQ_FITNESS}) if any body exceeds the speed guards, a joint is pulled more than 20 mm apart, the state becomes non-finite or a body passes through the ground.`),
      ),
      h('h3', null, 'What changed in v0.2, and why'),
      h(
        'ul',
        null,
        h('li', null, 'v0.1 used 8 solver iterations per step. That left the constraints far from solved, and evolution learned to use the leftover slack. One v0.1 champion scored 12.7 m and manages much less under refined settings; its exact result remains numerically sensitive. Some organisms travelled metres with their motors only holding a pose.'),
        h('li', null, 'v0.2 uses 64 iterations and half the timestep, turns off time-of-impact sub-stepping (it pulled joints up to several centimetres apart), settles for 4 s and records integrity measurements on every run.'),
        h('li', null, 'Scores from v0.1 and v0.2 are therefore not comparable. v0.1 experiment files still load and reproduce their v0.1 numbers exactly, flagged as legacy.'),
        h('li', null, 'Robust scoring (Experiment tab) re-runs each generation\'s leaders under three other numerical settings and ranks them by their worst result. A fourth, finer setting is never used for selection and serves as an independent test in the Integrity tab.'),
      ),
      h('h3', null, 'Evolution'),
      h(
        'ul',
        null,
        h('li', null, 'Generational genetic algorithm: elites copied unchanged, tournament selection, limb-level crossover, Gaussian mutation of each gene, occasional structural mutation (add, remove or duplicate a limb or segment) and optional random immigrants.'),
        h('li', null, 'One seeded random stream drives everything. The same seed and settings give the same history on the same browser engine, whether evaluations run in Web Workers or on the main thread. Results can differ in the last digits between engines because they implement sine and cosine differently.'),
        h('li', null, 'Improvement is not guaranteed and is never simulated. The charts show whatever the runs produced, including runs that stall.'),
      ),
      h('h3', null, 'What these results do not show'),
      h(
        'ul',
        null,
        h('li', null, 'The model is 2D. A real machine also has to balance sideways.'),
        h('li', null, 'Friction is a single Coulomb coefficient per surface; there is no rolling resistance, stiction, compliance, backlash or joint friction.'),
        h('li', null, 'Motors are ideal torque sources up to their limits, with no mass, gearing, heat or electrical losses. Holding a pose costs no energy here; in hardware it does.'),
        h('li', null, 'Evolved gaits can still depend on solver details and on the exact starting state, because contact trajectories can be sensitive. Use the Integrity tab and trajectory export before trusting one. Passing a finite ladder is evidence of agreement, not a guarantee of numerical reliability.'),
        h('li', null, 'A mechanism that moves well here is a candidate for further study, not a buildable design. The SVG and geometry exports are references for CAD reconstruction, not fabrication drawings.'),
        h('li', null, 'A design that looks new, or that this program has not produced before, is not thereby new to the world. No prior-art search has been done, and nothing here is a novelty or patentability claim.'),
      ),
    ),
  );
}
