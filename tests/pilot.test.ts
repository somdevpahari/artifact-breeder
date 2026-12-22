// Tests for the pilot in scripts/pilot. None of them uses a seed that belongs to the pilot.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyse, contrast, exactInterval, excess, gate, interval, report, type Row } from '../scripts/pilot/analyse';
import { COARSE, FINE, FLAT_SETTINGS, PILOT, REHEARSAL, STEP_AHEAD, STEP_SETTINGS, changes, chooseHeight, replayIds, settingName, stageJobs } from '../scripts/pilot/design';
import { estimateHours, finishStage, pickWorkers, readRows, runStage, specFor } from '../scripts/pilot/run';
import { addStep, checkChampion, hasCrossed, holdController, rearmost, runApp, runWorld, simConfig } from '../scripts/pilot/simulate';
import { DEFAULT_WEIGHTS, evaluateGenome } from '../src/core/fitness';
import { randomGenome } from '../src/core/genome';
import { DEFAULT_SIM, Simulation } from '../src/core/physics';
import { Rng } from '../src/core/rng';

const machine = (seed: number) => randomGenome(new Rng(seed));

describe('pilot design', () => {
  it('has the approved seeds, settings and run counts', () => {
    expect([PILOT.stage1.length, PILOT.stage1[0], PILOT.stage1[39]]).toEqual([40, 1001, 1040]);
    expect([PILOT.stage2.length, PILOT.stage2[0], PILOT.stage2[59]]).toEqual([60, 1041, 1100]);
    expect([PILOT.calibration.length, PILOT.calibration[0], PILOT.calibration[9]]).toEqual([10, 2001, 2010]);
    expect(FLAT_SETTINGS.map(settingName).sort()).toEqual(['1920x512', '1920x64', '240x64', '3840x64', '480x128', '480x64', '960x16', '960x256', '960x64']);
    expect(STEP_SETTINGS.map(settingName).sort()).toEqual(['1920x512', '240x64', '480x128', '960x256', '960x64']);
    expect(STEP_AHEAD).toEqual([1, 1.125, 1.25, 1.375, 1.5, 1.625, 1.75, 1.875]);
    for (const [stage, count] of [[1, 40 * 9 * 10 + 40 * 5 * 32 + 10 * 2 * 10], [2, 60 * 2 * 10 + 60 * 2 * 32]] as const) {
      const jobs = stageJobs(PILOT, stage);
      expect(jobs.length).toBe(count);
      expect(new Set(jobs.map((j) => j.id)).size).toBe(count);
    }
  });

  it('keeps the rehearsal away from every pilot seed', () => {
    const pilot = new Set([...PILOT.stage1, ...PILOT.stage2, ...PILOT.calibration]);
    for (const seed of [...REHEARSAL.stage1, ...REHEARSAL.stage2, ...REHEARSAL.calibration]) expect(pilot.has(seed)).toBe(false);
  });

  it('draws the same ten changes every time, inside the approved limits', () => {
    const list = changes();
    expect(list).toEqual(changes());
    expect(list.length).toBe(10);
    for (const c of list) {
      expect(c.lift).toBeGreaterThanOrEqual(0);
      expect(c.lift).toBeLessThanOrEqual(0.001);
      expect(Math.abs(c.tilt)).toBeLessThanOrEqual((0.1 * Math.PI) / 180);
      expect(Math.abs(c.friction - 1)).toBeLessThanOrEqual(0.005);
    }
    changes(0.1).forEach((c, i) => {
      expect(c.lift).toBeCloseTo(list[i].lift / 10, 12);
      expect(c.tilt).toBeCloseTo(list[i].tilt / 10, 12);
      expect(c.friction - 1).toBeCloseTo((list[i].friction - 1) / 10, 12);
    });
  });

  it('chooses 5% of runs to repeat, without duplicates and always the same ones', () => {
    const jobs = stageJobs(PILOT, 1);
    const ids = replayIds(jobs, 1);
    expect(ids.length).toBe(510);
    expect(new Set(ids).size).toBe(510);
    expect(replayIds(jobs, 1)).toEqual(ids);
    const known = new Set(jobs.map((j) => j.id));
    expect(ids.every((id) => known.has(id))).toBe(true);
  });

  it('chooses the height closest to half, takes the lower one on a tie, and knows when none is usable', () => {
    const rates = (r: number[]) => r.map((rate, i) => ({ height: (i + 1) / 50, rate }));
    expect(chooseHeight(rates([0.9, 0.7, 0.45, 0.1, 0]))).toEqual({ height: 0.06, rate: 0.45, decides: true });
    expect(chooseHeight(rates([0.6, 0.4, 0.3, 0, 0])).height).toBe(0.02);
    expect(chooseHeight(rates([1, 0.95, 0.9, 0.85, 0.81])).decides).toBe(false);
    expect(chooseHeight(rates([0.19, 0.1, 0, 0, 0])).decides).toBe(false);
    expect(chooseHeight(rates([0.8, 0, 0, 0, 0])).decides).toBe(true);
  });

  it('gives each run the changes and the step position that its name says', () => {
    const champion = { seed: 9001, genome: machine(5), claim: 1, fitness: 1, evaluations: 184 };
    const jobs = stageJobs({ ...PILOT, stage1: [9001], smallChange: [9001] }, 1);
    const find = (id: string) => specFor(jobs.find((j) => j.id === id)!, PILOT, champion, 0.06);
    expect(find('flat-9001-1920x512-r7')).toMatchObject({ hz: 1920, iterations: 512, change: changes()[7], step: null });
    expect(find('small-9001-240x64-r3').change).toEqual(changes(0.1)[3]);
    expect(find('step-9001-960x256-p5-r2')).toMatchObject({ change: changes()[2], step: { height: 0.06, ahead: 1.625 } });
  });

  it('estimates more time for a slower computer', () => {
    expect(estimateHours(PILOT, 1, 0.44e-6)).toBeGreaterThan(4);
    expect(estimateHours(PILOT, 1, 0.44e-6)).toBeLessThan(7);
    expect(estimateHours(PILOT, 1, 0.88e-6)).toBeCloseTo(2 * estimateHours(PILOT, 1, 0.44e-6), 9);
  });
});

