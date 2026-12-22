/**
 * Exports: genome JSON, experiment JSON, a true-scale SVG diagram and a 2D geometry table
 * intended as a starting point for CAD reconstruction.
 *
 * None of these is a fabrication-ready assembly. They record the simulated geometry,
 * joint positions and motor demands; bearings, fasteners, clearances, material thickness
 * and real actuators still have to be designed.
 */
import { type Genome, GENOME_VERSION, repairGenome } from './genome';
import { compileGenome, segmentEnds, type BuildPlan, type PartPlan } from './morphology';
import { SIM_PARAM_DOCS } from './physics';
import type { Evaluation } from './fitness';
import type { ExperimentState } from './evolution';

import packageInfo from '../../package.json' with { type: 'json' };

export const APP_NAME = 'Artifact Breeder';
export const APP_VERSION = packageInfo.version;

export const UNITS = {
  length: 'm',
  mass: 'kg',
  time: 's',
  angle: 'rad',
  arealDensity: 'kg/m²',
  torque: 'N·m',
  angularSpeed: 'rad/s',
  frequency: 'Hz',
  energy: 'J',
} as const;

export const EXPORT_DISCLAIMER =
  'Simulation result from a simplified 2D rigid-body model. Not a fabrication-ready design and not a novelty or patentability claim.';

export interface GenomeExport {
  format: 'artifact-breeder.genome';
  formatVersion: 1;
  app: string;
  appVersion: string;
  name: string;
  units: typeof UNITS;
  disclaimer: string;
  genome: Genome;
  summary: { parts: number; joints: number; limbs: number; totalMass: number };
  evaluation: Evaluation | null;
  provenance: Record<string, unknown> | null;
}

export function exportGenome(genome: Genome, name: string, evaluation: Evaluation | null = null, provenance: Record<string, unknown> | null = null): GenomeExport {
  const g = repairGenome(genome);
  const plan = compileGenome(g);
  return {
    format: 'artifact-breeder.genome',
    formatVersion: 1,
    app: APP_NAME,
    appVersion: APP_VERSION,
    name,
    units: UNITS,
    disclaimer: EXPORT_DISCLAIMER,
    genome: g,
    summary: { parts: plan.parts.length, joints: plan.joints.length, limbs: g.limbs.length, totalMass: plan.totalMass },
    evaluation,
    provenance,
  };
}

export interface ExperimentExport extends ExperimentState {
  app: string;
  appVersion: string;
  genomeVersion: number;
  units: typeof UNITS;
  simParameterDocs: typeof SIM_PARAM_DOCS;
  disclaimer: string;
  reproducibility: string;
}

export function exportExperiment(state: ExperimentState): ExperimentExport {
  return {
    ...state,
    app: APP_NAME,
    appVersion: APP_VERSION,
    genomeVersion: GENOME_VERSION,
    units: UNITS,
    simParameterDocs: SIM_PARAM_DOCS,
    disclaimer: EXPORT_DISCLAIMER,
    reproducibility:
      state.interventions.length === 0
        ? 'Re-running config + sim + weights with the same seed, app version and JavaScript runtime reproduces this history (up to the same evaluation budget).'
        : 'This run includes manual interventions (edited or imported genomes); the seed alone does not reproduce it. Use the stored population and rngState to continue it.',
  };
}

const MM = 1000;
const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const deg = (rad: number) => (rad * 180) / Math.PI;

export interface CadPart {
  id: string;
  kind: 'chassis' | 'segment';
  limb: number | null;
  segmentIndex: number | null;
  layer: number;
  centerMm: [number, number];
  angleDeg: number;
  lengthMm: number;
  thicknessMm: number;
  massKg: number;
  arealDensityKgM2: number;
  friction: number;
  /** Closed outline, counter-clockwise, in millimetres. */
  outlineMm: [number, number][];
}

export interface CadJoint {
  id: string;
  type: 'revolute';
  parent: string;
  child: string;
  positionMm: [number, number];
  limitsDeg: [number, number];
  motor: {
    maxTorqueNm: number;
    maxSpeedRadS: number;
    maxSpeedRpm: number;
    /** Upper bound on mechanical power: torque limit × speed limit [W]. */
    peakPowerW: number;
    amplitudeDeg: number;
    biasDeg: number;
    phaseDeg: number;
    frequencyHz: number;
    direction: 1 | -1;
  };
}

