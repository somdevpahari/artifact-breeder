import { Rng } from '../src/core/rng';
import { randomGenome, type Genome } from '../src/core/genome';
import { DEFAULT_SIM, type SimConfig } from '../src/core/physics';

/** Short evaluation budget so the suite stays fast; physics is otherwise the default. */
export const FAST_SIM: SimConfig = { ...DEFAULT_SIM, settleTime: 1, evalTime: 3 };

export function genomes(count: number, seed = 1234): Genome[] {
  const rng = new Rng(seed);
  return Array.from({ length: count }, () => randomGenome(rng));
}

/** A plain two-legged walker used where a known, well-behaved mechanism is needed. */
export function simpleBiped(): Genome {
  const leg = (phase: number) => ({
    length: 0.5,
    width: 0.1,
    density: 5,
    friction: 1.0,
    restAngle: 0,
    limitLo: -0.8,
    limitHi: 0.8,
    amplitude: 0.6,
    bias: 0,
    phase,
    harmonic: 1 as const,
    maxTorque: 40,
    maxSpeed: 5,
    direction: 1 as const,
  });
  return {
    version: 1,
    chassis: { length: 1.2, height: 0.25, density: 5, friction: 0.6 },
    frequency: 1,
    limbs: [
      { attachX: -0.8, attachY: -1, segments: [leg(0)] },
      { attachX: 0.8, attachY: -1, segments: [leg(Math.PI)] },
    ],
  };
}
