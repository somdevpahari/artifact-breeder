/**
 * Physics: Planck.js (Box2D) rigid-body simulation of one organism on the ground.
 *
 * Locomotion is never scripted. Each joint has a motor with a torque limit and a speed
 * limit; a proportional controller asks the motor to track a sinusoidal target angle, and
 * everything else — reaction forces, friction, falling over — comes from the solver.
 */
import { World, Vec2, Box, Circle, Polygon, RevoluteJoint } from 'planck';
import type { Body } from 'planck';
import type { Genome, SegmentGene } from './genome';
import { compileGenome, type BuildPlan } from './morphology';

export type Terrain = 'flat' | 'rough';

/** All quantities SI: metres, kilograms, seconds, radians. */
export interface SimConfig {
  /** Fixed integration timestep [s]. */
  dt: number;
  /** Solver iterations per step (sequential impulses). */
  velocityIterations: number;
  positionIterations: number;
  /** Gravitational acceleration, pointing down [m/s²]. */
  gravity: number;
  /** Coulomb friction coefficient of the ground [–]. Contact friction is √(μ_ground·μ_part). */
  groundFriction: number;
  /** Time with motors holding the rest pose before measurement starts [s]. */
  settleTime: number;
  /** Scored actuation time — the fixed evaluation budget [s]. */
  evalTime: number;
  /** Time over which the commanded oscillation ramps from 0 to full amplitude [s]. */
  rampTime: number;
  /** Proportional gain of the joint position controller [1/s]. */
  kp: number;
  /** Ground profile. `rough` is a fixed deterministic bump field (secondary feature). */
  terrain: Terrain;
  /** Peak height of rough-terrain bumps [m]. */
  roughness: number;
  /** Chassis tilt below which the organism counts as upright [rad]. */
  uprightAngle: number;
  /** Guard rails: a run is disqualified when any body exceeds these. */
  maxLinearSpeed: number; // [m/s]
  maxAngularSpeed: number; // [rad/s]
  /**
   * Box2D time-of-impact sub-stepping against static geometry. Absent = true, which is what
   * v0.1 used. v0.2 turns it off: TOI sub-steps ignore joints and pulled them centimetres apart.
   */
  continuousPhysics?: boolean;
  /** Reuse last step's constraint impulses as the solver's starting guess. Absent = true. */
  warmStarting?: boolean;
  /** Solve two-point contact manifolds as a block. Absent = true. */
  blockSolve?: boolean;
  /** Extra spawn height above the standard clearance [m]. Absent = 0. Probes sensitivity to initial conditions. */
  spawnLift?: number;
  /** Guard: disqualify when the two anchor points of any joint separate by more than this [m]. Absent or 0 = no guard (v0.1). */
  maxJointSeparation?: number;
  /** Rotate the complete articulated spawn pose about its COM [rad], preserving anchors. */
  spawnAngle?: number;
  /** Phase of the deterministic rough-ground harmonics [rad]. */
  terrainPhase?: number;
  /** Half-width of the flat region around spawn [m]. Default 2. */
  terrainFlatRadius?: number;
  /** Ground restitution [0–1]; default zero. */
  groundRestitution?: number;
}

/**
 * The v0.1 simulation settings, kept verbatim so historical experiments reproduce exactly.
 * Not recommended for new work: at 8 velocity iterations the constraint solver is far from
 * converged and evolution learns to exploit the residual (see docs/PHYSICS_INVESTIGATION.md).
 */
export const LEGACY_SIM_V01: SimConfig = {
  dt: 1 / 120,
  velocityIterations: 8,
  positionIterations: 3,
  gravity: 9.81,
  groundFriction: 0.9,
  settleTime: 2,
  evalTime: 10,
  rampTime: 0.5,
  kp: 12,
  terrain: 'flat',
  roughness: 0.06,
  uprightAngle: Math.PI / 3,
  maxLinearSpeed: 30,
  maxAngularSpeed: 80,
};

/**
 * v0.2 nominal settings, chosen from the convergence benchmark: half the timestep, eight
 * times the velocity iterations, no TOI sub-stepping, twice the settling time, and a guard
 * on joint separation.
 */
