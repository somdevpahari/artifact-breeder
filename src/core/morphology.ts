/**
 * Genome → build plan.
 *
 * The plan is pure geometry: a list of rigid parts and the revolute joints that connect
 * them, all expressed in world coordinates at the spawn pose. The physics module, the
 * renderer and the exporters all consume the same plan, so what you see, what is
 * simulated and what is exported cannot drift apart.
 *
 * The plan is a generic tree (each part names its parent), so a richer genome with
 * branching limbs only needs a new compiler; nothing downstream assumes serial chains.
 */
import type { Genome, SegmentGene } from './genome';

const MAX_LAYER_STRIDE = 3;

/** Gap between the lowest point of the rest pose and the ground at spawn [m]. */
export const SPAWN_CLEARANCE = 0.01;

export interface PartPlan {
  id: number;
  kind: 'chassis' | 'segment';
  /** Parent part id, −1 for the chassis (tree root). */
  parent: number;
  /** Limb index (−1 for chassis) and segment index within the limb. */
  limb: number;
  seg: number;
  /** Out-of-plane layer for a physical build. Limbs do not collide with each other in 2D. */
  layer: number;
  /** Centre position [m] and orientation [rad] in the spawn pose. Local +x runs along the part. */
  x: number;
  y: number;
  angle: number;
  /** Chassis: box length × width. Segment: capsule of centre distance `length`, thickness `width`. */
  length: number;
  width: number;
  density: number;
  friction: number;
  /** Planar area [m²] and resulting mass [kg]. */
  area: number;
  mass: number;
}

export interface JointPlan {
  id: number;
  parent: number;
  child: number;
  /** Anchor in world coordinates at spawn [m]. */
  x: number;
  y: number;
  /** Travel limits relative to the rest pose [rad]. */
  lower: number;
  upper: number;
  limb: number;
  seg: number;
  gene: SegmentGene;
}

export interface BuildPlan {
  parts: PartPlan[];
  joints: JointPlan[];
  totalMass: number;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export function capsuleArea(length: number, width: number): number {
  return length * width + Math.PI * (width / 2) ** 2;
}

/** Axis-aligned extent of a part in the plan's pose. */
export function partExtent(p: PartPlan): { minX: number; maxX: number; minY: number; maxY: number } {
  const c = Math.cos(p.angle);
  const s = Math.sin(p.angle);
  if (p.kind === 'chassis') {
    const hx = p.length / 2;
    const hy = p.width / 2;
    const ex = Math.abs(c) * hx + Math.abs(s) * hy;
    const ey = Math.abs(s) * hx + Math.abs(c) * hy;
    return { minX: p.x - ex, maxX: p.x + ex, minY: p.y - ey, maxY: p.y + ey };
  }
  const hx = (p.length / 2) * Math.abs(c);
  const hy = (p.length / 2) * Math.abs(s);
  const r = p.width / 2;
  return { minX: p.x - hx - r, maxX: p.x + hx + r, minY: p.y - hy - r, maxY: p.y + hy + r };
}

/** The two end centres of a segment capsule (proximal first). */
export function segmentEnds(p: PartPlan): { ax: number; ay: number; bx: number; by: number } {
  const dx = (Math.cos(p.angle) * p.length) / 2;
  const dy = (Math.sin(p.angle) * p.length) / 2;
  return { ax: p.x - dx, ay: p.y - dy, bx: p.x + dx, by: p.y + dy };
}

/**
 * Compile a genome into a build plan placed at the standard initial condition:
 * centre of mass at x = 0, lowest point SPAWN_CLEARANCE above the ground line y = 0,
 * rest pose, zero velocity.
 */
export function compileGenome(g: Genome): BuildPlan {
  const parts: PartPlan[] = [];
  const joints: JointPlan[] = [];
  const ch = g.chassis;
  parts.push({
    id: 0,
    kind: 'chassis',
    parent: -1,
    limb: -1,
    seg: -1,
    layer: 0,
    x: 0,
    y: 0,
    angle: 0,
    length: ch.length,
    width: ch.height,
    density: ch.density,
    friction: ch.friction,
    area: ch.length * ch.height,
    mass: ch.density * ch.length * ch.height,
  });

  g.limbs.forEach((limb, li) => {
    let anchorX = (limb.attachX * ch.length) / 2;
    let anchorY = (limb.attachY * ch.height) / 2;
    let parentId = 0;
    // Direction of the first segment: restAngle measured from straight down, CCW positive.
    let angle = -Math.PI / 2;
    limb.segments.forEach((seg, si) => {
      angle += seg.restAngle;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const id = parts.length;
      const area = capsuleArea(seg.length, seg.width);
      parts.push({
        id,
        kind: 'segment',
        parent: parentId,
        limb: li,
        seg: si,
        // Alternate sides of the chassis plane so neighbouring limbs can pass each other.
        layer: (li % 2 === 0 ? 1 : -1) * (Math.floor(li / 2) * MAX_LAYER_STRIDE + si + 1),
        x: anchorX + (dx * seg.length) / 2,
        y: anchorY + (dy * seg.length) / 2,
        angle,
        length: seg.length,
        width: seg.width,
        density: seg.density,
        friction: seg.friction,
        area,
        mass: seg.density * area,
      });
      joints.push({
        id: joints.length,
        parent: parentId,
        child: id,
        x: anchorX,
        y: anchorY,
        lower: seg.limitLo,
        upper: seg.limitHi,
        limb: li,
        seg: si,
        gene: seg,
      });
      anchorX += dx * seg.length;
      anchorY += dy * seg.length;
      parentId = id;
    });
  });

  // Standard initial condition: shift so COM x = 0 and the lowest point clears the ground.
  let totalMass = 0;
  let comX = 0;
  let minY = Infinity;
  for (const p of parts) {
    totalMass += p.mass;
    comX += p.mass * p.x;
    minY = Math.min(minY, partExtent(p).minY);
  }
  comX /= totalMass;
  const shiftX = -comX;
  const shiftY = SPAWN_CLEARANCE - minY;
  for (const p of parts) {
    p.x += shiftX;
    p.y += shiftY;
  }
  for (const j of joints) {
    j.x += shiftX;
    j.y += shiftY;
  }
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const p of parts) {
    const e = partExtent(p);
    bounds.minX = Math.min(bounds.minX, e.minX);
    bounds.maxX = Math.max(bounds.maxX, e.maxX);
    bounds.minY = Math.min(bounds.minY, e.minY);
    bounds.maxY = Math.max(bounds.maxY, e.maxY);
  }
  return { parts, joints, totalMass, bounds };
}