describe('pilot speed', () => {
  // Seconds per unit at which stage 1 needs the given CPU hours.
  const at = (hours: number) => hours / estimateHours(PILOT, 1, 1);
  const pick = async (most: number, hours: Record<number, number>) => {
    const tried: number[] = [];
    const best = await pickWorkers(most, async (n) => {
      tried.push(n);
      return at(hours[n]);
    });
    return { tried, workers: best.workers, hours: best.stage1Hours };
  };

  it('halves the workers until both stages are clearly under their limits', async () => {
    expect(await pick(31, { 31: 10.8, 15: 7.5, 7: 5 })).toEqual({ tried: [31, 15, 7], workers: 7, hours: expect.closeTo(5, 9) });
    expect((await pick(31, { 31: 5 })).tried).toEqual([31]);
  });

  it('counts the extension too, which has the lower limit', async () => {
    // 5.5 CPU hours for stage 1 is under 70% of 8, but the extension then needs over 70% of 7.
    expect(estimateHours(PILOT, 2, at(5.5))).toBeGreaterThan(0.7 * PILOT.limits.stage2);
    expect((await pick(2, { 2: 5.5, 1: 5 })).tried).toEqual([2, 1]);
  });

  it('settles for the cheapest number when none is clearly under', async () => {
    expect(await pick(4, { 4: 9, 2: 7.4, 1: 7.6 })).toMatchObject({ tried: [4, 2, 1], workers: 2 });
  });
});

