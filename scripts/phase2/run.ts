// Runs Phase 2. Stop it at any time with Ctrl+C; the same command carries on where it stopped.
//
//   npm run phase2 -- rehearse --out <folder> [--workers <n>]
//   npm run phase2 -- run      --out <folder> --rehearsal <folder> [--workers <n>] --go
//   npm run phase2 -- second   --out <folder> --list <second-computer.json> [--workers <n>]
//   npm run phase2 -- analyse  --out <folder> --second <second-computer-done.json>
//   npm run phase2 -- freeze   (records the checksums of the protocol and the code)
//
// It never prints results while runs are going. The analysis happens once, after the runs are complete and a
// second computer has repeated some of them. That computer sends back fingerprints, so nobody sees a result early.
import { fork, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Genome } from '../../src/core/genome';
import { COARSE, FINE, chooseHeight, settingName, type Job, type Setting } from '../pilot/design';
import type { Champion, RunResult, RunSpec } from '../pilot/simulate';
import type { Task } from '../pilot/worker';
import { analyse, report, type Row } from './analyse';
import { CPU_LIMIT, FINEST, REHEARSAL, SAFE_SHARE, STEP_HEIGHTS, STUDY, changes, replayIds, secondIds, studyJobs, type Plan } from './design';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FREEZE = path.join(ROOT, 'docs/phase2/FREEZE.sha256');
const FROZEN = ['docs/phase2/PROTOCOL.md', 'scripts/phase2', 'scripts/pilot', 'src/core', 'package-lock.json'];
const LIST = 'second-computer.json';
const DONE = 'second-computer-done.json';

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export class Stop extends Error {}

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
  if (!fs.existsSync(FREEZE)) throw new Stop('The protocol is not frozen yet (docs/phase2/FREEZE.sha256 is missing).');
  const want = fs.readFileSync(FREEZE, 'utf8');
  const now = freezeText();
  if (want !== now) {
    const had = new Set(want.split('\n'));
    const changed = now.split('\n').filter((l) => l && !had.has(l)).map((l) => l.slice(66));
    throw new Stop(`These files differ from the frozen version: ${changed.join(', ') || 'a frozen file is missing'}. Phase 2 only runs on the frozen version.`);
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
const writeJson = (file: string, data: unknown) => writeOnce(file, `${JSON.stringify(data, null, 2)}\n`);
const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

// ---------- workers (the pilot's worker, unchanged) ----------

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
            save({ id: current!.id, cpuMs: m.cpuMs, ...(Array.isArray(m.result) ? { problems: m.result } : m.result) });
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
        if (!stopped && limit.usedMs >= limit.hours * 3.6e6) stopped = `The limit of ${limit.hours} CPU hours was reached. The study is incomplete, so nothing is analysed and no labels are given.`;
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

// ---------- the study ----------

const CHANGES = changes();

export function specFor(job: Job, plan: Plan, machine: Champion, height: number): RunSpec {
  return {
    genome: machine.genome,
    hz: job.hz,
    iterations: job.iterations,
    change: CHANGES[job.repeat],
    step: job.position === null ? null : { height, ahead: plan.stepAhead[job.position] },
  };
}

const cpuName = () => os.cpus()[0]?.model ?? 'unknown';
const hostId = () => sha(os.hostname()).slice(0, 12);

/** Fingerprints that let two computers compare results without showing them. */
const RESULT_KEYS = ['valid', 'dqReason', 'distance', 'rear', 'farSide', 'crossed', 'maxJointSeparation', 'energyCreated', 'steps', 'motion'] as const;
export const runPrint = (r: object) => sha(JSON.stringify(RESULT_KEYS.map((k) => (r as Partial<RunResult>)[k])));
export const machinePrint = (c: Pick<Champion, 'genome' | 'claim'>) => sha(JSON.stringify([c.genome, c.claim]));

function openFolder(dir: string, mode: string, freeze: string): void {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'manifest.json');
  const now = { mode, freeze, node: process.versions.node, platform: process.platform, arch: process.arch, host: hostId() };
  if (!fs.existsSync(file)) {
    if (fs.readdirSync(dir).length) throw new Stop(`${dir} is not empty. Choose a new folder.`);
    writeJson(file, { ...now, planck: readJson(path.join(ROOT, 'node_modules/planck/package.json')).version, cpu: cpuName(), started: new Date().toISOString() });
    return;
  }
  const then = readJson(file);
  for (const [key, value] of Object.entries(now)) if (then[key] !== value) throw new Stop(`This folder was started with ${key} ${then[key]}, but now it is ${value}. Use the same version and computer, or a new folder.`);
}

