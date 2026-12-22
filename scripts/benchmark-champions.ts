// Phase 2 benchmark, part 2: detailed sweeps on six selected organisms.
//   npx tsx scripts/benchmark-champions.ts
// Sweeps: timestep (v0.1 solver and 64-iteration solver), velocity iterations, position
// iterations, ground friction and contact slop. Every cell is the mean ± sd over runs whose
// spawn heights differ by 10 µm, so numerical effects can be told apart from chaos.
import fs from 'node:fs';
import { Settings } from 'planck';
import { diagnose, type Diagnostics } from '../src/core/diagnostics';
import { scoreMetrics } from '../src/core/fitness';
import { V01_EXPERIMENTS as EXAMPLE_EXPERIMENTS } from './lib/v01';
import { DEFAULT_WEIGHTS } from '../src/core/fitness';
import type { SimConfig } from '../src/core/physics';
import { buildPanel, mean, sd } from './lib/panel';

const IDS = ['champion-A', 'champion-B', 'champion-C', 'evolved-A2', 'evolved-B3', 'biped'];
const panel = buildPanel().filter((p) => IDS.includes(p.id));
const weightsOf = (id: string) => EXAMPLE_EXPERIMENTS.find((e) => e.id[0] === id.split('-')[1]?.[0])?.weights ?? DEFAULT_WEIGHTS;
const S8 = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * 1e-5);
const S4 = [0, 2e-5, 4e-5, 6e-5];

function cell(id: string, genome: any, cfg: SimConfig, shifts: number[]) {
  const runs: Diagnostics[] = shifts.map((dy) => diagnose(genome, cfg, { spawnShift: { dx: 0, dy } }));
  const valid = runs.filter((r) => r.metrics.valid);
  const col = (fn: (r: Diagnostics) => number) => valid.map(fn);
  const fit = col((r) => scoreMetrics(r.metrics, weightsOf(id), cfg.gravity).fitness);
  const dist = col((r) => r.metrics.distance);
  return {
    n: runs.length,
    dq: runs.length - valid.length,
    distance: mean(dist), distanceSd: sd(dist), distanceMin: Math.min(...dist), distanceMax: Math.max(...dist),
    fitness: mean(fit), fitnessSd: sd(fit),
    energy: mean(col((r) => r.metrics.energy)),
    upright: mean(col((r) => r.metrics.uprightFraction)),
    contactRate: mean(col((r) => r.contactRate)),
    airborne: mean(col((r) => r.airborneFraction)),
    jointSepMm: Math.max(...col((r) => r.maxJointSeparation)) * 1000,
    limitOver: Math.max(...col((r) => r.maxLimitOvershoot)),
    penetrationMm: Math.max(...col((r) => r.maxPenetration)) * 1000,
    energyCreated: Math.max(...col((r) => r.energyCreated)),
    maxSpeed: Math.max(...col((r) => r.maxSpeed)),
    maxSpin: Math.max(...col((r) => r.maxSpin)),
    torqueSaturation: mean(col((r) => r.torqueSaturation)),
  };
}

const V01 = { velocityIterations: 8, positionIterations: 3, continuousPhysics: true };
const V02 = { velocityIterations: 64, positionIterations: 3, continuousPhysics: false };
const out: any = { organisms: [] };
for (const p of panel) {
  const t0 = performance.now();
  const o: any = { id: p.id, terrain: p.world.terrain, timestep: [], velocityIterations: [], positionIterations: [], groundFriction: [], linearSlop: [] };
  for (const [solver, patch] of [['v0.1 solver (8 it, TOI on)', V01], ['64 it, TOI off', V02]] as const)
    for (const hz of [60, 120, 240, 480, 960]) o.timestep.push({ solver, hz, ...cell(p.id, p.genome, { ...p.world, ...patch, dt: 1 / hz }, S8) });
  for (const hz of [120, 240])
    for (const vi of [4, 8, 16, 32, 64, 128, 256]) o.velocityIterations.push({ hz, vi, ...cell(p.id, p.genome, { ...p.world, ...V02, velocityIterations: vi, dt: 1 / hz }, S8) });
  for (const pi of [1, 2, 3, 6, 12]) o.positionIterations.push({ pi, ...cell(p.id, p.genome, { ...p.world, ...V02, positionIterations: pi, dt: 1 / 240 }, S4) });
  for (const [numerics, patch] of [['v0.1 numerics (1/120 s, 8 it, TOI on)', { ...V01, dt: 1 / 120 }], ['v0.2 numerics (1/240 s, 64 it, TOI off)', { ...V02, dt: 1 / 240 }]] as const) {
    for (const mu of [0.5, 0.7, 0.9, 1.1, 1.3]) o.groundFriction.push({ numerics, mu, ...cell(p.id, p.genome, { ...p.world, ...patch, groundFriction: mu }, S4) });
    for (const slop of [0.001, 0.0025, 0.005, 0.01]) {
      Settings.linearSlop = slop;
      o.linearSlop.push({ numerics, slopMm: slop * 1000, ...cell(p.id, p.genome, { ...p.world, ...patch }, S4) });
      Settings.linearSlop = 0.005;
    }
  }
  out.organisms.push(o);
  console.log(`${p.id} done in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
fs.writeFileSync('investigation/data/champion-sweeps.json', JSON.stringify(out, null, 1));
