import { describe, expect, it } from 'vitest';
import { Rng, toSeed } from '../src/core/rng';
import {
  CHASSIS_KEYS,
  CHASSIS_SPECS,
  FREQUENCY_SPEC,
  MAX_LIMBS,
  MAX_SEGMENTS,
  SEGMENT_KEYS,
  SEGMENT_SPECS,
  cloneGenome,
  deserializeGenome,
  genomeDistance,
  populationDiversity,
  randomGenome,
  repairGenome,
  serializeGenome,
  validateGenome,
  type Genome,
} from '../src/core/genome';
import { compileGenome, pointOnPart, SPAWN_CLEARANCE, validatePlan } from '../src/core/morphology';
import { genomes, simpleBiped } from './helpers';

describe('random number generator', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const c = new Rng(43);
    const sa = Array.from({ length: 20 }, () => a.next());
    const sb = Array.from({ length: 20 }, () => b.next());
    const sc = Array.from({ length: 20 }, () => c.next());
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    expect(sa.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('can save and restore its state', () => {
    const a = new Rng(7);
    a.next();
    const state = a.getState();
    const expected = [a.next(), a.gauss(), a.int(0, 9)];
    const b = new Rng(0);
    b.setState(state);
    expect([b.next(), b.gauss(), b.int(0, 9)]).toEqual(expected);
  });

  it('turns text and numbers into 32-bit seeds', () => {
    expect(toSeed('12345')).toBe(12345);
    expect(toSeed(99)).toBe(99);
    expect(toSeed('walker')).toBe(toSeed('walker'));
    expect(toSeed('walker')).not.toBe(toSeed('crawler'));
    expect(toSeed('walker')).toBeLessThanOrEqual(0xffffffff);
  });
});

describe('valid genome generation', () => {
  it('produces only valid genomes across 500 random draws', () => {
    for (const g of genomes(500)) expect(validateGenome(g)).toEqual([]);
  });

  it('generates real morphological variety (limb and segment counts differ)', () => {
    const gs = genomes(200);
    const limbCounts = new Set(gs.map((g) => g.limbs.length));
    const segCounts = new Set(gs.flatMap((g) => g.limbs.map((l) => l.segments.length)));
    expect(limbCounts.size).toBeGreaterThanOrEqual(4);
    expect(segCounts).toEqual(new Set([1, 2, 3]));
  });

  it('keeps every motor and joint gene inside its documented limits', () => {
    for (const g of genomes(300)) {
      for (const k of CHASSIS_KEYS) {
        expect(g.chassis[k]).toBeGreaterThanOrEqual(CHASSIS_SPECS[k].min);
        expect(g.chassis[k]).toBeLessThanOrEqual(CHASSIS_SPECS[k].max);
      }
      expect(g.frequency).toBeGreaterThanOrEqual(FREQUENCY_SPEC.min);
      expect(g.frequency).toBeLessThanOrEqual(FREQUENCY_SPEC.max);
      for (const limb of g.limbs) {
        for (const seg of limb.segments) {
          for (const k of SEGMENT_KEYS) {
            expect(seg[k]).toBeGreaterThanOrEqual(SEGMENT_SPECS[k].min);
            expect(seg[k]).toBeLessThanOrEqual(SEGMENT_SPECS[k].max);
          }
          expect(seg.limitLo).toBeLessThan(seg.limitHi);
          expect(seg.bias).toBeGreaterThanOrEqual(seg.limitLo);
          expect(seg.bias).toBeLessThanOrEqual(seg.limitHi);
          expect([1, 2]).toContain(seg.harmonic);
          expect([1, -1]).toContain(seg.direction);
        }
      }
    }
  });

  it('repairs out-of-range and malformed genomes into valid ones', () => {
    const bad = simpleBiped() as Genome;
    bad.chassis.length = 99;
    bad.frequency = Number.NaN;
    bad.limbs[0].segments[0].maxTorque = 1e6;
    bad.limbs[0].segments[0].limitLo = 3;
    bad.limbs[0].segments[0].bias = 5;
    for (let i = 0; i < 10; i++) bad.limbs.push(cloneGenome(bad).limbs[0]);
    bad.limbs[1].segments.push(...Array(6).fill(bad.limbs[1].segments[0]));
    const fixed = repairGenome(bad);
    expect(validateGenome(fixed)).toEqual([]);
    expect(fixed.limbs.length).toBeLessThanOrEqual(MAX_LIMBS);
    expect(Math.max(...fixed.limbs.map((l) => l.segments.length))).toBeLessThanOrEqual(MAX_SEGMENTS);
    expect(fixed.limbs[0].segments[0].maxTorque).toBeLessThanOrEqual(SEGMENT_SPECS.maxTorque.max);
    expect(validateGenome(repairGenome({ version: 1, chassis: {} as never, frequency: 1, limbs: [] }))).toEqual([]);
  });

  it('reports problems in an invalid genome instead of accepting it', () => {
    const g = simpleBiped();
    g.limbs[0].segments[0].maxTorque = 500;
    g.limbs[1].segments[0].limitLo = 0.9; // not below limitHi
    const errors = validateGenome(g);
    expect(errors.some((e) => e.includes('maxTorque'))).toBe(true);
    expect(errors.some((e) => e.includes('limit'))).toBe(true);
    expect(validateGenome({ ...simpleBiped(), limbs: [] }).length).toBeGreaterThan(0);
  });
});