/**
 * Structural checks on a compiled plan. Returns problems; empty when the mechanism is a
 * single connected tree of finite, positive-mass parts with every joint anchored on both
 * of the bodies it connects.
 */
export function validatePlan(plan: BuildPlan): string[] {
  const errors: string[] = [];
  const n = plan.parts.length;
  if (n < 2) errors.push('mechanism has no limbs');
  if (plan.joints.length !== n - 1) errors.push(`expected ${n - 1} joints for ${n} parts, found ${plan.joints.length}`);
  for (const p of plan.parts) {
    for (const v of [p.x, p.y, p.angle, p.length, p.width, p.mass]) {
      if (!Number.isFinite(v)) errors.push(`part ${p.id} has a non-finite value`);
    }
    if (!(p.mass > 0)) errors.push(`part ${p.id} has non-positive mass`);
    if (!(p.length > 0 && p.width > 0)) errors.push(`part ${p.id} has degenerate geometry`);
  }
  // Connectivity: every part must be reachable from the chassis through joints.
  const adjacency: number[][] = Array.from({ length: n }, () => []);
  for (const j of plan.joints) {
    if (j.parent < 0 || j.parent >= n || j.child < 0 || j.child >= n || j.parent === j.child) {
      errors.push(`joint ${j.id} references invalid parts`);
      continue;
    }
    adjacency[j.parent].push(j.child);
    adjacency[j.child].push(j.parent);
    if (!(j.lower < j.upper)) errors.push(`joint ${j.id} has unordered limits`);
    if (j.upper - j.lower > Math.PI) errors.push(`joint ${j.id} travel exceeds 180° (continuous rotation is not allowed)`);
    for (const pid of [j.parent, j.child]) {
      if (!pointOnPart(plan.parts[pid], j.x, j.y)) errors.push(`joint ${j.id} anchor is not on part ${pid}`);
    }
  }
  const seen = new Array<boolean>(n).fill(false);
  const stack = [0];
  seen[0] = true;
  while (stack.length) {
    const cur = stack.pop() as number;
    for (const nb of adjacency[cur]) {
      if (!seen[nb]) {
        seen[nb] = true;
        stack.push(nb);
      }
    }
  }
  const unreachable = seen.filter((s) => !s).length;
  if (unreachable > 0) errors.push(`${unreachable} part(s) are disconnected from the chassis`);
  if (Math.abs(plan.bounds.minY - SPAWN_CLEARANCE) > 1e-6) errors.push('spawn pose does not rest at the standard clearance');
  return errors;
}

/** True when a world point lies on (or within tolerance of) a part's solid shape. */
export function pointOnPart(p: PartPlan, x: number, y: number, tol = 1e-6): boolean {
  const c = Math.cos(-p.angle);
  const s = Math.sin(-p.angle);
  const lx = (x - p.x) * c - (y - p.y) * s;
  const ly = (x - p.x) * s + (y - p.y) * c;
  if (p.kind === 'chassis') return Math.abs(lx) <= p.length / 2 + tol && Math.abs(ly) <= p.width / 2 + tol;
  const cx = Math.max(-p.length / 2, Math.min(p.length / 2, lx));
  return Math.hypot(lx - cx, ly) <= p.width / 2 + tol;
}
