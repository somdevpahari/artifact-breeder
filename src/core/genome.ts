/**
 * Mechanical genome.
 *
 * v0.1 representation: one rigid chassis plus 1–6 limbs. Each limb is a serial chain of
 * 1–3 capsule-shaped segments. Every segment is attached to its parent by one motorised
 * revolute joint with hard travel limits. The representation is constrained so that every
 * genome that passes `repairGenome` compiles to a connected, valid mechanism.
 *
 * Units: metres, kilograms, seconds, radians. Densities are areal (kg/m²) because the
 * simulation is planar; treat them as volumetric density times an out-of-plane thickness.
 */
import { Rng } from './rng';

export const GENOME_VERSION = 1;
export const MIN_LIMBS = 1;
export const MAX_LIMBS = 6;
export const MIN_SEGMENTS = 1;
export const MAX_SEGMENTS = 3;

export interface SegmentGene {
  /** Capsule length between its two end centres [m]. */
  length: number;
  /** Capsule thickness (diameter of the rounded ends) [m]. */
  width: number;
  /** Areal density [kg/m²]. */
  density: number;
  /** Coulomb friction coefficient of this segment's surface [–]. */
  friction: number;
  /**
   * Rest direction [rad]. First segment of a limb: angle from "straight down",
   * counter-clockwise positive (0 = down, +π/2 = forward). Later segments: bend relative
   * to the parent segment's direction.
   */
  restAngle: number;
  /** Lower joint travel limit relative to rest [rad], ≤ 0. */
  limitLo: number;
  /** Upper joint travel limit relative to rest [rad], ≥ 0. */
  limitHi: number;
  /** Commanded oscillation amplitude [rad]. */
  amplitude: number;
  /** Offset of the oscillation centre from the rest angle [rad]. */
  bias: number;
  /** Phase offset of the oscillation [rad], in [0, 2π). */
  phase: number;
  /** Frequency multiplier relative to the organism's base frequency. */
  harmonic: 1 | 2;
  /** Motor torque limit [N·m]. */
  maxTorque: number;
  /** Motor speed limit [rad/s]. */
  maxSpeed: number;
  /** Sign of the commanded oscillation. */
  direction: 1 | -1;
}

export interface LimbGene {
  /** Attachment point along the chassis, −1 (rear) … +1 (front). */
  attachX: number;
  /** Attachment point across the chassis, −1 (bottom) … +1 (top). */
  attachY: number;
  segments: SegmentGene[];
}

export interface ChassisGene {
  length: number; // [m]
  height: number; // [m]
  density: number; // [kg/m²]
  friction: number; // [–]
}

export interface Genome {
  version: number;
  chassis: ChassisGene;
  /** Base actuation frequency shared by all motors [Hz]. */
  frequency: number;
  limbs: LimbGene[];
}

export interface GeneSpec {
  min: number;
  max: number;
  unit: string;
  label: string;
  /** Slider step used by the inspector. */
  step: number;
  /** True when the value lives on a circle (phase). */
  wraps?: boolean;
}

export type SegmentNumericKey =
  | 'length'
  | 'width'
  | 'density'
  | 'friction'
  | 'restAngle'
  | 'limitLo'
  | 'limitHi'
  | 'amplitude'
  | 'bias'
  | 'phase'
  | 'maxTorque'
  | 'maxSpeed';

export const SEGMENT_SPECS: Record<SegmentNumericKey, GeneSpec> = {
  length: { min: 0.2, max: 0.9, unit: 'm', label: 'Length', step: 0.01 },
  width: { min: 0.05, max: 0.16, unit: 'm', label: 'Thickness', step: 0.005 },
  density: { min: 2, max: 10, unit: 'kg/m²', label: 'Density', step: 0.1 },
  friction: { min: 0.1, max: 1.5, unit: '–', label: 'Friction', step: 0.01 },
  restAngle: { min: -2.2, max: 2.2, unit: 'rad', label: 'Rest angle', step: 0.01 },
  limitLo: { min: -1.4, max: -0.05, unit: 'rad', label: 'Lower limit', step: 0.01 },
  limitHi: { min: 0.05, max: 1.4, unit: 'rad', label: 'Upper limit', step: 0.01 },
  amplitude: { min: 0, max: 1.2, unit: 'rad', label: 'Amplitude', step: 0.01 },
  bias: { min: -0.8, max: 0.8, unit: 'rad', label: 'Bias', step: 0.01 },
  phase: { min: 0, max: 2 * Math.PI, unit: 'rad', label: 'Phase', step: 0.01, wraps: true },
  maxTorque: { min: 2, max: 60, unit: 'N·m', label: 'Motor torque', step: 0.5 },
  maxSpeed: { min: 0.5, max: 8, unit: 'rad/s', label: 'Motor speed', step: 0.05 },
};