export const DEFAULT_SIM: SimConfig = {
  ...LEGACY_SIM_V01,
  dt: 1 / 240,
  velocityIterations: 64,
  positionIterations: 3,
  settleTime: 4,
  continuousPhysics: false,
  warmStarting: true,
  blockSolve: true,
  spawnLift: 0,
  maxJointSeparation: 0.02,
};

/** The v0.1 settings with every v0.2 field spelled out, so they survive merging and JSON. */
export const LEGACY_SIM_EXPLICIT: SimConfig = {
  ...LEGACY_SIM_V01,
  continuousPhysics: true,
  warmStarting: true,
  blockSolve: true,
  spawnLift: 0,
  maxJointSeparation: 0,
};

/**
 * Complete a simulation configuration.
 *
 * A configuration that names a timestep but says nothing about `continuousPhysics` was
 * written by v0.1 (that field did not exist), so it is completed with the v0.1 behaviour
 * and reproduces v0.1 results exactly. Anything else is completed with the v0.2 defaults.
 */
export function resolveSim(sim: Partial<SimConfig> = {}): SimConfig {
  const legacy = sim.dt !== undefined && sim.continuousPhysics === undefined;
  return { ...(legacy ? LEGACY_SIM_EXPLICIT : DEFAULT_SIM), ...sim };
}

/** True when a configuration uses the v0.1 solver settings that the investigation found unreliable. */
export function isLegacyNumerics(sim: SimConfig): boolean {
  return (sim.continuousPhysics ?? true) || sim.velocityIterations < 32;
}

/** Units and meaning of every simulation parameter (shown in the UI and exported with results). */
export const SIM_PARAM_DOCS: Record<keyof SimConfig, { unit: string; text: string }> = {
  spawnAngle: { unit: 'rad', text: 'Rigid rotation of the starting pose' },
  terrainPhase: { unit: 'rad', text: 'Rough-ground harmonic phase' },
  terrainFlatRadius: { unit: 'm', text: 'Flat region half-width around spawn' },
  groundRestitution: { unit: '–', text: 'Ground restitution coefficient' },
  dt: { unit: 's', text: 'Fixed integration timestep' },
  velocityIterations: { unit: 'iterations', text: 'Velocity solver iterations per step' },
  positionIterations: { unit: 'iterations', text: 'Position solver iterations per step' },
  gravity: { unit: 'm/s²', text: 'Gravitational acceleration (downward)' },
  groundFriction: { unit: '–', text: 'Ground Coulomb friction coefficient' },
  settleTime: { unit: 's', text: 'Unscored time holding the rest pose before measurement' },
  evalTime: { unit: 's', text: 'Scored actuation time (evaluation budget)' },
  rampTime: { unit: 's', text: 'Ramp-in time of the commanded oscillation' },
  kp: { unit: '1/s', text: 'Joint position controller gain' },
  terrain: { unit: '–', text: 'Ground profile' },
  roughness: { unit: 'm', text: 'Peak bump height on rough terrain' },
  uprightAngle: { unit: 'rad', text: 'Chassis tilt threshold for "upright"' },
  maxLinearSpeed: { unit: 'm/s', text: 'Disqualify when any body moves faster' },
  maxAngularSpeed: { unit: 'rad/s', text: 'Disqualify when any body spins faster' },
  continuousPhysics: { unit: '–', text: 'Time-of-impact sub-stepping (off in v0.2: it pulls joints apart)' },
  warmStarting: { unit: '–', text: 'Warm-start the constraint solver from the previous step' },
  blockSolve: { unit: '–', text: 'Solve two-point contacts as a block' },
  spawnLift: { unit: 'm', text: 'Extra spawn height (initial-condition probe)' },
  maxJointSeparation: { unit: 'm', text: 'Disqualify when a joint is pulled further apart than this' },
};

