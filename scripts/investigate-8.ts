// Investigation step 8: unpowered twins under the v0.2 defaults, same 300 genomes as step 3.
//   npx tsx scripts/investigate-8.ts
import { evaluateGenome, DEFAULT_WEIGHTS } from '../src/core/fitness';
import { randomGenome } from '../src/core/genome';
import { HELD_OUT, unpoweredTwin } from '../src/core/integrity';
import { DEFAULT_SIM, LEGACY_SIM_EXPLICIT } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { quantile } from './lib/panel';

const rng = new Rng(4242);
const rows: { i: number; legacy: number; nominal: number; work: number; settleSpeed: number; twin: ReturnType<typeof unpoweredTwin> }[] = [];
for (let i = 0; i < 300; i++) {
  const twin = unpoweredTwin(randomGenome(rng));
  const m = evaluateGenome(twin, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics;
  rows.push({ i, legacy: evaluateGenome(twin, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics.distance, nominal: m.distance, work: m.energy, settleSpeed: m.integrity!.settleSpeed, twin });
}
const report = (name: string, d: number[]) => {
  const a = d.map(Math.abs);
  console.log(`${name}: |displacement| median ${quantile(a, 0.5).toFixed(4)} m, 90th pct ${quantile(a, 0.9).toFixed(3)}, 99th pct ${quantile(a, 0.99).toFixed(3)}, max ${Math.max(...a).toFixed(3)}; > 0.10 m: ${a.filter((x) => x > 0.1).length} of ${a.length}; > 0.50 m: ${a.filter((x) => x > 0.5).length}`);
};
report('v0.1 numerics (1/120 s, 8 it, TOI on, 2 s settle)', rows.map((r) => r.legacy));
report('v0.2 numerics (1/240 s, 64 it, TOI off, 4 s settle)', rows.map((r) => r.nominal));
console.log('\nUnpowered twins that still move more than 0.10 m under v0.2 numerics:');
console.log('#     v0.2 nominal  motor work  speed at scoring start  held-out test');
for (const r of rows.filter((x) => Math.abs(x.nominal) > 0.1)) {
  const h = evaluateGenome(r.twin, HELD_OUT.sim(DEFAULT_SIM), DEFAULT_WEIGHTS).metrics;
  console.log(`${String(r.i).padEnd(5)} ${r.nominal.toFixed(3).padStart(9)} m ${r.work.toFixed(1).padStart(8)} J ${r.settleSpeed.toFixed(3).padStart(14)} m/s ${h.distance.toFixed(3).padStart(15)} m`);
}