export type ChassisKey = keyof ChassisGene;

export const CHASSIS_SPECS: Record<ChassisKey, GeneSpec> = {
  length: { min: 0.5, max: 2.0, unit: 'm', label: 'Length', step: 0.01 },
  height: { min: 0.12, max: 0.5, unit: 'm', label: 'Height', step: 0.005 },
  density: { min: 2, max: 10, unit: 'kg/m²', label: 'Density', step: 0.1 },
  friction: { min: 0.1, max: 1.5, unit: '–', label: 'Friction', step: 0.01 },
};

export const FREQUENCY_SPEC: GeneSpec = { min: 0.25, max: 2.5, unit: 'Hz', label: 'Base frequency', step: 0.01 };
export const ATTACH_SPEC: GeneSpec = { min: -1, max: 1, unit: '–', label: 'Attach', step: 0.01 };

export const SEGMENT_KEYS = Object.keys(SEGMENT_SPECS) as SegmentNumericKey[];
export const CHASSIS_KEYS = Object.keys(CHASSIS_SPECS) as ChassisKey[];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const TAU = 2 * Math.PI;

export function wrapPhase(p: number): number {
  const w = ((p % TAU) + TAU) % TAU;
  return w >= TAU ? 0 : w;
}

export function randomSegment(rng: Rng, first: boolean): SegmentGene {
  const s = SEGMENT_SPECS;
  return {
    length: rng.range(s.length.min, s.length.max),
    width: rng.range(s.width.min, s.width.max),
    density: rng.range(s.density.min, s.density.max),
    friction: rng.range(s.friction.min, s.friction.max),
    // First segments spread around "down" but may point anywhere in ±2 rad; bends stay moderate.
    restAngle: first ? rng.range(-2.0, 2.0) : rng.range(-1.6, 1.6),
    limitLo: rng.range(s.limitLo.min, -0.2),
    limitHi: rng.range(0.2, s.limitHi.max),
    amplitude: rng.range(0.1, s.amplitude.max),
    bias: rng.range(-0.3, 0.3),
    phase: rng.range(0, TAU),
    harmonic: rng.bool(0.8) ? 1 : 2,
    maxTorque: rng.range(5, s.maxTorque.max),
    maxSpeed: rng.range(1, s.maxSpeed.max),
    direction: rng.bool() ? 1 : -1,
  };
}

export function randomLimb(rng: Rng): LimbGene {
  const count = rng.pick([1, 1, 2, 2, 2, 3]);
  const segments: SegmentGene[] = [];
  for (let i = 0; i < count; i++) segments.push(randomSegment(rng, i === 0));
  return { attachX: rng.range(-1, 1), attachY: rng.range(-1, 1), segments };
}

export function randomGenome(rng: Rng): Genome {
  const c = CHASSIS_SPECS;
  const limbCount = rng.pick([1, 2, 2, 3, 3, 4, 4, 5]);
  const limbs: LimbGene[] = [];
  for (let i = 0; i < limbCount; i++) limbs.push(randomLimb(rng));
  return repairGenome({
    version: GENOME_VERSION,
    chassis: {
      length: rng.range(c.length.min, c.length.max),
      height: rng.range(c.height.min, c.height.max),
      density: rng.range(c.density.min, c.density.max),
      friction: rng.range(c.friction.min, c.friction.max),
    },
    frequency: rng.range(0.4, 2.0),
    limbs,
  });
}

