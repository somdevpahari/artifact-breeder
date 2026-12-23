// The fixed design of Phase 2. Every number here comes from docs/phase2/PROTOCOL.md.
import { Rng } from '../../src/core/rng';
import { COARSE, FINE, STEP_AHEAD, settingName, type Change, type Job, type Setting } from '../pilot/design';

export const FINEST: Setting = { hz: 3840, iterations: 1024 };
/** Run by every machine. The first two are the main comparison. */
export const SETTINGS: Setting[] = [COARSE, FINE, { hz: 480, iterations: 128 }, { hz: 960, iterations: 256 }, { hz: 960, iterations: 64 }];
export const MAIN: Setting[] = [COARSE, FINE];

export const STEP_HEIGHTS = [0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2]; // [m]
export const CLAIM_SHARE = 0.9;
export const SMALLEST_EFFECT = 0.05;
export const RESAMPLES = 10_000;
export const REPLAY_SHARE = 0.05;
export const CPU_LIMIT = 50; // [h]
/** The rehearsal must predict no more than this share of the limit. */
export const SAFE_SHARE = 0.7;

const CHANGE_SEED = 20270201;
const REPLAY_SEED = 20270202;
export const RESAMPLE_SEED = 20270203;
const SECOND_SEED = 20270204;

const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export interface Plan {
  mode: 'study' | 'rehearsal';
  machines: number[];
  /** Machines that also run at the finest setting. */
  finest: number[];
  calibration: number[];
  settings: Setting[];
  flatRepeats: number;
  stepRepeats: number;
  stepAhead: number[];
  /** Runs repeated on a second computer. */
  second: number;
}

export const STUDY: Plan = {
  mode: 'study',
  machines: span(3001, 3200),
  finest: span(3001, 3040),
  calibration: span(4001, 4040),
  settings: SETTINGS,
  flatRepeats: 20,
  stepRepeats: 4,
  stepAhead: STEP_AHEAD,
  second: 100,
};

/** A short trial of the whole program with seeds that are not part of the study. */
export const REHEARSAL: Plan = {
  mode: 'rehearsal',
  machines: [9201, 9202],
  finest: [9201],
  calibration: [9301],
  settings: MAIN,
  flatRepeats: 2,
  stepRepeats: 2,
  stepAhead: [1, 1.875],
  second: 3,
};

/** The twenty changes, drawn once and reused for every machine and setting. */
export function changes(): Change[] {
  const rng = new Rng(CHANGE_SEED);
  return Array.from({ length: STUDY.flatRepeats }, () => ({
    lift: rng.range(0, 0.001),
    tilt: rng.range(-0.1, 0.1) * (Math.PI / 180),
    friction: 1 + rng.range(-0.005, 0.005),
  }));
}

/** Every scored run, in a fixed order. */
export function studyJobs(plan: Plan): Job[] {
  const jobs: Job[] = [];
  const add = (test: 'flat' | 'step', seed: number, s: Setting, repeat: number, position: number | null) =>
    jobs.push({ id: [test, seed, settingName(s), ...(position === null ? [] : [`p${position}`]), `r${repeat}`].join('-'), test, seed, ...s, repeat, position });
  for (const seed of plan.machines)
    for (const s of plan.finest.includes(seed) ? [...plan.settings, FINEST] : plan.settings) {
      for (let r = 0; r < plan.flatRepeats; r++) add('flat', seed, s, r, null);
      for (let p = 0; p < plan.stepAhead.length; p++) for (let r = 0; r < plan.stepRepeats; r++) add('step', seed, s, r, p);
    }
  return jobs;
}

/** Draws `count` different runs, the same ones every time. */
function draw(jobs: Job[], count: number, seed: number): string[] {
  const rng = new Rng(seed);
  const pool = jobs.map((j) => j.id);
  for (let i = 0; i < count; i++) {
    const k = rng.int(i, pool.length - 1);
    [pool[i], pool[k]] = [pool[k], pool[i]];
  }
  return pool.slice(0, count);
}

/** The 5% of runs that are repeated on the same computer. */
export const replayIds = (jobs: Job[]) => draw(jobs, Math.max(1, Math.ceil(jobs.length * REPLAY_SHARE)), REPLAY_SEED);
/** The runs that are repeated on a second computer. */
export const secondIds = (jobs: Job[], plan: Plan) => draw(jobs, plan.second, SECOND_SEED);
