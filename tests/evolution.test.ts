import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { MAX_LIMBS, genomeDistance, validateGenome } from '../src/core/genome';
import { DEFAULT_EVO, Evolution, crossoverGenomes, mutateGenome, validateCandidate, type EvoConfig } from '../src/core/evolution';
import { DQ_FITNESS, DEFAULT_WEIGHTS, evaluateGenome, fitnessTerms, scoreMetrics, type FitnessWeights } from '../src/core/fitness';
import type { Metrics } from '../src/core/physics';
import { FAST_SIM, genomes, simpleBiped } from './helpers';

const SMALL: Partial<EvoConfig> = { populationSize: 8, generations: 3, eliteCount: 2, immigrants: 1 };

describe('mutation', () => {
  it('always returns a valid mechanism, over 400 mutations', () => {
    const rng = new Rng(5);
    let g = genomes(1, 8)[0];
    for (let i = 0; i < 400; i++) {
      g = mutateGenome(g, { ...DEFAULT_EVO, mutationRate: 0.4, mutationSigma: 0.5, structuralRate: 0.8 }, rng);
      expect(validateCandidate(g)).toEqual([]);
      expect(g.limbs.length).toBeGreaterThanOrEqual(1);
      expect(g.limbs.length).toBeLessThanOrEqual(MAX_LIMBS);
    }
  });

  it('is the identity when all rates are zero and changes the genome otherwise', () => {
    const g = genomes(1, 9)[0];
    const same = mutateGenome(g, { ...DEFAULT_EVO, mutationRate: 0, structuralRate: 0 }, new Rng(1));
    expect(same).toEqual(g);
    const changed = mutateGenome(g, { ...DEFAULT_EVO, mutationRate: 1, structuralRate: 0 }, new Rng(1));
    expect(genomeDistance(g, changed)).toBeGreaterThan(0);
    expect(g).toEqual(genomes(1, 9)[0]); // the parent is not modified
  });

  it('changes morphology, not just parameters, under structural mutation', () => {
    const rng = new Rng(3);
    const g = simpleBiped();
    const shapes = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const m = mutateGenome(g, { ...DEFAULT_EVO, mutationRate: 0, structuralRate: 1 }, rng);
      shapes.add(m.limbs.map((l) => l.segments.length).join(','));
    }
    expect(shapes.size).toBeGreaterThanOrEqual(4);
  });

  it('is reproducible for a given random state and logs what it did', () => {
    const g = genomes(1, 10)[0];
    const cfg = { ...DEFAULT_EVO, mutationRate: 0.5, structuralRate: 1 };
    const logA: string[] = [];
    const logB: string[] = [];
    expect(mutateGenome(g, cfg, new Rng(77), logA)).toEqual(mutateGenome(g, cfg, new Rng(77), logB));
    expect(logA).toEqual(logB);
    expect(logA.length).toBeGreaterThan(0);
  });
});

describe('crossover', () => {
  it('builds children only from parental limbs and chassis genes', () => {
    const rng = new Rng(12);
    const pool = genomes(20, 14);
    for (let i = 0; i < 200; i++) {
      const a = rng.pick(pool);
      const b = rng.pick(pool);
      const child = crossoverGenomes(a, b, rng);
      expect(validateCandidate(child)).toEqual([]);
      const parentLimbs = [...a.limbs, ...b.limbs].map((l) => JSON.stringify(l));
      for (const limb of child.limbs) expect(parentLimbs).toContain(JSON.stringify(limb));
      for (const k of ['length', 'height', 'density', 'friction'] as const) expect([a.chassis[k], b.chassis[k]]).toContain(child.chassis[k]);
      expect([a.frequency, b.frequency]).toContain(child.frequency);
    }
  });

  it('returns the parent when both parents are the same genome', () => {
    const g = genomes(1, 15)[0];
    expect(crossoverGenomes(g, g, new Rng(2))).toEqual(g);
  });

  it('actually mixes two different parents', () => {
    const [a, b] = genomes(2, 16);
    const rng = new Rng(4);
    const children = Array.from({ length: 40 }, () => crossoverGenomes(a, b, rng));
    const mixed = children.filter((c) => genomeDistance(c, a) > 0 && genomeDistance(c, b) > 0);
    expect(mixed.length).toBeGreaterThan(0);
  });
});

