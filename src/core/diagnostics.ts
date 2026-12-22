/**
 * Physics diagnostics: runs one organism through the standard evaluation protocol while
 * recording quantities that reveal numerical trouble — energy that appears from nowhere,
 * joints pulled apart, limits overshot, ground penetration, contact chatter.
 *
 * The integrity measurements themselves are taken inside `Simulation` on every run; this
 * module adds the detail that is only worth collecting on demand (traces, saturation,
 * contact statistics). It observes; a diagnosed run produces exactly the same motion and
 * metrics as a plain evaluation with the same settings.
 */
import { Vec2 } from 'planck';
import type { Genome } from './genome';
import { Simulation, wrapAngle, type Metrics, type SimConfig } from './physics';

export interface DiagnosticOptions {
  /** Trace sampling rate [Hz]; 0 disables the trace. */
  sampleHz?: number;
  /** Shift the whole organism at spawn [m] (used to probe sensitivity to initial conditions). */
  spawnShift?: { dx: number; dy: number };
}

export interface Trace {
  /** Time since spawn [s]. */
  t: number[];
  /** Centre-of-mass position [m]. */
  x: number[];
  y: number[];
  /** Chassis pitch [rad]. */
  pitch: number[];
}

export interface Diagnostics {
  metrics: Metrics;
  /** Net work done by the motors on the mechanism over the whole run, ∫τ·ω dt (trapezoid) [J]. */
  workSigned: number;
  /**
   * Largest net rise of (mechanical energy − motor work) over any interval of the run [J].
   * Friction, impacts and joint stops can only remove energy, so in exact mechanics this
   * is zero. A positive value is a residual including solver and motor-work quadrature errors; it is not proof of energy creation.
   */
  energyCreated: number;
  /** Total energy removed by friction, impacts and stops (plus numerical loss) [J]. */
  energyDissipated: number;
  /** energyCreated / (m·g · 1 m): created energy as a lift height of the whole organism [m]. */
  energyCreatedHeight: number;
  /** Largest distance between the two bodies' anchor points of any joint [m]. */
  maxJointSeparation: number;
  /** Largest joint angle excursion beyond a travel limit [rad]. */
  maxLimitOvershoot: number;
  /** Deepest ground penetration of any part [m]. */
  maxPenetration: number;
  /** Ground contacts that began during the scored window. */
  contactBegins: number;
  /** contactBegins per second of scored time [1/s]. */
  contactRate: number;
  /** Time-averaged number of touching contacts during the scored window. */
  meanContacts: number;
  /** Fraction of the scored window with no ground contact at all (ballistic flight). */
  airborneFraction: number;
  /** Peak body speed [m/s] and spin [rad/s] over the whole run. */
  maxSpeed: number;
  maxSpin: number;
  /** Fraction of joint-steps with the motor at ≥ 99 % of its torque limit. */
  torqueSaturation: number;
  /** Fraction of joint-steps with the joint at or beyond a travel limit. */
  limitFraction: number;
  /** Mean absolute tracking error between commanded and actual joint angle [rad]. */
  trackingError: number;
  trace: Trace;
}

export function diagnose(genome: Genome, cfg: SimConfig, opts: DiagnosticOptions = {}): Diagnostics {
  const sim = new Simulation(genome, cfg);
  if (opts.spawnShift) {
    for (const b of sim.bodies) {
      const p = b.getPosition();
      b.setTransform(new Vec2(p.x + opts.spawnShift.dx, p.y + opts.spawnShift.dy), b.getAngle());
    }
    sim.rebaseEnergy();
  }
  const settleSteps = Math.round(cfg.settleTime / cfg.dt);
  const sampleEvery = opts.sampleHz ? Math.max(1, Math.round(1 / (opts.sampleHz * cfg.dt))) : 0;
  const trace: Trace = { t: [], x: [], y: [], pitch: [] };

  let saturated = 0;
  let atLimit = 0;
  let jointSteps = 0;
  let contactSum = 0;
  let airborne = 0;
  let scoredSteps = 0;
  let trackingSum = 0;

  const sample = () => {
    const c = sim.com();
    trace.t.push(sim.time);
    trace.x.push(c.x);
    trace.y.push(c.y);
    trace.pitch.push(wrapAngle(sim.chassis.getAngle()));
  };
  if (sampleEvery) sample();

  let more = true;
  while (more) {
    more = sim.step();
    if (sim.dqReason) break;
    const scoring = sim.steps > settleSteps;

    if (scoring) {
      for (const jr of sim.joints) {
        const angle = jr.joint.getJointAngle();
        jointSteps++;
        if (Math.abs(jr.torque) >= 0.99 * jr.gene.maxTorque) saturated++;
        if (angle <= jr.gene.limitLo || angle >= jr.gene.limitHi) atLimit++;
        trackingSum += Math.abs(jr.target - angle);
      }
      let touching = 0;
      for (let c = sim.world.getContactList(); c; c = c.getNext()) if (c.isTouching()) touching++;
      contactSum += touching;
      if (touching === 0) airborne++;
      scoredSteps++;
    }
    if (sampleEvery && sim.steps % sampleEvery === 0) sample();
  }

  const metrics = sim.metrics();
  const integrity = sim.integrity;
  return {
    metrics,
    workSigned: sim.workSigned,
    energyCreated: integrity.energyCreated,
    energyDissipated: sim.energyDissipated,
    energyCreatedHeight: integrity.energyCreated / (sim.totalMass * cfg.gravity),
    maxJointSeparation: integrity.maxJointSeparation,
    maxLimitOvershoot: integrity.maxLimitOvershoot,
    maxPenetration: integrity.maxPenetration,
    contactBegins: integrity.contactBegins,
    contactRate: scoredSteps ? integrity.contactBegins / (scoredSteps * cfg.dt) : 0,
    meanContacts: scoredSteps ? contactSum / scoredSteps : 0,
    airborneFraction: scoredSteps ? airborne / scoredSteps : 0,
    maxSpeed: metrics.peakSpeed,
    maxSpin: integrity.maxSpin,
    torqueSaturation: jointSteps ? saturated / jointSteps : 0,
    limitFraction: jointSteps ? atLimit / jointSteps : 0,
    trackingError: jointSteps ? trackingSum / jointSteps : 0,
    trace,
  };
}