describe('pilot runs', () => {
  it('reproduces the app exactly at the default setting', () => {
    for (const seed of [11, 12, 13]) {
      const genome = machine(seed);
      const claim = evaluateGenome(genome, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics.distance;
      expect(checkChampion({ seed, genome, claim, fitness: 0, evaluations: 0 })).toEqual([]);
      expect(runWorld({ genome, hz: 240, iterations: 64, change: null, step: null }).motion).toBe(runApp(genome).motion);
    }
  });

  it('reports a champion whose claim does not reproduce', () => {
    expect(checkChampion({ seed: 11, genome: machine(11), claim: 1e6, fitness: 0, evaluations: 0 })).toEqual(['the claimed distance does not reproduce']);
  });

  it('changes only the settings and the start', () => {
    const change = changes()[0];
    const cfg = simConfig({ hz: 960, iterations: 256, change });
    expect(cfg).toEqual({ ...DEFAULT_SIM, dt: 1 / 960, velocityIterations: 256, spawnLift: change.lift, spawnAngle: change.tilt, groundFriction: DEFAULT_SIM.groundFriction * change.friction });
    expect(simConfig({ hz: 240, iterations: 64, change: null })).toEqual(DEFAULT_SIM);
  });

  it('updates the controller 240 times a second at any physics rate', () => {
    const sim = new Simulation(machine(12), { ...DEFAULT_SIM, dt: 1 / 1920 });
    holdController(sim, 1920);
    for (let i = 0; i < 1920 * 4; i++) sim.step(); // the settling phase
    const changedAt = new Set<number>();
    const seen = new Set<number>();
    for (let i = 0; i < 480; i++) {
      const before = sim.joints[0].joint.getMotorSpeed();
      const at = sim.steps;
      sim.step();
      if (sim.joints[0].joint.getMotorSpeed() !== before) changedAt.add(at % 8);
      seen.add(at % 8);
    }
    expect(seen.size).toBe(8);
    expect([...changedAt]).toEqual([0]);
    expect(() => holdController(sim, 1000)).toThrow(/multiple/);
  });

  it('puts the step where the protocol says and only counts a full crossing', () => {
    const sim = new Simulation(machine(13));
    const farSide = addStep(sim, { height: 0.06, ahead: 1.25 });
    expect(farSide).toBeCloseTo(sim.plan.bounds.maxX + 1.25 + 0.4, 12);
    expect(rearmost(sim)).toBeCloseTo(sim.plan.bounds.minX, 9);
    const run = runWorld({ genome: machine(13), hz: 240, iterations: 64, change: null, step: { height: 0.06, ahead: 1.25 } });
    expect(run.crossed).toBe(run.valid && run.rear > run.farSide!);
  });

  it('never counts a disqualified run as a crossing', () => {
    expect(hasCrossed(true, 2.01, 2)).toBe(true);
    expect(hasCrossed(false, 2.01, 2)).toBe(false);
    expect(hasCrossed(true, 2, 2)).toBe(false);
  });
});

describe('pilot analysis', () => {
  const passes = (n: number, k: number) => Array.from({ length: n }, (_, i) => i < k);

  it('equals flips between settings minus flips within, over pairs of different repeats', () => {
    const rng = new Rng(3);
    for (let t = 0; t < 200; t++) {
      const n = rng.int(2, 10);
      const x = Array.from({ length: n }, () => rng.bool(0.6));
      const y = Array.from({ length: n }, () => rng.bool(0.4));
      let between = 0;
      let within = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) {
        between += Number(x[i] !== y[j]);
        within += (Number(x[i] !== x[j]) + Number(y[i] !== y[j])) / 2;
      }
      expect(excess(x, y)).toBeCloseTo((between - within) / (n * (n - 1)), 12);
    }
  });

  it('is unbiased: averaged over every possible outcome it gives (p - q) squared', () => {
    const [p, q, n] = [0.8, 0.3, 4];
    let expected = 0;
    for (let a = 0; a < 2 ** n; a++) for (let b = 0; b < 2 ** n; b++) {
      const x = Array.from({ length: n }, (_, i) => !!(a & (1 << i)));
      const y = Array.from({ length: n }, (_, i) => !!(b & (1 << i)));
      const chance = x.reduce((c, v) => c * (v ? p : 1 - p), 1) * y.reduce((c, v) => c * (v ? q : 1 - q), 1);
      expected += chance * excess(x, y);
    }
    expect(expected).toBeCloseTo((p - q) ** 2, 12);
  });

  it('is zero without change, one for a complete change, and refuses single runs', () => {
    expect(excess(passes(10, 10), passes(10, 10))).toBe(0);
    expect(excess(passes(10, 10), passes(10, 0))).toBe(1);
    expect(excess(passes(10, 0), passes(10, 10))).toBe(1);
    expect(() => excess([true], [false])).toThrow();
  });

  it('gives known exact intervals', () => {
    expect(exactInterval(0, 40)[0]).toBe(0);
    expect(exactInterval(0, 40)[1]).toBeCloseTo(1 - 0.025 ** (1 / 40), 6);
    expect(exactInterval(5, 5)).toEqual([expect.closeTo(0.025 ** (1 / 5), 6), 1]);
    // Reference values from scipy.stats.beta.
    expect(exactInterval(3, 40)[0]).toBeCloseTo(0.0157422, 6);
    expect(exactInterval(3, 40)[1]).toBeCloseTo(0.2038647, 6);
  });

  it('resamples whole champions, repeatably', () => {
    const e = [...Array(36).fill(0), 1, 1, 1, 1];
    const [low, high] = interval(e);
    expect(interval(e)).toEqual([low, high]);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(0.1);
    expect(high).toBeGreaterThan(0.15);
    expect(interval(Array(40).fill(0))).toEqual([0, 0]);
    // With 8 of 40 at one, the resampled count follows a binomial(40, 0.2), whose 2.5% and 97.5% points are 3 and 13.
    expect(interval([...Array(32).fill(0), ...Array(8).fill(1)])).toEqual([3 / 40, 13 / 40]);
  });

  it('applies the gate as written', () => {
    expect(gate([[0.01, 0.06]], 1)).toBe('go');
    expect(gate([[0, 0.2]], 1)).toBe('extend');
    expect(gate([[0.01, 0.049]], 1)).toBe('extend');
    expect(gate([[0.01, 0.049]], 2)).toBe('stop');
    expect(gate([[-0.01, 0.02], [0.02, 0.05]], 2)).toBe('go');
    expect(gate([], 1)).toBe('extend');
  });

  /** Made-up rows: every champion claims 10 m; `flips` of them lose half at every setting but the coarsest. */
  function made(flips: number, stepFlips = 0, broken: string[] = []): { rows: Row[]; claims: Map<number, number> } {
    const jobs = stageJobs(PILOT, 1);
    const rows = jobs.map((j) => {
      if (broken.includes(j.id)) return { ...j, crashed: true as const, error: 'made up' };
      const i = j.seed - 1001;
      const coarse = settingName(j) === settingName(COARSE);
      return { ...j, valid: true, dqReason: null, distance: i < flips && !coarse ? 5 : 10, rear: 3, farSide: 2, crossed: i >= 40 - stepFlips ? !coarse : true, maxJointSeparation: 0, energyCreated: 0, steps: 1, motion: '' };
    });
    return { rows, claims: new Map(PILOT.stage1.map((s) => [s, 10])) };
  }
  const run = (d: ReturnType<typeof made>, decides = true) =>
    analyse({ stage: 1, seeds: PILOT.stage1, ...d, height: { height: 0.06, rate: 0.5, decides }, flatSettings: FLAT_SETTINGS, stepSettings: STEP_SETTINGS, ladderSeeds: PILOT.stage1, smallSeeds: PILOT.smallChange });

  it('finds an effect that was put in, and none that was not', () => {
    const none = run(made(0));
    expect([none.decision, none.claim!.excess, none.step!.excess]).toEqual(['extend', 0, 0]);
    const some = run(made(8));
    expect(some.decision).toBe('go');
    expect(some.claim!.excess).toBeCloseTo(8 / 40, 12);
    expect([some.claim!.passFirst, some.claim!.passSecond, some.claim!.flipping]).toEqual([1, 0.8, 8]);
    expect(some.claim!.exact).toBeNull();
    expect(some.metres!.mean).toBeCloseTo(-1, 12);
    expect(some.claimLadder.find((l) => l.setting === '960x64')!.result!.excess).toBe(0);
    expect(some.claimLadder.find((l) => l.setting === '240x64')!.result!.excess).toBeCloseTo(0.2, 12);
    expect(report(some)).toContain('**Gate: go.**');
  });

  it('adds the exact interval when three or fewer champions flip', () => {
    const few = run(made(2));
    expect(few.claim!.flipping).toBe(2);
    expect(few.claim!.exact).toEqual(exactInterval(2, 40));
    expect(report(few)).toContain('too narrow');
  });

  it('ignores the step verdict in the gate when no height was usable', () => {
    expect(run(made(0, 10)).decision).toBe('go');
    expect(run(made(0, 10), false).decision).toBe('extend');
  });

  it('leaves a champion out of a comparison after a repeated crash, and names it', () => {
    const d = run(made(0, 0, ['flat-1005-1920x512-r3']));
    expect(d.claim!.left_out).toEqual([1005]);
    expect(d.claim!.champions.length).toBe(39);
    expect(d.step!.left_out).toEqual([]);
    expect(d.crashed).toEqual(['flat-1005-1920x512-r3']);
    expect(report(d)).toContain('1005');
  });

  it('counts a disqualified run as a fail even if it went far', () => {
    const { rows, claims } = made(0);
    for (const r of rows) if (!r.crashed && r.seed === 1001 && settingName(r) === settingName(FINE)) r.valid = false;
    const c = contrast(rows, 'flat', COARSE, FINE, PILOT.stage1, (r, seed) => r.valid && r.distance >= 0.9 * claims.get(seed)!)!;
    expect(c.perChampion[0]).toBe(1);
    const whole = run({ rows, claims });
    expect(whole.claim!.perChampion.slice(0, 2)).toEqual([1, 0]);
    expect(whole.step!.perChampion.slice(0, 2)).toEqual([1, 0]);
    expect(whole.disqualified).toBe(10 + 32 + 10); // flat, step and small-change runs at the finest setting
  });
});

