// Measures the cost model used for budget accounting: time per step as a function of
// velocity iterations (TOI off).   npx tsx scripts/measure-cost.ts
import { randomGenome } from '../src/core/genome';
import { DEFAULT_SIM, Simulation } from '../src/core/physics';
import { Rng } from '../src/core/rng';

const rng = new Rng(99);
const genomes = Array.from({ length: 30 }, () => randomGenome(rng));
for (const g of genomes.slice(0, 5)) new Simulation(g, DEFAULT_SIM).runToEnd(); // warm up the JIT
const rows: { vi: number; us: number }[] = [];
for (const vi of [8, 16, 32, 64, 128, 256]) {
  let steps = 0;
  const t0 = performance.now();
  for (const g of genomes) steps += new Simulation(g, { ...DEFAULT_SIM, velocityIterations: vi }).runToEnd().steps;
  rows.push({ vi, us: ((performance.now() - t0) * 1000) / steps });
}
// Least-squares line: microseconds per step = A + B · iterations.
const n = rows.length;
const sx = rows.reduce((s, r) => s + r.vi, 0);
const sy = rows.reduce((s, r) => s + r.us, 0);
const sxx = rows.reduce((s, r) => s + r.vi * r.vi, 0);
const sxy = rows.reduce((s, r) => s + r.vi * r.us, 0);
const B = (n * sxy - sx * sy) / (n * sxx - sx * sx);
const A = (sy - B * sx) / n;
for (const r of rows) console.log(`${String(r.vi).padStart(4)} iterations: ${r.us.toFixed(1)} µs per step (model ${(A + B * r.vi).toFixed(1)})`);
console.log(`fit: ${A.toFixed(1)} + ${B.toFixed(3)} · iterations µs per step  →  fixed cost equals ${(A / B).toFixed(0)} iterations`);
const nominal = Math.round((DEFAULT_SIM.settleTime + DEFAULT_SIM.evalTime) / DEFAULT_SIM.dt);
console.log(`nominal evaluation: ${nominal} steps × ${(A + B * DEFAULT_SIM.velocityIterations).toFixed(1)} µs = ${((nominal * (A + B * DEFAULT_SIM.velocityIterations)) / 1000).toFixed(0)} ms`);