/** Numerical-integrity measurements taken on every evaluation. None of them enters the fitness. */
export interface Integrity {
  /** Largest distance between the two anchor points of any joint during the run [m]. Zero for an ideal pin. */
  maxJointSeparation: number;
  /** Largest joint angle excursion beyond a travel limit [rad]. */
  maxLimitOvershoot: number;
  /** Deepest ground penetration of any part [m]. */
  maxPenetration: number;
  /**
   * Largest net rise of (mechanical energy − motor work) over any interval [J]. Friction,
   * impacts and joint stops only remove energy, so positive values flag a residual, including work-quadrature and solver errors.
   */
  energyCreated: number;
  /** Ground contacts that began during the scored window. */
  contactBegins: number;
  /** Fastest body spin at any time [rad/s]. */
  maxSpin: number;
  /** Centre-of-mass speed when scoring began [m/s]; should be near zero. */
  settleSpeed: number;
  /** Whole-body RMS speed including rotation at scoring start; optional for old saves. */
  settleRmsSpeed?: number;
  /** Maximum relative velocity of paired joint anchors [m/s]. */
  maxAnchorSpeedError?: number;
}

export interface Metrics {
  valid: boolean;
  /** Why the run was disqualified, when `valid` is false. */
  dqReason: string | null;
  /** Net forward (+x) displacement of the centre of mass over the scored window [m]. */
  distance: number;
  /** Displacement during the second half of the scored window [m]. */
  distanceLate: number;
  /** Mechanical work done by all motors, Σ|τ·ω|·dt, over the scored window [J]. */
  energy: number;
  /** Total mass [kg]. */
  mass: number;
  /** Energy / (m·g·|distance|) [–]; null when the organism barely moved. */
  costOfTransport: number | null;
  /** Fraction of the scored window with chassis tilt below the upright threshold [0–1]. */
  uprightFraction: number;
  /** distance / evalTime [m/s]. */
  meanSpeed: number;
  /** Fastest body speed seen at any time, including settling [m/s]. */
  peakSpeed: number;
  /** Highest centre-of-mass height reached in the scored window [m]. */
  maxComHeight: number;
  /** Centre-of-mass x drift during the unscored settle phase [m]. */
  settleDrift: number;
  /** Structural complexity: moving segments (= motorised joints). */
  segments: number;
  /** Steps actually integrated and simulated time [s]. */
  steps: number;
  simTime: number;
  /** Numerical-integrity measurements (absent in results saved by v0.1). */
  integrity?: Integrity;
}

export type Phase = 'settle' | 'actuate' | 'done';

