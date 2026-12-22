/** Robust (two-stage) evolution: screening at nominal settings, validation of the leaders. */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Evolution, type EvalTask, type EvoConfig } from '../src/core/evolution';
import { DEFAULT_WEIGHTS, evaluateGenome } from '../src/core/fitness';
import { HELD_OUT, VALIDATION_CONDITIONS, summarizeValidation, unpoweredTwin } from '../src/core/integrity';
import { DEFAULT_SIM } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { FAST_SIM } from './helpers';

const ROBUST: Partial<EvoConfig> = { populationSize: 8, generations: 3, eliteCount: 2, immigrants: 1, robust: true, validateTop: 3, seed: 11 };
const validationIds = VALIDATION_CONDITIONS.map((c) => c.id);

function runRobust(seed = 11, generations = 3) {
  const evo = new Evolution({ ...ROBUST, seed }, FAST_SIM);
  const conditions = new Set<string>();
  const drain = () => {
    for (let tasks = evo.pendingTasks(); tasks.length; tasks = evo.pendingTasks()) {
      for (const t of tasks) {
        conditions.add(t.condition);
        evo.applyResult(t, evaluateGenome(t.genome, t.sim, t.weights));
      }
    }
    evo.recordStats();
  };
  drain();
  const snapshots = [evo.serialize()];
  for (let g = 0; g < generations; g++) {
    evo.nextGeneration();
    drain();
    snapshots.push(evo.serialize());
  }
  return { evo, conditions, snapshots };
}

describe('robust evaluation', () => {
  const { evo, conditions, snapshots } = runRobust();

  it('screens everyone at nominal settings, then validates only the leaders', () => {
    for (const s of snapshots) {
      expect(s.population.every((p) => p.evaluation !== null)).toBe(true);
      const validated = s.population.filter((p) => p.validation?.complete);
      expect(validated.length).toBeGreaterThanOrEqual(1);
      expect(validated.length).toBeLessThan(s.population.length);
      for (const p of validated) expect(Object.keys(p.validation!.runs).sort()).toEqual([...validationIds].sort());
    }
  });

  it('never optimises against the held-out test', () => {
    expect([...conditions].sort()).toEqual(['nominal', ...validationIds].sort());
    expect(conditions.has(HELD_OUT.id)).toBe(false);
  });

  it('leaves the leading group fully validated, so no unvalidated score outranks a validated one near the top', () => {
    const ranked = evo.ranked();
    const k = evo.config.validateTop;
    for (const ind of ranked.slice(0, k)) {
      if (ind.evaluation!.metrics.valid) expect(evo.isValidated(ind)).toBe(true);
    }
    expect(evo.pendingTasks()).toEqual([]);
    expect(evo.isEvaluated).toBe(true);
  });

  it('scores a validated organism by its worst run and never above its nominal fitness', () => {
    for (const s of snapshots) {
      for (const p of s.population.filter((x) => x.validation?.complete)) {
        const v = p.validation!;
        const fits = [p.evaluation!.fitness, ...validationIds.map((id) => v.runs[id].fitness)];
        const anyDq = !p.evaluation!.metrics.valid || validationIds.some((id) => !v.runs[id].metrics.valid);
        expect(v.robustFitness).toBe(anyDq ? -100 : Math.min(...fits));
        expect(v.robustFitness).toBeLessThanOrEqual(p.evaluation!.fitness);
        expect(v).toEqual(summarizeValidation(p.evaluation!, v.runs));
      }
    }
  });

  it('validation runs are honest re-simulations under the stated conditions', () => {
    const ind = evo.population.find((p) => p.validation?.complete)!;
    for (const c of VALIDATION_CONDITIONS) {
      const again = evaluateGenome(ind.genome, c.sim(evo.sim), evo.weights);
      expect(JSON.parse(JSON.stringify(again))).toEqual(ind.validation!.runs[c.id]);
    }
  });

  it('copies elites with their validation and keeps a validated champion', () => {
    for (let g = 1; g < snapshots.length; g++) {
      const elites = snapshots[g].population.filter((p) => p.origin === 'elite');
      expect(elites.length).toBe(2);
      for (const e of elites) {
        expect(e.validation?.complete).toBe(true);
        const parent = snapshots[g - 1].population.find((p) => p.id === e.parents[0])!;
        expect(e.validation).toEqual(parent.validation);
        expect(e.genome).toEqual(parent.genome);
      }
    }
    expect(evo.champion!.validation?.complete).toBe(true);
    const champs = evo.history.map((h) => h.championFitness!);
    for (let i = 1; i < champs.length; i++) expect(champs[i]).toBeGreaterThanOrEqual(champs[i - 1]);
    expect(evo.history[evo.history.length - 1].championFitness).toBe(evo.champion!.validation!.robustFitness);
  });

  it('accounts for every physics run and its cost', () => {
    const last = evo.history[evo.history.length - 1];
    expect(last.simRuns).toBe(evo.simRuns);
    expect(last.cost).toBeCloseTo(evo.cost, 9);
    // Each validated organism costs 2 + 163/99 + 1 nominal-evaluation equivalents on top of its screening run.
    const perValidation = 2 + 163 / 99 + 1;
    const nominalRuns = 8 + 3 * 6; // elites are not re-run
    const validations = (evo.simRuns - nominalRuns) / 3;
    expect(Number.isInteger(validations)).toBe(true);
    expect(evo.cost).toBeCloseTo(nominalRuns + validations * perValidation, 6);
    expect(evo.cost).toBeGreaterThan(nominalRuns);
  });

  it('is reproducible, and independent of the order in which results arrive', () => {
    expect(runRobust().snapshots).toEqual(snapshots);
    const shuffled = new Evolution({ ...ROBUST }, FAST_SIM);
    const rng = new Rng(5);
    const drain = () => {
      for (let tasks = shuffled.pendingTasks(); tasks.length; tasks = shuffled.pendingTasks()) {
        const results: [EvalTask, ReturnType<typeof evaluateGenome>][] = tasks.map((t) => [t, evaluateGenome(t.genome, t.sim, t.weights)]);
        for (let i = results.length - 1; i > 0; i--) {
          const j = rng.int(0, i);
          [results[i], results[j]] = [results[j], results[i]];
        }
        for (const [t, e] of results) shuffled.applyResult(t, e);
      }
      shuffled.recordStats();
    };
    drain();
    for (let g = 0; g < 3; g++) {
      shuffled.nextGeneration();
      drain();
    }
    const a = shuffled.serialize();
    const b = snapshots[snapshots.length - 1];
    expect(a.population).toEqual(b.population);
    expect(a.history.map((h) => [h.best, h.bestRobust, h.championFitness, h.validated])).toEqual(b.history.map((h) => [h.best, h.bestRobust, h.championFitness, h.validated]));
  });

  it('ignores duplicate and stale results', () => {
    const e = new Evolution({ ...ROBUST, seed: 3 }, FAST_SIM);
    const [task] = e.pendingTasks();
    const result = evaluateGenome(task.genome, task.sim, task.weights);
    e.applyResult(task, result);
    e.applyResult(task, result);
    e.applyResult({ ...task, individualId: 'g9-99' }, result);
    expect(e.simRuns).toBe(1);
    expect(e.cost).toBe(1);
  });

  it('saves and restores mid-run and continues identically', () => {
    const half = runRobust(11, 1).evo;
    const resumed = Evolution.restore(JSON.parse(JSON.stringify(half.serialize())));
    expect(resumed.config.robust).toBe(true);
    for (let g = 0; g < 2; g++) resumed.stepGeneration();
    expect(resumed.serialize()).toEqual(snapshots[snapshots.length - 1]);
  });

  it('validates a hand-edited organism when it enters the leading group', () => {
    const e = runRobust(11, 0).evo;
    const best = e.ranked()[0];
    const added = e.inject(best.genome, 'edited', best.id, 'copy of the leader');
    expect(added.evaluation).not.toBeNull();
    expect(e.pendingTasks()).toEqual([]);
    expect(e.isValidated(added)).toBe(true);
  });
});

