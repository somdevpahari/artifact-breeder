/**
 * Fitness: a configurable weighted sum of measured quantities.
 *
 *   F = w_distance · d
 *     + w_sustained · d_late
 *     − w_upright · (1 − u)
 *     − w_energy · E / (m·g)
 *     − w_complexity · N
 *
 * d       net forward COM displacement over the scored window [m]
 * d_late  displacement in the second half of the window [m] (rewards gaits that keep going
 *         over one-off lunges and falls)
 * u       fraction of the window the chassis stayed within the upright threshold [0–1]
 * E/(m·g) actuator work expressed as the height the organism could have lifted itself [m]
 * N       number of moving segments (= motors)
 *
 * Every term is in metres or is scaled by a weight whose unit makes it metres, so F reads
 * as "metres of useful progress". Disqualified runs get DQ_FITNESS.
 */
import { Simulation, type Metrics, type SimConfig } from './physics';
import type { Genome } from './genome';

export interface FitnessWeights {
  distance: number; // [–]
  sustained: number; // [–]
  upright: number; // [m]
  energy: number; // [–]
  complexity: number; // [m per segment]
}

export const DQ_FITNESS = -100;

export interface ObjectivePreset {
  id: string;
  name: string;
  description: string;
  weights: FitnessWeights;
}

export const OBJECTIVE_PRESETS: ObjectivePreset[] = [
  {
    id: 'distance',
    name: 'Go far',
    description: 'Maximise forward displacement; small penalties for tipping over and wasted work.',
    weights: { distance: 1, sustained: 0.5, upright: 0.5, energy: 0.01, complexity: 0 },
  },
  {
    id: 'efficient',
    name: 'Efficient traveller',
    description: 'Forward displacement with a strong charge for actuator work.',
    weights: { distance: 1, sustained: 0.5, upright: 0.5, energy: 0.08, complexity: 0.02 },
  },
  {
    id: 'steady',
    name: 'Steady walker',
    description: 'Sustained progress while keeping the chassis upright.',
    weights: { distance: 1, sustained: 1, upright: 3, energy: 0.02, complexity: 0 },
  },
  {
    id: 'minimal',
    name: 'Minimal mechanism',
    description: 'Forward displacement with a charge for every moving segment.',
    weights: { distance: 1, sustained: 0.5, upright: 0.5, energy: 0.02, complexity: 0.3 },
  },
];

export const DEFAULT_WEIGHTS: FitnessWeights = { ...OBJECTIVE_PRESETS[0].weights };

export interface FitnessTerms {
  distance: number;
  sustained: number;
  upright: number;
  energy: number;
  complexity: number;
}

export interface Evaluation {
  fitness: number;
  /** Signed contribution of each term to the fitness [m]. */
  terms: FitnessTerms;
  metrics: Metrics;
}

export function fitnessTerms(m: Metrics, w: FitnessWeights, gravity: number): FitnessTerms {
  return {
    distance: w.distance * m.distance,
    sustained: w.sustained * m.distanceLate,
    // "0 − x" rather than "−x" so a zero weight gives +0, which survives JSON unchanged.
    upright: 0 - w.upright * (1 - m.uprightFraction),
    energy: 0 - w.energy * (m.energy / (m.mass * gravity)),
    complexity: 0 - w.complexity * m.segments,
  };
}

export function scoreMetrics(m: Metrics, w: FitnessWeights, gravity: number): Evaluation {
  if (!m.valid) {
    return { fitness: DQ_FITNESS, terms: { distance: 0, sustained: 0, upright: 0, energy: 0, complexity: 0 }, metrics: m };
  }
  const terms = fitnessTerms(m, w, gravity);
  const fitness = terms.distance + terms.sustained + terms.upright + terms.energy + terms.complexity;
  return { fitness, terms, metrics: m };
}

/** Simulate one genome for the full evaluation budget and score it. */
export function evaluateGenome(genome: Genome, sim: SimConfig, weights: FitnessWeights): Evaluation {
  const metrics = new Simulation(genome, sim).runToEnd();
  return scoreMetrics(metrics, weights, sim.gravity);
}
