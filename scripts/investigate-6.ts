// Investigation step 6: settling under converged numerics (1/240 s, 64 iterations, TOI off).
// How long do random organisms take to come to rest with motors holding the rest pose?
//   npx tsx scripts/investigate-6.ts
import { randomGenome } from '../src/core/genome';
import { LEGACY_SIM_V01 as DEFAULT_SIM, Simulation } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { quantile, unpowered } from './lib/panel';

const cfg = { ...DEFAULT_SIM, dt: 1 / 240, velocityIterations: 64, continuousPhysics: false, settleTime: 12, evalTime: 0.1 };
const rng = new Rng(4242);
const rest: number[] = [];
const speedAt2: number[] = [];
const driftAfter: Record<string, number[]> = { '2': [], '3': [], '4': [] };
const N = 300;
for (let i = 0; i < N; i++) {
  const sim = new Simulation(unpowered(randomGenome(rng)), cfg);
  let quietSince = 0;
  let restTime = Infinity;
  let prev = sim.com();
  const xAt: Record<string, number> = {};
  while (sim.steps < 12 * 240) {
    sim.step();
    const c = sim.com();
    const speed = Math.hypot(c.x - prev.x, c.y - prev.y) * 240;
    prev = c;
    if (speed > 0.02) quietSince = sim.time;
    if (sim.time - quietSince >= 0.5 && restTime === Infinity) restTime = quietSince;
    if (sim.steps === 480) speedAt2.push(speed);
    for (const t of ['2', '3', '4']) if (sim.steps === Number(t) * 240) xAt[t] = c.x;
  }
  rest.push(restTime);
  // Horizontal COM movement in the 8 s after a fixed settle of 2, 3 or 4 s.
  for (const t of ['2', '3', '4']) driftAfter[t].push(Math.abs(sim.com().x - xAt[t]));
}
const finite = rest.filter((r) => r < Infinity);
console.log(`organisms: ${N}; never at rest within 12 s: ${N - finite.length}`);
console.log(`time to rest [s] (COM slower than 2 cm/s for 0.5 s): median ${quantile(finite, 0.5).toFixed(2)}, 90th pct ${quantile(finite, 0.9).toFixed(2)}, 99th pct ${quantile(finite, 0.99).toFixed(2)}, max ${Math.max(...finite).toFixed(2)}`);
console.log(`at rest by 2 s: ${rest.filter((r) => r <= 2).length}, by 3 s: ${rest.filter((r) => r <= 3).length}, by 4 s: ${rest.filter((r) => r <= 4).length}, by 6 s: ${rest.filter((r) => r <= 6).length}`);
console.log(`COM speed at t = 2 s: faster than 0.05 m/s in ${speedAt2.filter((s) => s > 0.05).length} of ${N}`);
for (const t of ['2', '3', '4']) console.log(`unpowered movement during the 8 s after a ${t} s settle: > 0.10 m in ${driftAfter[t].filter((d) => d > 0.1).length} of ${N}, max ${Math.max(...driftAfter[t]).toFixed(2)} m`);
