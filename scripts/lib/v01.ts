// The three v0.1 example experiments, read from the preserved baseline so that the
// investigation scripts keep testing exactly the configurations v0.1 shipped with.
import fs from 'node:fs';
import path from 'node:path';
import type { EvoConfig } from '../../src/core/evolution';
import type { FitnessWeights } from '../../src/core/fitness';
import type { SimConfig } from '../../src/core/physics';

export interface V01Experiment {
  id: string;
  name: string;
  config: EvoConfig;
  sim: SimConfig;
  weights: FitnessWeights;
}

const dir = path.resolve('baseline/v0.1/experiments');
export const V01_EXPERIMENTS: V01Experiment[] = ['A-go-far', 'B-efficient', 'C-steady-rough'].map((id) => JSON.parse(fs.readFileSync(path.join(dir, `${id}.config.json`), 'utf8')));