export interface JointRuntime {
  joint: RevoluteJoint;
  gene: SegmentGene;
  /** Last commanded target angle and applied motor torque (for rendering). */
  target: number;
  torque: number;
  /** Joint speed at the end of the previous step [rad/s] (for the work integral). */
  prevSpeed: number;
  /** Local anchor coordinates on the parent (a) and child (b) bodies [m]. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

/** Deterministic rough-ground height [m] at horizontal position x [m]. Flat near the spawn point. */
export function roughHeight(x: number, roughness: number, phase = 0, flatRadius = 2): number {
  const blend = Math.min(1, Math.max(0, (Math.abs(x) - flatRadius) / 1.5));
  const h = 0.5 * Math.sin(1.7 * x + 0.3 + phase) + 0.3 * Math.sin(3.9 * x + 1.1 + phase) + 0.2 * Math.sin(7.3 * x + 2.4 + phase);
  return roughness * blend * (0.5 + 0.5 * h);
}

export function groundHeight(x: number, cfg: SimConfig): number {
  if (cfg.terrain !== 'rough' || x < ROUGH_FROM || x >= ROUGH_TO) return 0;
  // Match the actual polygon top edges, rather than an unbuilt smooth curve.
  const x0 = ROUGH_FROM + Math.floor((x - ROUGH_FROM) / ROUGH_STEP) * ROUGH_STEP;
  const h = (v: number) => roughHeight(v, cfg.roughness, cfg.terrainPhase, cfg.terrainFlatRadius);
  return h(x0) + (h(x0 + ROUGH_STEP) - h(x0)) * ((x - x0) / ROUGH_STEP);
}

const GROUND_DEPTH = 5; // [m] ground slab thickness, so nothing can tunnel through
const ROUGH_FROM = -40;
const ROUGH_TO = 120;
const ROUGH_STEP = 0.25;

function buildGround(world: World, cfg: SimConfig): Body {
  const ground = world.createBody({ type: 'static' });
  const opts = { friction: cfg.groundFriction, restitution: cfg.groundRestitution ?? 0 };
  if (cfg.terrain === 'flat') {
    ground.createFixture({ shape: new Box(2000, GROUND_DEPTH / 2, new Vec2(0, -GROUND_DEPTH / 2), 0), ...opts });
    return ground;
  }
  // Rough terrain: thick convex columns whose top edges follow roughHeight().
  for (let x = ROUGH_FROM; x < ROUGH_TO - 1e-9; x += ROUGH_STEP) {
    const x1 = x + ROUGH_STEP;
    ground.createFixture({
      shape: new Polygon([
        new Vec2(x, -GROUND_DEPTH),
        new Vec2(x1, -GROUND_DEPTH),
        new Vec2(x1, roughHeight(x1, cfg.roughness, cfg.terrainPhase, cfg.terrainFlatRadius)),
        new Vec2(x, roughHeight(x, cfg.roughness, cfg.terrainPhase, cfg.terrainFlatRadius)),
      ]),
      ...opts,
    });
  }
  const far = 1000;
  ground.createFixture({ shape: new Box(far, GROUND_DEPTH / 2, new Vec2(ROUGH_FROM - far, -GROUND_DEPTH / 2), 0), ...opts });
  ground.createFixture({ shape: new Box(far, GROUND_DEPTH / 2, new Vec2(ROUGH_TO + far, -GROUND_DEPTH / 2), 0), ...opts });
  return ground;
}

/** Wrap an angle into (−π, π]. */
export function wrapAngle(a: number): number {
  let w = a % (2 * Math.PI);
  if (w > Math.PI) w -= 2 * Math.PI;
  if (w <= -Math.PI) w += 2 * Math.PI;
  return w;
}

/** Commanded joint angle relative to rest at actuation time tau [s]. */
export function targetAngle(gene: SegmentGene, frequency: number, tau: number, rampTime: number): number {
  if (tau <= 0) return 0;
  const ramp = rampTime > 0 ? Math.min(1, tau / rampTime) : 1;
  const wave = Math.sin(2 * Math.PI * gene.harmonic * frequency * tau + gene.phase);
  const raw = ramp * (gene.bias + gene.direction * gene.amplitude * wave);
  return Math.min(gene.limitHi, Math.max(gene.limitLo, raw));
}

/**
 * One organism in one world. `step()` advances exactly one fixed timestep; the same class
 * drives both headless fitness evaluation and the on-screen arena, so a replay is the
 * evaluation, not an animation of it.
 */
export class Simulation {
  readonly cfg: SimConfig;
  readonly genome: Genome;
  readonly plan: BuildPlan;
  readonly world: World;
  readonly ground: Body;
  readonly bodies: Body[] = [];
  readonly joints: JointRuntime[] = [];
  readonly totalMass: number;

  steps = 0;
  energy = 0;
  peakSpeed = 0;
  maxComHeight = 0;
  dqReason: string | null = null;

  private readonly settleSteps: number;
  private readonly evalSteps: number;
  /** Running numerical-integrity measurements (see `Integrity`). */
  readonly integrity: Integrity = { maxJointSeparation: 0, maxLimitOvershoot: 0, maxPenetration: 0, energyCreated: 0, contactBegins: 0, maxSpin: 0, settleSpeed: 0 };
  /** Net motor work so far, ∫τ·ω dt with the trapezoid rule [J] (signed; whole run including settling). */
  workSigned = 0;

  private uprightSteps = 0;
  private energy0 = 0;
  private residualMin = 0;
  /** Probe points for the penetration measurement: per part, local (x, y) and radius. */
  private probes: { body: Body; pts: [number, number, number][] }[] = [];
  private spawnComX = 0;
  private startComX: number | null = null;
  private halfComX: number | null = null;
  private endComX: number | null = null;