export interface CadExport {
  format: 'artifact-breeder.geometry';
  formatVersion: 1;
  app: string;
  appVersion: string;
  name: string;
  status: 'geometry-only';
  notes: string[];
  unitsNote: string;
  pose: string;
  totalMassKg: number;
  boundsMm: { minX: number; maxX: number; minY: number; maxY: number };
  parts: CadPart[];
  joints: CadJoint[];
}

/** Outline of a part in world metres (CCW). Capsule ends are sampled with `arc` points each. */
export function partOutline(p: PartPlan, arc = 12): [number, number][] {
  const c = Math.cos(p.angle);
  const s = Math.sin(p.angle);
  const tf = (lx: number, ly: number): [number, number] => [p.x + lx * c - ly * s, p.y + lx * s + ly * c];
  const hx = p.length / 2;
  if (p.kind === 'chassis') {
    const hy = p.width / 2;
    return [tf(-hx, -hy), tf(hx, -hy), tf(hx, hy), tf(-hx, hy)];
  }
  const r = p.width / 2;
  const pts: [number, number][] = [];
  for (let i = 0; i <= arc; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / arc;
    pts.push(tf(hx + r * Math.cos(a), r * Math.sin(a)));
  }
  for (let i = 0; i <= arc; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / arc;
    pts.push(tf(-hx + r * Math.cos(a), r * Math.sin(a)));
  }
  return pts;
}

const partName = (p: PartPlan) => (p.kind === 'chassis' ? 'CHASSIS' : `L${p.limb + 1}.S${p.seg + 1}`);

