// Runs the pilot. Stop it at any time with Ctrl+C; the same command carries on where it stopped.
//
//   npm run pilot -- rehearse --out <folder> [--workers <n>]
//   npm run pilot -- stage1   --out <folder> --rehearsal <folder> [--workers <n>] --go
//   npm run pilot -- stage2   --out <folder> --rehearsal <folder> [--workers <n>] --go
//   npm run pilot -- freeze   (records the checksums of the protocol and the code)
//
// It never prints results while runs are going. The analysis happens once, when a stage is complete.
import { fork, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Genome } from '../../src/core/genome';
import { analyse, report, type Row } from './analyse';
import { COARSE, FINE, PILOT, REHEARSAL, STEP_HEIGHTS, changes, chooseHeight, replayIds, settingName, stageJobs, type Job, type Plan } from './design';
import type { Champion, RunResult, RunSpec } from './simulate';
import type { Task } from './worker';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FREEZE = path.join(ROOT, 'docs/pilot/FREEZE.sha256');
const FROZEN = ['docs/pilot/PROTOCOL.md', 'scripts/pilot', 'src/core', 'package-lock.json'];

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
class Stop extends Error {}

// ---------- frozen files ----------

function frozenFiles(): string[] {
  const list = (p: string): string[] => {
    const full = path.join(ROOT, p);
    if (!fs.statSync(full).isDirectory()) return [p];
    return fs.readdirSync(full).filter((f) => !f.startsWith('.')).sort().flatMap((f) => list(`${p}/${f}`));
  };
  return FROZEN.flatMap(list);
}

export const freezeText = () => frozenFiles().map((f) => `${sha(fs.readFileSync(path.join(ROOT, f)))}  ${f}\n`).join('');

/** The checksum that identifies this frozen version, or an error naming what changed. */
function checkFreeze(): string {
  if (!fs.existsSync(FREEZE)) throw new Stop('The protocol is not frozen yet (docs/pilot/FREEZE.sha256 is missing).');
  const want = fs.readFileSync(FREEZE, 'utf8');
  const now = freezeText();
  if (want !== now) {
    const had = new Set(want.split('\n'));
    const changed = now.split('\n').filter((l) => l && !had.has(l)).map((l) => l.slice(66));
    throw new Stop(`These files differ from the frozen version: ${changed.join(', ') || 'a frozen file is missing'}. The pilot only runs on the frozen version.`);
  }
  return sha(want);
}

// ---------- files that survive an interruption ----------

/** Reads a results file. A last line cut off by a crash or power loss is dropped. */
export function readRows<T>(file: string): T[] {
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, 'utf8');
  const whole = text.slice(0, text.lastIndexOf('\n') + 1);
  if (whole.length < text.length) fs.writeFileSync(file, whole);
  return whole.split('\n').filter(Boolean).map((l) => JSON.parse(l) as T);
}

const writeOnce = (file: string, text: string) => {
  fs.writeFileSync(`${file}.part`, text);
  fs.renameSync(`${file}.part`, file);
};

// ---------- workers ----------

interface Work {
  id: string;
  task: Task;
}
type Saved = { id: string; cpuMs: number } & Record<string, unknown>;

interface Limit {
  hours: number;
  usedMs: number;
}

