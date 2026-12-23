// Tests for Phase 2 in scripts/phase2. None of them uses a seed that belongs to the study.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyse, compare, indexRows, label, report, resample, type Row } from '../scripts/phase2/analyse';
import { CPU_LIMIT, FINEST, REHEARSAL, SETTINGS, STEP_HEIGHTS, STUDY, changes, replayIds, secondIds, studyJobs, type Plan } from '../scripts/phase2/design';
import { estimateHours, finish, machinePrint, pickWorkers, readRows, repeatElsewhere, runPrint, specFor, type Speed } from '../scripts/phase2/run';
import { contrast, interval } from '../scripts/pilot/analyse';
import { COARSE, FINE, PILOT, changes as pilotChanges, settingName } from '../scripts/pilot/design';
import { randomGenome } from '../src/core/genome';
import { Rng } from '../src/core/rng';

const jobs = studyJobs(STUDY);

describe('phase 2 design', () => {
  it('has the approved machines, settings and run counts', () => {
    expect([STUDY.machines.length, STUDY.machines[0], STUDY.machines[199]]).toEqual([200, 3001, 3200]);
    expect([STUDY.finest.length, STUDY.finest[0], STUDY.finest[39]]).toEqual([40, 3001, 3040]);
    expect([STUDY.calibration.length, STUDY.calibration[0], STUDY.calibration[39]]).toEqual([40, 4001, 4040]);
    expect(SETTINGS.map(settingName)).toEqual(['240x64', '1920x512', '480x128', '960x256', '960x64']);
    expect(settingName(FINEST)).toBe('3840x1024');
    expect(STEP_HEIGHTS).toEqual([0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2]);
    expect([STUDY.flatRepeats, STUDY.stepRepeats, STUDY.stepAhead.length, CPU_LIMIT]).toEqual([20, 4, 8, 50]);
    expect(jobs.length).toBe(200 * 5 * (20 + 32) + 40 * (20 + 32));
    expect(new Set(jobs.map((j) => j.id)).size).toBe(jobs.length);
    expect(new Set(jobs.filter((j) => settingName(j) === '3840x1024').map((j) => j.seed))).toEqual(new Set(STUDY.finest));
  });

  it('shares no machine with the pilot or the rehearsal', () => {
    const study = new Set([...STUDY.machines, ...STUDY.calibration]);
    expect(study.size).toBe(240);
    for (const seed of [...PILOT.stage1, ...PILOT.stage2, ...PILOT.calibration, ...REHEARSAL.machines, ...REHEARSAL.calibration]) expect(study.has(seed)).toBe(false);
  });

  it('draws twenty new changes, inside the approved limits', () => {
    const list = changes();
    expect(list).toEqual(changes());
    expect(list.length).toBe(20);
    expect(list.slice(0, 10)).not.toEqual(pilotChanges());
    for (const c of list) {
      expect(c.lift).toBeGreaterThanOrEqual(0);
      expect(c.lift).toBeLessThanOrEqual(0.001);
      expect(Math.abs(c.tilt)).toBeLessThanOrEqual((0.1 * Math.PI) / 180);
      expect(Math.abs(c.friction - 1)).toBeLessThanOrEqual(0.005);
    }
    expect(Math.max(...list.map((c) => c.lift))).toBeGreaterThan(0.0008);
    expect(Math.max(...list.map((c) => Math.abs(c.friction - 1)))).toBeGreaterThan(0.004);
  });

  it('draws the runs to repeat in advance: 5% here and 100 on a second computer', () => {
    const known = new Set(jobs.map((j) => j.id));
    for (const [ids, count] of [[replayIds(jobs), 2704], [secondIds(jobs, STUDY), 100]] as const) {
      expect(ids.length).toBe(count);
      expect(new Set(ids).size).toBe(count);
      expect(ids.every((id) => known.has(id))).toBe(true);
    }
    expect(replayIds(jobs)).toEqual(replayIds(jobs));
    expect(replayIds(jobs).slice(0, 100)).not.toEqual(secondIds(jobs, STUDY));
  });

  it('gives each run the change and the step position that its name says', () => {
    const machine = { seed: 3007, genome: randomGenome(new Rng(5)), claim: 1, fitness: 1, evaluations: 184 };
    const find = (id: string) => specFor(jobs.find((j) => j.id === id)!, STUDY, machine, 0.14);
    expect(find('flat-3007-3840x1024-r19')).toMatchObject({ hz: 3840, iterations: 1024, change: changes()[19], step: null });
    expect(find('step-3007-960x64-p5-r2')).toMatchObject({ hz: 960, iterations: 64, change: changes()[2], step: { height: 0.14, ahead: 1.625 } });
  });
});