  constructor(genome: Genome, cfg: SimConfig = DEFAULT_SIM) {
    for (const key of ['dt', 'evalTime', 'gravity'] as const) {
      if (!Number.isFinite(cfg[key]) || cfg[key] <= 0) throw new Error(`Invalid simulation ${key}`);
    }
    if (!Number.isFinite(cfg.settleTime) || cfg.settleTime < 0) throw new Error('Invalid settleTime');
    for (const key of ['velocityIterations', 'positionIterations'] as const) {
      if (!Number.isInteger(cfg[key]) || cfg[key] < 1) throw new Error(`Invalid simulation ${key}`);
    }
    for (const key of ['spawnLift', 'spawnAngle', 'terrainPhase', 'terrainFlatRadius', 'groundRestitution'] as const) {
      if (cfg[key] !== undefined && !Number.isFinite(cfg[key])) throw new Error(`Invalid simulation ${key}`);
    }
    this.cfg = cfg;
    this.genome = genome;
    this.plan = compileGenome(genome);
    this.settleSteps = Math.round(cfg.settleTime / cfg.dt);
    this.evalSteps = Math.round(cfg.evalTime / cfg.dt);
    this.world = new World({
      gravity: new Vec2(0, -cfg.gravity),
      allowSleep: false,
      continuousPhysics: cfg.continuousPhysics ?? true,
      warmStarting: cfg.warmStarting ?? true,
      blockSolve: cfg.blockSolve ?? true,
    });
    this.ground = buildGround(this.world, cfg);

    // Rough terrain may be higher than y = 0 under a wide organism; lift the spawn pose by
    // the highest ground point beneath it. On flat ground this is exactly zero.
    let lift = 0;
    if (cfg.terrain === 'rough') {
      for (let x = this.plan.bounds.minX; x <= this.plan.bounds.maxX; x += 0.05) lift = Math.max(lift, roughHeight(x, cfg.roughness, cfg.terrainPhase, cfg.terrainFlatRadius));
    }
    lift += cfg.spawnLift ?? 0;

    for (const p of this.plan.parts) {
      const body = this.world.createBody({ type: 'dynamic', position: new Vec2(p.x, p.y + lift), angle: p.angle, allowSleep: false });
      // Negative group index: parts of the organism never collide with each other, only
      // with the ground (limbs are modelled as lying in separate parallel planes).
      const fix = { density: p.density, friction: p.friction, restitution: 0, filterGroupIndex: -1 };
      if (p.kind === 'chassis') {
        body.createFixture({ shape: new Box(p.length / 2, p.width / 2), ...fix });
      } else {
        // Capsule = box + two end discs. Half of each disc overlaps the box, so the discs
        // carry half density: total mass is exactly ρ·(L·w + π·r²), as in the build plan.
        const r = p.width / 2;
        const cap = { ...fix, density: p.density / 2 };
        body.createFixture({ shape: new Box(p.length / 2, r), ...fix });
        body.createFixture({ shape: new Circle(new Vec2(-p.length / 2, 0), r), ...cap });
        body.createFixture({ shape: new Circle(new Vec2(p.length / 2, 0), r), ...cap });
      }
      this.bodies.push(body);
      this.probes.push({
        body,
        pts:
          p.kind === 'chassis'
            ? [
                [-p.length / 2, -p.width / 2, 0],
                [p.length / 2, -p.width / 2, 0],
                [p.length / 2, p.width / 2, 0],
                [-p.length / 2, p.width / 2, 0],
              ]
            : [
                [-p.length / 2, 0, p.width / 2],
                [p.length / 2, 0, p.width / 2],
              ],
      });
    }
    // Rotate BEFORE constructing joints. Planck setTransform wraps each body's angle;
    // creating joints afterward records the correct branch-specific reference angles.
    let spawnAnchor = (x: number, y: number) => new Vec2(x, y + lift);
    if (cfg.spawnAngle) {
      const pivot = this.com();
      const c = Math.cos(cfg.spawnAngle), s = Math.sin(cfg.spawnAngle);
      for (const b of this.bodies) {
        const p = b.getPosition(), x = p.x - pivot.x, y = p.y - pivot.y;
        b.setTransform(new Vec2(pivot.x + c * x - s * y, pivot.y + s * x + c * y), b.getAngle() + cfg.spawnAngle);
      }
      // Restore safe clearance after the rigid rotation, without changing the pose.
      let raise = 0;
      for (const probe of this.probes) for (const [x, y, r] of probe.pts) {
        const w = probe.body.getWorldPoint(new Vec2(x, y));
        raise = Math.max(raise, groundHeight(w.x, cfg) + 0.01 + (cfg.spawnLift ?? 0) - (w.y - r));
      }
      for (const b of this.bodies) { const p = b.getPosition(); b.setTransform(new Vec2(p.x, p.y + raise), b.getAngle()); }
      spawnAnchor = (x, y) => {
        const dx = x - pivot.x, dy = y + lift - pivot.y;
        return new Vec2(pivot.x + c * dx - s * dy, pivot.y + s * dx + c * dy + raise);
      };
    }
    for (const j of this.plan.joints) {
      const joint = this.world.createJoint(
        new RevoluteJoint(
          {
            enableLimit: true,
            lowerAngle: j.lower,
            upperAngle: j.upper,
            enableMotor: true,
            maxMotorTorque: j.gene.maxTorque,
            motorSpeed: 0,
            collideConnected: false,
          },
          this.bodies[j.parent],
          this.bodies[j.child],
          spawnAnchor(j.x, j.y),
        ),
      ) as RevoluteJoint;
      const la = joint.getLocalAnchorA();
      const lb = joint.getLocalAnchorB();
      this.joints.push({ joint, gene: j.gene, target: 0, torque: 0, prevSpeed: 0, ax: la.x, ay: la.y, bx: lb.x, by: lb.y });
    }
    let mass = 0;
    for (const b of this.bodies) mass += b.getMass();
    this.totalMass = mass;
    this.spawnComX = this.com().x;
    this.energy0 = this.mechanicalEnergy();
    this.world.on('begin-contact', () => {
      if (this.steps >= this.settleSteps) this.integrity.contactBegins++;
    });
  }

