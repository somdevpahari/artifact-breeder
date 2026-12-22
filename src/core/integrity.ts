/**
 * Physics integrity: the alternative simulation settings an organism is re-tested under,
 * the warnings raised by a run's integrity measurements, and the robust score.
 *
 * Everything here asks one question: is a result a property of the mechanism, or of the
 * particular numerical settings it was evaluated with? None of it says anything about how
 * a physical build would behave.
 */
import { NUMERICAL_PROBES, MECHANICAL_PROBES, MECHANICAL_HOLDOUTS } from './robustness';
import { cloneGenome, type Genome } from './genome';
import { DQ_FITNESS, type Evaluation } from './fitness';
import { DEFAULT_SIM, LEGACY_SIM_V01, isLegacyNumerics, type Metrics, type SimConfig } from './physics';

export type ConditionRole = 'nominal' | 'upgrade' | 'validation' | 'held-out' | 'convergence' | 'legacy' | 'control' | 'mechanical';

export interface Condition {
  id: string;
  label: string;
  role: ConditionRole;
  /** What the condition changes, in plain words. */
  detail: string;
  /** The simulation settings for this condition, derived from the nominal ones. */
  sim(nominal: SimConfig): SimConfig;
  /** True when the organism is run with its motors only holding the rest pose. */
  unpowered?: boolean;
}

export const NOMINAL: Condition = {
  id: 'nominal',
  label: 'As evaluated',
  role: 'nominal',
  detail: 'The settings used for scoring.',
  sim: (s) => s,
};

/**
 * Conditions used inside robust evolution. Each changes one thing that should not matter
 * to a real mechanism: how finely time is cut, how hard the solver works, and a
 * millimetre of starting height.
 */
export const VALIDATION_CONDITIONS: Condition[] = [
  { id: 'half-timestep', label: 'Half timestep', role: 'validation', detail: 'Timestep halved; same simulated duration.', sim: (s) => ({ ...s, dt: s.dt / 2 }) },
  { id: 'double-iterations', label: 'Double solver iterations', role: 'validation', detail: 'Twice the velocity iterations per step.', sim: (s) => ({ ...s, velocityIterations: s.velocityIterations * 2 }) },
  { id: 'raised-start', label: 'Start 1 mm higher', role: 'validation', detail: 'Spawned 1 mm higher: a tiny change of initial conditions.', sim: (s) => ({ ...s, spawnLift: (s.spawnLift ?? 0) + 0.001 }) },
];

/**
 * Held-out test. Never used to select or breed organisms, so it is an independent check of
 * whatever robust evolution produces: finer than any validation condition in both timestep
 * and solver effort, with a different starting height.
 */
export const HELD_OUT: Condition = {
  id: 'held-out',
  label: 'Held-out test',
  role: 'held-out',
  detail: 'Quarter timestep, double solver iterations, spawned 0.5 mm higher. Never used for selection.',
  sim: (s) => ({ ...s, dt: s.dt / 4, velocityIterations: s.velocityIterations * 2, spawnLift: (s.spawnLift ?? 0) + 0.0005 }),
};

/** The v0.1 solver settings, for showing what an organism would have scored there. */
export const LEGACY: Condition = {
  id: 'legacy-v01',
  label: 'v0.1 solver',
  role: 'legacy',
  detail: 'Timestep 1/120 s, 8 velocity iterations, time-of-impact sub-stepping on, 2 s settling. Known to be exploitable.',
  sim: (s) => ({
    ...s,
    dt: LEGACY_SIM_V01.dt,
    velocityIterations: LEGACY_SIM_V01.velocityIterations,
    positionIterations: LEGACY_SIM_V01.positionIterations,
    settleTime: LEGACY_SIM_V01.settleTime,
    continuousPhysics: true,
    maxJointSeparation: 0,
  }),
};

/** Control run: same organism, motors only holding the rest pose. It should not travel. */
export const UNPOWERED: Condition = {
  id: 'unpowered',
  label: 'Unpowered twin',
  role: 'control',
  detail: 'Oscillation amplitude and bias set to zero; motors hold the rest pose. Any travel is not locomotion.',
  sim: (s) => s,
  unpowered: true,
};

