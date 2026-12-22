import { describe, expect, it } from 'vitest';
import { deserializeGenome } from '../src/core/genome';
import { compileGenome } from '../src/core/morphology';
import { Evolution } from '../src/core/evolution';
import { DEFAULT_WEIGHTS, evaluateGenome } from '../src/core/fitness';
import { EXPORT_DISCLAIMER, exportCadGeometry, exportExperiment, exportGenome, exportSvg, partOutline } from '../src/core/exports';
import { Archive, ARCHIVE_KEY, MemoryStorage, type StorageLike } from '../src/core/persistence';
import { EXAMPLE_EXPERIMENTS } from '../src/core/examples';
import { FAST_SIM, genomes, simpleBiped } from './helpers';

describe('genome export', () => {
  it('re-imports to exactly the same genome and records units and a disclaimer', () => {
    for (const g of genomes(30, 71)) {
      const ev = evaluateGenome(g, FAST_SIM, DEFAULT_WEIGHTS);
      const file = exportGenome(g, 'Test', ev, { seed: 1 });
      const text = JSON.stringify(file);
      expect(deserializeGenome(text)).toEqual(g);
      expect(file.units.length).toBe('m');
      expect(file.disclaimer).toBe(EXPORT_DISCLAIMER);
      expect(file.summary.joints).toBe(g.limbs.reduce((n, l) => n + l.segments.length, 0));
      expect(JSON.parse(text).evaluation).toEqual(JSON.parse(JSON.stringify(ev)));
    }
  });

  it('a re-imported genome evaluates to the exported result', () => {
    const g = genomes(1, 72)[0];
    const ev = evaluateGenome(g, FAST_SIM, DEFAULT_WEIGHTS);
    const back = deserializeGenome(JSON.stringify(exportGenome(g, 'x', ev)));
    expect(evaluateGenome(back, FAST_SIM, DEFAULT_WEIGHTS)).toEqual(ev);
  });
});