/** Runs the work that is not yet in `file`, on several processes, adding one line per finished item. */
async function pool(label: string, work: Work[], file: string, workers: number, limit: Limit): Promise<Map<string, Saved>> {
  const done = new Map(readRows<Saved>(file).map((r) => [r.id, r]));
  const todo = work.filter((w) => !done.has(w.id));
  if (!todo.length) return done;
  const total = work.length;
  const started = Date.now();
  let finished = 0;
  let next = 0;
  let stopped: string | null = null;
  const out = fs.openSync(file, 'a');
  const save = (row: Saved) => {
    fs.writeSync(out, `${JSON.stringify(row)}\n`);
    done.set(row.id, row);
    finished++;
  };
  const progress = () => {
    const minutes = (((Date.now() - started) / finished) * (todo.length - finished)) / 60000;
    console.log(`  ${label}: ${total - todo.length + finished} of ${total}, ${(limit.usedMs / 3.6e6).toFixed(2)} of ${limit.hours} CPU hours used${finished ? `, about ${Math.ceil(minutes)} min left` : ''}`);
  };
  const timer = setInterval(progress, 30_000);

  const lane = () =>
    new Promise<void>((resolve) => {
      let child: ChildProcess;
      let current: Work | null = null;
      let attempt = 0;
      const start = () => {
        child = fork(path.join(ROOT, 'scripts/pilot/worker.ts'), [], { cwd: ROOT, execArgv: ['--import', 'tsx'] });
        child.on('message', (m: { ok: boolean; result?: object; error?: string; cpuMs: number }) => {
          limit.usedMs += m.cpuMs;
          if (m.ok) {
            const item = current!;
            save({ id: item.id, cpuMs: m.cpuMs, ...(Array.isArray(m.result) ? { problems: m.result } : m.result) });
            advance();
          } else failed(m.error ?? 'unknown error');
        });
        child.on('exit', () => {
          if (current) {
            start();
            failed('the worker process ended unexpectedly');
          }
        });
      };
      const failed = (error: string) => {
        if (attempt < 2) return send();
        save({ id: current!.id, cpuMs: 0, crashed: true, error });
        advance();
      };
      const send = () => {
        attempt++;
        child.send(current!.task);
      };
      const advance = () => {
        if (!stopped && limit.usedMs >= limit.hours * 3.6e6) stopped = `The limit of ${limit.hours} CPU hours was reached. This stage is incomplete, so the gate is not decided.`;
        current = stopped ? null : (todo[next++] ?? null);
        attempt = 0;
        if (current) return send();
        child.disconnect();
        resolve();
      };
      start();
      advance();
    });

  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, lane));
  clearInterval(timer);
  fs.closeSync(out);
  progress();
  if (stopped) throw new Stop(stopped);
  return done;
}

// ---------- the pilot ----------

export function specFor(job: Job, plan: Plan, champion: Champion, height: number): RunSpec {
  return {
    genome: champion.genome,
    hz: job.hz,
    iterations: job.iterations,
    change: changes(job.test === 'small' ? 0.1 : 1)[job.repeat],
    step: job.position === null ? null : { height, ahead: plan.stepAhead[job.position] },
  };
}

const cpuName = () => os.cpus()[0]?.model ?? 'unknown';

function openFolder(dir: string, plan: Plan, freeze: string): void {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'manifest.json');
  const now = { mode: plan.mode, freeze, node: process.versions.node, platform: process.platform, arch: process.arch };
  if (!fs.existsSync(file)) {
    if (fs.readdirSync(dir).length) throw new Stop(`${dir} is not empty. Choose a new folder.`);
    const planck = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/planck/package.json'), 'utf8')).version;
    writeOnce(file, `${JSON.stringify({ ...now, planck, cpu: cpuName(), started: new Date().toISOString() }, null, 2)}\n`);
    return;
  }
  const then = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [key, value] of Object.entries(now)) if (then[key] !== value) throw new Stop(`This folder was started with ${key} ${then[key]}, but now it is ${value}. Use the same version, or a new folder.`);
}

async function champions(dir: string, seeds: number[], workers: number, limit: Limit): Promise<Map<number, Champion>> {
  const file = path.join(dir, 'champions.jsonl');
  const rows = await pool('evolving champions', seeds.map((seed) => ({ id: `champion-${seed}`, task: { kind: 'champion', seed } })), file, workers, limit);
  const list = new Map(seeds.map((seed) => [seed, rows.get(`champion-${seed}`) as unknown as Champion & { crashed?: true; error?: string }]));
  for (const [seed, c] of list) if (c.crashed) throw new Stop(`Evolving champion ${seed} crashed twice: ${c.error}`);
  const checks = await pool('checking champions', seeds.map((seed) => ({ id: `check-${seed}`, task: { kind: 'check', champion: list.get(seed)! } })), path.join(dir, 'checks.jsonl'), workers, limit);
  for (const seed of seeds) {
    const c = checks.get(`check-${seed}`) as Saved & { problems?: string[]; error?: string };
    if (c.crashed || c.problems?.length) throw new Stop(`Champion ${seed} failed its check: ${c.error ?? c.problems!.join('; ')}. Nothing is analysed until the cause is found.`);
  }
  return list;
}