  /** Restart the energy bookkeeping from the current state (used after moving the spawn pose). */
  rebaseEnergy(): void {
    this.energy0 = this.mechanicalEnergy();
  }

  /** Kinetic plus gravitational potential energy of the organism [J]. */
  mechanicalEnergy(): number {
    let e = 0;
    const g = this.cfg.gravity;
    for (const b of this.bodies) {
      const v = b.getLinearVelocity();
      const w = b.getAngularVelocity();
      const m = b.getMass();
      e += 0.5 * m * (v.x * v.x + v.y * v.y) + 0.5 * b.getInertia() * w * w + m * g * b.getWorldCenter().y;
    }
    return e;
  }

  /** Update the integrity measurements after a step. Observes only; never changes the state. */
  private measureIntegrity(): void {
    const { cfg, integrity } = this;
    for (const jr of this.joints) {
      const speed = jr.joint.getJointSpeed();
      // Work of the motor impulse over the step: impulse × mean relative speed.
      this.workSigned += jr.torque * cfg.dt * 0.5 * (jr.prevSpeed + speed);
      jr.prevSpeed = speed;
      const ta = jr.joint.getBodyA().getTransform();
      const tb = jr.joint.getBodyB().getTransform();
      const dx = ta.p.x + ta.q.c * jr.ax - ta.q.s * jr.ay - (tb.p.x + tb.q.c * jr.bx - tb.q.s * jr.by);
      const dy = ta.p.y + ta.q.s * jr.ax + ta.q.c * jr.ay - (tb.p.y + tb.q.s * jr.bx + tb.q.c * jr.by);
      const sep = Math.hypot(dx, dy);
      if (sep > integrity.maxJointSeparation) integrity.maxJointSeparation = sep;
      const va = jr.joint.getBodyA().getLinearVelocityFromWorldPoint(jr.joint.getAnchorA());
      const vb = jr.joint.getBodyB().getLinearVelocityFromWorldPoint(jr.joint.getAnchorB());
      integrity.maxAnchorSpeedError = Math.max(integrity.maxAnchorSpeedError ?? 0, Math.hypot(va.x - vb.x, va.y - vb.y));
      const angle = jr.joint.getJointAngle();
      const over = Math.max(0, jr.gene.limitLo - angle, angle - jr.gene.limitHi);
      if (over > integrity.maxLimitOvershoot) integrity.maxLimitOvershoot = over;
    }
    const residual = this.mechanicalEnergy() - this.energy0 - this.workSigned;
    if (residual < this.residualMin) this.residualMin = residual;
    if (residual - this.residualMin > integrity.energyCreated) integrity.energyCreated = residual - this.residualMin;
    for (const probe of this.probes) {
      const t = probe.body.getTransform();
      for (const [lx, ly, r] of probe.pts) {
        const wx = t.p.x + t.q.c * lx - t.q.s * ly;
        const wy = t.p.y + t.q.s * lx + t.q.c * ly;
        const depth = groundHeight(wx, cfg) - (wy - r);
        if (depth > integrity.maxPenetration) integrity.maxPenetration = depth;
      }
    }
  }

