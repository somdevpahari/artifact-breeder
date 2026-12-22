/**
 * Evolutionary engine: a generational genetic algorithm with elitism, tournament
 * selection, limb-level crossover, per-gene Gaussian mutation, structural mutation and
 * optional random immigrants. All randomness comes from one seeded stream.
 */
import { Rng } from './rng';
import {
  type Genome,
  type LimbGene,
  CHASSIS_KEYS,
  CHASSIS_SPECS,
  FREQUENCY_SPEC,
  MAX_LIMBS,
  MAX_SEGMENTS,
  SEGMENT_KEYS,
  SEGMENT_SPECS,
  type GeneSpec,
  cloneGenome,
  populationDiversity,
  randomGenome,
  randomLimb,
  randomSegment,
  repairGenome,
  validateGenome,
  wrapPhase,
} from './genome';
import { compileGenome, validatePlan } from './morphology';
import { resolveSim, type SimConfig } from './physics';
import { DEFAULT_WEIGHTS, evaluateGenome, type Evaluation, type FitnessWeights } from './fitness';
import { VALIDATION_CONDITIONS, relativeCost, summarizeValidation, type Validation } from './integrity';

export interface EvoConfig {
  /** 32-bit seed that determines the whole run. */
  seed: number;
  populationSize: number;
  /** Target number of generations for "run to target" (generation 0 is the random start). */
  generations: number;
  /** Best individuals copied unchanged into the next generation. */
  eliteCount: number;
  /** Tournament size for parent selection. */
  tournamentSize: number;
  /** Probability that a child is produced by crossover of two parents (else cloned from one). */
  crossoverRate: number;
  /** Per-gene probability of a Gaussian mutation. */
  mutationRate: number;
  /** Mutation step as a fraction of each gene's legal range. */
  mutationSigma: number;
  /** Per-child probability of a structural change (add/remove/duplicate limb or segment). */
  structuralRate: number;
  /** Fresh random individuals injected each generation. */
  immigrants: number;
  /**
   * Robust mode. Off: every organism gets one evaluation at the nominal settings and is
   * ranked by that fitness (the original objective). On: after that screening, the leading
   * organisms are re-run under the validation conditions and ranked by their worst result.
   */
  robust: boolean;
  /** Sequential bounded validation: partial minima are upper bounds on the final score. */
  adaptive?: boolean;
  /** Robust mode: how many of the leading organisms must be validated each generation. */
  validateTop: number;
}

export const DEFAULT_EVO: EvoConfig = {
  seed: 1,
  populationSize: 16,
  generations: 10,
  eliteCount: 2,
  tournamentSize: 3,
  crossoverRate: 0.7,
  mutationRate: 0.12,
  mutationSigma: 0.12,
  structuralRate: 0.2,
  immigrants: 1,
  robust: false,
  adaptive: false,
  validateTop: 4,
};

export type Origin = 'random' | 'elite' | 'crossover' | 'mutation' | 'immigrant' | 'edited' | 'imported';

export interface Individual {
  /** Unique within an experiment: g<generation>-<index>. */
  id: string;
  generation: number;
  index: number;
  genome: Genome;
  origin: Origin;
  parents: string[];
  /** Human-readable log of what variation operators did to produce this genome. */
  mutations: string[];
  /** Evaluation at the nominal settings (the screening run). */
  evaluation: Evaluation | null;
  /** Robust mode: results under the validation conditions, once this organism has been promoted. */
  validation?: Validation | null;
}

/** One physics run that the experiment needs next. Pure data, so it can be sent to a worker. */
export interface EvalTask {
  key: string;
  individualId: string;
  /** 'nominal' or the id of a validation condition. */
  condition: string;
  genome: Genome;
  sim: SimConfig;
  weights: FitnessWeights;
  /** Cost relative to one nominal evaluation. */
  cost: number;
}