export function exportCadGeometry(genome: Genome, name: string): CadExport {
  const g = repairGenome(genome);
  const plan = compileGenome(g);
  const names = plan.parts.map(partName);
  return {
    format: 'artifact-breeder.geometry',
    formatVersion: 1,
    app: APP_NAME,
    appVersion: APP_VERSION,
    name,
    status: 'geometry-only',
    notes: [
      'Visual/reference geometry of the simulated mechanism at its rest pose. NOT a fabrication-ready assembly.',
      'Parts do not collide with each other in the simulation; "layer" suggests an out-of-plane stacking order so limbs can pass one another.',
      'Masses come from areal densities (kg/m²): choose material and thickness to match, or re-simulate with the real values.',
      'Motor figures are the simulated torque and speed limits, not a selected actuator. Peak power is an upper bound.',
      'Joint limits are relative to the rest pose shown here. Friction coefficients are idealised Coulomb values.',
    ],
    unitsNote: 'Lengths in millimetres, angles in degrees, origin at ground level below the centre of mass, +x forward, +y up.',
    pose: 'rest pose at spawn',
    totalMassKg: r3(plan.totalMass),
    boundsMm: {
      minX: r1(plan.bounds.minX * MM),
      maxX: r1(plan.bounds.maxX * MM),
      minY: r1(plan.bounds.minY * MM),
      maxY: r1(plan.bounds.maxY * MM),
    },
    parts: plan.parts.map((p) => ({
      id: names[p.id],
      kind: p.kind,
      limb: p.kind === 'chassis' ? null : p.limb + 1,
      segmentIndex: p.kind === 'chassis' ? null : p.seg + 1,
      layer: p.layer,
      centerMm: [r1(p.x * MM), r1(p.y * MM)],
      angleDeg: r1(deg(p.angle)),
      lengthMm: r1(p.length * MM),
      thicknessMm: r1(p.width * MM),
      massKg: r3(p.mass),
      arealDensityKgM2: r3(p.density),
      friction: r3(p.friction),
      outlineMm: partOutline(p).map(([x, y]) => [r1(x * MM), r1(y * MM)] as [number, number]),
    })),
    joints: plan.joints.map((j) => ({
      id: `J${j.id + 1}`,
      type: 'revolute',
      parent: names[j.parent],
      child: names[j.child],
      positionMm: [r1(j.x * MM), r1(j.y * MM)],
      limitsDeg: [r1(deg(j.lower)), r1(deg(j.upper))],
      motor: {
        maxTorqueNm: r3(j.gene.maxTorque),
        maxSpeedRadS: r3(j.gene.maxSpeed),
        maxSpeedRpm: r1((j.gene.maxSpeed * 60) / (2 * Math.PI)),
        peakPowerW: r1(j.gene.maxTorque * j.gene.maxSpeed),
        amplitudeDeg: r1(deg(j.gene.amplitude)),
        biasDeg: r1(deg(j.gene.bias)),
        phaseDeg: r1(deg(j.gene.phase)),
        frequencyHz: r3(g.frequency * j.gene.harmonic),
        direction: j.gene.direction,
      },
    })),
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LIMB_COLORS = ['#e8a23d', '#4fb8c9', '#c97bd1', '#7fbf6a', '#e0705f', '#8f9be8'];

/**
 * True-scale SVG diagram of the mechanism at its rest pose. User units are millimetres
 * (the root element is sized in mm), so the drawing imports into CAD/vector tools 1:1.
 */
export function exportSvg(genome: Genome, name: string, evaluation: Evaluation | null = null): string {
  const g = repairGenome(genome);
  const plan: BuildPlan = compileGenome(g);
  const pad = 90;
  const rows = plan.joints.length + plan.parts.length + 9;
  const minX = plan.bounds.minX * MM - pad;
  const maxX = Math.max(plan.bounds.maxX * MM + pad, minX + 900);
  const top = plan.bounds.maxY * MM + pad;
  const width = maxX - minX;
  // Annotation scale: text and markers grow with the drawing so they stay legible at 1:1.
  const k = width / 900;
  const tableRow = 15 * k;
  const fs = (size: number) => r1(size * k);
  const drawH = top + 50 * k;
  const height = drawH + rows * tableRow + 30 * k;
  // SVG y grows downwards: world (x, y) → (x − minX, top − y).
  const X = (x: number) => r1(x * MM - minX);
  const Y = (y: number) => r1(top - y * MM);
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${r1(width)}mm" height="${r1(height)}mm" viewBox="0 0 ${r1(width)} ${r1(height)}" font-family="Helvetica, Arial, sans-serif">`,
  );
  out.push(`<title>${esc(name)} — ${APP_NAME} mechanism diagram</title>`);
  out.push(`<desc>${esc(EXPORT_DISCLAIMER)} Units: millimetres. Rest pose.</desc>`);
  out.push(`<rect x="0" y="0" width="${r1(width)}" height="${r1(height)}" fill="#ffffff"/>`);
  out.push(`<g id="ground"><line x1="0" y1="${Y(0)}" x2="${r1(width)}" y2="${Y(0)}" stroke="#555" stroke-width="1.2"/>`);
  for (let x = 0; x < width; x += 20) out.push(`<line x1="${r1(x)}" y1="${Y(0)}" x2="${r1(x - 8)}" y2="${r1(Y(0) + 8)}" stroke="#999" stroke-width="0.6"/>`);
  out.push(`</g>`);

  out.push(`<g id="parts" stroke-width="1.5" stroke-linejoin="round">`);
  for (const p of [...plan.parts].sort((a, b) => a.layer - b.layer)) {
    const color = p.kind === 'chassis' ? '#333333' : LIMB_COLORS[p.limb % LIMB_COLORS.length];
    const pts = partOutline(p, 16)
      .map(([x, y]) => `${X(x)},${Y(y)}`)
      .join(' ');
    out.push(`<polygon id="${partName(p)}" points="${pts}" fill="${color}" fill-opacity="0.18" stroke="${color}"/>`);
    if (p.kind === 'segment') {
      const e = segmentEnds(p);
      out.push(`<line x1="${X(e.ax)}" y1="${Y(e.ay)}" x2="${X(e.bx)}" y2="${Y(e.by)}" stroke="${color}" stroke-width="0.5" stroke-dasharray="6 3"/>`);
    }
    out.push(`<text x="${X(p.x)}" y="${r1(Y(p.y) + 4 * k)}" font-size="${fs(11)}" text-anchor="middle" fill="#111">${partName(p)}</text>`);
  }
  out.push(`</g>`);

  out.push(`<g id="joints">`);
  for (const j of plan.joints) {
    const cx = X(j.x);
    const cy = Y(j.y);
    // Travel arc: child direction at rest ± limits.
    const child = plan.parts[j.child];
    const rad = r1(34 * k);
    const mark = r1(7 * k);
    const arm = r1(10 * k);
    const a0 = child.angle + j.lower;
    const a1 = child.angle + j.upper;
    const p0 = [cx + rad * Math.cos(a0), cy - rad * Math.sin(a0)];
    const p1 = [cx + rad * Math.cos(a1), cy - rad * Math.sin(a1)];
    out.push(`<path d="M ${r1(p0[0])} ${r1(p0[1])} A ${rad} ${rad} 0 ${j.upper - j.lower > Math.PI ? 1 : 0} 0 ${r1(p1[0])} ${r1(p1[1])}" fill="none" stroke="#b03030" stroke-width="0.8"/>`);
    out.push(`<circle cx="${cx}" cy="${cy}" r="${mark}" fill="#fff" stroke="#b03030" stroke-width="1.4"/>`);
    out.push(`<path d="M ${r1(cx - arm)} ${cy} H ${r1(cx + arm)} M ${cx} ${r1(cy - arm)} V ${r1(cy + arm)}" stroke="#b03030" stroke-width="0.6"/>`);
    out.push(`<text x="${r1(cx + arm)}" y="${r1(cy - arm)}" font-size="${fs(11)}" fill="#b03030">J${j.id + 1}</text>`);
  }
  out.push(`</g>`);

  // Overall dimensions.
  const bw = (plan.bounds.maxX - plan.bounds.minX) * MM;
  const bh = (plan.bounds.maxY - plan.bounds.minY) * MM;
  out.push(
    `<text x="${X((plan.bounds.minX + plan.bounds.maxX) / 2)}" y="${r1(Y(0) + 26 * k)}" font-size="${fs(11)}" text-anchor="middle" fill="#333">overall ${r1(bw)} × ${r1(bh)} mm at rest pose</text>`,
  );

  // Title block and tables.
  let ty = drawH + 8 * k;
  const line = (text: string, size = 11, weight = 'normal') => {
    out.push(`<text x="${fs(12)}" y="${r1(ty)}" font-size="${fs(size)}" font-weight="${weight}" font-family="'Courier New', Courier, monospace" fill="#111" xml:space="preserve">${esc(text)}</text>`);
    ty += tableRow;
  };
  out.push(`<g id="title-block">`);
  line(`${name} — ${APP_NAME} v${APP_VERSION} mechanism diagram (scale 1:1, units mm)`, 13, 'bold');
  line('GEOMETRY REFERENCE ONLY — not a fabrication-ready assembly. Simplified 2D simulation; no novelty or patentability claim.');
  line(`Total mass ${plan.totalMass.toFixed(2)} kg · base frequency ${g.frequency.toFixed(2)} Hz · ${plan.joints.length} motorised revolute joints · origin: ground below centre of mass`);
  if (evaluation) {
    const m = evaluation.metrics;
    line(
      m.valid
        ? `Simulated: ${m.distance.toFixed(2)} m forward in the scored window, actuator work ${m.energy.toFixed(0)} J, upright ${(m.uprightFraction * 100).toFixed(0)} %, fitness ${evaluation.fitness.toFixed(2)}`
        : `Simulated: disqualified (${m.dqReason ?? 'unknown'})`,
    );
  } else {
    line('Simulated: not evaluated');
  }
  line('PARTS    id         length  thickness  mass     centre (x, y)        angle    layer', 11, 'bold');
  for (const p of plan.parts) {
    line(
      `         ${partName(p).padEnd(10)} ${r1(p.length * MM).toFixed(1).padStart(6)}  ${r1(p.width * MM).toFixed(1).padStart(9)}  ${p.mass.toFixed(3).padStart(6)}kg  (${r1(p.x * MM).toFixed(1)}, ${r1(p.y * MM).toFixed(1)})`.padEnd(70) +
        `${deg(p.angle).toFixed(1).padStart(7)}°  ${String(p.layer).padStart(4)}`,
    );
  }
  line('JOINTS   id   parent → child        position (x, y)      limits            motor limit            drive', 11, 'bold');
  for (const j of plan.joints) {
    line(
      `         J${j.id + 1}`.padEnd(14) +
        `${partName(plan.parts[j.parent])} → ${partName(plan.parts[j.child])}`.padEnd(21) +
        `(${r1(j.x * MM).toFixed(1)}, ${r1(j.y * MM).toFixed(1)})`.padEnd(21) +
        `${deg(j.lower).toFixed(0)}° … +${deg(j.upper).toFixed(0)}°`.padEnd(18) +
        `${j.gene.maxTorque.toFixed(1)} N·m, ${j.gene.maxSpeed.toFixed(1)} rad/s`.padEnd(23) +
        `±${deg(j.gene.amplitude).toFixed(0)}° @ ${(g.frequency * j.gene.harmonic).toFixed(2)} Hz, φ ${deg(j.gene.phase).toFixed(0)}°`,
    );
  }
  out.push(`</g>`);
  out.push(`</svg>`);
  return out.join('\n');
}
