// Runs one task at a time for run.ts. It decides nothing and prints nothing.
import { checkChampion, evolveChampion, runWorld, type Champion, type RunSpec } from './simulate';

export type Task = { kind: 'champion'; seed: number } | { kind: 'check'; champion: Champion } | { kind: 'run' | 'time'; spec: RunSpec };

// Ctrl+C reaches every process. Only run.ts reacts to it; the workers leave when run.ts is gone.
process.on('SIGINT', () => {});
process.on('disconnect', () => process.exit());

process.on('message', (task: Task) => {
  const start = process.cpuUsage();
  let reply: { ok: boolean; result?: unknown; error?: string };
  try {
    const result = task.kind === 'champion' ? evolveChampion(task.seed) : task.kind === 'check' ? checkChampion(task.champion) : runWorld(task.spec);
    reply = { ok: true, result: task.kind === 'time' ? {} : result }; // a timing run gives away nothing else
  } catch (error) {
    reply = { ok: false, error: (error as Error).stack ?? String(error) };
  }
  const used = process.cpuUsage(start);
  process.send!({ ...reply, cpuMs: (used.user + used.system) / 1000 }, () => {}); // run.ts may be gone already
});
