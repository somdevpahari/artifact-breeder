// The fixed design of the pilot. Every number here comes from docs/pilot/PROTOCOL.md.
import { Rng } from '../../src/core/rng';

export interface Setting {
  hz: number;
  iterations: number;
}

/** A tiny change to the start of a run. `friction` multiplies the default ground friction. */
export interface Change {
  lift: number; // [m]
  tilt: number; // [rad]
  friction: number; // [-]
}

export const CONTROL_HZ = 240;
export const COARSE: Setting = { hz: 240, iterations: 64 };
export const FINE: Setting = { hz: 1920, iterations: 512 };

/** Both verdicts. The first two are the main comparison. */
export const STEP_SETTINGS: Setting[] = [COARSE, FINE, { hz: 480, iterations: 128 }, { hz: 960, iterations: 256 }, { hz: 960, iterations: 64 }];
/** Verdict 1 uses all nine. */
export const FLAT_SETTINGS: Setting[] = [...STEP_SETTINGS, { hz: 480, iterations: 64 }, { hz: 1920, iterations: 64 }, { hz: 3840, iterations: 64 }, { hz: 960, iterations: 16 }];
export const MAIN_SETTINGS: Setting[] = [COARSE, FINE];

export const STEP_LENGTH = 0.4; // [m]
export const STEP_AHEAD = Array.from({ length: 8 }, (_, k) => 1 + 0.125 * k); // [m] from the machine's front
export const STEP_HEIGHTS = [0.02, 0.04, 0.06, 0.08, 0.1]; // [m]

export const FLAT_REPEATS = 10;
export const STEP_REPEATS = 4;
export const CLAIM_SHARE = 0.9;
export const SMALLEST_EFFECT = 0.05;
export const RESAMPLES = 10_000;
export const REPLAY_SHARE = 0.05;

const CHANGE_SEED = 20270111;
const REPLAY_SEED = 20270112;
export const RESAMPLE_SEED = 20270120;

const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export interface Plan {
  mode: 'pilot' | 'rehearsal';
  stage1: number[];
  stage2: number[];
  calibration: number[];
  /** Champions that also run the side check with changes ten times smaller. */
  smallChange: number[];
  flatSettings: Setting[];
  stepSettings: Setting[];
  flatRepeats: number;
  stepRepeats: number;
  stepAhead: number[];
  /** CPU limits [h]. */
  limits: { stage1: number; stage2: number };
}

export const PILOT: Plan = {
  mode: 'pilot',
  stage1: span(1001, 1040),
  stage2: span(1041, 1100),
  calibration: span(2001, 2010),
  smallChange: span(1001, 1010),
  flatSettings: FLAT_SETTINGS,
  stepSettings: STEP_SETTINGS,
  flatRepeats: FLAT_REPEATS,
  stepRepeats: STEP_REPEATS,
  stepAhead: STEP_AHEAD,
  limits: { stage1: 8, stage2: 7 },
};

/** A short trial of the whole program with other seeds. It never touches the pilot's seeds. */
export const REHEARSAL: Plan = {
  ...PILOT,
  mode: 'rehearsal',
  stage1: [9001, 9002],
  stage2: [9003],
  calibration: [9101],
  smallChange: [9001],
  flatSettings: MAIN_SETTINGS,
  stepSettings: MAIN_SETTINGS,
  flatRepeats: 2,
  stepRepeats: 2,
  stepAhead: [1, 1.875],
};

/** The ten changes, drawn once and reused for every champion and setting. */
export function changes(scale = 1): Change[] {
  const rng = new Rng(CHANGE_SEED);
  return Array.from({ length: FLAT_REPEATS }, () => ({
    lift: scale * rng.range(0, 0.001),
    tilt: scale * rng.range(-0.1, 0.1) * (Math.PI / 180),
    friction: 1 + scale * rng.range(-0.005, 0.005),
  }));
}

export interface Job {
  id: string;
  test: 'flat' | 'small' | 'step';
  seed: number;
  hz: number;
  iterations: number;
  repeat: number;
  /** Index into the step positions, for test === 'step'. */
  position: number | null;
}

export const settingName = (s: Setting) => `${s.hz}x${s.iterations}`;

/** Every scored run of a stage, in a fixed order. */
export function stageJobs(plan: Plan, stage: 1 | 2): Job[] {
  const seeds = stage === 1 ? plan.stage1 : plan.stage2;
  const jobs: Job[] = [];
  const add = (test: Job['test'], seed: number, s: Setting, repeat: number, position: number | null) =>
    jobs.push({ id: [test, seed, settingName(s), ...(position === null ? [] : [`p${position}`]), `r${repeat}`].join('-'), test, seed, ...s, repeat, position });
  for (const seed of seeds) {
    for (const s of stage === 1 ? plan.flatSettings : MAIN_SETTINGS) for (let r = 0; r < plan.flatRepeats; r++) add('flat', seed, s, r, null);
    for (const s of stage === 1 ? plan.stepSettings : MAIN_SETTINGS)
      for (let p = 0; p < plan.stepAhead.length; p++) for (let r = 0; r < plan.stepRepeats; r++) add('step', seed, s, r, p);
    if (stage === 1 && plan.smallChange.includes(seed)) for (const s of MAIN_SETTINGS) for (let r = 0; r < plan.flatRepeats; r++) add('small', seed, s, r, null);
  }
  return jobs;
}

/** The 5% of runs that are repeated, chosen before anything runs. */
export function replayIds(jobs: Job[], stage: 1 | 2): string[] {
  const rng = new Rng(REPLAY_SEED + stage);
  const pool = jobs.map((j) => j.id);
  const count = Math.max(1, Math.ceil(jobs.length * REPLAY_SHARE));
  for (let i = 0; i < count; i++) {
    const k = rng.int(i, pool.length - 1);
    [pool[i], pool[k]] = [pool[k], pool[i]];
  }
  return pool.slice(0, count);
}

/** The height whose pass rate is closest to one half; a tie goes to the lower height. */
export function chooseHeight(rates: { height: number; rate: number }[]): { height: number; rate: number; decides: boolean } {
  const sorted = [...rates].sort((a, b) => a.height - b.height);
  let best = sorted[0];
  for (const r of sorted) if (Math.abs(r.rate - 0.5) < Math.abs(best.rate - 0.5) - 1e-12) best = r;
  return { ...best, decides: best.rate >= 0.2 && best.rate <= 0.8 };
}