describe('SVG and geometry export consistency', () => {
  it('draws one outline per part and one marker per joint', () => {
    for (const g of genomes(30, 73)) {
      const plan = compileGenome(g);
      const svg = exportSvg(g, 'Test <&> "name"');
      expect(svg.startsWith('<?xml')).toBe(true);
      expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
      expect((svg.match(/<polygon /g) ?? []).length).toBe(plan.parts.length);
      expect((svg.match(/<circle /g) ?? []).length).toBe(plan.joints.length);
      expect(svg).toContain('not a fabrication-ready assembly');
      expect(svg).toContain('Test &lt;&amp;&gt; &quot;name&quot;');
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      // Balanced tags for the elements we emit as containers.
      expect((svg.match(/<g /g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length);
    }
  });

  it('exports geometry in millimetres that matches the simulated build plan', () => {
    for (const g of genomes(30, 74)) {
      const plan = compileGenome(g);
      const cad = exportCadGeometry(g, 'Test');
      expect(cad.status).toBe('geometry-only');
      expect(cad.parts.length).toBe(plan.parts.length);
      expect(cad.joints.length).toBe(plan.joints.length);
      expect(cad.totalMassKg).toBeCloseTo(plan.totalMass, 3);
      cad.parts.forEach((p, i) => {
        expect(p.centerMm[0]).toBeCloseTo(plan.parts[i].x * 1000, 0);
        expect(p.centerMm[1]).toBeCloseTo(plan.parts[i].y * 1000, 0);
        expect(p.lengthMm).toBeCloseTo(plan.parts[i].length * 1000, 0);
        expect(p.thicknessMm).toBeCloseTo(plan.parts[i].width * 1000, 0);
        expect(p.outlineMm.length).toBeGreaterThanOrEqual(4);
      });
      const ids = new Set(cad.parts.map((p) => p.id));
      expect(ids.size).toBe(cad.parts.length);
      cad.joints.forEach((j, i) => {
        expect(ids.has(j.parent)).toBe(true);
        expect(ids.has(j.child)).toBe(true);
        expect(j.positionMm[0]).toBeCloseTo(plan.joints[i].x * 1000, 0);
        expect(j.positionMm[1]).toBeCloseTo(plan.joints[i].y * 1000, 0);
        expect(j.limitsDeg[0]).toBeLessThan(j.limitsDeg[1]);
        expect(j.motor.maxTorqueNm).toBeCloseTo(plan.joints[i].gene.maxTorque, 3);
        expect(j.motor.peakPowerW).toBeCloseTo(plan.joints[i].gene.maxTorque * plan.joints[i].gene.maxSpeed, 0);
      });
      expect(cad.boundsMm.minY).toBeCloseTo(10, 0); // 1 cm spawn clearance
    }
  });

  it('outlines enclose the area the mass model uses', () => {
    const shoelace = (pts: [number, number][]) => Math.abs(pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * y, 0)) / 2;
    const plan = compileGenome(simpleBiped());
    for (const p of plan.parts) {
      const area = shoelace(partOutline(p, 64));
      expect(area).toBeCloseTo(p.area, 3);
    }
  });
});

describe('experiment export', () => {
  it('contains configuration, full history, population and lineage', () => {
    const evo = new Evolution({ seed: 5, populationSize: 6, generations: 2 }, FAST_SIM);
    evo.evaluateAll();
    evo.stepGeneration();
    evo.stepGeneration();
    const file = exportExperiment(evo.serialize());
    const parsed = JSON.parse(JSON.stringify(file));
    expect(parsed.format).toBe('artifact-breeder.experiment');
    expect(parsed.config.seed).toBe(5);
    expect(parsed.history.length).toBe(3);
    expect(parsed.population.length).toBe(6);
    expect(parsed.lineage.length).toBe(18);
    expect(parsed.sim.dt).toBe(FAST_SIM.dt);
    expect(parsed.simParameterDocs.dt.unit).toBe('s');
    expect(parsed.reproducibility).toMatch(/same seed/);
    // The export restores to an experiment that continues exactly like the original.
    const restored = Evolution.restore(parsed);
    restored.stepGeneration();
    evo.stepGeneration();
    expect(restored.serialize()).toEqual(evo.serialize());
  });

  it('says so when a run includes manual interventions', () => {
    const evo = new Evolution({ seed: 5, populationSize: 6 }, FAST_SIM);
    evo.evaluateAll();
    evo.inject(simpleBiped(), 'edited', null, 'manual');
    expect(exportExperiment(evo.serialize()).reproducibility).toMatch(/manual interventions/);
  });

  it('rejects files that are not experiments', () => {
    expect(() => Evolution.restore({ format: 'something-else' } as never)).toThrow(/Not an Artifact Breeder experiment/);
  });

  it('ships at least three distinct, valid example experiments', () => {
    expect(EXAMPLE_EXPERIMENTS.length).toBeGreaterThanOrEqual(3);
    const keys = new Set(EXAMPLE_EXPERIMENTS.map((e) => `${e.config.seed}|${JSON.stringify(e.weights)}|${e.sim.terrain}|${e.config.robust}|${e.sim.velocityIterations}`));
    expect(keys.size).toBe(EXAMPLE_EXPERIMENTS.length);
    for (const ex of EXAMPLE_EXPERIMENTS) {
      const evo = new Evolution(ex.config, ex.sim, ex.weights);
      expect(evo.population.length).toBe(ex.config.populationSize);
      expect(ex.config.generations).toBeGreaterThanOrEqual(10);
    }
  });
});

describe('archive save/load integrity', () => {
  const makeEntry = (seed: number) => {
    const evo = new Evolution({ seed, populationSize: 6, generations: 1 }, FAST_SIM);
    evo.evaluateAll();
    evo.stepGeneration();
    const ind = evo.ranked()[0];
    return {
      name: `Artifact ${seed}`,
      note: '',
      genome: ind.genome,
      evaluation: ind.evaluation,
      sim: evo.sim,
      weights: evo.weights,
      evoConfig: evo.config,
      seed: evo.config.seed,
      generation: ind.generation,
      individualId: ind.id,
      origin: ind.origin,
      ancestry: evo.ancestry(ind.id),
      history: evo.history,
      interventions: evo.interventions,
    };
  };

  it('reloads exactly what was saved', () => {
    const storage = new MemoryStorage();
    const a = new Archive(storage);
    const saved = a.add({ ...makeEntry(1), savedAt: '2026-01-01T00:00:00.000Z' });
    a.add({ ...makeEntry(2), savedAt: '2026-01-02T00:00:00.000Z' });
    const b = new Archive(storage);
    expect(b.list()).toEqual(a.list());
    const again = b.get(saved.id)!;
    expect(again.genome).toEqual(saved.genome);
    expect(again.seed).toBe(1);
    expect(again.history.length).toBe(2);
    // A reloaded artifact still reproduces its recorded performance.
    expect(evaluateGenome(again.genome, again.sim, again.weights)).toEqual(again.evaluation);
  });

  it('renames, deletes and persists those changes', () => {
    const storage = new MemoryStorage();
    const a = new Archive(storage);
    const one = a.add(makeEntry(3));
    const two = a.add(makeEntry(4));
    a.rename(one.id, '  Renamed  ');
    a.remove(two.id);
    const b = new Archive(storage);
    expect(b.list().map((x) => x.name)).toEqual(['Renamed']);
  });

  it('exports and imports between archives without duplicating entries', () => {
    const a = new Archive(new MemoryStorage());
    a.add(makeEntry(5));
    a.add(makeEntry(6));
    const text = a.exportAll();
    const b = new Archive(new MemoryStorage());
    expect(b.importAll(text)).toBe(2);
    expect(b.importAll(text)).toBe(0);
    expect(b.list().map((x) => x.genome)).toEqual(expect.arrayContaining(a.list().map((x) => x.genome)));
    expect(() => b.importAll('{"format":"nope"}')).toThrow(/Could not read archive/);
  });

  it('survives corrupted or unavailable storage', () => {
    const corrupted = new MemoryStorage();
    corrupted.setItem(ARCHIVE_KEY, '{{{ not json');
    const a = new Archive(corrupted);
    expect(a.list()).toEqual([]);
    expect(a.persistent).toBe(false);

    const throwing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    const b = new Archive(throwing);
    b.add(makeEntry(7));
    expect(b.list().length).toBe(1);
    expect(b.persistent).toBe(false);

    const none = new Archive(null);
    none.add(makeEntry(8));
    expect(none.list().length).toBe(1);
    expect(none.persistent).toBe(false);
  });
});