async function evolve(dir: string, seeds: number[], workers: number, limit: Limit): Promise<Map<number, Champion>> {
  const rows = await pool('evolving machines', seeds.map((seed) => ({ id: `machine-${seed}`, task: { kind: 'champion', seed } })), path.join(dir, 'machines.jsonl'), workers, limit);
  const list = new Map(seeds.map((seed) => [seed, rows.get(`machine-${seed}`) as unknown as Champion & { crashed?: true; error?: string }]));
  for (const [seed, c] of list) if (c.crashed) throw new Stop(`Evolving machine ${seed} crashed twice: ${c.error}`);
  const checks = await pool('checking machines', seeds.map((seed) => ({ id: `check-${seed}`, task: { kind: 'check', champion: list.get(seed)! } })), path.join(dir, 'checks.jsonl'), workers, limit);
  for (const seed of seeds) {
    const c = checks.get(`check-${seed}`) as Saved & { problems?: string[]; error?: string };
    if (c.crashed || c.problems?.length) throw new Stop(`Machine ${seed} failed its check: ${c.error ?? c.problems!.join('; ')}. Nothing is analysed until the cause is found.`);
  }
  return list;
}

async function calibrate(dir: string, plan: Plan, workers: number, limit: Limit): Promise<number> {
  const list = await evolve(dir, plan.calibration, workers, limit);
  const cells = STEP_HEIGHTS.flatMap((height) => plan.calibration.flatMap((seed) => plan.stepAhead.map((ahead, p) => ({ id: `height-${height}-${seed}-p${p}`, height, spec: { genome: list.get(seed)!.genome, ...COARSE, change: null, step: { height, ahead } } }))));
  const rows = await pool('choosing the step height', cells.map((c) => ({ id: c.id, task: { kind: 'run', spec: c.spec } })), path.join(dir, 'calibration.jsonl'), workers, limit);
  const rates = STEP_HEIGHTS.map((height) => {
    const mine = cells.filter((c) => c.height === height).map((c) => rows.get(c.id) as Saved & Partial<RunResult>);
    if (mine.some((r) => r.crashed)) throw new Stop('A calibration run crashed twice. Nothing is analysed until the cause is found.');
    return { height, rate: mine.filter((r) => r.crossed).length / mine.length };
  });
  const chosen = chooseHeight(rates);
  writeJson(path.join(dir, 'step-height.json'), { rates, chosen });
  return chosen.height;
}

const RUN_FILES = ['machines.jsonl', 'checks.jsonl', 'calibration.jsonl', 'runs.jsonl'];

/** Every run of the study. Ends with the list for the second computer, and shows no result. */
export async function runStudy(dir: string, plan: Plan, workers: number, freeze: string): Promise<void> {
  openFolder(dir, plan.mode, freeze);
  const limit: Limit = { hours: CPU_LIMIT, usedMs: RUN_FILES.flatMap((f) => readRows<Saved>(path.join(dir, f))).reduce((s, r) => s + r.cpuMs, 0) };
  const height = await calibrate(dir, plan, workers, limit);
  const list = await evolve(dir, plan.machines, workers, limit);
  const jobs = studyJobs(plan);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const again = replayIds(jobs);
  const task = (j: Job): Task => ({ kind: 'run', spec: specFor(j, plan, list.get(j.seed)!, height) });
  const rows = await pool('running', [...jobs.map((j) => ({ id: j.id, task: task(j) })), ...again.map((id) => ({ id: `${id}~again`, task: task(byId.get(id)!) }))], path.join(dir, 'runs.jsonl'), workers, limit);
  for (const id of again) if (runPrint(rows.get(id)!) !== runPrint(rows.get(`${id}~again`)!)) throw new Stop(`Run ${id} did not repeat exactly. Nothing is analysed until the cause is found.`);
  console.log(`  all ${again.length} repeated runs match exactly`);
  const ids = secondIds(jobs, plan);
  const seeds = [...new Set(ids.map((id) => byId.get(id)!.seed))].sort((a, b) => a - b);
  writeJson(path.join(dir, LIST), { freeze, mode: plan.mode, host: hostId(), height, machines: Object.fromEntries(seeds.map((s) => [s, machinePrint(list.get(s)!)])), runs: ids });
}