describe('pilot files', () => {
  const made: string[] = [];
  const folder = () => {
    made.push(fs.mkdtempSync(path.join(os.tmpdir(), 'pilot-test-')));
    return made.at(-1)!;
  };
  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true });
  });

  /** Writes a complete stage as the runner would. `lost` champions fall to half their claim at the finest setting. */
  function writeStage(dir: string, stage: 1 | 2, lost: number[]): void {
    const seeds = stage === 1 ? PILOT.stage1 : PILOT.stage2;
    const jobs = stageJobs(PILOT, stage);
    const row = (id: string, seed: number, fine: boolean) => ({ id, cpuMs: 1, valid: true, dqReason: null, distance: fine && lost.includes(seed) ? 5 : 10, rear: 3, farSide: 2, crossed: true, maxJointSeparation: 0, energyCreated: 0, steps: 1, motion: '' });
    const rows = jobs.map((j) => row(j.id, j.seed, settingName(j) === settingName(FINE)));
    const again = replayIds(jobs, stage).map((id) => ({ ...rows.find((r) => r.id === id)!, id: `${id}~again` }));
    const lines = (list: object[]) => list.map((r) => `${JSON.stringify(r)}\n`).join('');
    fs.writeFileSync(path.join(dir, `stage${stage}.jsonl`), lines([...rows, ...again]));
    fs.appendFileSync(path.join(dir, 'champions.jsonl'), lines(seeds.map((seed) => ({ id: `champion-${seed}`, seed, claim: 10 }))));
    fs.writeFileSync(path.join(dir, 'step-height.json'), JSON.stringify({ chosen: { height: 0.06, rate: 0.5, decides: true } }));
  }
  const result = (dir: string, stage: 1 | 2) => JSON.parse(fs.readFileSync(path.join(dir, `stage${stage}-result.json`), 'utf8'));

  it('turns the saved files of stage 1 into a result, a report and checksums', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const dir = folder();
    writeStage(dir, 1, [1001, 1007, 1013, 1020, 1033, 1040]);
    finishStage(dir, PILOT, 1);
    expect(result(dir, 1).decision).toBe('go');
    expect(result(dir, 1).claim.excess).toBeCloseTo(6 / 40, 12);
    expect(fs.readFileSync(path.join(dir, 'stage1-report.md'), 'utf8')).toContain('**Gate: go.**');
    const sums = fs.readFileSync(path.join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => l.split('  '));
    expect(sums.map(([, f]) => f)).toEqual(['champions.jsonl', 'stage1-report.md', 'stage1-result.json', 'stage1.jsonl', 'step-height.json']);
    for (const [hash, f] of sums) expect(createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex')).toBe(hash);
  });

  it('uses all 100 champions in stage 2 and can stop', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const dir = folder();
    writeStage(dir, 1, []);
    finishStage(dir, PILOT, 1);
    expect(result(dir, 1).decision).toBe('extend');
    writeStage(dir, 2, [1050]);
    finishStage(dir, PILOT, 2);
    expect(result(dir, 2).claim.champions.length).toBe(100);
    expect(result(dir, 2).claim.excess).toBeCloseTo(1 / 100, 12);
    expect(result(dir, 2).decision).toBe('stop');
  });

  it('refuses to analyse an incomplete stage', () => {
    const dir = folder();
    writeStage(dir, 1, []);
    const file = path.join(dir, 'stage1.jsonl');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split('\n').slice(1).join('\n'));
    expect(() => finishStage(dir, PILOT, 1)).toThrow('10199 results instead of 10200');
    expect(fs.existsSync(path.join(dir, 'stage1-result.json'))).toBe(false);
  });

  it('starts stage 2 only after an undecided stage 1, in the same folder and version', async () => {
    const dir = path.join(folder(), 'run');
    await expect(runStage(dir, REHEARSAL, 2, 1, 'version A')).rejects.toThrow('Stage 1 is not complete');
    fs.writeFileSync(path.join(dir, 'stage1-result.json'), '{"decision":"go"}');
    await expect(runStage(dir, REHEARSAL, 2, 1, 'version A')).rejects.toThrow('already decided');
    await expect(runStage(dir, REHEARSAL, 2, 1, 'version B')).rejects.toThrow('started with freeze version A');
  });

  it('drops a last line that was cut off and keeps the rest', () => {
    const file = path.join(folder(), 'x.jsonl');
    expect(readRows(file)).toEqual([]);
    fs.writeFileSync(file, '{"id":"a"}\n{"id":"b"}\n{"id":"c');
    expect(readRows(file)).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"id":"a"}\n{"id":"b"}\n');
  });
});