describe('phase 2 speed', () => {
  const at = (hours: number): Speed => ({ secondsPerUnit: hours / estimateHours(STUDY, { secondsPerUnit: 1, finestFactor: 1 }), finestFactor: 1 });
  const pick = async (most: number, hours: Record<number, number>) => {
    const tried: number[] = [];
    const best = await pickWorkers(most, async (n) => {
      tried.push(n);
      return at(hours[n]);
    });
    return { tried, workers: best.workers };
  };

  it('halves the workers until the estimate is at most 70% of the limit', async () => {
    expect(await pick(31, { 31: 87, 15: 51, 7: 29 })).toEqual({ tried: [31, 15, 7], workers: 7 });
    expect(await pick(8, { 8: 34.9 })).toEqual({ tried: [8], workers: 8 });
    expect(await pick(2, { 2: 35.1, 1: 30 })).toEqual({ tried: [2, 1], workers: 1 });
  });

  it('settles for the cheapest number when none is low enough', async () => {
    expect(await pick(4, { 4: 60, 2: 40, 1: 41 })).toEqual({ tried: [4, 2, 1], workers: 2 });
  });

  it('counts the finest setting at its own speed', () => {
    const one = estimateHours(STUDY, { secondsPerUnit: 1e-6, finestFactor: 1 });
    const two = estimateHours(STUDY, { secondsPerUnit: 1e-6, finestFactor: 2 });
    const finest = (40 * 52 * 3840 * 14 * (35 + 1024) * 1e-6) / 3600;
    expect(two - one).toBeGreaterThan(finest);
    expect(two - one).toBeLessThan(1.1 * finest);
  });
});

/** A small plan with invented machine numbers, for tests that need complete data quickly. */
const MINI: Plan = { ...STUDY, machines: Array.from({ length: 30 }, (_, i) => i + 1), finest: [1, 2, 3, 4, 5, 6], calibration: [90], second: 10 };

/** Made-up rows. `pass` says whether a run passes; everyone claims 10 m. */
function rowsOf(plan: Plan, pass: (r: { test: string; seed: number; setting: string; repeat: number; position: number | null }) => boolean): Row[] {
  return studyJobs(plan).map((j) => {
    const ok = pass({ ...j, setting: settingName(j) });
    return { ...j, valid: true, dqReason: null, distance: ok ? 10 : 7, rear: 3, farSide: 2, crossed: ok, maxJointSeparation: 0, energyCreated: 0, steps: 1, motion: j.id } as Row;
  });
}
const claimsOf = (plan: Plan) => new Map(plan.machines.map((s) => [s, 10]));
const HEIGHT = { height: 0.14, rate: 0.5, decides: true };
const run = (rows: Row[], plan = MINI, height = HEIGHT) => analyse({ plan, rows, height, claims: claimsOf(plan) });