  /** Energy removed by friction, impacts and stops so far (plus numerical loss) [J]. */
  get energyDissipated(): number {
    return -(this.mechanicalEnergy() - this.energy0 - this.workSigned);
  }

  get chassis(): Body {
    return this.bodies[0];
  }

  /** Simulated time since spawn [s]. */
  get time(): number {
    return this.steps * this.cfg.dt;
  }

  /** Time since the motors started oscillating [s] (negative during settling). */
  get actuationTime(): number {
    return (this.steps - this.settleSteps) * this.cfg.dt;
  }

  get phase(): Phase {
    if (this.dqReason) return 'done';
    if (this.steps < this.settleSteps) return 'settle';
    if (this.steps < this.settleSteps + this.evalSteps) return 'actuate';
    return 'done';
  }

  get finished(): boolean {
    return this.phase === 'done';
  }

  /** Mass-weighted centre of mass of the whole organism [m]. */
  com(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    let m = 0;
    for (const b of this.bodies) {
      const c = b.getWorldCenter();
      const bm = b.getMass();
      x += c.x * bm;
      y += c.y * bm;
      m += bm;
    }
    return { x: x / m, y: y / m };
  }

  /** Centre-of-mass x at the start of the scored window [m]; null while settling. */
  get scoreStartX(): number | null {
    return this.startComX;
  }

  /** Displacement so far within the scored window [m] (0 while settling). */
  get distanceSoFar(): number {
    if (this.startComX === null) return 0;
    return (this.endComX ?? this.com().x) - this.startComX;
  }

  get uprightFractionSoFar(): number {
    const scored = Math.min(Math.max(this.steps - this.settleSteps, 0), this.evalSteps);
    return scored > 0 ? this.uprightSteps / scored : 1;
  }

  private measureSettling(): void {
      let px = 0, py = 0, kinetic2 = 0;
      for (const b of this.bodies) {
        const v = b.getLinearVelocity(), m = b.getMass(), w = b.getAngularVelocity();
        px += m * v.x; py += m * v.y;
        kinetic2 += m * (v.x * v.x + v.y * v.y) + b.getInertia() * w * w;
      }
      this.integrity.settleSpeed = Math.hypot(px, py) / this.totalMass;
      this.integrity.settleRmsSpeed = Math.sqrt(kinetic2 / this.totalMass);
  }