export const SUITE: Condition[] = [NOMINAL, ...VALIDATION_CONDITIONS, HELD_OUT, UNPOWERED, LEGACY];

/** Keep the physical world of `sim` (terrain, friction, gravity, scored time) but use the v0.2 numerics. */
export function upgradeNumerics(sim: SimConfig): SimConfig {
  return {
    ...sim,
    dt: DEFAULT_SIM.dt,
    velocityIterations: DEFAULT_SIM.velocityIterations,
    positionIterations: DEFAULT_SIM.positionIterations,
    settleTime: DEFAULT_SIM.settleTime,
    continuousPhysics: false,
    warmStarting: true,
    blockSolve: true,
    spawnLift: 0,
    maxJointSeparation: DEFAULT_SIM.maxJointSeparation,
  };
}

/** One concrete run of the integrity check. */
export interface SuiteRun {
  id: string;
  label: string;
  role: ConditionRole;
  detail: string;
  sim: SimConfig;
  unpowered: boolean;
  /** Counts towards the robustness verdict. */
  inVerdict: boolean;
}

/**
 * The integrity check for an organism scored under `scored` settings.
 *
 * Alternative settings are derived from a base: the scored settings themselves when they
 * are v0.2-style, or their v0.2 upgrade when the organism was scored with the v0.1 solver
 * (in which case the upgrade is itself the first and most telling comparison).
 */
export function buildSuite(scored: SimConfig): SuiteRun[] {
  const legacy = isLegacyNumerics(scored);
  const base = legacy ? upgradeNumerics(scored) : scored;
  const runs: SuiteRun[] = [{ id: 'nominal', label: 'As scored', role: 'nominal', detail: legacy ? 'The v0.1-style settings this organism was scored with.' : NOMINAL.detail, sim: scored, unpowered: false, inVerdict: false }];
  if (legacy) {
    runs.push({ id: 'upgrade', label: 'v0.2 numerics', role: 'upgrade', detail: 'Timestep 1/240 s, 64 velocity iterations, no time-of-impact sub-stepping, 4 s settling.', sim: base, unpowered: false, inVerdict: true });
  }
  for (const c of VALIDATION_CONDITIONS) runs.push({ id: c.id, label: c.label, role: c.role, detail: c.detail, sim: c.sim(base), unpowered: false, inVerdict: true });
  runs.push({ id: HELD_OUT.id, label: HELD_OUT.label, role: HELD_OUT.role, detail: HELD_OUT.detail, sim: HELD_OUT.sim(base), unpowered: false, inVerdict: true });
  runs.push({ id: 'double-timestep', label: 'Double timestep', role: 'convergence', detail: 'Coarser than scored; shown for the convergence curve only.', sim: { ...base, dt: base.dt * 2 }, unpowered: false, inVerdict: false });
  runs.push({ id: 'quarter-timestep', label: 'Quarter timestep', role: 'convergence', detail: 'Timestep quartered at the base iteration count; shown for the convergence curve.', sim: { ...base, dt: base.dt / 4 }, unpowered: false, inVerdict: false });
  runs.push({ id: UNPOWERED.id, label: UNPOWERED.label, role: UNPOWERED.role, detail: UNPOWERED.detail, sim: scored, unpowered: true, inVerdict: false });
  if (!legacy) runs.push({ id: LEGACY.id, label: LEGACY.label, role: LEGACY.role, detail: LEGACY.detail, sim: LEGACY.sim(base), unpowered: false, inVerdict: false });
  for (const c of [...NUMERICAL_PROBES, ...MECHANICAL_PROBES, ...MECHANICAL_HOLDOUTS]) {
    const physical = c.role === 'mechanical';
    // Mechanical comparisons use the same strict numerical reference.
    const reference = physical ? {...base, dt:base.dt/4, velocityIterations:base.velocityIterations*4} : base;
    runs.push({id:c.id,label:c.label,role:c.role,detail:c.detail,sim:c.sim(reference),unpowered:false,inVerdict:false});
  }
  return runs;
}

export function unpoweredTwin(g: Genome): Genome {
  const twin = cloneGenome(g);
  for (const limb of twin.limbs) for (const seg of limb.segments) {
    seg.amplitude = 0;
    seg.bias = 0;
  }
  return twin;
}