interface SecondList {
  freeze: string;
  mode: Plan['mode'];
  host: string;
  height: number;
  machines: Record<string, string>;
  runs: string[];
}

/** On the second computer: evolves the machines again from their seeds, repeats the listed runs, and writes fingerprints. */
export async function repeatElsewhere(dir: string, listFile: string, workers: number, freeze: string, host = hostId()): Promise<void> {
  const list = readJson(listFile) as SecondList;
  if (list.freeze !== freeze) throw new Stop('That list was made with another frozen version.');
  if (list.host === host) throw new Stop('That list was made on this computer. The check needs a second one.');
  const plan = list.mode === 'study' ? STUDY : REHEARSAL;
  const jobs = studyJobs(plan);
  const ids = secondIds(jobs, plan);
  if (JSON.stringify(ids) !== JSON.stringify(list.runs)) throw new Stop('That list does not hold the runs drawn in advance.');
  openFolder(dir, `second-${list.mode}`, freeze);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const limit: Limit = { hours: CPU_LIMIT, usedMs: 0 };
  const machines = await evolve(dir, Object.keys(list.machines).map(Number), workers, limit);
  const wrong = [...machines].filter(([seed, c]) => machinePrint(c) !== list.machines[seed]).map(([seed]) => seed);
  if (wrong.length) throw new Stop(`These machines came out differently here: ${wrong.join(', ')}. Nothing is analysed until the cause is found.`);
  const rows = await pool('repeating runs', ids.map((id) => ({ id, task: { kind: 'run', spec: specFor(byId.get(id)!, plan, machines.get(byId.get(id)!.seed)!, list.height) } })), path.join(dir, 'runs.jsonl'), workers, limit);
  writeJson(path.join(dir, DONE), { freeze, mode: list.mode, host, node: process.versions.node, platform: process.platform, cpu: cpuName(), machines: machines.size, runs: Object.fromEntries(ids.map((id) => [id, rows.get(id)!.crashed ? 'crashed' : runPrint(rows.get(id)!)])) });
}

/** Checks the second computer's answers, then analyses the finished study once and writes the result, the report and the checksums. */
export function finish(dir: string, plan: Plan, secondFile: string, freeze: string): void {
  if (!fs.existsSync(path.join(dir, LIST))) throw new Stop('The runs in this folder are not complete.');
  const jobs = new Map(studyJobs(plan).map((j) => [j.id, j]));
  const all = readRows<Saved>(path.join(dir, 'runs.jsonl')).filter((r) => jobs.has(r.id));
  if (all.length !== jobs.size || new Set(all.map((r) => r.id)).size !== jobs.size) throw new Stop(`There are ${all.length} results instead of ${jobs.size}. Nothing is analysed.`);
  const saved = new Map(all.map((r) => [r.id, r]));

  const list = readJson(path.join(dir, LIST)) as SecondList;
  const done = readJson(secondFile) as { freeze: string; mode: string; host: string; runs: Record<string, string> };
  if (list.freeze !== freeze || done.freeze !== freeze || done.mode !== plan.mode) throw new Stop('The second computer used another frozen version.');
  if (done.host === list.host) throw new Stop('Those repeats were made on the same computer. The check needs a second one.');
  const ids = secondIds([...jobs.values()], plan);
  const different = ids.filter((id) => done.runs[id] !== (saved.get(id)!.crashed ? 'crashed' : runPrint(saved.get(id)!)));
  if (different.length) throw new Stop(`${different.length} of ${ids.length} runs came out differently on the second computer: ${different.slice(0, 5).join(', ')}. Nothing is analysed until the cause is found.`);
  console.log(`  all ${ids.length} runs match on the second computer`);

  const { chosen: height } = readJson(path.join(dir, 'step-height.json'));
  const claims = new Map(readRows<Champion>(path.join(dir, 'machines.jsonl')).map((c) => [c.seed, c.claim]));
  const result = analyse({ plan, claims, height, rows: all.map((r) => ({ ...jobs.get(r.id)!, ...r }) as unknown as Row) });
  if (path.resolve(secondFile) !== path.resolve(dir, DONE)) fs.copyFileSync(secondFile, path.join(dir, DONE));
  writeJson(path.join(dir, 'phase2-result.json'), result);
  writeOnce(path.join(dir, 'phase2-report.md'), report(result));
  const files = fs.readdirSync(dir).filter((f) => f !== 'SHA256SUMS').sort();
  writeOnce(path.join(dir, 'SHA256SUMS'), files.map((f) => `${sha(fs.readFileSync(path.join(dir, f)))}  ${f}\n`).join(''));
}