async function calibrate(dir: string, plan: Plan, workers: number, limit: Limit) {
  const list = await champions(dir, plan.calibration, workers, limit);
  const cells = STEP_HEIGHTS.flatMap((height) => plan.calibration.flatMap((seed) => plan.stepAhead.map((ahead, p) => ({ id: `height-${height}-${seed}-p${p}`, height, spec: { genome: list.get(seed)!.genome, ...COARSE, change: null, step: { height, ahead } } }))));
  const rows = await pool('choosing the step height', cells.map((c) => ({ id: c.id, task: { kind: 'run', spec: c.spec } })), path.join(dir, 'calibration.jsonl'), workers, limit);
  const rates = STEP_HEIGHTS.map((height) => {
    const mine = cells.filter((c) => c.height === height).map((c) => rows.get(c.id) as Saved & Partial<RunResult>);
    if (mine.some((r) => r.crashed)) throw new Stop('A calibration run crashed twice. Nothing is analysed until the cause is found.');
    return { height, rate: mine.filter((r) => r.crossed).length / mine.length };
  });
  const chosen = chooseHeight(rates);
  writeOnce(path.join(dir, 'step-height.json'), `${JSON.stringify({ rates, chosen }, null, 2)}\n`);
  return chosen;
}

export async function runStage(dir: string, plan: Plan, stage: 1 | 2, workers: number, freeze: string): Promise<void> {
  openFolder(dir, plan, freeze);
  if (stage === 2) {
    const first = path.join(dir, 'stage1-result.json');
    if (!fs.existsSync(first)) throw new Stop('Stage 1 is not complete in this folder.');
    if (JSON.parse(fs.readFileSync(first, 'utf8')).decision !== 'extend') throw new Stop('Stage 1 already decided the gate, so stage 2 is not run.');
  }
  const seeds = stage === 1 ? plan.stage1 : plan.stage2;
  const file = path.join(dir, `stage${stage}.jsonl`);
  const mine = (name: string, keep: (id: string) => boolean) => readRows<Saved>(path.join(dir, name)).filter((r) => keep(r.id)).reduce((s, r) => s + r.cpuMs, 0);
  const ours = (id: string) => (stage === 2) === plan.stage2.some((s) => id.endsWith(`-${s}`));
  const limit: Limit = {
    hours: stage === 1 ? plan.limits.stage1 : plan.limits.stage2,
    usedMs: mine('champions.jsonl', ours) + mine('checks.jsonl', ours) + (stage === 1 ? mine('calibration.jsonl', () => true) : 0) + mine(`stage${stage}.jsonl`, () => true),
  };

  const list = await champions(dir, seeds, workers, limit);
  const height = stage === 1 ? await calibrate(dir, plan, workers, limit) : JSON.parse(fs.readFileSync(path.join(dir, 'step-height.json'), 'utf8')).chosen;
  const jobs = stageJobs(plan, stage);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const again = replayIds(jobs, stage);
  const task = (j: Job): Task => ({ kind: 'run', spec: specFor(j, plan, list.get(j.seed)!, height.height) });
  const work = [...jobs.map((j) => ({ id: j.id, task: task(j) })), ...again.map((id) => ({ id: `${id}~again`, task: task(byId.get(id)!) }))];
  const rows = await pool(`stage ${stage}`, work, file, workers, limit);

  for (const id of again) {
    const a = rows.get(id) as Saved & Partial<RunResult>;
    const b = rows.get(`${id}~again`) as Saved & Partial<RunResult>;
    if (a.motion !== b.motion || a.distance !== b.distance) throw new Stop(`Run ${id} did not repeat exactly. Nothing is analysed until the cause is found.`);
  }
  console.log(`  all ${again.length} repeated runs match exactly`);

  if (plan.mode === 'pilot') finishStage(dir, plan, stage);
}

/** Reads the finished files of a stage, analyses them once and writes the result, the report and the checksums. */
export function finishStage(dir: string, plan: Plan, stage: 1 | 2): void {
  const { chosen: height } = JSON.parse(fs.readFileSync(path.join(dir, 'step-height.json'), 'utf8'));
  const read = (s: 1 | 2): Row[] => {
    const known = new Map(stageJobs(plan, s).map((j) => [j.id, j]));
    const rows = readRows<Saved>(path.join(dir, `stage${s}.jsonl`)).filter((r) => known.has(r.id));
    if (new Set(rows.map((r) => r.id)).size !== known.size || rows.length !== known.size) throw new Stop(`Stage ${s} has ${rows.length} results instead of ${known.size}. Nothing is analysed.`);
    return rows.map((r) => ({ ...known.get(r.id)!, ...r }) as unknown as Row);
  };
  const everyone = stage === 1 ? plan.stage1 : [...plan.stage1, ...plan.stage2];
  const claims = new Map(readRows<Champion>(path.join(dir, 'champions.jsonl')).map((c) => [c.seed, c.claim]));
  const result = analyse({
    stage,
    seeds: everyone,
    claims,
    rows: stage === 1 ? read(1) : [...read(1), ...read(2)],
    height,
    flatSettings: plan.flatSettings,
    stepSettings: plan.stepSettings,
    ladderSeeds: plan.stage1,
    smallSeeds: plan.smallChange,
  });
  writeOnce(path.join(dir, `stage${stage}-result.json`), `${JSON.stringify(result, null, 2)}\n`);
  writeOnce(path.join(dir, `stage${stage}-report.md`), report(result));
  const files = fs.readdirSync(dir).filter((f) => f !== 'SHA256SUMS').sort();
  writeOnce(path.join(dir, 'SHA256SUMS'), files.map((f) => `${sha(fs.readFileSync(path.join(dir, f)))}  ${f}\n`).join(''));
  console.log(`\nStage ${stage} is complete. Gate: ${result.decision}.\nRead ${path.join(dir, `stage${stage}-report.md`)}`);
}

