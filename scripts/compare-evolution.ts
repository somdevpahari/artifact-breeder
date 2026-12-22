// Phase 6: multi-seed comparison of evolution variants and random search at equal budgets.
//   npx tsx scripts/compare-evolution.ts <shard> <shards> [seeds]
//
// Budget unit: one evaluation at the v0.2 nominal settings ("nominal-evaluation equivalent",
// from the measured cost model steps × (35 + velocity iterations)).
// Every arm's final answer is then tested on four fine-setting runs that no arm used.
import fs from 'node:fs';
import { Evolution, type EvoConfig, type Individual } from '../src/core/evolution';
import { OBJECTIVE_PRESETS, evaluateGenome, type Evaluation } from '../src/core/fitness';
import { randomGenome, type Genome } from '../src/core/genome';
import { HELD_OUT, VALIDATION_CONDITIONS, relativeCost, summarizeValidation } from '../src/core/integrity';
import { DEFAULT_SIM, LEGACY_SIM_EXPLICIT, type SimConfig } from '../src/core/physics';
import { Rng } from '../src/core/rng';

const shard = Number(process.argv[2] ?? 0);
const shards = Number(process.argv[3] ?? 1);
const SEEDS = Number(process.argv[4] ?? 16);
const weights = { ...OBJECTIVE_PRESETS[0].weights };
const POP = 16;
const GENERATIONS = 12;
const BUDGET = POP + GENERATIONS * (POP - 2); // 184 nominal-evaluation equivalents
const VALIDATE_TOP = 4;
const VALIDATION_COST = VALIDATION_CONDITIONS.reduce((s, c) => s + relativeCost(c.sim(DEFAULT_SIM), DEFAULT_SIM), 0);
const base: Partial<EvoConfig> = { populationSize: POP, eliteCount: 2, immigrants: 1, validateTop: VALIDATE_TOP };

// Independent test: the held-out numerical configuration (quarter timestep, double
// iterations) at four starting heights. None of these runs is used by any arm.
const TEST_LIFTS = [0.0005, 0.00025, 0.00075, 0.0015];
const testSims: SimConfig[] = TEST_LIFTS.map((lift) => ({ ...HELD_OUT.sim(DEFAULT_SIM), spawnLift: lift }));

function assess(genome: Genome) {
  const nominal = evaluateGenome(genome, DEFAULT_SIM, weights);
  const tests = testSims.map((sim) => evaluateGenome(genome, sim, weights));
  const slim = (e: Evaluation) => ({ fitness: e.fitness, distance: e.metrics.distance, valid: e.metrics.valid, energy: e.metrics.energy, upright: e.metrics.uprightFraction, integrity: e.metrics.integrity });
  return { nominal: slim(nominal), tests: tests.map(slim) };
}

function evolve(seed: number, robust: boolean, sim: SimConfig, budget: number | null) {
  const evo = new Evolution({ ...base, seed, robust, generations: GENERATIONS }, sim, weights);
  evo.evaluateAll();
  const worstNext = POP - 2 + (robust ? VALIDATE_TOP * VALIDATION_COST : 0);
  while (budget === null ? evo.generation < GENERATIONS : evo.cost + worstNext <= budget) evo.stepGeneration();
  return evo;
}

