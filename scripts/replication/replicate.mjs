// Re-runs recorded simulations and checks that every output file is identical, byte for byte.
//
//   node scripts/replication/replicate.mjs [--worlds <file.json>] [--only <name>] [--keep <dir>]
//
// The research worker, engine and recorder are the original dev.21 files, unmodified.
// A pass shows that the software still produces the recorded motion. It adds no new evidence
// about the mechanisms: these are the same two simulations, not new samples.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Compares the files in `dir` with the expected sizes and SHA-256 values. Returns one line per problem. */
export function compare(dir, files) {
  const problems = [];
  for (const [name, want] of Object.entries(files)) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) {
      problems.push(`${name}: missing`);
      continue;
    }
    const bytes = fs.readFileSync(file);
    const got = createHash('sha256').update(bytes).digest('hex');
    if (bytes.length !== want.bytes) problems.push(`${name}: ${bytes.length} bytes, expected ${want.bytes}`);
    else if (got !== want.sha256) problems.push(`${name}: sha256 ${got}, expected ${want.sha256}`);
  }
  return problems;
}

/** Runs one recorded world in a fresh folder and returns its problems. */
export function replicate(world, dir) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'claim.json'), JSON.stringify(world.claim), { flag: 'wx' });
  const run = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/dev21/worker.mjs', dir], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 300_000,
  });
  if (run.status !== 0) return [`worker failed (${run.signal ?? `exit ${run.status}`}): ${(run.stderr || run.error || '').toString().trim()}`];
  return compare(dir, world.files);
}

function options(argv) {
  const out = { worlds: path.join(ROOT, 'scripts/replication/worlds.json'), only: null, keep: null };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--') || !(key in out) || argv[i + 1] === undefined) {
      throw new Error('Usage: replicate.mjs [--worlds <file.json>] [--only <name>] [--keep <dir>]');
    }
    out[key] = key === 'only' ? argv[i + 1] : path.resolve(argv[i + 1]);
  }
  return out;
}

function main() {
  const opt = options(process.argv.slice(2));
  const plan = JSON.parse(fs.readFileSync(opt.worlds, 'utf8'));
  const planck = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/planck/package.json'), 'utf8')).version;
  console.log(`Recorded with Node ${plan.runtime.node}, planck ${plan.runtime.planck}. Running Node ${process.versions.node}, planck ${planck}.`);
  const worlds = plan.worlds.filter((w) => !opt.only || w.name === opt.only);
  if (!worlds.length) throw new Error(`No world named ${opt.only}.`);
  const base = opt.keep ?? fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-breeder-'));
  let failed = 0;
  for (const world of worlds) {
    const problems = replicate(world, path.join(base, world.name));
    const count = Object.keys(world.files).length;
    if (problems.length) failed++;
    console.log(problems.length ? `FAIL ${world.name}\n  ${problems.join('\n  ')}` : `ok   ${world.name}: ${count} of ${count} files identical`);
  }
  if (!opt.keep) fs.rmSync(base, { recursive: true, force: true });
  if (failed && process.versions.node !== plan.runtime.node) {
    console.log(`Note: this ran on Node ${process.versions.node}. Try the recorded version, ${plan.runtime.node}, before suspecting the code.`);
  }
  process.exitCode = failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
