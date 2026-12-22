/**
 * Evaluation worker: runs one physics evaluation per message, off the main thread.
 * The evaluation is a pure function of (genome, simulation settings, weights), so the
 * result is the same whichever worker — or the main thread — computes it.
 */
import { evaluateGenome, type FitnessWeights } from '../core/fitness';
import type { Genome } from '../core/genome';
import type { SimConfig } from '../core/physics';

interface Request {
  id: number;
  genome: Genome;
  sim: SimConfig;
  weights: FitnessWeights;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<Request>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = (e) => {
  const { id, genome, sim, weights } = e.data;
  try {
    scope.postMessage({ id, evaluation: evaluateGenome(genome, sim, weights) });
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
