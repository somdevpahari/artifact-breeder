/**
 * Characterisation of the v0.2 default simulation on 1000 random genomes:
 * disqualification rate, fitness spread, integrity measurements, warnings and cost.
 *
 *   npm run characterize
 */
import { Rng } from '../src/core/rng';
import { randomGenome } from '../src/core/genome';
import { DEFAULT_WEIGHTS, evaluateGenome } from '../src/core/fitness';
import { integrityWarnings } from '../src/core/integrity';
import { DEFAULT_SIM } from '../src/core/physics';

const rng = new Rng(2026);
const N = 1000;
const t0 = performance.now();
let dq = 0;
const fits: number[] = [];
const dist: number[] = [];
const sep: number[] = [];
const pen: number[] = [];
const lim: number[] = [];
const created: number[] = [];
const reasons = new Map<string, number>();
const warningCounts = new Map<string, number>();
let clean = 0;
for (let i = 0; i < N; i++) {
  const e = evaluateGenome(randomGenome(rng), DEFAULT_SIM, DEFAULT_WEIGHTS);
  const w = integrityWarnings(e.metrics, DEFAULT_SIM);
  if (w.length === 0) clean++;
  for (const x of w) warningCounts.set(x.code, (warningCounts.get(x.code) ?? 0) + 1);
  if (!e.metrics.valid) {
    dq++;
    const key = (e.metrics.dqReason ?? '').replace(/[\d.]+/g, 'N');
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
    continue;
  }
  fits.push(e.fitness);
  dist.push(e.metrics.distance);
  const g = e.metrics.integrity!;
  sep.push(g.maxJointSeparation * 1000);
  pen.push(g.maxPenetration * 1000);
  lim.push(g.maxLimitOvershoot);
  created.push(g.energyCreated);
}
const ms = (performance.now() - t0) / N;
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
const qs = (a: number[], d = 2) => [0.5, 0.9, 0.99, 1].map((p) => q(a, p).toFixed(d)).join(' / ');
console.log(`v0.2 default settings: 1/${Math.round(1 / DEFAULT_SIM.dt)} s, ${DEFAULT_SIM.velocityIterations} velocity iterations, TOI off, ${DEFAULT_SIM.settleTime} s settle + ${DEFAULT_SIM.evalTime} s scored`);
console.log(`random genomes: N=${N}, disqualified=${dq} (${((dq / N) * 100).toFixed(1)} %), reasons=${JSON.stringify([...reasons])}`);
console.log(`fitness quantiles 5/25/50/75/95/max: ${[0.05, 0.25, 0.5, 0.75, 0.95, 1].map((p) => q(fits, p).toFixed(2)).join(' / ')}`);
console.log(`distance quantiles 5/50/95: ${[0.05, 0.5, 0.95].map((p) => q(dist, p).toFixed(2)).join(' / ')} m; forward movers (> 0.5 m): ${((dist.filter((d) => d > 0.5).length / dist.length) * 100).toFixed(0)} %`);
console.log(`widest joint gap [mm], 50/90/99/max: ${qs(sep)}`);
console.log(`deepest ground penetration [mm], 50/90/99/max: ${qs(pen, 1)}`);
console.log(`largest joint-limit overshoot [rad], 50/90/99/max: ${qs(lim, 3)}`);
console.log(`energy created by the solver [J], 50/90/99/max: ${qs(created)}`);
console.log(`runs with no numerical warning: ${clean} of ${N}; warnings raised: ${JSON.stringify([...warningCounts].sort((a, b) => b[1] - a[1]))}`);
console.log(`mean evaluation cost: ${ms.toFixed(1)} ms for ${Math.round((DEFAULT_SIM.settleTime + DEFAULT_SIM.evalTime) / DEFAULT_SIM.dt)} steps (Node ${process.version}, includes warning checks)`);