describe('fitness calculation', () => {
  const metrics: Metrics = {
    valid: true,
    dqReason: null,
    distance: 4,
    distanceLate: 1.5,
    energy: 981,
    mass: 10,
    costOfTransport: 2.5,
    uprightFraction: 0.75,
    meanSpeed: 0.4,
    peakSpeed: 3,
    maxComHeight: 0.5,
    settleDrift: 0,
    segments: 5,
    steps: 1440,
    simTime: 12,
  };
  const w: FitnessWeights = { distance: 1, sustained: 0.5, upright: 2, energy: 0.1, complexity: 0.2 };

  it('matches a hand calculation term by term', () => {
    // E/(m·g) = 981 / (10 · 9.81) = 10 m
    const t = fitnessTerms(metrics, w, 9.81);
    expect(t.distance).toBeCloseTo(4, 12);
    expect(t.sustained).toBeCloseTo(0.75, 12);
    expect(t.upright).toBeCloseTo(-0.5, 12);
    expect(t.energy).toBeCloseTo(-1, 12);
    expect(t.complexity).toBeCloseTo(-1, 12);
    expect(scoreMetrics(metrics, w, 9.81).fitness).toBeCloseTo(4 + 0.75 - 0.5 - 1 - 1, 12);
  });

  it('gives disqualified runs the fixed penalty regardless of their numbers', () => {
    const e = scoreMetrics({ ...metrics, valid: false, dqReason: 'test', distance: 999 }, w, 9.81);
    expect(e.fitness).toBe(DQ_FITNESS);
  });

  it('scores backwards motion negatively and responds to the weights', () => {
    expect(scoreMetrics({ ...metrics, distance: -4, distanceLate: -1.5 }, w, 9.81).fitness).toBeLessThan(0);
    const noEnergy = scoreMetrics(metrics, { ...w, energy: 0 }, 9.81).fitness;
    expect(noEnergy - scoreMetrics(metrics, w, 9.81).fitness).toBeCloseTo(1, 12);
  });

  it('cannot be won by spawning further forward: displacement is measured after settling', () => {
    const g = simpleBiped();
    g.limbs.forEach((l) => l.segments.forEach((s) => (s.amplitude = 0)));
    const back = evaluateGenome({ ...g, limbs: g.limbs.map((l) => ({ ...l, attachX: -1 })) }, FAST_SIM, DEFAULT_WEIGHTS);
    const front = evaluateGenome({ ...g, limbs: g.limbs.map((l) => ({ ...l, attachX: 1 })) }, FAST_SIM, DEFAULT_WEIGHTS);
    expect(Math.abs(back.metrics.distance)).toBeLessThan(0.05);
    expect(Math.abs(front.metrics.distance)).toBeLessThan(0.05);
  });

  it('is deterministic: the same genome evaluates to bit-identical results', () => {
    for (const g of genomes(10, 61)) {
      const a = evaluateGenome(g, FAST_SIM, DEFAULT_WEIGHTS);
      const b = evaluateGenome(g, FAST_SIM, DEFAULT_WEIGHTS);
      expect(a).toEqual(b);
    }
  });
});