// ---------- speed ----------

const cost = (s: Setting) => s.hz * 14 * (35 + s.iterations);

export interface Speed {
  secondsPerUnit: number;
  /** How much slower one unit is at the finest setting, on the same machines. */
  finestFactor: number;
}

/** CPU hours the study needs, from the speed measured in a rehearsal. */
export function estimateHours(plan: Plan, { secondsPerUnit, finestFactor }: Speed): number {
  const jobs = studyJobs(plan);
  const again = new Set(replayIds(jobs));
  let units = 0;
  for (const j of jobs) units += cost(j) * (again.has(j.id) ? 2 : 1) * (settingName(j) === settingName(FINEST) ? finestFactor : 1);
  units += (plan.machines.length + plan.calibration.length) * cost(COARSE) * (184 + 4);
  units += STEP_HEIGHTS.length * plan.calibration.length * plan.stepAhead.length * cost(COARSE);
  return (units * secondsPerUnit) / 3600;
}

interface Archive {
  seeds: { arms: { nominal: { genome: Genome } } }[];
}

/** Times the 16 archived champions of the v0.2 comparison, which come from the same kind of search. Keeps the times only. */
async function measureSpeed(dir: string, workers: number): Promise<Speed> {
  const genomes = [0, 1].flatMap((k) => (readJson(path.join(ROOT, `investigation/data/compare-shard${k}.json`)) as Archive).seeds.map((s) => s.arms.nominal.genome));
  const cells = genomes.flatMap((genome, i) => [COARSE, { hz: 960, iterations: 64 }, FINE, ...(i % 4 === 0 ? [FINEST] : [])].map((s) => ({ id: `speed-${i}-${settingName(s)}`, i, s, spec: { genome, ...s, change: null, step: null } })));
  const rows = await pool(`measuring speed with ${many(workers)}`, cells.map((c) => ({ id: c.id, task: { kind: 'time', spec: c.spec } })), path.join(dir, `speed-${workers}.jsonl`), workers, { hours: 2, usedMs: 0 });
  const rate = (mine: typeof cells) => mine.reduce((sum, c) => sum + rows.get(c.id)!.cpuMs, 0) / 1000 / mine.reduce((sum, c) => sum + cost(c.s), 0);
  const at = (s: Setting) => cells.filter((c) => c.i % 4 === 0 && settingName(c.s) === settingName(s));
  return { secondsPerUnit: rate(cells.filter((c) => c.s !== FINEST)), finestFactor: rate(at(FINEST)) / rate(at(FINE)) };
}

const many = (workers: number) => `${workers} worker${workers === 1 ? '' : 's'}`;

/**
 * Finds a number of workers that keeps the study clearly under its CPU limit. Workers that share a processor
 * core slow each other down, which costs CPU hours. So the number is halved until the estimate is at most 70%
 * of the limit, or one worker is left. The cheapest number tried is returned.
 */
export async function pickWorkers(most: number, measure: (workers: number) => Promise<Speed>): Promise<Speed & { workers: number; hours: number }> {
  let best: (Speed & { workers: number; hours: number }) | null = null;
  for (let workers = most; ; workers = Math.floor(workers / 2)) {
    const speed = await measure(workers);
    const tried = { workers, ...speed, hours: estimateHours(STUDY, speed) };
    if (!best || tried.hours < best.hours) best = tried;
    if (workers === 1 || tried.hours <= SAFE_SHARE * CPU_LIMIT) return best;
  }
}