/**
 * Cost of one run in arbitrary units, from the measured model
 * time ≈ steps × (35 + velocity iterations) (scripts/measure-cost.ts).
 */
export function runCost(sim: SimConfig): number {
  const steps = Math.round(sim.settleTime / sim.dt) + Math.round(sim.evalTime / sim.dt);
  return steps * (35 + sim.velocityIterations);
}

/** Cost of running `sim` relative to one nominal evaluation. */
export function relativeCost(sim: SimConfig, nominal: SimConfig): number {
  return runCost(sim) / runCost(nominal);
}

export interface Validation {
  /** Evaluations under the validation conditions, by condition id. */
  runs: Record<string, Evaluation>;
  /** True once every validation condition has been run. */
  complete: boolean;
  /**
   * Robust score: the lowest fitness over the nominal run and all validation runs.
   * A disqualification under any condition disqualifies the organism.
   */
  robustFitness: number;
  worstCondition: string;
  meanFitness: number;
  /** Sample standard deviation of fitness over the nominal and validation runs. */
  sdFitness: number;
  worstDistance: number;
  /** worstDistance / nominal distance; null when the nominal distance is under 0.5 m. */
  retained: number | null;
}

export function summarizeValidation(nominal: Evaluation, runs: Record<string, Evaluation>): Validation {
  const complete = VALIDATION_CONDITIONS.every((c) => runs[c.id]);
  const all: [string, Evaluation][] = [['nominal', nominal], ...VALIDATION_CONDITIONS.filter((c) => runs[c.id]).map((c) => [c.id, runs[c.id]] as [string, Evaluation])];
  const anyDq = all.some(([, e]) => !e.metrics.valid);
  let worst = all[0];
  for (const entry of all) if (entry[1].fitness < worst[1].fitness) worst = entry;
  const fits = all.map(([, e]) => e.fitness);
  const mean = fits.reduce((s, v) => s + v, 0) / fits.length;
  const sd = fits.length > 1 ? Math.sqrt(fits.reduce((s, v) => s + (v - mean) ** 2, 0) / (fits.length - 1)) : 0;
  const distances = all.map(([, e]) => (e.metrics.valid ? e.metrics.distance : 0));
  const worstDistance = Math.min(...distances);
  const d0 = nominal.metrics.distance;
  return {
    runs,
    complete,
    robustFitness: anyDq ? DQ_FITNESS : worst[1].fitness,
    worstCondition: worst[0],
    meanFitness: mean,
    sdFitness: sd,
    worstDistance,
    retained: nominal.metrics.valid && d0 > 0.5 ? worstDistance / d0 : null,
  };
}

export type Verdict = 'consistent' | 'sensitive' | 'not-credible' | 'no-locomotion' | 'disqualified';

export interface VerdictInfo {
  verdict: Verdict;
  title: string;
  explanation: string;
  /** Lowest distance over the compared conditions divided by the nominal distance. */
  retained: number | null;
}

/**
 * Classify how well a nominal result holds up under other numerical settings.
 * `distances` are the displacements under the comparison conditions (null = disqualified).
 */
export function robustnessVerdict(nominal: Metrics, distances: (number | null)[]): VerdictInfo {
  if (!nominal.valid) {
    return { verdict: 'disqualified', title: 'Disqualified', explanation: `The scored run itself was rejected: ${nominal.dqReason ?? 'unknown reason'}.`, retained: null };
  }
  const d0 = nominal.distance;
  if (d0 <= 0.5) {
    return { verdict: 'no-locomotion', title: 'No forward locomotion', explanation: 'The scored run moved less than 0.5 m forward, so there is no result to check.', retained: null };
  }
  if (distances.some((d) => d === null)) {
    return { verdict: 'not-credible', title: 'Not credible', explanation: 'The organism was disqualified under at least one alternative setting.', retained: null };
  }
  const worst = Math.min(...(distances as number[]));
  const retained = worst / d0;
  const pct = `${Math.round(retained * 100)} %`;
  if (retained >= 0.8) {
    return { verdict: 'consistent', title: 'Consistent', explanation: `The weakest alternative setting still gives ${pct} of the scored distance. This finite set of checks does not establish convergence or distinguish numerical error from physical sensitivity.`, retained };
  }
  if (retained >= 0.5) {
    return { verdict: 'sensitive', title: 'Sensitive', explanation: `The weakest alternative setting gives ${pct} of the scored distance. Part of the score depends on numerical details or sensitivity to initial conditions.`, retained };
  }
  return {
    verdict: 'not-credible',
    title: 'Not credible',
    explanation: `The weakest alternative setting gives only ${pct} of the scored distance. The nominal performance is not robust across these checks; they alone do not establish the cause.`,
    retained,
  };
}