describe('seeded reproducibility', () => {
  it('reproduces an entire experiment from its seed', () => {
    const run = (seed: number) => {
      const evo = new Evolution({ ...SMALL, seed }, FAST_SIM);
      evo.evaluateAll();
      for (let i = 0; i < 3; i++) evo.stepGeneration();
      return evo.serialize();
    };
    const a = run(2024);
    const b = run(2024);
    const c = run(2025);
    expect(a).toEqual(b);
    expect(JSON.stringify(a.history)).not.toBe(JSON.stringify(c.history));
    expect(a.population.map((p) => p.genome)).not.toEqual(c.population.map((p) => p.genome));
  });

  it('produces a different initial population for a different seed, identical for the same', () => {
    const a = new Evolution({ seed: 1 }, FAST_SIM).population.map((p) => p.genome);
    const b = new Evolution({ seed: 1 }, FAST_SIM).population.map((p) => p.genome);
    const c = new Evolution({ seed: 2 }, FAST_SIM).population.map((p) => p.genome);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('continues identically after save and restore mid-run', () => {
    const straight = new Evolution({ ...SMALL, seed: 9 }, FAST_SIM);
    straight.evaluateAll();
    for (let i = 0; i < 4; i++) straight.stepGeneration();

    const first = new Evolution({ ...SMALL, seed: 9 }, FAST_SIM);
    first.evaluateAll();
    for (let i = 0; i < 2; i++) first.stepGeneration();
    const resumed = Evolution.restore(JSON.parse(JSON.stringify(first.serialize())));
    for (let i = 0; i < 2; i++) resumed.stepGeneration();

    expect(resumed.serialize()).toEqual(straight.serialize());
  });
});

describe('evolutionary bookkeeping', () => {
  const evo = new Evolution({ ...SMALL, seed: 31, generations: 5 }, FAST_SIM);
  evo.evaluateAll();
  const snapshots = [evo.serialize()];
  for (let i = 0; i < 5; i++) {
    evo.stepGeneration();
    snapshots.push(evo.serialize());
  }

  it('starts from a valid, fully random population of the configured size', () => {
    const fresh = new Evolution({ seed: 3 }, FAST_SIM);
    expect(fresh.population.length).toBe(16);
    expect(fresh.config.generations).toBe(10);
    for (const p of fresh.population) {
      expect(p.origin).toBe('random');
      expect(validateGenome(p.genome)).toEqual([]);
      expect(p.evaluation).toBeNull();
    }
  });

  it('keeps the population size constant and ids unique', () => {
    const ids = new Set<string>();
    for (const s of snapshots) {
      expect(s.population.length).toBe(8);
      for (const p of s.population) {
        expect(ids.has(p.id)).toBe(false);
        ids.add(p.id);
        expect(p.evaluation).not.toBeNull();
      }
    }
  });

  it('records one history entry per generation with correct statistics', () => {
    const last = snapshots[snapshots.length - 1];
    expect(last.history.map((h) => h.generation)).toEqual([0, 1, 2, 3, 4, 5]);
    snapshots.forEach((s, gen) => {
      const stats = s.history[gen];
      const fits = s.population.filter((p) => p.evaluation!.metrics.valid).map((p) => p.evaluation!.fitness).sort((x, y) => x - y);
      expect(stats.evaluated).toBe(8);
      expect(stats.disqualified).toBe(8 - fits.length);
      expect(stats.best).toBeCloseTo(fits[fits.length - 1], 12);
      expect(stats.worst).toBeCloseTo(fits[0], 12);
      expect(stats.mean).toBeCloseTo(fits.reduce((a, b) => a + b, 0) / fits.length, 12);
      const mid = fits.length / 2;
      const median = fits.length % 2 ? fits[Math.floor(mid)] : (fits[mid - 1] + fits[mid]) / 2;
      expect(stats.median).toBeCloseTo(median, 12);
    });
  });

  it('copies elites unchanged, so the best individual is never lost', () => {
    for (let gen = 1; gen < snapshots.length; gen++) {
      const prev = snapshots[gen - 1];
      const cur = snapshots[gen];
      const prevBest = [...prev.population].sort((a, b) => b.evaluation!.fitness - a.evaluation!.fitness).slice(0, 2);
      const elites = cur.population.filter((p) => p.origin === 'elite');
      expect(elites.length).toBe(2);
      elites.forEach((e, i) => {
        expect(e.genome).toEqual(prevBest[i].genome);
        expect(e.evaluation!.fitness).toBe(prevBest[i].evaluation!.fitness);
        expect(e.parents).toEqual([prevBest[i].id]);
        // The carried-over score is what a fresh evaluation gives.
        expect(evaluateGenome(e.genome, FAST_SIM, cur.weights).fitness).toBe(e.evaluation!.fitness);
      });
      expect(cur.history[gen].best!).toBeGreaterThanOrEqual(prev.history[gen - 1].best!);
    }
  });

  it('tracks a best-so-far champion that never decreases', () => {
    const champs = snapshots[snapshots.length - 1].history.map((h) => h.championFitness!);
    for (let i = 1; i < champs.length; i++) expect(champs[i]).toBeGreaterThanOrEqual(champs[i - 1]);
    expect(evo.champion!.evaluation!.fitness).toBe(champs[champs.length - 1]);
  });

  it('records lineage for every individual, with parents that exist', () => {
    const lineage = new Map(evo.getLineage().map((r) => [r.id, r]));
    expect(lineage.size).toBe(8 * 6);
    for (const rec of lineage.values()) {
      for (const parent of rec.parents) {
        expect(lineage.has(parent)).toBe(true);
        expect(lineage.get(parent)!.generation).toBe(rec.generation - 1);
      }
      if (rec.origin === 'random' || rec.origin === 'immigrant') expect(rec.parents).toEqual([]);
      else expect(rec.parents.length).toBeGreaterThan(0);
    }
    const chain = evo.ancestry(evo.population[0].id);
    expect(chain[chain.length - 1].id).toBe(evo.population[0].id);
    for (let i = 1; i < chain.length; i++) expect(chain[i].generation).toBe(chain[i - 1].generation + 1);
  });

  it('really changes the mechanisms from one generation to the next', () => {
    const first = snapshots[0].population.map((p) => JSON.stringify(p.genome));
    const last = snapshots[snapshots.length - 1].population.map((p) => JSON.stringify(p.genome));
    const novel = last.filter((g) => !first.includes(g));
    expect(novel.length).toBeGreaterThanOrEqual(5);
  });

  it('includes the configured number of random immigrants', () => {
    for (let gen = 1; gen < snapshots.length; gen++) {
      expect(snapshots[gen].population.filter((p) => p.origin === 'immigrant').length).toBe(1);
    }
  });

  it('refuses to breed before the generation is evaluated', () => {
    const fresh = new Evolution({ ...SMALL, seed: 4 }, FAST_SIM);
    expect(() => fresh.nextGeneration()).toThrow(/Evaluate/);
  });

  it('logs hand-edited genomes as interventions and evaluates them', () => {
    const e = new Evolution({ ...SMALL, seed: 6 }, FAST_SIM);
    e.evaluateAll();
    const added = e.inject(simpleBiped(), 'edited', e.population[0].id, 'test edit');
    expect(added.evaluation).not.toBeNull();
    expect(added.origin).toBe('edited');
    expect(e.population.length).toBe(9);
    expect(e.interventions).toEqual([{ generation: 0, id: added.id, kind: 'edited', note: 'test edit' }]);
    expect(new Set(e.population.map((p) => p.id)).size).toBe(9);
    e.stepGeneration();
    expect(e.population.length).toBe(8);
    const bad = simpleBiped();
    bad.limbs = [];
    // Invalid input is repaired into a valid mechanism rather than entering as-is.
    expect(validateGenome(e.inject(bad, 'imported', null, 'bad').genome)).toEqual([]);
  });

  it('sanitises unreasonable configuration values', () => {
    const e = new Evolution({ populationSize: 1000, eliteCount: 999, tournamentSize: 0, crossoverRate: 5, seed: -1 }, FAST_SIM);
    expect(e.config.populationSize).toBe(64);
    expect(e.config.eliteCount).toBeLessThanOrEqual(62);
    expect(e.config.tournamentSize).toBeGreaterThanOrEqual(2);
    expect(e.config.crossoverRate).toBe(1);
    expect(e.config.seed).toBeGreaterThanOrEqual(0);
  });
});