export function cloneGenome(g: Genome): Genome {
  return JSON.parse(JSON.stringify(g)) as Genome;
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function repairSegment(raw: Partial<SegmentGene>): SegmentGene {
  const s = SEGMENT_SPECS;
  const mid = (k: SegmentNumericKey) => (s[k].min + s[k].max) / 2;
  const limitLo = clamp(num(raw.limitLo, -0.6), s.limitLo.min, s.limitLo.max);
  const limitHi = clamp(num(raw.limitHi, 0.6), s.limitHi.min, s.limitHi.max);
  return {
    length: clamp(num(raw.length, mid('length')), s.length.min, s.length.max),
    width: clamp(num(raw.width, mid('width')), s.width.min, s.width.max),
    density: clamp(num(raw.density, mid('density')), s.density.min, s.density.max),
    friction: clamp(num(raw.friction, mid('friction')), s.friction.min, s.friction.max),
    restAngle: clamp(num(raw.restAngle, 0), s.restAngle.min, s.restAngle.max),
    limitLo,
    limitHi,
    amplitude: clamp(num(raw.amplitude, 0.5), s.amplitude.min, s.amplitude.max),
    // The oscillation centre must lie inside the joint travel.
    bias: clamp(clamp(num(raw.bias, 0), s.bias.min, s.bias.max), limitLo, limitHi),
    phase: wrapPhase(num(raw.phase, 0)),
    harmonic: raw.harmonic === 2 ? 2 : 1,
    maxTorque: clamp(num(raw.maxTorque, mid('maxTorque')), s.maxTorque.min, s.maxTorque.max),
    maxSpeed: clamp(num(raw.maxSpeed, mid('maxSpeed')), s.maxSpeed.min, s.maxSpeed.max),
    direction: raw.direction === -1 ? -1 : 1,
  };
}

/**
 * Clamp every gene into its legal range, enforce limb/segment counts and put limbs in a
 * canonical rear-to-front order. The result always passes `validateGenome`.
 */
export function repairGenome(input: Genome): Genome {
  const c = CHASSIS_SPECS;
  const rawChassis: Partial<ChassisGene> = input?.chassis ?? {};
  const chassis: ChassisGene = {
    length: clamp(num(rawChassis.length, 1.2), c.length.min, c.length.max),
    height: clamp(num(rawChassis.height, 0.3), c.height.min, c.height.max),
    density: clamp(num(rawChassis.density, 5), c.density.min, c.density.max),
    friction: clamp(num(rawChassis.friction, 0.8), c.friction.min, c.friction.max),
  };
  let limbs: LimbGene[] = (Array.isArray(input?.limbs) ? input.limbs : [])
    .filter((l) => l && Array.isArray(l.segments) && l.segments.length > 0)
    .slice(0, MAX_LIMBS)
    .map((l) => ({
      attachX: clamp(num(l.attachX, 0), -1, 1),
      attachY: clamp(num(l.attachY, -1), -1, 1),
      segments: l.segments.slice(0, MAX_SEGMENTS).map((s) => repairSegment(s ?? {})),
    }));
  if (limbs.length < MIN_LIMBS) {
    limbs = [{ attachX: 0, attachY: -1, segments: [repairSegment({})] }];
  }
  // Canonical order (stable): rear to front. Gives crossover a positional homology.
  limbs = limbs
    .map((limb, i) => ({ limb, i }))
    .sort((a, b) => a.limb.attachX - b.limb.attachX || a.i - b.i)
    .map((e) => e.limb);
  return {
    version: GENOME_VERSION,
    chassis,
    frequency: clamp(num(input?.frequency, 1), FREQUENCY_SPEC.min, FREQUENCY_SPEC.max),
    limbs,
  };
}

/** Returns a list of human-readable problems; empty when the genome is valid. */
export function validateGenome(g: Genome): string[] {
  const errors: string[] = [];
  const check = (name: string, v: unknown, spec: GeneSpec) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) errors.push(`${name} is not a finite number`);
    else if (v < spec.min - 1e-9 || v > spec.max + 1e-9) errors.push(`${name}=${v} outside [${spec.min}, ${spec.max}] ${spec.unit}`);
  };
  if (!g || typeof g !== 'object') return ['genome is not an object'];
  if (g.version !== GENOME_VERSION) errors.push(`unsupported genome version ${String(g.version)}`);
  if (!g.chassis) errors.push('missing chassis');
  else for (const k of CHASSIS_KEYS) check(`chassis.${k}`, g.chassis[k], CHASSIS_SPECS[k]);
  check('frequency', g.frequency, FREQUENCY_SPEC);
  if (!Array.isArray(g.limbs)) return [...errors, 'limbs is not an array'];
  if (g.limbs.length < MIN_LIMBS || g.limbs.length > MAX_LIMBS) errors.push(`limb count ${g.limbs.length} outside [${MIN_LIMBS}, ${MAX_LIMBS}]`);
  g.limbs.forEach((limb, li) => {
    check(`limb[${li}].attachX`, limb.attachX, ATTACH_SPEC);
    check(`limb[${li}].attachY`, limb.attachY, ATTACH_SPEC);
    if (!Array.isArray(limb.segments) || limb.segments.length < MIN_SEGMENTS || limb.segments.length > MAX_SEGMENTS) {
      errors.push(`limb[${li}] segment count outside [${MIN_SEGMENTS}, ${MAX_SEGMENTS}]`);
      return;
    }
    limb.segments.forEach((seg, si) => {
      const p = `limb[${li}].segment[${si}]`;
      for (const k of SEGMENT_KEYS) check(`${p}.${k}`, seg[k], SEGMENT_SPECS[k]);
      if (seg.harmonic !== 1 && seg.harmonic !== 2) errors.push(`${p}.harmonic must be 1 or 2`);
      if (seg.direction !== 1 && seg.direction !== -1) errors.push(`${p}.direction must be +1 or -1`);
      if (!(seg.limitLo < seg.limitHi)) errors.push(`${p} joint limits are not ordered`);
      if (seg.bias < seg.limitLo - 1e-9 || seg.bias > seg.limitHi + 1e-9) errors.push(`${p}.bias lies outside the joint travel`);
    });
  });
  return errors;
}