export interface GenerationStats {
  generation: number;
  evaluated: number;
  /** Individuals disqualified by the simulation guards. */
  disqualified: number;
  /** Statistics over valid (non-disqualified) individuals; null when there are none. */
  best: number | null;
  mean: number | null;
  median: number | null;
  worst: number | null;
  bestId: string | null;
  bestDistance: number | null;
  /** Mean pairwise normalised genome distance (0 = clones). */
  diversity: number;
  /**
   * Best score seen in any generation so far, and who holds it. The score is nominal fitness
   * in the original mode and robust (worst validated) fitness in robust mode.
   */
  championFitness: number | null;
  championId: string | null;
  /** Robust mode: best robust fitness among this generation's validated organisms. */
  bestRobust?: number | null;
  /** Robust mode: organisms validated in this generation. */
  validated?: number;
  /** Physics runs so far in the experiment, and their cost in nominal-evaluation equivalents. */
  simRuns?: number;
  cost?: number;
}

/** Compact ancestry record kept for every individual ever created. */
export interface LineageRecord {
  id: string;
  generation: number;
  origin: Origin;
  parents: string[];
  fitness: number | null;
  distance: number | null;
  valid: boolean | null;
}

export interface Intervention {
  generation: number;
  id: string;
  kind: 'edited' | 'imported';
  note: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Reflect a value back into [lo, hi] so mutation does not pile up on the boundaries. */
function reflect(v: number, lo: number, hi: number): number {
  let x = v;
  for (let i = 0; i < 4 && (x < lo || x > hi); i++) {
    if (x < lo) x = lo + (lo - x);
    if (x > hi) x = hi - (x - hi);
  }
  return clamp(x, lo, hi);
}

function mutateValue(v: number, spec: GeneSpec, sigma: number, rng: Rng): number {
  const next = v + rng.gauss() * sigma * (spec.max - spec.min);
  return spec.wraps ? wrapPhase(next) : reflect(next, spec.min, spec.max);
}

/** Per-gene Gaussian mutation plus occasional structural change. Returns a repaired genome. */
export function mutateGenome(parent: Genome, cfg: EvoConfig, rng: Rng, log: string[] = []): Genome {
  const g = cloneGenome(parent);
  let tweaks = 0;
  for (const k of CHASSIS_KEYS) {
    if (rng.bool(cfg.mutationRate)) {
      g.chassis[k] = mutateValue(g.chassis[k], CHASSIS_SPECS[k], cfg.mutationSigma, rng);
      tweaks++;
    }
  }
  if (rng.bool(cfg.mutationRate)) {
    g.frequency = mutateValue(g.frequency, FREQUENCY_SPEC, cfg.mutationSigma, rng);
    tweaks++;
  }
  for (const limb of g.limbs) {
    if (rng.bool(cfg.mutationRate)) {
      limb.attachX = reflect(limb.attachX + rng.gauss() * cfg.mutationSigma * 2, -1, 1);
      tweaks++;
    }
    if (rng.bool(cfg.mutationRate)) {
      limb.attachY = reflect(limb.attachY + rng.gauss() * cfg.mutationSigma * 2, -1, 1);
      tweaks++;
    }
    for (const seg of limb.segments) {
      for (const k of SEGMENT_KEYS) {
        if (rng.bool(cfg.mutationRate)) {
          seg[k] = mutateValue(seg[k], SEGMENT_SPECS[k], cfg.mutationSigma, rng);
          tweaks++;
        }
      }
      if (rng.bool(cfg.mutationRate / 2)) {
        seg.harmonic = seg.harmonic === 1 ? 2 : 1;
        tweaks++;
      }
      if (rng.bool(cfg.mutationRate / 2)) {
        seg.direction = seg.direction === 1 ? -1 : 1;
        tweaks++;
      }
    }
  }
  if (tweaks > 0) log.push(`${tweaks} gene tweak${tweaks === 1 ? '' : 's'}`);

  if (rng.bool(cfg.structuralRate)) {
    const ops: string[] = [];
    if (g.limbs.length < MAX_LIMBS) ops.push('add-limb', 'duplicate-limb');
    if (g.limbs.length > 1) ops.push('remove-limb');
    if (g.limbs.some((l) => l.segments.length < MAX_SEGMENTS)) ops.push('add-segment');
    if (g.limbs.some((l) => l.segments.length > 1)) ops.push('remove-segment');
    const op = rng.pick(ops);
    if (op === 'add-limb') {
      g.limbs.push(randomLimb(rng));
      log.push('added a limb');
    } else if (op === 'duplicate-limb') {
      const src = rng.pick(g.limbs);
      const copy: LimbGene = JSON.parse(JSON.stringify(src));
      copy.attachX = reflect(copy.attachX + rng.range(-0.6, 0.6), -1, 1);
      const shift = rng.range(0, 2 * Math.PI);
      for (const s of copy.segments) s.phase = wrapPhase(s.phase + shift);
      g.limbs.push(copy);
      log.push('duplicated a limb with a phase shift');
    } else if (op === 'remove-limb') {
      g.limbs.splice(rng.int(0, g.limbs.length - 1), 1);
      log.push('removed a limb');
    } else if (op === 'add-segment') {
      const candidates = g.limbs.filter((l) => l.segments.length < MAX_SEGMENTS);
      rng.pick(candidates).segments.push(randomSegment(rng, false));
      log.push('added a distal segment');
    } else if (op === 'remove-segment') {
      const candidates = g.limbs.filter((l) => l.segments.length > 1);
      rng.pick(candidates).segments.pop();
      log.push('removed a distal segment');
    }
  }
  return repairGenome(g);
}

/**
 * Limb-level uniform crossover. Limbs are kept in rear-to-front order, so limb i of one
 * parent is exchanged with limb i of the other: whole functional modules (a limb with its
 * joints and motor pattern) are inherited intact. Chassis genes and base frequency are
 * each taken from one parent.
 */
export function crossoverGenomes(a: Genome, b: Genome, rng: Rng): Genome {
  const child = cloneGenome(a);
  for (const k of CHASSIS_KEYS) child.chassis[k] = rng.bool() ? a.chassis[k] : b.chassis[k];
  child.frequency = rng.bool() ? a.frequency : b.frequency;
  const limbs: LimbGene[] = [];
  const n = Math.max(a.limbs.length, b.limbs.length);
  for (let i = 0; i < n; i++) {
    const fromA = a.limbs[i];
    const fromB = b.limbs[i];
    const pick = rng.bool() ? fromA : fromB;
    if (pick) limbs.push(JSON.parse(JSON.stringify(pick)) as LimbGene);
  }
  if (limbs.length === 0) limbs.push(JSON.parse(JSON.stringify(rng.pick([...a.limbs, ...b.limbs]))) as LimbGene);
  child.limbs = limbs;
  return repairGenome(child);
}

/** Genome + compiled-mechanism validity. Empty array = valid. */
export function validateCandidate(g: Genome): string[] {
  const errors = validateGenome(g);
  if (errors.length) return errors;
  return validatePlan(compileGenome(g));
}

function median(values: number[]): number {
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export interface ExperimentState {
  format: 'artifact-breeder.experiment';
  /** 1 = written by v0.1; 2 = v0.2 (adds robust mode, validation results and cost accounting). */
  formatVersion: 1 | 2 | 3;
  simRuns?: number;
  cost?: number;
  config: EvoConfig;
  sim: SimConfig;
  weights: FitnessWeights;
  generation: number;
  rngState: number;
  population: Individual[];
  history: GenerationStats[];
  lineage: LineageRecord[];
  champion: Individual | null;
  interventions: Intervention[];
}

export class Evolution {
  readonly config: EvoConfig;
  readonly sim: SimConfig;
  readonly weights: FitnessWeights;
  generation = 0;
  population: Individual[] = [];
  history: GenerationStats[] = [];
  champion: Individual | null = null;
  interventions: Intervention[] = [];
  /** Physics runs performed so far and their cost in nominal-evaluation equivalents. */
  simRuns = 0;
  cost = 0;
  private lineage = new Map<string, LineageRecord>();
  private rng: Rng;

  constructor(config: Partial<EvoConfig> = {}, sim: Partial<SimConfig> = {}, weights: Partial<FitnessWeights> = {}) {
    const c = { ...DEFAULT_EVO, ...config };
    c.populationSize = Math.round(clamp(c.populationSize, 4, 64));
    c.generations = Math.round(clamp(c.generations, 1, 500));
    c.eliteCount = Math.round(clamp(c.eliteCount, 0, c.populationSize - 2));
    c.tournamentSize = Math.round(clamp(c.tournamentSize, 2, c.populationSize));
    c.immigrants = Math.round(clamp(c.immigrants, 0, c.populationSize - c.eliteCount - 1));
    c.crossoverRate = clamp(c.crossoverRate, 0, 1);
    c.mutationRate = clamp(c.mutationRate, 0, 1);
    c.mutationSigma = clamp(c.mutationSigma, 0, 1);
    c.structuralRate = clamp(c.structuralRate, 0, 1);
    c.seed = c.seed >>> 0;
    c.adaptive = !!c.adaptive;
    c.robust = !!c.robust || c.adaptive;
    // Elites must come from validated organisms, so at least that many are validated.
    c.validateTop = Math.round(clamp(c.validateTop ?? 4, Math.max(1, c.eliteCount), c.populationSize));
    this.config = c;
    this.sim = resolveSim(sim);
    this.weights = { ...DEFAULT_WEIGHTS, ...weights };
    this.rng = new Rng(c.seed);
    for (let i = 0; i < c.populationSize; i++) {
      this.population.push(this.register(this.makeIndividual(0, i, this.randomValidGenome(), 'random', [], [])));
    }
  }

  private randomValidGenome(): Genome {
    // repairGenome guarantees validity; the loop is a belt-and-braces check.
    for (let attempt = 0; attempt < 50; attempt++) {
      const g = randomGenome(this.rng);
      if (validateCandidate(g).length === 0) return g;
    }
    throw new Error('Could not generate a valid genome in 50 attempts');
  }

  private makeIndividual(generation: number, index: number, genome: Genome, origin: Origin, parents: string[], mutations: string[]): Individual {
    return { id: `g${generation}-${String(index).padStart(2, '0')}`, generation, index, genome, origin, parents, mutations, evaluation: null, validation: null };
  }

  private register(ind: Individual): Individual {
    this.lineage.set(ind.id, {
      id: ind.id,
      generation: ind.generation,
      origin: ind.origin,
      parents: [...ind.parents],
      fitness: ind.evaluation?.fitness ?? null,
      distance: ind.evaluation?.metrics.distance ?? null,
      valid: ind.evaluation?.metrics.valid ?? null,
    });
    return ind;
  }

  /** Index of the next individual that still needs its nominal evaluation, or −1. */
  nextUnevaluated(): number {
    return this.population.findIndex((p) => p.evaluation === null);
  }

  /** Evaluate one individual at the nominal settings (same world, initial conditions and duration for everyone). */
  evaluateIndividual(index: number): Evaluation {
    const ind = this.population[index];
    if (!ind.evaluation) {
      ind.evaluation = evaluateGenome(ind.genome, this.sim, this.weights);
      this.simRuns++;
      this.cost += 1;
      this.register(ind);
    }
    return ind.evaluation;
  }

  /**
   * The score an organism is ranked and selected by. Original mode: nominal fitness.
   * Robust mode: the worst fitness over the nominal and validation runs once the organism
   * has been validated, otherwise its nominal (screening) fitness.
   */
  score(ind: Individual): number {
    if (!ind.evaluation) return -Infinity;
    if (this.config.robust && ind.validation && (ind.validation.complete || this.config.adaptive)) return ind.validation.robustFitness;
    return ind.evaluation.fitness;
  }

  /** True when the organism's score rests on validation, not only on the screening run. */
  isValidated(ind: Individual): boolean {
    return !!ind.validation?.complete;
  }

  /**
   * The physics runs the experiment needs next, in a deterministic order.
   *
   * First every organism gets its nominal run. In robust mode the leading `validateTop`
   * organisms by score are then validated. Validation usually lowers a score, which can
   * bring an unvalidated organism into the leading group; it is validated in turn, until
   * the leading group is validated throughout. Returns an empty list when nothing is left.
   */
  pendingTasks(): EvalTask[] {
    const nominal = this.population.filter((p) => !p.evaluation);
    if (nominal.length) {
      return nominal.map((p) => ({ key: `${p.id}:nominal`, individualId: p.id, condition: 'nominal', genome: p.genome, sim: this.sim, weights: this.weights, cost: 1 }));
    }
    if (!this.config.robust) return [];
    const tasks: EvalTask[] = [];
    for (const ind of this.ranked().slice(0, this.config.validateTop)) {
      if (!ind.evaluation!.metrics.valid || ind.validation?.complete) continue;
      // Cheap physical perturbation first, then solver effort, then timestep refinement.
      const conditions = this.config.adaptive
        ? [VALIDATION_CONDITIONS[2], VALIDATION_CONDITIONS[1], VALIDATION_CONDITIONS[0]]
        : VALIDATION_CONDITIONS;
      if (this.config.adaptive && ind.validation && Object.values(ind.validation.runs).some(e => !e.metrics.valid)) continue;
      for (const cond of conditions) {
        if (ind.validation?.runs[cond.id]) continue;
        const sim = cond.sim(this.sim);
        tasks.push({ key: `${ind.id}:${cond.id}`, individualId: ind.id, condition: cond.id, genome: ind.genome, sim, weights: this.weights, cost: relativeCost(sim, this.sim) });
        if (this.config.adaptive) break;
      }
    }
    return tasks;
  }

  /** Record the result of a task from `pendingTasks`. The order results arrive in does not matter. */
  applyResult(task: EvalTask, evaluation: Evaluation): void {
    if (task.condition !== 'nominal' && !VALIDATION_CONDITIONS.some(c => c.id === task.condition)) throw new Error('Unknown selection condition');
    const ind = this.population.find((p) => p.id === task.individualId);
    if (!ind) return; // the population moved on (stale result from a cancelled run)
    if (task.condition === 'nominal') {
      if (ind.evaluation) return;
      ind.evaluation = evaluation;
    } else {
      if (!ind.evaluation || ind.validation?.runs[task.condition]) return;
      const runs = { ...(ind.validation?.runs ?? {}), [task.condition]: evaluation };
      ind.validation = summarizeValidation(ind.evaluation, runs);
    }
    this.simRuns++;
    this.cost += task.cost;
    this.register(ind);
  }

  /** Run every outstanding task on this thread and record the generation's statistics. */
  evaluateAll(): GenerationStats {
    for (let tasks = this.pendingTasks(); tasks.length; tasks = this.pendingTasks()) {
      for (const task of tasks) this.applyResult(task, evaluateGenome(task.genome, task.sim, task.weights));
    }
    return this.recordStats();
  }

  /** True when no physics run is outstanding for the current generation. */
  get isEvaluated(): boolean {
    return this.pendingTasks().length === 0;
  }

  private isDisqualified(ind: Individual): boolean {
    return !!ind.evaluation && (!ind.evaluation.metrics.valid || (this.config.robust && !!ind.validation && Object.values(ind.validation.runs).some(e=>!e.metrics.valid)));
  }

  /** Population sorted best-first by score (disqualified last; ties broken by id for determinism). */
  ranked(): Individual[] {
    return [...this.population].sort((a, b) => {
      const dq = Number(this.isDisqualified(a)) - Number(this.isDisqualified(b));
      if (dq) return dq;
      const fa = this.score(a);
      const fb = this.score(b);
      return fb - fa || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
  }

  /** Compute (or recompute) statistics for the current generation and update the champion. */
  recordStats(): GenerationStats {
    const robust = this.config.robust;
    const evaluated = this.population.filter((p) => p.evaluation);
    const valid = evaluated.filter((p) => p.evaluation!.metrics.valid);
    const fits = valid.map((p) => p.evaluation!.fitness);
    const bestNominal = [...valid].sort((a, b) => b.evaluation!.fitness - a.evaluation!.fitness || (a.id < b.id ? -1 : 1))[0] ?? null;
    // The champion is the best organism by the score that selection uses. In robust mode
    // only validated organisms qualify: an unvalidated screening score is not a result.
    const candidates = robust ? valid.filter((p) => this.isValidated(p) && !this.isDisqualified(p)) : valid;
    const best = this.ranked().find((p) => candidates.includes(p)) ?? null;
    if (best && (!this.champion || this.score(best) > this.score(this.champion))) {
      this.champion = JSON.parse(JSON.stringify(best)) as Individual;
    }
    const validated = this.population.filter((p) => this.isValidated(p));
    const stats: GenerationStats = {
      generation: this.generation,
      evaluated: evaluated.length,
      disqualified: evaluated.length - valid.length,
      best: fits.length ? Math.max(...fits) : null,
      mean: fits.length ? fits.reduce((s, f) => s + f, 0) / fits.length : null,
      median: fits.length ? median(fits) : null,
      worst: fits.length ? Math.min(...fits) : null,
      bestId: bestNominal?.id ?? null,
      bestDistance: bestNominal?.evaluation?.metrics.distance ?? null,
      diversity: populationDiversity(this.population.map((p) => p.genome)),
      championFitness: this.champion ? this.score(this.champion) : null,
      championId: this.champion?.id ?? null,
      bestRobust: robust && best ? this.score(best) : null,
      validated: validated.length,
      simRuns: this.simRuns,
      cost: this.cost,
    };
    const existing = this.history.findIndex((h) => h.generation === this.generation);
    if (existing >= 0) this.history[existing] = stats;
    else this.history.push(stats);
    return stats;
  }

  private tournament(pool: Individual[]): Individual {
    let best = this.rng.pick(pool);
    for (let i = 1; i < this.config.tournamentSize; i++) {
      const challenger = this.rng.pick(pool);
      if ((!this.isDisqualified(challenger) && this.isDisqualified(best)) || (this.isDisqualified(challenger) === this.isDisqualified(best) && this.score(challenger) > this.score(best))) best = challenger;
    }
    return best;
  }

  /**
   * Replace the population with the next generation. Requires the current generation to be
   * fully evaluated. Elites are copied unchanged and keep their (deterministic) evaluation
   * and, in robust mode, their validation results.
   */
  nextGeneration(): Individual[] {
    if (!this.isEvaluated) throw new Error('Evaluate the current generation before breeding the next one');
    this.recordStats();
    const cfg = this.config;
    const ranked = this.ranked();
    const gen = this.generation + 1;
    const next: Individual[] = [];

    for (let i = 0; i < Math.min(cfg.eliteCount, ranked.length); i++) {
      const elite = ranked[i];
      const copy = this.makeIndividual(gen, next.length, cloneGenome(elite.genome), 'elite', [elite.id], []);
      copy.evaluation = JSON.parse(JSON.stringify(elite.evaluation)) as Evaluation;
      copy.validation = elite.validation ? (JSON.parse(JSON.stringify(elite.validation)) as Validation) : null;
      next.push(copy);
    }
    const breedCount = cfg.populationSize - cfg.immigrants;
    let guard = 0;
    while (next.length < breedCount) {
      const log: string[] = [];
      const p1 = this.tournament(ranked);
      let genome: Genome;
      let origin: Origin;
      let parents: string[];
      if (this.rng.bool(cfg.crossoverRate)) {
        const p2 = this.tournament(ranked);
        genome = crossoverGenomes(p1.genome, p2.genome, this.rng);
        origin = 'crossover';
        parents = p1.id === p2.id ? [p1.id] : [p1.id, p2.id];
        log.push('limb-level crossover');
      } else {
        genome = cloneGenome(p1.genome);
        origin = 'mutation';
        parents = [p1.id];
      }
      genome = mutateGenome(genome, cfg, this.rng, log);
      if (validateCandidate(genome).length > 0) {
        if (++guard > 1000) throw new Error('Variation operators failed to produce a valid genome');
        continue;
      }
      next.push(this.makeIndividual(gen, next.length, genome, origin, parents, log));
    }
    while (next.length < cfg.populationSize) {
      next.push(this.makeIndividual(gen, next.length, this.randomValidGenome(), 'immigrant', [], []));
    }
    this.generation = gen;
    this.population = next;
    for (const ind of next) this.register(ind);
    return next;
  }

  /** Evaluate (if needed), breed and evaluate: one full generational step. */
  stepGeneration(): GenerationStats {
    if (!this.isEvaluated) this.evaluateAll();
    this.nextGeneration();
    return this.evaluateAll();
  }

  /**
   * Add a hand-edited or imported genome to the current population as a new candidate.
   * It is evaluated like any other and may be selected as a parent. The intervention is
   * logged, because the run is then no longer a pure function of its seed.
   */
  inject(genome: Genome, kind: 'edited' | 'imported', parentId: string | null, note: string): Individual {
    const repaired = repairGenome(genome);
    const errors = validateCandidate(repaired);
    if (errors.length) throw new Error(`Genome is not valid: ${errors.join('; ')}`);
    let index = this.population.length;
    while (this.lineage.has(`g${this.generation}-${String(index).padStart(2, '0')}`)) index++;
    const ind = this.makeIndividual(this.generation, index, repaired, kind, parentId ? [parentId] : [], [note]);
    this.population.push(ind);
    this.register(ind);
    this.interventions.push({ generation: this.generation, id: ind.id, kind, note });
    // Nominal run, plus validation if the newcomer lands in the leading group (robust mode).
    this.evaluateAll();
    return ind;
  }

  getLineage(): LineageRecord[] {
    return [...this.lineage.values()];
  }

  /** Ancestry of one individual, following first parents back to generation 0 (oldest first). */
  ancestry(id: string): LineageRecord[] {
    const chain: LineageRecord[] = [];
    const seen = new Set<string>();
    let cur: string | undefined = id;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const rec = this.lineage.get(cur);
      if (!rec) break;
      chain.push(rec);
      cur = rec.parents[0];
    }
    return chain.reverse();
  }

  serialize(): ExperimentState {
    return JSON.parse(
      JSON.stringify({
        format: 'artifact-breeder.experiment',
        formatVersion: 3,
        simRuns: this.simRuns,
        cost: this.cost,
        config: this.config,
        sim: this.sim,
        weights: this.weights,
        generation: this.generation,
        rngState: this.rng.getState(),
        population: this.population,
        history: this.history,
        lineage: this.getLineage(),
        champion: this.champion,
        interventions: this.interventions,
      }),
    ) as ExperimentState;
  }

  /** Restore an experiment exactly, including the random stream position. */
  static restore(state: ExperimentState): Evolution {
    if (!state || state.format !== 'artifact-breeder.experiment') throw new Error('Not an Artifact Breeder experiment file');
    if (state.formatVersion !== 1 && state.formatVersion !== 2 && state.formatVersion !== 3) throw new Error(`Unsupported experiment format version ${String(state.formatVersion)}`);
    // Version 1 files carry v0.1 simulation settings; resolveSim completes them with v0.1
    // behaviour, so a v0.1 experiment continues exactly as it would have in v0.1.
    const evo = new Evolution(state.config, state.sim, state.weights);
    const copy = JSON.parse(JSON.stringify(state)) as ExperimentState;
    for (const ind of copy.population) {
      const errors = validateCandidate(ind.genome);
      if (errors.length) throw new Error(`Experiment contains an invalid genome (${ind.id}): ${errors[0]}`);
    }
    evo.generation = copy.generation;
    evo.population = copy.population;
    evo.history = copy.history;
    evo.champion = copy.champion;
    evo.interventions = copy.interventions ?? [];
    evo.simRuns = copy.simRuns ?? 0;
    evo.cost = copy.cost ?? 0;
    evo.lineage = new Map(copy.lineage.map((r) => [r.id, r]));
    evo.rng.setState(copy.rngState);
    return evo;
  }
}