describe('phase 2 analysis', () => {
  it('labels an interval as the protocol says', () => {
    expect(label([0.004, 0.0499])).toBe('small');
    expect(label([-0.01, 0.01])).toBe('small');
    expect(label([0.051, 0.3])).toBe('large');
    expect(label([0.004, 0.052])).toBe('undecided');
    expect(label([0.004, 0.05])).toBe('undecided');
    expect(label([0.05, 0.3])).toBe('undecided');
  });

  it('agrees with the frozen pilot analysis on random data', () => {
    const rng = new Rng(8);
    const chance = new Map<string, number>();
    const rows = rowsOf(MINI, (r) => {
      const k = `${r.test}${r.seed}${r.setting}${r.position}`;
      if (!chance.has(k)) chance.set(k, rng.next());
      return rng.bool(chance.get(k)!);
    });
    for (const test of ['flat', 'step'] as const) {
      const passes = (r: { crossed: boolean | null }) => r.crossed === true;
      const a = compare(indexRows(rows), MINI, test, COARSE, FINE, MINI.machines, passes)!;
      const b = contrast(rows, test, COARSE, FINE, MINI.machines, passes)!;
      a.perMachine.forEach((p, i) => expect(p.excess).toBeCloseTo(b.perChampion[i], 12));
      expect(a.excess).toBeCloseTo(b.excess, 12);
      expect(a.between).toBeCloseTo(b.between, 12);
      expect(a.within).toBeCloseTo((b.withinFirst + b.withinSecond) / 2, 12);
      expect([a.passFirst, a.passSecond]).toEqual([expect.closeTo(b.passFirst, 12), expect.closeTo(b.passSecond, 12)]);
      expect(a.excess).toBeCloseTo(a.between - a.within, 12);
      expect(a.affected).toBe(b.flipping);
    }
  });

  it('resamples whole machines as the pilot did, with the same draws for every statistic', () => {
    const e = Array.from({ length: 40 }, (_, i) => (i < 8 ? 1 : 0));
    const avg = (v: number[]) => (pick: Int32Array) => pick.reduce((s, i) => s + v[i], 0) / pick.length;
    const [a, b] = resample(40, [avg(e), avg(e.map((v) => 2 * v))], 10_000, 77);
    const pilot = interval(e, 10_000, 77);
    expect(a[0]).toBeCloseTo(pilot[0], 12);
    expect(a[1]).toBeCloseTo(pilot[1], 12);
    expect(b).toEqual([expect.closeTo(2 * a[0], 12), expect.closeTo(2 * a[1], 12)]);
    // The resampled count follows a binomial(40, 0.2), whose 2.5% and 97.5% points are 3 and 13.
    expect(a).toEqual([expect.closeTo(3 / 40, 12), expect.closeTo(13 / 40, 12)]);
  });

  it('calls no effect small, and a large effect large', () => {
    const none = run(rowsOf(MINI, () => true));
    expect(none.labels).toEqual({ claim: 'small', step: 'small' });
    expect([none.claim!.excess, none.claim!.repeatShare, none.claim!.topTenShare]).toEqual([0, null, null]);
    const all = run(rowsOf(MINI, (r) => r.setting !== '1920x512' || r.seed > 20));
    expect(all.labels).toEqual({ claim: 'large', step: 'large' });
    expect(all.claim!.excess).toBeCloseTo(20 / 30, 12);
    expect(all.claim!.passChange).toBeCloseTo(-20 / 30, 12);
    expect(all.claim!.passChangeInterval[1]).toBeLessThan(0);
    expect([all.claim!.affected, all.claim!.repeatShare]).toEqual([20, 0]);
    expect(all.claim!.topTenShare).toBeCloseTo(0.5, 12);
    expect(all.claim!.leaveOneOut).toEqual([expect.closeTo(19 / 29, 12), expect.closeTo(20 / 29, 12)]);
  });

  it('calls one odd machine undecided, not large', () => {
    const one = run(rowsOf(MINI, (r) => r.setting !== '1920x512' || r.seed !== 7));
    expect(one.labels.claim).toBe('undecided');
    expect(one.claim!.leaveOneOut[0]).toBeCloseTo(0, 12);
  });

  it('puts ordinary noise into repeats, not into settings', () => {
    // Every machine passes in half of its repeats at every setting, in a different half at the finest.
    const noisy = run(rowsOf(MINI, (r) => (r.setting === '1920x512' ? r.repeat % 4 < 2 : r.repeat % 2 === 0)));
    expect(noisy.claim!.between).toBeGreaterThan(0.4);
    expect(noisy.claim!.excess).toBeLessThan(0.01);
    expect(noisy.claim!.repeatShare).toBeGreaterThan(0.98);
    expect(noisy.labels.claim).toBe('small');
  });

  it('gives the step no label when no height was usable', () => {
    const rows = rowsOf(MINI, (r) => r.setting !== '1920x512');
    const a = run(rows, MINI, { ...HEIGHT, decides: false });
    expect(a.labels).toEqual({ claim: 'large', step: null });
    expect(a.step!.excess).toBeCloseTo(1, 12);
    expect(report(a)).toContain('outside 20 to 80%');
  });

  it('compares every other setting with 1920/512, and 1920/512 with the finest on its own machines', () => {
    const a = run(rowsOf(MINI, (r) => r.setting !== '3840x1024'));
    expect(a.settling.claim.map((c) => [c!.first, c!.second, c!.machines, c!.excess])).toEqual([
      ['240x64', '1920x512', 30, 0],
      ['480x128', '1920x512', 30, 0],
      ['960x256', '1920x512', 30, 0],
      ['960x64', '1920x512', 30, 0],
      ['1920x512', '3840x1024', 6, 1],
    ]);
    expect(a.settling.step.map((c) => c!.machines)).toEqual([30, 30, 30, 30, 6]);
  });

  it('counts a disqualified run as a fail and leaves out a machine after a repeated crash', () => {
    const rows = rowsOf(MINI, () => true);
    for (const r of rows) if (!r.crashed && r.seed === 1 && settingName(r) === '1920x512') r.valid = false;
    const i = rows.findIndex((r) => r.id === 'flat-2-240x64-r3');
    rows[i] = { ...studyJobs(MINI)[i], crashed: true, error: 'made up' };
    const a = run(rows);
    expect(a.disqualified).toBe(52);
    expect([a.claim!.perMachine[0].excess, a.step!.perMachine[0].excess]).toEqual([1, 1]);
    expect(a.claim!.left_out).toEqual([2]);
    expect([a.claim!.machines, a.step!.machines]).toEqual([29, 30]);
    expect(a.crashed).toEqual(['flat-2-240x64-r3']);
    expect(report(a)).toContain('Left out after a repeated crash: 2');
  });

  it('counts how often machines repeat their own score, and the change in metres', () => {
    const a = run(rowsOf(MINI, (r) => r.setting !== '240x64' || r.seed > 3 || r.repeat < 5 * r.seed));
    const own = a.ownScore.machinesByPasses;
    expect([own[5], own[10], own[15], own[20]]).toEqual([1, 1, 1, 27]);
    expect(a.metres!.mean).toBeCloseTo((3 * (15 + 10 + 5)) / 20 / 30, 12);
    expect(a.metres!.median).toBe(0);
    expect(report(a)).toContain('27 machines pass all, 2 pass half or more but not all, and 1 pass fewer than half');
  });

  it('writes a report with the label, the numbers and the other limits', () => {
    const text = report(run(rowsOf(MINI, (r) => r.setting !== '1920x512' || r.seed > 20)));
    expect(text).toContain('| Keeps at least 90% of its claim | **large** | 66.7 |');
    expect(text).toContain('| Crosses the 0.14 m step | **large** | 66.7 |');
    expect(text).toContain('| Keeps 90%, 1920/512 against 3840/1024 |');
    expect(text).toContain('| Travels at least 5 m | 0.0 |');
    expect(text).not.toMatch(/NaN|undefined|null/);
    expect(report(run(rowsOf(MINI, () => true)))).not.toMatch(/NaN|undefined|null/);
  });
});