const out: any[] = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  if ((seed - 1) % shards !== shard) continue;
  const t0 = performance.now();
  const arms: Record<string, any> = {};
  const record = (name: string, champion: Individual | { genome: Genome; id: string }, ownScore: number, cost: number, simRuns: number, generations: number, seconds: number, history: any[] | null) => {
    arms[name] = { ownScore, cost, simRuns, generations, seconds, championId: champion.id, genome: champion.genome, limbs: champion.genome.limbs.length, history, ...assess(champion.genome) };
  };

  // 1a. v0.1 numerics, original objective: same number of evaluations as the nominal arm (cheaper compute).
  let t = performance.now();
  const legacy = evolve(seed, false, LEGACY_SIM_EXPLICIT, null);
  record('legacy', legacy.champion!, legacy.champion!.evaluation!.fitness, legacy.simRuns * relativeCost(LEGACY_SIM_EXPLICIT, DEFAULT_SIM), legacy.simRuns, legacy.generation, (performance.now() - t) / 1000, legacy.history.map((h) => ({ g: h.generation, best: h.championFitness, cost: (h.simRuns ?? 0) * relativeCost(LEGACY_SIM_EXPLICIT, DEFAULT_SIM) })));

  // 1b. v0.2 numerics, original objective (one evaluation per organism).
  t = performance.now();
  const nominal = evolve(seed, false, DEFAULT_SIM, BUDGET);
  record('nominal', nominal.champion!, nominal.champion!.evaluation!.fitness, nominal.cost, nominal.simRuns, nominal.generation, (performance.now() - t) / 1000, nominal.history.map((h) => ({ g: h.generation, best: h.championFitness, cost: h.cost })));

  // 2. v0.2 numerics, robust objective.
  t = performance.now();
  const robust = evolve(seed, true, DEFAULT_SIM, BUDGET);
  record('robust', robust.champion!, robust.champion!.validation!.robustFitness, robust.cost, robust.simRuns, robust.generation, (performance.now() - t) / 1000, robust.history.map((h) => ({ g: h.generation, best: h.championFitness, cost: h.cost, validated: h.validated })));

  // 3a. Random search, best by nominal fitness.
  t = performance.now();
  const rng = new Rng((seed * 2654435761) >>> 0);
  const pool: { genome: Genome; e: Evaluation }[] = [];
  for (let i = 0; i < BUDGET; i++) {
    const genome = randomGenome(rng);
    pool.push({ genome, e: evaluateGenome(genome, DEFAULT_SIM, weights) });
  }
  const byFit = [...pool].sort((a, b) => b.e.fitness - a.e.fitness);
  record('random', { genome: byFit[0].genome, id: 'random-best' }, byFit[0].e.fitness, BUDGET, BUDGET, 0, (performance.now() - t) / 1000, null);

  // 3b. Random search with validation: fewer draws, then the four best are validated and the best robust score wins.
  t = performance.now();
  const draws = Math.floor(BUDGET - VALIDATE_TOP * VALIDATION_COST);
  const top = [...pool.slice(0, draws)].sort((a, b) => b.e.fitness - a.e.fitness).slice(0, VALIDATE_TOP);
  const validated = top.map((c) => ({ ...c, v: summarizeValidation(c.e, Object.fromEntries(VALIDATION_CONDITIONS.map((cond) => [cond.id, evaluateGenome(c.genome, cond.sim(DEFAULT_SIM), weights)]))) })).sort((a, b) => b.v.robustFitness - a.v.robustFitness);
  record('random+validate', { genome: validated[0].genome, id: 'random-validated-best' }, validated[0].v.robustFitness, draws + VALIDATE_TOP * VALIDATION_COST, draws + VALIDATE_TOP * VALIDATION_CONDITIONS.length, 0, (performance.now() - t) / 1000, null);

  out.push({ seed, budget: BUDGET, arms });
  console.log(`seed ${seed}: ` + Object.entries(arms).map(([k, a]: [string, any]) => `${k} own ${a.ownScore.toFixed(1)} test ${(a.tests.reduce((s: number, x: any) => s + x.fitness, 0) / a.tests.length).toFixed(1)} (cost ${a.cost.toFixed(0)}, ${a.generations} gen)`).join(' | ') + `  [${((performance.now() - t0) / 1000).toFixed(0)} s]`);
  fs.writeFileSync(`investigation/data/compare-shard${shard}.json`, JSON.stringify({ meta: { budget: BUDGET, population: POP, validateTop: VALIDATE_TOP, validationCost: VALIDATION_COST, testLifts: TEST_LIFTS, weights, node: process.version }, seeds: out }));
}
