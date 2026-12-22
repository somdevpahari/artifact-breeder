// Shared organism panel and helpers for the physics benchmarks.
import fs from 'node:fs';
import { V01_EXPERIMENTS as EXAMPLE_EXPERIMENTS } from './v01';
import { randomGenome, cloneGenome, type Genome } from '../../src/core/genome';
import { LEGACY_SIM_V01 as DEFAULT_SIM, type SimConfig } from '../../src/core/physics';
import { Rng } from '../../src/core/rng';

export interface PanelEntry {
  id: string;
  group: 'v0.1 champion' | 'v0.1 evolved' | 'random' | 'reference biped';
  genome: Genome;
  /** Physical world the organism is tested in (terrain etc.); numerical settings are overridden. */
  world: SimConfig;
}

export function simpleBiped(): Genome {
  const leg = (phase: number) => ({ length: 0.5, width: 0.1, density: 5, friction: 1.0, restAngle: 0, limitLo: -0.8, limitHi: 0.8, amplitude: 0.6, bias: 0, phase, harmonic: 1 as const, maxTorque: 40, maxSpeed: 5, direction: 1 as const });
  return { version: 1, chassis: { length: 1.2, height: 0.25, density: 5, friction: 0.6 }, frequency: 1, limbs: [{ attachX: -0.8, attachY: -1, segments: [leg(0)] }, { attachX: 0.8, attachY: -1, segments: [leg(Math.PI)] }] };
}

/** 3 v0.1 champions, the 3 best other members of each v0.1 final population, 24 unselected random genomes, 1 hand-made biped. */
export function buildPanel(): PanelEntry[] {
  const panel: PanelEntry[] = [];
  for (const ex of EXAMPLE_EXPERIMENTS) {
    const champ: Genome = JSON.parse(fs.readFileSync(`baseline/v0.1/experiments/${ex.id}.champion.genome.json`, 'utf8')).genome;
    panel.push({ id: `champion-${ex.id[0]}`, group: 'v0.1 champion', genome: champ, world: ex.sim });
    const state = JSON.parse(fs.readFileSync(`baseline/v0.1/experiments/${ex.id}.experiment.json`, 'utf8'));
    const seen = new Set([JSON.stringify(champ)]);
    const ranked = [...state.population].sort((a: any, b: any) => b.evaluation.fitness - a.evaluation.fitness);
    let n = 0;
    for (const ind of ranked) {
      const key = JSON.stringify(ind.genome);
      if (seen.has(key)) continue;
      seen.add(key);
      panel.push({ id: `evolved-${ex.id[0]}${++n}`, group: 'v0.1 evolved', genome: ind.genome, world: ex.sim });
      if (n === 3) break;
    }
  }
  const rng = new Rng(777);
  for (let i = 0; i < 24; i++) panel.push({ id: `random-${String(i + 1).padStart(2, '0')}`, group: 'random', genome: randomGenome(rng), world: DEFAULT_SIM });
  panel.push({ id: 'biped', group: 'reference biped', genome: simpleBiped(), world: DEFAULT_SIM });
  return panel;
}

export function unpowered(g: Genome): Genome {
  const twin = cloneGenome(g);
  twin.limbs.forEach((l) => l.segments.forEach((s) => ((s.amplitude = 0), (s.bias = 0))));
  return twin;
}

export interface NumericSetting {
  label: string;
  dt: number;
  velocityIterations: number;
  positionIterations: number;
  continuousPhysics: boolean;
}

export const setting = (hz: number, vi: number, toi: boolean, pi = 3): NumericSetting => ({ label: `1/${hz} s · ${vi}/${pi} it · TOI ${toi ? 'on' : 'off'}`, dt: 1 / hz, velocityIterations: vi, positionIterations: pi, continuousPhysics: toi });
export const applySetting = (world: SimConfig, s: NumericSetting): SimConfig => ({ ...world, dt: s.dt, velocityIterations: s.velocityIterations, positionIterations: s.positionIterations, continuousPhysics: s.continuousPhysics });

export const SHIFTS = [0, 2e-5, 4e-5, 6e-5];
export const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export const sd = (a: number[]) => (a.length < 2 ? 0 : Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1)));
export const quantile = (a: number[], p: number) => {
  const s = [...a].sort((x, y) => x - y);
  const i = p * (s.length - 1);
  const lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
};
export function spearman(a: number[], b: number[]): number {
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as [number, number]).sort((p, q) => p[0] - q[0]);
    const r = new Array<number>(v.length);
    idx.forEach(([, i], k) => (r[i] = k));
    return r;
  };
  const ra = rank(a);
  const rb = rank(b);
  const ma = mean(ra);
  const mb = mean(rb);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (ra[i] - ma) * (rb[i] - mb);
    da += (ra[i] - ma) ** 2;
    db += (rb[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * db);
}