// ---------- speed ----------

const cost = (hz: number, iterations: number) => hz * 14 * (35 + iterations);

/** CPU hours a stage needs, from the speed measured in a rehearsal folder. */
export function estimateHours(plan: Plan, stage: 1 | 2, secondsPerUnit: number): number {
  const jobs = stageJobs(plan, stage);
  const again = new Set(replayIds(jobs, stage));
  let units = 0;
  for (const j of jobs) units += cost(j.hz, j.iterations) * (again.has(j.id) ? 2 : 1);
  const search = cost(240, 64);
  units += (stage === 1 ? plan.stage1.length + plan.calibration.length : plan.stage2.length) * search * (184 + 4);
  if (stage === 1) units += STEP_HEIGHTS.length * plan.calibration.length * plan.stepAhead.length * search;
  return (units * secondsPerUnit) / 3600;
}

interface Archive {
  seeds: { arms: { nominal: { genome: Genome } } }[];
}

/** Times the 16 archived champions of the v0.2 comparison, which come from the same kind of search. Keeps the times only. */
async function measureSpeed(dir: string, workers: number): Promise<number> {
  const settings = [COARSE, { hz: 960, iterations: 64 }, FINE];
  const genomes = [0, 1].flatMap((k) => (JSON.parse(fs.readFileSync(path.join(ROOT, `investigation/data/compare-shard${k}.json`), 'utf8')) as Archive).seeds.map((s) => s.arms.nominal.genome));
  const cells = genomes.flatMap((genome, i) => settings.map((s) => ({ id: `speed-${i}-${settingName(s)}`, units: cost(s.hz, s.iterations), spec: { genome, ...s, change: null, step: null } })));
  const rows = await pool(`measuring speed with ${many(workers)}`, cells.map((c) => ({ id: c.id, task: { kind: 'time', spec: c.spec } })), path.join(dir, `speed-${workers}.jsonl`), workers, { hours: 1, usedMs: 0 });
  return cells.reduce((sum, c) => sum + rows.get(c.id)!.cpuMs, 0) / 1000 / cells.reduce((sum, c) => sum + c.units, 0);
}

const many = (workers: number) => `${workers} worker${workers === 1 ? '' : 's'}`;

const SAFE_SHARE = 0.7;

export interface Speed {
  workers: number;
  secondsPerUnit: number;
  stage1Hours: number;
  stage2Hours: number;
}

/**
 * Finds a number of workers that keeps both stages clearly under their CPU limits. Workers that share a
 * processor core slow each other down, which costs CPU hours. So the number is halved until both estimates
 * are at most 70% of their limit, or one worker is left. The cheapest number tried is returned.
 * The margin is there because machines differ: the real total can be about 30% above the estimate.
 */
export async function pickWorkers(most: number, measure: (workers: number) => Promise<number>): Promise<Speed> {
  let best: Speed | null = null;
  for (let workers = most; ; workers = Math.floor(workers / 2)) {
    const secondsPerUnit = await measure(workers);
    const speed = { workers, secondsPerUnit, stage1Hours: estimateHours(PILOT, 1, secondsPerUnit), stage2Hours: estimateHours(PILOT, 2, secondsPerUnit) };
    if (!best || secondsPerUnit < best.secondsPerUnit) best = speed;
    if (workers === 1 || (speed.stage1Hours <= SAFE_SHARE * PILOT.limits.stage1 && speed.stage2Hours <= SAFE_SHARE * PILOT.limits.stage2)) return best;
  }
}