describe('the original objective stays available and unchanged', () => {
  it('robust mode off: one run per organism, score equals nominal fitness, no validation', () => {
    const evo = new Evolution({ populationSize: 8, seed: 11, robust: false, validateTop: 7 }, FAST_SIM);
    evo.evaluateAll();
    evo.stepGeneration();
    expect(evo.population.every((p) => !p.validation)).toBe(true);
    for (const p of evo.population) expect(evo.score(p)).toBe(p.evaluation!.fitness);
    expect(evo.simRuns).toBe(8 + 6);
    expect(evo.cost).toBe(14);
    expect(evo.history[1].bestRobust).toBeNull();
  });

  it('the validateTop setting has no effect when robust mode is off', () => {
    const run = (validateTop: number) => {
      const evo = new Evolution({ populationSize: 8, seed: 21, robust: false, validateTop }, FAST_SIM);
      evo.evaluateAll();
      for (let g = 0; g < 2; g++) evo.stepGeneration();
      return evo.population.map((p) => p.genome);
    };
    expect(run(2)).toEqual(run(6));
  });

  it('both modes start from the same random population for the same seed', () => {
    const a = new Evolution({ seed: 5, robust: false }, FAST_SIM).population.map((p) => p.genome);
    const b = new Evolution({ seed: 5, robust: true }, FAST_SIM).population.map((p) => p.genome);
    expect(a).toEqual(b);
  });

  it('keeps at least as many validated organisms as elites', () => {
    expect(new Evolution({ eliteCount: 5, validateTop: 1, robust: true }, FAST_SIM).config.validateTop).toBe(5);
    expect(new Evolution({ validateTop: 999, robust: true }, FAST_SIM).config.validateTop).toBe(16);
  });
});

describe('robust scoring does not reward standing still', () => {
  const championA = JSON.parse(fs.readFileSync('baseline/v0.1/experiments/A-go-far.champion.genome.json', 'utf8')).genome;
  const score = (genome: typeof championA) => {
    const nominal = evaluateGenome(genome, DEFAULT_SIM, DEFAULT_WEIGHTS);
    const runs = Object.fromEntries(VALIDATION_CONDITIONS.map((c) => [c.id, evaluateGenome(genome, c.sim(DEFAULT_SIM), DEFAULT_WEIGHTS)]));
    return summarizeValidation(nominal, runs);
  };

  it('a real mover keeps a robust score far above a stationary organism', () => {
    const mover = score(championA);
    const still = score(unpoweredTwin(championA));
    expect(Math.abs(still.robustFitness)).toBeLessThan(0.5);
    expect(mover.robustFitness).toBeGreaterThan(8);
    expect(mover.robustFitness).toBeGreaterThan(still.robustFitness + 5);
    expect(mover.retained!).toBeGreaterThan(0.8);
  });
});