export interface IntegrityWarning {
  code: string;
  message: string;
}

/** Thresholds above which a run's integrity measurements are reported as warnings. */
export const WARNING_LIMITS = {
  /** [m] Joints are ideal pins; the panel benchmark stayed under 3.3 mm at v0.2 settings. */
  jointSeparation: 0.005,
  /** [rad] The solver itself tolerates 2° (0.035 rad) before correcting. */
  limitOvershoot: 0.06,
  /** [m] A single impact step can sink a fast limb; beyond this the contact is poorly resolved. */
  penetration: 0.03,
  /** Created energy above this fraction of motor work, plus 0.5 J, is flagged. */
  energyCreatedFraction: 0.02,
  /** [m/s] Centre-of-mass speed when scoring starts. */
  settleSpeed: 0.05,
  /** [m/s] Peak body speed. */
  peakSpeed: 15,
};

/** Human-readable numerical warnings for one run. Empty when nothing looks wrong. */
export function integrityWarnings(m: Metrics, sim: SimConfig): IntegrityWarning[] {
  const out: IntegrityWarning[] = [];
  if (isLegacyNumerics(sim)) {
    out.push({ code: 'legacy-numerics', message: 'Evaluated with v0.1-style solver settings (few velocity iterations or time-of-impact sub-stepping). Scores under these settings can be numerical artefacts.' });
  }
  if (!m.valid) out.push({ code: 'disqualified', message: `Disqualified: ${m.dqReason ?? 'unknown reason'}.` });
  const i = m.integrity;
  if (!i) {
    out.push({ code: 'no-integrity-data', message: 'This result was saved by v0.1, which did not record integrity measurements. Re-evaluate to obtain them.' });
    return out;
  }
  if (i.settleRmsSpeed === undefined) out.push({code:'older-integrity',message:'Saved diagnostics predate v0.3 whole-body settling checks. Re-evaluate for the additional measurements.'});
  const L = WARNING_LIMITS;
  if (i.maxJointSeparation > L.jointSeparation) out.push({ code: 'joint-separation', message: `A joint was pulled ${(i.maxJointSeparation * 1000).toFixed(1)} mm apart. Joints are meant to be rigid pins; the solver did not hold this one.` });
  if (i.maxLimitOvershoot > L.limitOvershoot) out.push({ code: 'limit-overshoot', message: `A joint went ${((i.maxLimitOvershoot * 180) / Math.PI).toFixed(1)}° past its travel limit.` });
  if (i.maxPenetration > L.penetration) out.push({ code: 'penetration', message: `A part sank ${(i.maxPenetration * 1000).toFixed(0)} mm into the ground during an impact.` });
  if (i.energyCreated > L.energyCreatedFraction * m.energy + 0.5) out.push({ code: 'energy-created', message: `The energy/work residual rose by ${i.energyCreated.toFixed(1)} J; this includes solver error and work-integration error.` });
  if (i.settleSpeed > L.settleSpeed) out.push({ code: 'not-settled', message: `The organism was still moving at ${i.settleSpeed.toFixed(2)} m/s when scoring began; some displacement may be a continuing fall.` });
  if ((i.settleRmsSpeed ?? 0) > L.settleSpeed) out.push({code:'body-not-settled',message:`Whole-body RMS speed was ${i.settleRmsSpeed!.toFixed(2)} m/s at scoring start; COM cancellation can hide limb motion.`});
  if (m.peakSpeed > L.peakSpeed) out.push({ code: 'peak-speed', message: `A body reached ${m.peakSpeed.toFixed(1)} m/s, which is fast for a machine of this size.` });
  return out;
}