async function rehearse(dir: string, most: number): Promise<void> {
  await runStudy(dir, REHEARSAL, most, sha(freezeText()));
  const speed = await pickWorkers(most, (workers) => measureSpeed(dir, workers));
  writeJson(path.join(dir, 'speed.json'), speed);
  console.log(`\nThe rehearsal worked. On this computer, with Node ${process.versions.node} and ${many(speed.workers)}:`);
  console.log(`  Phase 2 needs about ${speed.hours.toFixed(1)} CPU hours (limit ${CPU_LIMIT}), roughly ${(speed.hours / speed.workers).toFixed(1)} hours of waiting`);
  if (speed.hours > SAFE_SHARE * CPU_LIMIT) console.log(`  That is over ${SAFE_SHARE * CPU_LIMIT} CPU hours, the most a rehearsal may predict, so Phase 2 will not start here.`);
  else console.log(`  That is low enough. Phase 2 will use ${many(speed.workers)} here.`);
}

// ---------- command line ----------

const COMMANDS = ['rehearse', 'run', 'second', 'analyse', 'freeze'];

function options(argv: string[]) {
  const usage = `Usage: npm run phase2 -- <${COMMANDS.join('|')}> --out <folder> [--rehearsal <folder>] [--list <file>] [--second <file>] [--workers <n>] [--go]`;
  const [command, ...rest] = argv;
  if (!COMMANDS.includes(command)) throw new Stop(usage);
  const opt = { command, out: '', rehearsal: '', list: '', second: '', workers: 0, go: false }; // workers: 0 means not given
  for (let i = 0; i < rest.length; i++) {
    const name = rest[i].slice(2);
    if (rest[i] === '--go') opt.go = true;
    else if ((['--out', '--rehearsal', '--list', '--second'].includes(rest[i])) && rest[i + 1]) opt[name as 'out' | 'rehearsal' | 'list' | 'second'] = path.resolve(rest[++i]);
    else if (rest[i] === '--workers' && Number.isInteger(Number(rest[i + 1])) && Number(rest[i + 1]) > 0) opt.workers = Number(rest[++i]);
    else throw new Stop(usage);
  }
  if (command !== 'freeze' && !opt.out) throw new Stop(usage);
  return opt;
}

async function main() {
  const opt = options(process.argv.slice(2));
  const most = opt.workers || Math.max(1, os.availableParallelism() - 1);
  if (opt.command === 'freeze') {
    writeOnce(FREEZE, freezeText());
    console.log(`Frozen ${frozenFiles().length} files.`);
    return;
  }
  if (opt.command === 'rehearse') return rehearse(opt.out, most);
  const freeze = checkFreeze();
  if (opt.command === 'second') {
    if (!fs.existsSync(opt.list)) throw new Stop(`Add --list <${LIST} from the first computer>.`);
    await repeatElsewhere(opt.out, opt.list, most, freeze);
    console.log(`\nEvery machine came out the same. Send ${path.join(opt.out, DONE)} back to the first computer.`);
    return;
  }
  if (opt.command === 'analyse') {
    if (!fs.existsSync(opt.second)) throw new Stop(`Add --second <${DONE} from the second computer>.`);
    finish(opt.out, STUDY, opt.second, freeze);
    console.log(`\nPhase 2 is complete. Read ${path.join(opt.out, 'phase2-report.md')}`);
    return;
  }
  if (!opt.go) throw new Stop('This runs the real study. Add --go once the first run has been approved.');
  const speedFile = path.join(opt.rehearsal, 'speed.json');
  if (!opt.rehearsal || !fs.existsSync(speedFile)) throw new Stop('Run the rehearsal on this computer first, then add --rehearsal <its folder>.');
  const practice = readJson(path.join(opt.rehearsal, 'manifest.json'));
  if (practice.freeze !== freeze || practice.node !== process.versions.node || practice.host !== hostId()) throw new Stop('That rehearsal was made with other code, another Node version or another computer. Run it again here, in a new folder.');
  const speed = readJson(speedFile) as Speed & { workers: number };
  const workers = opt.workers || speed.workers;
  if (workers > speed.workers) throw new Stop(`The rehearsal chose ${many(speed.workers)}. More would cost more CPU hours than it estimated, so use ${speed.workers} or fewer.`);
  const hours = estimateHours(STUDY, speed);
  if (hours > SAFE_SHARE * CPU_LIMIT) throw new Stop(`The rehearsal predicts ${hours.toFixed(1)} CPU hours. The protocol allows at most ${SAFE_SHARE * CPU_LIMIT}. Nothing was started.`);
  await runStudy(opt.out, STUDY, workers, freeze);
  console.log(`\nAll runs are complete. Nothing has been analysed yet.\nThe next step is the second computer: send it ${path.join(opt.out, LIST)}`);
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