  /** Advance one fixed timestep. Returns false once the run is finished or disqualified. */
  step(): boolean {
    if (this.finished) return false;
    const { cfg } = this;
    const comBefore = this.steps === this.settleSteps - 1 || this.steps === this.settleSteps ? this.com().x : 0;
    if (this.steps === this.settleSteps) { this.startComX = comBefore; this.measureSettling(); }
    const scoring = this.steps >= this.settleSteps;
    const tau = this.actuationTime;

    // Controller: proportional tracking of the target angle through the joint motor.
    for (const jr of this.joints) {
      const target = scoring ? targetAngle(jr.gene, this.genome.frequency, tau, cfg.rampTime) : 0;
      const error = target - jr.joint.getJointAngle();
      const speed = Math.min(jr.gene.maxSpeed, Math.max(-jr.gene.maxSpeed, cfg.kp * error));
      jr.joint.setMotorSpeed(speed);
      jr.target = target;
    }

    this.world.step(cfg.dt, cfg.velocityIterations, cfg.positionIterations);
    this.steps++;

    // Mechanical work of the actuators over this step.
    const invDt = 1 / cfg.dt;
    for (const jr of this.joints) {
      jr.torque = jr.joint.getMotorTorque(invDt);
      if (scoring) this.energy += Math.abs(jr.torque * jr.joint.getJointSpeed()) * cfg.dt;
    }
    this.measureIntegrity();

    // Guard rails against numerical blow-ups and tunnelling.
    for (const b of this.bodies) {
      const p = b.getPosition();
      const v = b.getLinearVelocity();
      const w = b.getAngularVelocity();
      const speed = Math.hypot(v.x, v.y);
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(speed) || !Number.isFinite(w)) {
        this.dqReason = 'non-finite state (numerical failure)';
        break;
      }
      if (speed > this.peakSpeed) this.peakSpeed = speed;
      if (speed > cfg.maxLinearSpeed) {
        this.dqReason = `body speed ${speed.toFixed(1)} m/s exceeded the ${cfg.maxLinearSpeed} m/s guard`;
        break;
      }
      if (Math.abs(w) > this.integrity.maxSpin) this.integrity.maxSpin = Math.abs(w);
      if (Math.abs(w) > cfg.maxAngularSpeed) {
        this.dqReason = `body spin ${Math.abs(w).toFixed(1)} rad/s exceeded the ${cfg.maxAngularSpeed} rad/s guard`;
        break;
      }
      if (p.y < -1) {
        this.dqReason = 'a body passed through the ground';
        break;
      }
    }
    if (!this.dqReason && cfg.maxJointSeparation && this.integrity.maxJointSeparation > cfg.maxJointSeparation) {
      this.dqReason = `a joint was pulled ${(this.integrity.maxJointSeparation * 1000).toFixed(0)} mm apart, beyond the ${(cfg.maxJointSeparation * 1000).toFixed(0)} mm guard`;
    }
    if (this.dqReason) return false;

    if (scoring) {
      const c = this.com();
      if (c.y > this.maxComHeight) this.maxComHeight = c.y;
      if (Math.abs(wrapAngle(this.chassis.getAngle())) < cfg.uprightAngle) this.uprightSteps++;
      const scored = this.steps - this.settleSteps;
      if (scored === Math.floor(this.evalSteps / 2)) this.halfComX = c.x;
      if (scored === this.evalSteps) this.endComX = c.x;
    }
    return !this.finished;
  }

  /** Run to the end of the evaluation budget (or disqualification). */
  runToEnd(): Metrics {
    while (this.step()) {
      /* fixed-step integration */
    }
    return this.metrics();
  }

  /** Metrics for the run so far; final once `finished` is true. */
  metrics(): Metrics {
    const cfg = this.cfg;
    const valid = this.dqReason === null;
    const start = this.startComX;
    const end = this.endComX ?? this.com().x;
    const distance = valid && start !== null ? end - start : 0;
    const distanceLate = valid && this.halfComX !== null ? end - this.halfComX : 0;
    const weight = this.totalMass * cfg.gravity;
    return {
      valid,
      dqReason: this.dqReason,
      distance,
      distanceLate,
      energy: this.energy,
      mass: this.totalMass,
      costOfTransport: valid && Math.abs(distance) > 0.05 ? this.energy / (weight * Math.abs(distance)) : null,
      uprightFraction: this.uprightFractionSoFar,
      meanSpeed: distance / cfg.evalTime,
      peakSpeed: this.peakSpeed,
      maxComHeight: this.maxComHeight,
      settleDrift: (start ?? this.com().x) - this.spawnComX,
      segments: this.joints.length,
      steps: this.steps,
      simTime: this.time,
      integrity: { ...this.integrity },
    };
  }
}
