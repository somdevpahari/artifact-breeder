// Phase 2 benchmark, part 1: a 37-organism panel under a grid of numerical settings,
// compared with a fine reference. Sharded so two processes can share the work.
//   npx tsx scripts/benchmark-panel.ts <shard> <shards>
import fs from 'node:fs';
import { diagnose } from '../src/core/diagnostics';
import { applySetting, buildPanel, setting, SHIFTS, unpowered, type NumericSetting } from './lib/panel';

const shard = Number(process.argv[2] ?? 0);
const shards = Number(process.argv[3] ?? 1);
const REFERENCE = setting(960, 64, false);
const GRID: NumericSetting[] = [];
for (const hz of [120, 240, 480]) for (const vi of [8, 16, 32, 64]) for (const toi of [true, false]) GRID.push(setting(hz, vi, toi));
GRID.push(setting(60, 8, true), setting(960, 8, false), setting(960, 8, true));

const panel = buildPanel();
const out: any[] = [];
panel.forEach((entry, index) => {
  if (index % shards !== shard) return;
  const t0 = performance.now();
  const twin = unpowered(entry.genome);
  const run = (s: NumericSetting) => {
    const cfg = applySetting(entry.world, s);
    const started = performance.now();
    const runs = SHIFTS.map((dy) => diagnose(entry.genome, cfg, { spawnShift: { dx: 0, dy } }));
    const ms = (performance.now() - started) / runs.length;
    const passive = diagnose(twin, cfg);
    return {
      setting: s,
      ms,
      distance: runs.map((r) => (r.metrics.valid ? r.metrics.distance : null)),
      energy: runs.map((r) => r.metrics.energy),
      upright: runs.map((r) => r.metrics.uprightFraction),
      jointSep: Math.max(...runs.map((r) => r.maxJointSeparation)),
      limitOver: Math.max(...runs.map((r) => r.maxLimitOvershoot)),
      penetration: Math.max(...runs.map((r) => r.maxPenetration)),
      energyCreated: Math.max(...runs.map((r) => r.energyCreated)),
      contactRate: runs[0].contactRate,
      maxSpeed: Math.max(...runs.map((r) => r.maxSpeed)),
      maxSpin: Math.max(...runs.map((r) => r.maxSpin)),
      passiveDistance: passive.metrics.valid ? passive.metrics.distance : null,
      passiveWork: passive.metrics.energy,
    };
  };
  out.push({ id: entry.id, group: entry.group, terrain: entry.world.terrain, reference: run(REFERENCE), grid: GRID.map(run) });
  console.log(`${entry.id} done in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
});
fs.writeFileSync(`investigation/data/panel-shard${shard}.json`, JSON.stringify(out));
