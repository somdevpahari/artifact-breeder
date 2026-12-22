/**
 * Example experiments shipped with v0.2. Each is a complete, reproducible configuration:
 * evolution parameters (including the seed), simulation parameters and fitness weights.
 * `npm run experiments` runs them headlessly and writes their real results.
 *
 * A–C keep the seeds and objectives of the v0.1 examples but use the v0.2 numerics, so their
 * results are NOT comparable with the v0.1 numbers (see docs/CHANGELOG.md). D adds robust
 * scoring. E keeps the v0.1 solver for anyone who wants to see what it rewards.
 */
import { DEFAULT_EVO, type EvoConfig } from './evolution';
import { OBJECTIVE_PRESETS, type FitnessWeights } from './fitness';
import { DEFAULT_SIM, LEGACY_SIM_EXPLICIT, type SimConfig } from './physics';

export interface ExperimentPreset {
  id: string;
  name: string;
  description: string;
  config: EvoConfig;
  sim: SimConfig;
  weights: FitnessWeights;
}

const weightsOf = (id: string): FitnessWeights => ({ ...OBJECTIVE_PRESETS.find((p) => p.id === id)!.weights });

export const EXAMPLE_EXPERIMENTS: ExperimentPreset[] = [
  {
    id: 'A-go-far',
    name: 'A · Go far on flat ground',
    description: 'Default settings, seed 20261117, objective "Go far", one evaluation per organism.',
    config: { ...DEFAULT_EVO, seed: 20261117, populationSize: 16, generations: 10 },
    sim: { ...DEFAULT_SIM },
    weights: weightsOf('distance'),
  },
  {
    id: 'B-efficient',
    name: 'B · Efficient traveller',
    description: 'Seed 7 with an eight-fold higher charge for actuator work and a small charge per segment.',
    config: { ...DEFAULT_EVO, seed: 7, populationSize: 16, generations: 12 },
    sim: { ...DEFAULT_SIM },
    weights: weightsOf('efficient'),
  },
  {
    id: 'C-steady-rough',
    name: 'C · Steady walker on rough ground',
    description: 'Seed 314159, 20 organisms, bumpy terrain, objective that rewards staying upright and sustained progress.',
    config: { ...DEFAULT_EVO, seed: 314159, populationSize: 20, generations: 12, mutationRate: 0.15 },
    sim: { ...DEFAULT_SIM, terrain: 'rough' },
    weights: weightsOf('steady'),
  },
  {
    id: 'D-robust-go-far',
    name: 'D · Go far, robust scoring',
    description: 'Same seed and objective as A, but the four leading organisms of each generation are re-run under three other numerical settings and ranked by their worst result.',
    config: { ...DEFAULT_EVO, seed: 20261117, populationSize: 16, generations: 10, robust: true, validateTop: 4 },
    sim: { ...DEFAULT_SIM },
    weights: weightsOf('distance'),
  },
  {
    id: 'E-legacy-solver',
    name: 'E · v0.1 solver, for comparison',
    description: 'The v0.1 "Efficient traveller" run exactly as v0.1 computed it (seed 7, 1/120 s, 8 iterations, TOI on). Its champion is a solver artefact: check it in the Integrity tab.',
    config: { ...DEFAULT_EVO, seed: 7, populationSize: 16, generations: 12 },
    sim: { ...LEGACY_SIM_EXPLICIT },
    weights: weightsOf('efficient'),
  },
];