describe('connectivity and joint constraints', () => {
  it('compiles every random genome into one connected tree with a joint per segment', () => {
    for (const g of genomes(300, 99)) {
      const plan = compileGenome(g);
      expect(validatePlan(plan)).toEqual([]);
      expect(plan.joints.length).toBe(plan.parts.length - 1);
      expect(plan.parts.length).toBe(1 + g.limbs.reduce((n, l) => n + l.segments.length, 0));
      for (const j of plan.joints) {
        // The joint anchor lies on both bodies it connects.
        expect(pointOnPart(plan.parts[j.parent], j.x, j.y)).toBe(true);
        expect(pointOnPart(plan.parts[j.child], j.x, j.y)).toBe(true);
        expect(j.upper - j.lower).toBeLessThanOrEqual(Math.PI);
      }
    }
  });

  it('detects disconnected parts, misplaced anchors and unordered limits', () => {
    const plan = compileGenome(simpleBiped());
    const disconnected = JSON.parse(JSON.stringify(plan));
    disconnected.joints.pop();
    expect(validatePlan(disconnected).some((e) => e.includes('disconnected'))).toBe(true);

    const misplaced = JSON.parse(JSON.stringify(plan));
    misplaced.joints[0].x += 5;
    expect(validatePlan(misplaced).some((e) => e.includes('anchor'))).toBe(true);

    const unordered = JSON.parse(JSON.stringify(plan));
    unordered.joints[0].lower = 1;
    unordered.joints[0].upper = -1;
    expect(validatePlan(unordered).some((e) => e.includes('unordered'))).toBe(true);
  });
});

describe('initial-condition consistency (geometry)', () => {
  it('spawns every organism with centre of mass at x = 0 and the same ground clearance', () => {
    for (const g of genomes(300, 5)) {
      const plan = compileGenome(g);
      const comX = plan.parts.reduce((s, p) => s + p.mass * p.x, 0) / plan.totalMass;
      expect(Math.abs(comX)).toBeLessThan(1e-9);
      expect(plan.bounds.minY).toBeCloseTo(SPAWN_CLEARANCE, 9);
    }
  });

  it('does not let limb placement move the spawn point forward', () => {
    const a = simpleBiped();
    const b = simpleBiped();
    b.limbs.forEach((l) => (l.attachX = 1));
    for (const g of [a, b]) {
      const plan = compileGenome(repairGenome(g));
      const comX = plan.parts.reduce((s, p) => s + p.mass * p.x, 0) / plan.totalMass;
      expect(Math.abs(comX)).toBeLessThan(1e-9);
    }
  });
});

describe('genome serialization', () => {
  it('round-trips exactly through JSON', () => {
    for (const g of genomes(100, 77)) {
      const text = serializeGenome(g);
      const back = deserializeGenome(text);
      expect(back).toEqual(g);
      expect(serializeGenome(back)).toBe(text);
    }
  });

  it('rejects garbage and unsupported versions with a readable error', () => {
    expect(() => deserializeGenome('not json')).toThrow(/not valid JSON/);
    expect(() => deserializeGenome('{"hello": 1}')).toThrow(/does not contain a genome/);
    expect(() => deserializeGenome(JSON.stringify({ ...simpleBiped(), version: 99 }))).toThrow(/Unsupported genome version/);
  });

  it('accepts an export envelope and clamps out-of-range values', () => {
    const g = simpleBiped();
    g.chassis.length = 50;
    const back = deserializeGenome(JSON.stringify({ genome: g }));
    expect(back.chassis.length).toBe(CHASSIS_SPECS.length.max);
    expect(validateGenome(back)).toEqual([]);
  });
});

describe('diversity metric', () => {
  it('is zero for clones, positive for different genomes and symmetric', () => {
    const [a, b] = genomes(2, 3);
    expect(genomeDistance(a, a)).toBe(0);
    expect(genomeDistance(a, b)).toBeGreaterThan(0);
    expect(genomeDistance(a, b)).toBeCloseTo(genomeDistance(b, a), 12);
    expect(populationDiversity([a, a, a])).toBe(0);
    expect(populationDiversity([a, b])).toBeCloseTo(genomeDistance(a, b), 12);
    expect(populationDiversity([randomGenome(new Rng(1))])).toBe(0);
  });
});
