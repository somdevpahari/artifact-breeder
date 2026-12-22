// Investigation step 2: which solver feature drives the sensitivity?
// Varies one thing at a time on the v0.1 champions and measures the spread caused by a
// microscopic change of initial height (the "chaos floor").   npx tsx scripts/investigate-2.ts
import fs from 'node:fs';
import { Settings } from 'planck';
import { diagnose } from '../src/core/diagnostics';
import { V01_EXPERIMENTS as EXAMPLE_EXPERIMENTS } from './lib/v01';
import type { Genome } from '../src/core/genome';
import type { SimConfig } from '../src/core/physics';

const f = (v: number, d = 2) => v.toFixed(d);
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const sd = (a: number[]) => Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1));
const SHIFTS = [0, 1e-5, 2e-5, 3e-5, 4e-5, 5e-5, 6e-5, 7e-5]; // metres of extra spawn height

type Variant = { name: string; patch: Partial<SimConfig>; slop?: number };
const variants: Variant[] = [
  { name: 'v0.1 settings (TOI on, 8/3 iters)', patch: {} },
  { name: 'TOI off', patch: { continuousPhysics: false } },
  { name: '32/12 iterations', patch: { velocityIterations: 32, positionIterations: 12 } },
  { name: 'TOI off + 32/12 iterations', patch: { continuousPhysics: false, velocityIterations: 32, positionIterations: 12 } },
  { name: 'warm starting off', patch: { warmStarting: false } },
  { name: 'linearSlop 1 mm', patch: {}, slop: 0.001 },
];

for (const ex of EXAMPLE_EXPERIMENTS.slice(0, 2)) {
  const genome: Genome = JSON.parse(fs.readFileSync(`baseline/v0.1/experiments/${ex.id}.champion.genome.json`, 'utf8')).genome;
  console.log(`\n=== ${ex.id} champion — distance [m] as mean ± sd over ${SHIFTS.length} spawn heights differing by 10 µm; jointSep = worst joint separation`);
  for (const v of variants) {
    Settings.linearSlop = v.slop ?? 0.005;
    const cells: string[] = [];
    for (const div of [1, 2, 4, 8]) {
      const cfg = { ...ex.sim, ...v.patch, dt: ex.sim.dt / div };
      const runs = SHIFTS.map((dy) => diagnose(genome, cfg, { spawnShift: { dx: 0, dy } }));
      const d = runs.map((r) => r.metrics.distance);
      const sep = Math.max(...runs.map((r) => r.maxJointSeparation));
      cells.push(`1/${Math.round(1 / cfg.dt)}: ${f(mean(d)).padStart(6)} ± ${f(sd(d)).padEnd(5)} sep ${f(sep * 1000, 1).padStart(5)}mm`);
    }
    console.log(`${v.name.padEnd(36)} ${cells.join('   ')}`);
  }
  Settings.linearSlop = 0.005;
}