export function countSegments(g: Genome): number {
  return g.limbs.reduce((n, l) => n + l.segments.length, 0);
}

/** Canonical JSON text. Key order is fixed by construction, so equal genomes serialise identically. */
export function serializeGenome(g: Genome): string {
  return JSON.stringify(repairGenome(g), null, 2);
}

/** Parse and validate genome JSON. Throws with a readable message when the data is unusable. */
export function deserializeGenome(text: string): Genome {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`Genome is not valid JSON: ${(e as Error).message}`);
  }
  // Accept either a bare genome or an export envelope { genome: … }.
  const candidate = (raw as { genome?: unknown })?.genome ?? raw;
  const c = candidate as Genome;
  if (!c || typeof c !== 'object' || !c.chassis || !Array.isArray(c.limbs)) {
    throw new Error('JSON does not contain a genome (expected "chassis" and "limbs").');
  }
  if (c.version !== undefined && c.version !== GENOME_VERSION) {
    throw new Error(`Unsupported genome version ${String(c.version)}; this build reads version ${GENOME_VERSION}.`);
  }
  const repaired = repairGenome(c);
  const errors = validateGenome(repaired);
  if (errors.length) throw new Error(`Genome failed validation: ${errors.join('; ')}`);
  return repaired;
}

/**
 * Fixed-length, range-normalised description of a genome, used for the population
 * diversity metric. Absent limbs/segments contribute zeros plus a presence flag of 0.
 */
export function genomeVector(g: Genome): number[] {
  const v: number[] = [];
  const norm = (x: number, s: GeneSpec) => (x - s.min) / (s.max - s.min);
  for (const k of CHASSIS_KEYS) v.push(norm(g.chassis[k], CHASSIS_SPECS[k]));
  v.push(norm(g.frequency, FREQUENCY_SPEC));
  for (let li = 0; li < MAX_LIMBS; li++) {
    const limb = g.limbs[li];
    v.push(limb ? 1 : 0);
    v.push(limb ? (limb.attachX + 1) / 2 : 0, limb ? (limb.attachY + 1) / 2 : 0);
    for (let si = 0; si < MAX_SEGMENTS; si++) {
      const seg = limb?.segments[si];
      v.push(seg ? 1 : 0);
      for (const k of SEGMENT_KEYS) v.push(seg ? norm(seg[k], SEGMENT_SPECS[k]) : 0);
      v.push(seg ? (seg.harmonic === 2 ? 1 : 0) : 0, seg ? (seg.direction === 1 ? 1 : 0) : 0);
    }
  }
  return v;
}

/** Root-mean-square difference between two genome vectors, in [0, 1]. */
export function genomeDistance(a: Genome, b: Genome): number {
  const va = genomeVector(a);
  const vb = genomeVector(b);
  let sum = 0;
  for (let i = 0; i < va.length; i++) sum += (va[i] - vb[i]) ** 2;
  return Math.sqrt(sum / va.length);
}

/** Mean pairwise genome distance of a population (0 = all identical). */
export function populationDiversity(genomes: Genome[]): number {
  if (genomes.length < 2) return 0;
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < genomes.length; i++) {
    for (let j = i + 1; j < genomes.length; j++) {
      sum += genomeDistance(genomes[i], genomes[j]);
      pairs++;
    }
  }
  return sum / pairs;
}