describe('phase 2 files', () => {
  const made: string[] = [];
  const folder = () => {
    made.push(fs.mkdtempSync(path.join(os.tmpdir(), 'phase2-test-')));
    return made.at(-1)!;
  };
  beforeEach(() => void vi.spyOn(console, 'log').mockImplementation(() => {}));
  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true });
  });
  const json = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

  /** A finished study as the runner leaves it, and the second computer's answer. */
  function finished(pass: Parameters<typeof rowsOf>[1]) {
    const dir = folder();
    const rows = rowsOf(MINI, pass);
    const lines = (list: object[]) => list.map((r) => `${JSON.stringify(r)}\n`).join('');
    const ids = secondIds(studyJobs(MINI), MINI);
    fs.writeFileSync(path.join(dir, 'runs.jsonl'), lines([...rows.map((r) => ({ cpuMs: 1, ...r })), { ...rows[0], id: `${rows[0].id}~again` }]));
    fs.writeFileSync(path.join(dir, 'machines.jsonl'), lines(MINI.machines.map((seed) => ({ id: `machine-${seed}`, seed, claim: 10 }))));
    fs.writeFileSync(path.join(dir, 'step-height.json'), JSON.stringify({ chosen: HEIGHT }));
    fs.writeFileSync(path.join(dir, 'second-computer.json'), JSON.stringify({ freeze: 'A', mode: 'study', host: 'first', height: 0.14, machines: {}, runs: ids }));
    const answer = path.join(folder(), 'answer.json');
    const prints = Object.fromEntries(ids.map((id) => [id, runPrint(rows.find((r) => r.id === id)!)]));
    fs.writeFileSync(answer, JSON.stringify({ freeze: 'A', mode: 'study', host: 'second', runs: prints }));
    return { dir, answer, ids };
  }

  it('turns the saved files into a result, a report and checksums', () => {
    const { dir, answer } = finished((r) => r.setting !== '1920x512' || r.seed > 20);
    finish(dir, MINI, answer, 'A');
    expect(json(path.join(dir, 'phase2-result.json')).labels).toEqual({ claim: 'large', step: 'large' });
    expect(fs.readFileSync(path.join(dir, 'phase2-report.md'), 'utf8')).toContain('**large**');
    const sums = fs.readFileSync(path.join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => l.split('  '));
    expect(sums.map(([, f]) => f)).toEqual(['machines.jsonl', 'phase2-report.md', 'phase2-result.json', 'runs.jsonl', 'second-computer-done.json', 'second-computer.json', 'step-height.json']);
    for (const [hash, f] of sums) expect(createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex')).toBe(hash);
  });

  it('analyses nothing unless the second computer agrees on every run', () => {
    const refuse = (change: (answer: Record<string, unknown> & { runs: Record<string, string> }, ids: string[]) => void, message: string, freeze = 'A') => {
      const { dir, answer, ids } = finished(() => true);
      const a = json(answer);
      change(a, ids);
      fs.writeFileSync(answer, JSON.stringify(a));
      expect(() => finish(dir, MINI, answer, freeze)).toThrow(message);
      expect(fs.existsSync(path.join(dir, 'phase2-result.json'))).toBe(false);
      expect(fs.existsSync(path.join(dir, 'phase2-report.md'))).toBe(false);
    };
    refuse((a, ids) => (a.runs[ids[4]] = 'other'), '1 of 10 runs came out differently');
    refuse((a, ids) => delete a.runs[ids[9]], '1 of 10 runs came out differently');
    refuse((a) => (a.host = 'first'), 'needs a second one');
    refuse((a) => (a.mode = 'rehearsal'), 'another frozen version');
    refuse(() => {}, 'another frozen version', 'B');
  });

  it('refuses an incomplete study', () => {
    const { dir, answer } = finished(() => true);
    const file = path.join(dir, 'runs.jsonl');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split('\n').slice(1).join('\n'));
    const total = studyJobs(MINI).length;
    expect(() => finish(dir, MINI, answer, 'A')).toThrow(`${total - 1} results instead of ${total}`);
    fs.appendFileSync(file, `${fs.readFileSync(file, 'utf8').split('\n')[0]}\n`);
    expect(() => finish(dir, MINI, answer, 'A')).toThrow('Nothing is analysed'); // the right number of lines, but one run is there twice
    const twice = finished(() => true);
    const runs = path.join(twice.dir, 'runs.jsonl');
    fs.appendFileSync(runs, `${fs.readFileSync(runs, 'utf8').split('\n')[0]}\n`);
    expect(() => finish(twice.dir, MINI, twice.answer, 'A')).toThrow(`${total + 1} results instead of ${total}`);
    fs.rmSync(path.join(dir, 'second-computer.json'));
    expect(() => finish(dir, MINI, answer, 'A')).toThrow('not complete');
  });

  it('makes a fingerprint that changes with any part of a result, and shows none of it', () => {
    const r = { valid: true, dqReason: null, distance: 12.3456, rear: 3, farSide: 2, crossed: true, maxJointSeparation: 0, energyCreated: 0, steps: 1, motion: 'm' };
    for (const [k, v] of Object.entries({ valid: false, dqReason: 'x', distance: 12.3457, rear: 4, farSide: null, crossed: false, maxJointSeparation: 1, energyCreated: 1, steps: 2, motion: 'n' })) expect(runPrint({ ...r, [k]: v })).not.toBe(runPrint(r));
    expect(runPrint({ ...r, cpuMs: 5, id: 'a' })).toBe(runPrint({ ...r, cpuMs: 9, id: 'b' }));
    expect(runPrint(r)).toMatch(/^[0-9a-f]{64}$/);
    const genome = randomGenome(new Rng(3));
    expect(machinePrint({ genome, claim: 1 })).not.toBe(machinePrint({ genome, claim: 2 }));
    expect(machinePrint({ genome, claim: 1 })).not.toBe(machinePrint({ genome: randomGenome(new Rng(4)), claim: 1 }));
  });

  it('repeats only the runs drawn in advance, on another computer, with the same version', async () => {
    const list = { freeze: 'A', mode: 'rehearsal', host: 'first', height: 0.1, machines: {}, runs: secondIds(studyJobs(REHEARSAL), REHEARSAL) };
    const file = path.join(folder(), 'list.json');
    const attempt = (change: object, freeze = 'A') => {
      fs.writeFileSync(file, JSON.stringify({ ...list, ...change }));
      return repeatElsewhere(path.join(folder(), 'out'), file, 1, freeze, 'here');
    };
    await expect(attempt({}, 'B')).rejects.toThrow('another frozen version');
    await expect(attempt({ host: 'here' })).rejects.toThrow('made on this computer');
    await expect(attempt({ runs: list.runs.slice(1) })).rejects.toThrow('drawn in advance');
  });

  it('drops a last line that was cut off and keeps the rest', () => {
    const file = path.join(folder(), 'x.jsonl');
    fs.writeFileSync(file, '{"id":"a"}\n{"id":"b"}\n{"id":"c');
    expect(readRows(file)).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"id":"a"}\n{"id":"b"}\n');
  });
});
