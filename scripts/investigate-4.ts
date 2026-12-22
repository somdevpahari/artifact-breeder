// Investigation step 4: the ten largest unpowered-twin drifters among 300 random genomes.
// Is their motion a slow fall, or servo-driven, and does it survive finer numerics?
//   npx tsx scripts/investigate-4.ts
import { diagnose } from '../src/core/diagnostics';
import { randomGenome, cloneGenome, type Genome } from '../src/core/genome';
import { LEGACY_SIM_V01 as DEFAULT_SIM, Simulation } from '../src/core/physics';
import { Rng } from '../src/core/rng';

const f = (v: number, d = 2) => v.toFixed(d);
const rng = new Rng(4242);
const twins: { i: number; g: Genome; drift: number }[] = [];
for (let i = 0; i < 300; i++) {
  const g = cloneGenome(randomGenome(rng));
  g.limbs.forEach((l) => l.segments.forEach((s) => ((s.amplitude = 0), (s.bias = 0))));
  twins.push({ i, g, drift: new Simulation(g, DEFAULT_SIM).runToEnd().distance });
}
twins.sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift));
console.log('Unpowered twins (amplitude 0, servos hold the rest pose). Columns: displacement in the scored window [m] / motor work [J]');
console.log('#     v0.1 (1/120, 8/3, TOI)   1/120, 64/3, no TOI   1/480, 32/3, no TOI   settle 6 s (v0.1 solver)   time-to-rest [s] (v0.1 solver, 20 s cap)');
for (const t of twins.slice(0, 10)) {
  const cell = (patch: object) => {
    const d = diagnose(t.g, { ...DEFAULT_SIM, ...patch });
    return `${f(d.metrics.distance).padStart(6)} / ${f(d.metrics.energy, 0).padStart(4)}`;
  };
  // Time until the centre of mass stays slower than 2 cm/s for a full second.
  const sim = new Simulation(t.g, { ...DEFAULT_SIM, settleTime: 20, evalTime: 0.1 });
  let rest = NaN;
  let quietSince = 0;
  let prev = sim.com();
  while (sim.steps < 20 * 120) {
    sim.step();
    const c = sim.com();
    const speed = Math.hypot(c.x - prev.x, c.y - prev.y) * 120;
    prev = c;
    if (speed > 0.02) quietSince = sim.time;
    if (sim.time - quietSince >= 1 && Number.isNaN(rest)) rest = quietSince;
  }
  console.log(`${String(t.i).padEnd(5)} ${cell({}).padEnd(24)} ${cell({ continuousPhysics: false, velocityIterations: 64 }).padEnd(21)} ${cell({ continuousPhysics: false, velocityIterations: 32, dt: 1 / 480 }).padEnd(21)} ${cell({ settleTime: 6 }).padEnd(25)} ${Number.isNaN(rest) ? 'never' : f(rest, 1)}`);
}
