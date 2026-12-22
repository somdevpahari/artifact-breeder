/**
 * Regression tests for the v0.2 physics-integrity work. Each physics change made in v0.2
 * has a test here that fails on the v0.1 behaviour it replaced, and the v0.1 behaviour
 * itself is pinned so historical results stay reproducible.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { diagnose } from '../src/core/diagnostics';
import { Evolution, type ExperimentState } from '../src/core/evolution';
import { DEFAULT_WEIGHTS, evaluateGenome } from '../src/core/fitness';
import { randomGenome, type Genome } from '../src/core/genome';
import {
  HELD_OUT,
  LEGACY,
  NOMINAL,
  SUITE,
  UNPOWERED,
  VALIDATION_CONDITIONS,
  buildSuite,
  upgradeNumerics,
  integrityWarnings,
  relativeCost,
  robustnessVerdict,
  runCost,
  summarizeValidation,
  unpoweredTwin,
} from '../src/core/integrity';
import { DEFAULT_SIM, LEGACY_SIM_EXPLICIT, LEGACY_SIM_V01, Simulation, isLegacyNumerics, resolveSim, targetAngle, type Metrics } from '../src/core/physics';
import { Rng } from '../src/core/rng';
import { FAST_SIM, genomes, simpleBiped } from './helpers';

const baseline = (file: string) => JSON.parse(fs.readFileSync(`baseline/v0.1/experiments/${file}`, 'utf8'));
const championA: Genome = baseline('A-go-far.champion.genome.json').genome;
const championB: Genome = baseline('B-efficient.champion.genome.json').genome;
const configB = baseline('B-efficient.config.json');

describe('v0.1 results stay reproducible (backward compatibility)', () => {
  it('reads a v0.1 configuration as v0.1 physics and a v0.2 one as v0.2 physics', () => {
    const old = resolveSim(configB.sim);
    expect(old).toEqual(LEGACY_SIM_EXPLICIT);
    expect(old.continuousPhysics).toBe(true);
    expect(old.maxJointSeparation).toBe(0);
    expect(isLegacyNumerics(old)).toBe(true);
    // Survives a JSON round trip (no field relies on `undefined`).
    expect(resolveSim(JSON.parse(JSON.stringify(old)))).toEqual(old);
    expect(resolveSim()).toEqual(DEFAULT_SIM);
    expect(resolveSim({ terrain: 'rough' })).toEqual({ ...DEFAULT_SIM, terrain: 'rough' });
    expect(isLegacyNumerics(DEFAULT_SIM)).toBe(false);
    expect(LEGACY_SIM_V01.dt).toBe(1 / 120);
    expect(LEGACY_SIM_V01.velocityIterations).toBe(8);
  });

  it('reproduces the stored v0.1 evaluation of champion B bit for bit', () => {
    const stored = baseline('B-efficient.champion.genome.json').evaluation;
    const now = evaluateGenome(championB, resolveSim(configB.sim), configB.weights);
    expect(now.fitness).toBe(stored.fitness);
    for (const k of ['distance', 'distanceLate', 'energy', 'mass', 'uprightFraction', 'peakSpeed', 'settleDrift'] as const) expect(now.metrics[k]).toBe(stored.metrics[k]);
    expect(now.metrics.distance).toBeCloseTo(12.7, 1);
  });

  it('reproduces the whole v0.1 experiment A history from its configuration', () => {
    const cfg = baseline('A-go-far.config.json');
    const stored: ExperimentState = baseline('A-go-far.experiment.json');
    const evo = new Evolution(cfg.config, cfg.sim, cfg.weights);
    evo.evaluateAll();
    for (let g = 0; g < cfg.config.generations; g++) evo.stepGeneration();
    for (const key of ['best', 'mean', 'median', 'worst', 'diversity', 'championFitness', 'bestId', 'disqualified'] as const) {
      expect(evo.history.map((h) => h[key])).toEqual(stored.history.map((h) => h[key]));
    }
    expect(evo.population.map((p) => p.genome)).toEqual(stored.population.map((p) => p.genome));
    expect(evo.champion!.id).toBe(stored.champion!.id);
  });

  it('continues a v0.1 experiment file exactly as a fresh v0.1 run would', () => {
    const cfg = baseline('B-efficient.config.json');
    const fresh = new Evolution({ ...cfg.config, populationSize: 8 }, cfg.sim, cfg.weights);
    fresh.evaluateAll();
    fresh.stepGeneration();
    const v1File = { ...fresh.serialize(), formatVersion: 1 } as ExperimentState;
    // A v0.1 file has none of the v0.2 simulation fields.
    for (const k of ['continuousPhysics', 'warmStarting', 'blockSolve', 'spawnLift', 'maxJointSeparation'] as const) delete (v1File.sim as unknown as Record<string, unknown>)[k];
    const resumed = Evolution.restore(JSON.parse(JSON.stringify(v1File)));
    expect(resumed.sim).toEqual(LEGACY_SIM_EXPLICIT);
    resumed.stepGeneration();
    fresh.stepGeneration();
    expect(resumed.history.map((h) => h.best)).toEqual(fresh.history.map((h) => h.best));
    expect(resumed.population.map((p) => p.genome)).toEqual(fresh.population.map((p) => p.genome));
  });
});

describe('finding 1: the v0.1 solver was under-converged (fix: 64 velocity iterations, 1/240 s)', () => {
  it('champion B travels 12.7 m under v0.1 numerics and under 5 m under v0.2 numerics', () => {
    const legacy = evaluateGenome(championB, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics.distance;
    const nominal = evaluateGenome(championB, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics.distance;
    expect(legacy).toBeGreaterThan(12);
    expect(nominal).toBeLessThan(5);
  });

  it('velocity iterations alone remove most of champion B\'s distance at the v0.1 timestep', () => {
    const at = (vi: number) => evaluateGenome(championB, { ...LEGACY_SIM_EXPLICIT, continuousPhysics: false, velocityIterations: vi }, DEFAULT_WEIGHTS).metrics.distance;
    expect(at(8)).toBeGreaterThan(11);
    expect(at(64)).toBeLessThan(5);
  });

  it('champion A is a real mover: it keeps its distance under v0.2 numerics and the held-out test', () => {
    const nominal = evaluateGenome(championA, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics.distance;
    const heldOut = evaluateGenome(championA, HELD_OUT.sim(DEFAULT_SIM), DEFAULT_WEIGHTS).metrics.distance;
    expect(nominal).toBeGreaterThan(10);
    expect(heldOut).toBeGreaterThan(10);
    expect(Math.abs(heldOut - nominal) / nominal).toBeLessThan(0.2);
  });

  it('uses the v0.2 defaults chosen by the convergence benchmark', () => {
    expect(DEFAULT_SIM.dt).toBe(1 / 240);
    expect(DEFAULT_SIM.velocityIterations).toBe(64);
    expect(DEFAULT_SIM.continuousPhysics).toBe(false);
    expect(DEFAULT_SIM.settleTime).toBe(4);
    expect(DEFAULT_SIM.evalTime).toBe(LEGACY_SIM_V01.evalTime);
    expect(DEFAULT_SIM.gravity).toBe(LEGACY_SIM_V01.gravity);
    expect(DEFAULT_SIM.kp).toBe(LEGACY_SIM_V01.kp);
  });
});

describe('finding 2: organisms travelled with their motors only holding a pose (fix: converged solver, 4 s settling)', () => {
  // The largest unpowered drifter found in the investigation: genome 36 of the seed-4242 stream.
  const rng = new Rng(4242);
  let drifter: Genome = randomGenome(rng);
  for (let i = 1; i <= 36; i++) drifter = randomGenome(rng);
  const twin = unpoweredTwin(drifter);

  it('reproduces the v0.1 failure: an unpowered organism travels metres and its motors do work', () => {
    const m = evaluateGenome(twin, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics;
    expect(Math.abs(m.distance)).toBeGreaterThan(4);
    expect(m.energy).toBeGreaterThan(300);
  });

  it('the same unpowered organism stays put under v0.2 numerics', () => {
    const m = evaluateGenome(twin, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics;
    expect(Math.abs(m.distance)).toBeLessThan(0.05);
    expect(m.energy).toBeLessThan(5);
  });

  it('under v0.2 numerics an unpowered twin moves only if it was still falling, and that is flagged', () => {
    const runs = genomes(40, 4243).map((g) => evaluateGenome(unpoweredTwin(g), DEFAULT_SIM, DEFAULT_WEIGHTS).metrics);
    const settled = runs.filter((m) => m.integrity!.settleSpeed <= 0.05);
    // v0.3 measures full 2D velocity; 3 of these starts are still moving vertically.
    expect(settled.length).toBe(37);
    // Organisms at rest when scoring starts stay at rest.
    expect(Math.max(...settled.map((m) => Math.abs(m.distance)))).toBeLessThan(0.05);
    // The rare slow faller is small and carries the "not settled" warning.
    for (const m of runs.filter((r) => Math.abs(r.distance) > 0.05)) {
      expect(Math.abs(m.distance)).toBeLessThan(0.5);
      expect(integrityWarnings(m, DEFAULT_SIM).map((w) => w.code)).toContain('not-settled');
    }
  });

  it('builds an unpowered twin without touching the original', () => {
    const g = simpleBiped();
    const t = unpoweredTwin(g);
    expect(t.limbs.every((l) => l.segments.every((s) => s.amplitude === 0 && s.bias === 0))).toBe(true);
    expect(g.limbs[0].segments[0].amplitude).toBe(0.6);
    expect(t.limbs[0].segments[0].maxTorque).toBe(g.limbs[0].segments[0].maxTorque);
  });
});

describe('finding 3: time-of-impact sub-stepping pulled joints apart (fix: TOI off, separation guard)', () => {
  it('champion A\'s joints separate by over 15 mm under v0.1 numerics and under 5 mm under v0.2', () => {
    const legacy = evaluateGenome(championA, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics.integrity!;
    const nominal = evaluateGenome(championA, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics.integrity!;
    expect(legacy.maxJointSeparation).toBeGreaterThan(0.015);
    expect(nominal.maxJointSeparation).toBeLessThan(0.005);
  });

  it('turning TOI off is what fixes it, at the v0.1 timestep and iteration count', () => {
    const off = evaluateGenome(championA, { ...LEGACY_SIM_EXPLICIT, continuousPhysics: false }, DEFAULT_WEIGHTS).metrics.integrity!;
    expect(off.maxJointSeparation).toBeLessThan(0.005);
  });

  it('disqualifies a run whose joints separate beyond the guard, and has no guard in v0.1 mode', () => {
    const guarded = evaluateGenome(championA, { ...LEGACY_SIM_EXPLICIT, maxJointSeparation: 0.01 }, DEFAULT_WEIGHTS).metrics;
    expect(guarded.valid).toBe(false);
    expect(guarded.dqReason).toMatch(/joint was pulled .* mm apart/);
    expect(evaluateGenome(championA, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics.valid).toBe(true);
    expect(DEFAULT_SIM.maxJointSeparation).toBe(0.02);
  });

  it('keeps joints together for 60 random organisms under v0.2 numerics', () => {
    const worst = Math.max(...genomes(60, 88).map((g) => evaluateGenome(g, FAST_SIM, DEFAULT_WEIGHTS).metrics.integrity!.maxJointSeparation));
    expect(worst).toBeLessThan(0.01);
  });
});

describe('audit: motor commands follow physical time, not step count', () => {
  it('simulates the same duration and commands the same waveform at every timestep', () => {
    const g = simpleBiped();
    const samples: number[][] = [];
    for (const hz of [60, 120, 240, 480, 960]) {
      const cfg = { ...DEFAULT_SIM, dt: 1 / hz };
      const sim = new Simulation(g, cfg);
      const every = hz / 60;
      const row: number[] = [];
      let more = true;
      while (more) {
        more = sim.step();
        // The controller was last called with the time at the start of the step just taken.
        if ((sim.steps - 1) % every === 0) row.push(sim.joints[0].target);
      }
      const m = sim.metrics();
      expect(m.simTime).toBeCloseTo(DEFAULT_SIM.settleTime + DEFAULT_SIM.evalTime, 9);
      expect(m.steps).toBe((DEFAULT_SIM.settleTime + DEFAULT_SIM.evalTime) * hz);
      samples.push(row);
    }
    for (const row of samples.slice(1)) {
      expect(row.length).toBe(samples[0].length);
      row.forEach((v, i) => expect(v).toBeCloseTo(samples[0][i], 9));
    }
  });

  it('targetAngle depends only on actuation time', () => {
    const seg = simpleBiped().limbs[0].segments[0];
    expect(targetAngle(seg, 1.3, 2.75, 0.5)).toBe(targetAngle(seg, 1.3, 2.75, 0.5));
    // One full period later the command repeats.
    expect(targetAngle(seg, 2, 3.0, 0.5)).toBeCloseTo(targetAngle(seg, 2, 3.5, 0.5), 9);
  });
});

describe('integrity measurements', () => {
  it('are recorded on every evaluation and are plausible for a well-behaved organism', () => {
    const m = evaluateGenome(simpleBiped(), DEFAULT_SIM, DEFAULT_WEIGHTS).metrics;
    const i = m.integrity!;
    expect(i.maxJointSeparation).toBeGreaterThanOrEqual(0);
    expect(i.maxJointSeparation).toBeLessThan(0.002);
    expect(i.maxLimitOvershoot).toBeLessThan(0.02);
    expect(i.maxPenetration).toBeLessThan(0.01);
    expect(i.energyCreated).toBeLessThan(0.2);
    expect(i.contactBegins).toBeGreaterThan(0);
    expect(i.settleSpeed).toBeLessThan(0.01);
    expect(i.maxSpin).toBeGreaterThan(0);
    expect(integrityWarnings(m, DEFAULT_SIM)).toEqual([]);
  });

  it('observe without changing the run: a diagnosed run equals a plain one', () => {
    for (const g of genomes(5, 123)) {
      const plain = new Simulation(g, FAST_SIM).runToEnd();
      const d = diagnose(g, FAST_SIM, { sampleHz: 20 });
      expect(d.metrics).toEqual(plain);
      expect(d.trace.t.length).toBeGreaterThan(50);
      expect(d.maxJointSeparation).toBe(plain.integrity!.maxJointSeparation);
    }
  });

  it('account for energy: a resting organism dissipates energy and creates almost none', () => {
    const sim = new Simulation(unpoweredTwin(simpleBiped()), FAST_SIM);
    const e0 = sim.mechanicalEnergy();
    sim.runToEnd();
    expect(sim.mechanicalEnergy()).toBeLessThan(e0); // it dropped 1 cm onto the ground
    expect(sim.energyDissipated).toBeGreaterThan(0);
    expect(sim.integrity.energyCreated).toBeLessThan(0.05);
  });

  it('spawnLift raises the spawn pose by exactly that much and defaults to none', () => {
    const base = new Simulation(simpleBiped(), DEFAULT_SIM);
    const lifted = new Simulation(simpleBiped(), { ...DEFAULT_SIM, spawnLift: 0.25 });
    base.bodies.forEach((b, i) => {
      expect(lifted.bodies[i].getPosition().y - b.getPosition().y).toBeCloseTo(0.25, 12);
      expect(lifted.bodies[i].getPosition().x).toBe(b.getPosition().x);
    });
    const absent = new Simulation(simpleBiped(), { ...DEFAULT_SIM, spawnLift: undefined });
    expect(absent.bodies[0].getPosition().y).toBe(base.bodies[0].getPosition().y);
  });

  it('raises warnings for v0.1 numerics, pulled joints and unsettled starts, and none for old files without data', () => {
    const legacy = evaluateGenome(championA, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics;
    const codes = integrityWarnings(legacy, LEGACY_SIM_EXPLICIT).map((w) => w.code);
    expect(codes).toContain('legacy-numerics');
    expect(codes).toContain('joint-separation');
    const fake: Metrics = { ...legacy, integrity: { ...legacy.integrity!, maxJointSeparation: 0, settleSpeed: 0.4, maxPenetration: 0.05, maxLimitOvershoot: 0.2, energyCreated: 500 }, peakSpeed: 20 };
    expect(integrityWarnings(fake, DEFAULT_SIM).map((w) => w.code).sort()).toEqual(['body-not-settled', 'energy-created', 'limit-overshoot', 'not-settled', 'peak-speed', 'penetration']);
    const old: Metrics = { ...legacy, integrity: undefined };
    expect(integrityWarnings(old, DEFAULT_SIM).map((w) => w.code)).toEqual(['no-integrity-data']);
    const dq = evaluateGenome(championA, { ...DEFAULT_SIM, maxLinearSpeed: 0.01 }, DEFAULT_WEIGHTS).metrics;
    expect(integrityWarnings(dq, DEFAULT_SIM).map((w) => w.code)).toContain('disqualified');
  });
});

describe('validation conditions and the held-out test', () => {
  it('each validation condition changes exactly one thing and keeps the simulated duration', () => {
    const changed = VALIDATION_CONDITIONS.map((c) => {
      const s = c.sim(DEFAULT_SIM);
      expect(s.settleTime).toBe(DEFAULT_SIM.settleTime);
      expect(s.evalTime).toBe(DEFAULT_SIM.evalTime);
      return (Object.keys(s) as (keyof typeof s)[]).filter((k) => s[k] !== DEFAULT_SIM[k]);
    });
    expect(changed).toEqual([['dt'], ['velocityIterations'], ['spawnLift']]);
    expect(NOMINAL.sim(DEFAULT_SIM)).toBe(DEFAULT_SIM);
  });

  it('the held-out test differs from the nominal run and from every validation condition', () => {
    const held = HELD_OUT.sim(DEFAULT_SIM);
    expect(held.dt).toBe(DEFAULT_SIM.dt / 4);
    expect(held.velocityIterations).toBe(128);
    expect(held.spawnLift).toBe(0.0005);
    for (const c of [NOMINAL, ...VALIDATION_CONDITIONS]) expect(c.sim(DEFAULT_SIM)).not.toEqual(held);
    expect(VALIDATION_CONDITIONS.map((c) => c.id)).not.toContain(HELD_OUT.id);
    expect(new Set(SUITE.map((c) => c.id)).size).toBe(SUITE.length);
    expect(UNPOWERED.unpowered).toBe(true);
    expect(LEGACY.sim(DEFAULT_SIM)).toEqual({ ...LEGACY_SIM_EXPLICIT });
  });

  it('costs runs by steps × (35 + iterations)', () => {
    expect(runCost(DEFAULT_SIM)).toBe(3360 * 99);
    expect(relativeCost(DEFAULT_SIM, DEFAULT_SIM)).toBe(1);
    expect(relativeCost(VALIDATION_CONDITIONS[0].sim(DEFAULT_SIM), DEFAULT_SIM)).toBeCloseTo(2, 9);
    expect(relativeCost(VALIDATION_CONDITIONS[1].sim(DEFAULT_SIM), DEFAULT_SIM)).toBeCloseTo(163 / 99, 9);
    expect(relativeCost(VALIDATION_CONDITIONS[2].sim(DEFAULT_SIM), DEFAULT_SIM)).toBe(1);
    expect(relativeCost(HELD_OUT.sim(DEFAULT_SIM), DEFAULT_SIM)).toBeCloseTo((4 * 163) / 99, 9);
  });

  it('summarises validation as the worst fitness, and disqualifies on any failed condition', () => {
    const ev = (fitness: number, distance: number, valid = true) => ({ fitness, terms: { distance: 0, sustained: 0, upright: 0, energy: 0, complexity: 0 }, metrics: { valid, distance } as Metrics });
    const partial = summarizeValidation(ev(10, 8), { 'half-timestep': ev(6, 5) });
    expect(partial.complete).toBe(false);
    const full = summarizeValidation(ev(10, 8), { 'half-timestep': ev(6, 5), 'double-iterations': ev(4, 3), 'raised-start': ev(9, 7) });
    expect(full.complete).toBe(true);
    expect(full.robustFitness).toBe(4);
    expect(full.worstCondition).toBe('double-iterations');
    expect(full.meanFitness).toBeCloseTo(7.25, 12);
    expect(full.sdFitness).toBeCloseTo(Math.sqrt((2.75 ** 2 + 1.25 ** 2 + 3.25 ** 2 + 1.75 ** 2) / 3), 12);
    expect(full.worstDistance).toBe(3);
    expect(full.retained).toBeCloseTo(3 / 8, 12);
    // The nominal run can itself be the worst.
    expect(summarizeValidation(ev(2, 2), { 'half-timestep': ev(6, 5), 'double-iterations': ev(4, 3), 'raised-start': ev(9, 7) }).worstCondition).toBe('nominal');
    const dq = summarizeValidation(ev(10, 8), { 'half-timestep': ev(-100, 0, false), 'double-iterations': ev(4, 3), 'raised-start': ev(9, 7) });
    expect(dq.robustFitness).toBe(-100);
    expect(summarizeValidation(ev(0.1, 0.2), { 'half-timestep': ev(0, 0.1), 'double-iterations': ev(0, 0.1), 'raised-start': ev(0, 0.1) }).retained).toBeNull();
  });

  it('classifies robustness in plain categories', () => {
    const m = (distance: number, valid = true) => ({ valid, distance, dqReason: valid ? null : 'x' }) as Metrics;
    expect(robustnessVerdict(m(10), [9, 8.5, 11]).verdict).toBe('consistent');
    expect(robustnessVerdict(m(10), [9, 6, 11]).verdict).toBe('sensitive');
    expect(robustnessVerdict(m(10), [9, 3, 11]).verdict).toBe('not-credible');
    expect(robustnessVerdict(m(10), [9, -2, 11]).verdict).toBe('not-credible');
    expect(robustnessVerdict(m(10), [9, null, 11]).verdict).toBe('not-credible');
    expect(robustnessVerdict(m(0.2), [0.1]).verdict).toBe('no-locomotion');
    expect(robustnessVerdict(m(0, false), [1]).verdict).toBe('disqualified');
    expect(robustnessVerdict(m(10), [9, 6, 11]).retained).toBeCloseTo(0.6, 12);
  });

  it('gives champion B the verdict "not credible" from its v0.1 score and champion A "consistent" from its v0.2 score', () => {
    const bLegacy = evaluateGenome(championB, LEGACY_SIM_EXPLICIT, DEFAULT_WEIGHTS).metrics;
    const bChecks = [...VALIDATION_CONDITIONS, HELD_OUT].map((c) => evaluateGenome(championB, c.sim(DEFAULT_SIM), DEFAULT_WEIGHTS).metrics.distance);
    expect(robustnessVerdict(bLegacy, bChecks).verdict).toBe('not-credible');
    const aNominal = evaluateGenome(championA, DEFAULT_SIM, DEFAULT_WEIGHTS).metrics;
    const aChecks = [...VALIDATION_CONDITIONS, HELD_OUT].map((c) => evaluateGenome(championA, c.sim(DEFAULT_SIM), DEFAULT_WEIGHTS).metrics.distance);
    expect(robustnessVerdict(aNominal, aChecks).verdict).toBe('consistent');
  });
});

describe('the integrity check suite', () => {
  it('for a v0.2-scored organism compares against validation, held-out, convergence, control and the v0.1 solver', () => {
    const suite = buildSuite(DEFAULT_SIM);
    expect(suite.slice(0, 9).map((r) => r.id)).toEqual(['nominal', 'half-timestep', 'double-iterations', 'raised-start', 'held-out', 'double-timestep', 'quarter-timestep', 'unpowered', 'legacy-v01']);
    expect(suite.filter((r) => r.inVerdict).map((r) => r.id)).toEqual(['half-timestep', 'double-iterations', 'raised-start', 'held-out']);
    expect(suite[0].sim).toBe(DEFAULT_SIM);
    expect(suite.find((r) => r.id === 'unpowered')!.unpowered).toBe(true);
    expect(suite.find((r) => r.id === 'double-timestep')!.sim.dt).toBe(1 / 120);
    expect(suite.find((r) => r.id === 'quarter-timestep')!.sim.dt).toBe(1 / 960);
    expect(suite.find((r) => r.id === 'quarter-timestep')!.sim.velocityIterations).toBe(64);
    // Every run simulates the same scored duration.
    for (const r of suite) expect(r.sim.evalTime).toBe(DEFAULT_SIM.evalTime);
  });

  it('for a v0.1-scored organism the first comparison is the v0.2 upgrade, and the world is kept', () => {
    const rough = { ...LEGACY_SIM_EXPLICIT, terrain: 'rough' as const, groundFriction: 0.7 };
    const suite = buildSuite(rough);
    expect(suite.slice(0, 9).map((r) => r.id)).toEqual(['nominal', 'upgrade', 'half-timestep', 'double-iterations', 'raised-start', 'held-out', 'double-timestep', 'quarter-timestep', 'unpowered']);
    const up = suite[1].sim;
    expect(up).toEqual(upgradeNumerics(rough));
    expect(up.terrain).toBe('rough');
    expect(up.groundFriction).toBe(0.7);
    expect(up.dt).toBe(DEFAULT_SIM.dt);
    expect(up.velocityIterations).toBe(64);
    expect(up.continuousPhysics).toBe(false);
    expect(isLegacyNumerics(up)).toBe(false);
    expect(suite[1].inVerdict).toBe(true);
    // The unpowered twin is run under the settings that produced the score.
    expect(suite.find((r) => r.id === 'unpowered')!.sim).toBe(rough);
    // Validation conditions are derived from the upgrade, not from the legacy settings.
    expect(suite.find((r) => r.id === 'half-timestep')!.sim.dt).toBe(DEFAULT_SIM.dt / 2);
  });
});