async function rehearse(dir: string, most: number): Promise<void> {
  await runStage(dir, REHEARSAL, 1, most, sha(freezeText()));
  const speed = await pickWorkers(most, (workers) => measureSpeed(dir, workers));
  writeOnce(path.join(dir, 'speed.json'), `${JSON.stringify(speed, null, 2)}\n`);
  const { workers, stage1Hours: one, stage2Hours: two } = speed;
  const wall = (h: number) => (h / workers < 1.5 ? `${Math.ceil((h / workers) * 60)} minutes` : `${(h / workers).toFixed(1)} hours`);
  console.log(`\nThe rehearsal worked. On this computer, with Node ${process.versions.node} and ${many(workers)}:`);
  console.log(`  stage 1 needs about ${one.toFixed(1)} CPU hours (limit ${PILOT.limits.stage1}), roughly ${wall(one)} of waiting`);
  console.log(`  stage 2, if needed, about ${two.toFixed(1)} CPU hours (limit ${PILOT.limits.stage2}), roughly ${wall(two)}`);
  if (one > PILOT.limits.stage1 || two > PILOT.limits.stage2) console.log('  That is over the approved limit, so that stage will not start here.');
  else console.log(`  Both are under their limits. The pilot will use ${many(workers)} here.`);
}

// ---------- command line ----------

function options(argv: string[]) {
  const usage = 'Usage: npm run pilot -- <rehearse|stage1|stage2|freeze> --out <folder> [--rehearsal <folder>] [--workers <n>] [--go]';
  const [command, ...rest] = argv;
  if (!['rehearse', 'stage1', 'stage2', 'freeze'].includes(command)) throw new Stop(usage);
  const opt = { command, out: '', rehearsal: '', workers: 0, go: false }; // workers: 0 means not given
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--go') opt.go = true;
    else if (rest[i] === '--out' && rest[i + 1]) opt.out = path.resolve(rest[++i]);
    else if (rest[i] === '--rehearsal' && rest[i + 1]) opt.rehearsal = path.resolve(rest[++i]);
    else if (rest[i] === '--workers' && Number.isInteger(Number(rest[i + 1])) && Number(rest[i + 1]) > 0) opt.workers = Number(rest[++i]);
    else throw new Stop(usage);
  }
  if (command !== 'freeze' && !opt.out) throw new Stop(usage);
  return opt;
}

async function main() {
  const opt = options(process.argv.slice(2));
  if (opt.command === 'freeze') {
    writeOnce(FREEZE, freezeText());
    console.log(`Frozen ${frozenFiles().length} files.`);
    return;
  }
  if (opt.command === 'rehearse') return rehearse(opt.out, opt.workers || Math.max(1, os.availableParallelism() - 1));
  const stage = opt.command === 'stage1' ? 1 : 2;
  const freeze = checkFreeze();
  if (!opt.go) throw new Stop('This runs the real pilot. Add --go once the first run has been approved.');
  const speed = path.join(opt.rehearsal, 'speed.json');
  if (!opt.rehearsal || !fs.existsSync(speed)) throw new Stop('Run the rehearsal on this computer first, then add --rehearsal <its folder>.');
  const practice = JSON.parse(fs.readFileSync(path.join(opt.rehearsal, 'manifest.json'), 'utf8'));
  if (practice.freeze !== freeze || practice.node !== process.versions.node || practice.cpu !== cpuName()) throw new Stop('That rehearsal was made with other code, another Node version or another computer. Run it again here.');
  const measured = JSON.parse(fs.readFileSync(speed, 'utf8')) as Speed;
  const workers = opt.workers || measured.workers;
  if (workers > measured.workers) throw new Stop(`The rehearsal chose ${many(measured.workers)}. More would cost more CPU hours than it estimated, so use ${measured.workers} or fewer.`);
  const hours = estimateHours(PILOT, stage, measured.secondsPerUnit);
  const allowed = stage === 1 ? PILOT.limits.stage1 : PILOT.limits.stage2;
  if (hours > allowed) throw new Stop(`This computer would need about ${hours.toFixed(1)} CPU hours, over the approved limit of ${allowed}. Nothing was started.`);
  return runStage(opt.out, PILOT, stage, workers, freeze);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.on(signal, () => {
      console.log('\nStopped. Everything finished so far is saved, and the same command carries on from here.');
      process.exit(130);
    });
  main().catch((error) => {
    console.error(error instanceof Stop ? error.message : error);
    process.exitCode = 1;
  });
}
