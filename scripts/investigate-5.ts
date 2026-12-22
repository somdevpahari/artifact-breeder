// Investigation step 5: is the reference converged in velocity iterations?
// Hard cases from the panel at 64–256 iterations.   npx tsx scripts/investigate-5.ts
import { diagnose } from '../src/core/diagnostics';
import { applySetting, buildPanel, mean, sd, setting, SHIFTS } from './lib/panel';

const ids = ['champion-A', 'champion-B', 'champion-C', 'evolved-A2', 'evolved-B1', 'evolved-B2', 'evolved-B3', 'random-12', 'random-06'];
const panel = buildPanel().filter((p) => ids.includes(p.id));
console.log('distance [m], mean ± sd over 4 spawn heights 20 µm apart; TOI off');
console.log('setting'.padEnd(22) + panel.map((p) => p.id.padStart(14)).join(''));
for (const [hz, vi] of [[240, 64], [240, 128], [240, 256], [480, 64], [480, 128], [480, 256], [960, 64], [960, 128]]) {
  const cells = panel.map((p) => {
    const d = SHIFTS.map((dy) => diagnose(p.genome, applySetting(p.world, setting(hz, vi, false)), { spawnShift: { dx: 0, dy } }).metrics.distance);
    return `${mean(d).toFixed(2)}±${sd(d).toFixed(2)}`.padStart(14);
  });
  console.log(`1/${hz} s, ${vi} it`.padEnd(22) + cells.join(''));
}
