// One pilot run. It uses the app's own Simulation class, unchanged, and adds two things from
// outside: a controller that updates at a fixed 240 Hz, and an optional step on the ground.
import { createHash } from 'node:crypto';
import { Box, Vec2 } from 'planck';
import { Evolution } from '../../src/core/evolution';
import { OBJECTIVE_PRESETS, evaluateGenome } from '../../src/core/fitness';
import type { Genome } from '../../src/core/genome';
import { DEFAULT_SIM, Simulation, type SimConfig } from '../../src/core/physics';
import { CONTROL_HZ, STEP_LENGTH, type Change } from './design';

export interface RunSpec {
  genome: Genome;
  hz: number;
  iterations: number;
  change: Change | null;
  /** Step height and the gap between it and the machine's front at the start [m]. */
  step: { height: number; ahead: number } | null;
}

export interface RunResult {
  valid: boolean;
  dqReason: string | null;
  distance: number;
  /** Rearmost point of the machine at the end, and the far side of the step [m]. */
  rear: number;
  farSide: number | null;
  crossed: boolean | null;
  maxJointSeparation: number;
  energyCreated: number;
  steps: number;
  /** SHA-256 of every body's position, angle and velocity, 240 times a second. */
  motion: string;
}

export function simConfig(spec: Pick<RunSpec, 'hz' | 'iterations' | 'change'>): SimConfig {
  const base: SimConfig = { ...DEFAULT_SIM, dt: 1 / spec.hz, velocityIterations: spec.iterations };
  if (!spec.change) return base;
  return { ...base, spawnLift: spec.change.lift, spawnAngle: spec.change.tilt, groundFriction: base.groundFriction * spec.change.friction };
}

/** Let motor commands through only 240 times a second. Between updates the last command holds. */
export function holdController(sim: Simulation, hz: number): void {
  const every = hz / CONTROL_HZ;
  if (!Number.isInteger(every) || every < 1) throw new Error(`${hz} Hz is not a multiple of ${CONTROL_HZ} Hz`);
  for (const { joint } of sim.joints) {
    const set = joint.setMotorSpeed.bind(joint);
    joint.setMotorSpeed = (speed: number) => {
      if (sim.steps % every === 0) set(speed);
    };
  }
}

/** Adds the step and returns the x position of its far side [m]. */
export function addStep(sim: Simulation, step: { height: number; ahead: number }): number {
  const near = sim.plan.bounds.maxX + step.ahead;
  const shape = new Box(STEP_LENGTH / 2, step.height / 2, new Vec2(near + STEP_LENGTH / 2, step.height / 2), 0);
  sim.world.createBody({ type: 'static' }).createFixture({ shape, friction: sim.cfg.groundFriction, restitution: 0 });
  return near + STEP_LENGTH;
}

/** Smallest x coordinate of any part [m]. */
export function rearmost(sim: Simulation): number {
  let rear = Infinity;
  sim.plan.parts.forEach((part, i) => {
    const body = sim.bodies[i];
    for (const end of [-1, 1]) {
      if (part.kind === 'chassis') for (const side of [-1, 1]) rear = Math.min(rear, body.getWorldPoint(new Vec2((end * part.length) / 2, (side * part.width) / 2)).x);
      else rear = Math.min(rear, body.getWorldPoint(new Vec2((end * part.length) / 2, 0)).x - part.width / 2);
    }
  });
  return rear;
}

/** Verdict 2: a valid run that ends with every part beyond the far side of the step. */
export const hasCrossed = (valid: boolean, rear: number, farSide: number): boolean => valid && rear > farSide;

/** Hashes every body's state. Rows are collected and hashed in blocks, which is much faster. */
class MotionHash {
  private readonly hash = createHash('sha256');
  private readonly block: Float64Array;
  private used = 0;

  constructor(private readonly sim: Simulation) {
    this.block = new Float64Array(sim.bodies.length * 6 * 256);
  }

  add(): void {
    for (const b of this.sim.bodies) {
      const p = b.getPosition();
      const v = b.getLinearVelocity();
      this.block[this.used++] = p.x;
      this.block[this.used++] = p.y;
      this.block[this.used++] = b.getAngle();
      this.block[this.used++] = v.x;
      this.block[this.used++] = v.y;
      this.block[this.used++] = b.getAngularVelocity();
    }
    if (this.used === this.block.length) this.flush();
  }

  private flush(): void {
    this.hash.update(new Uint8Array(this.block.buffer, 0, this.used * 8));
    this.used = 0;
  }

  digest(): string {
    this.flush();
    return this.hash.digest('hex');
  }
}

function finish(sim: Simulation, hz: number): string {
  const every = hz / CONTROL_HZ;
  const motion = new MotionHash(sim);
  motion.add();
  for (let more = true; more; ) {
    more = sim.step();
    if (!more || sim.steps % every === 0) motion.add();
  }
  return motion.digest();
}

export function runWorld(spec: RunSpec): RunResult {
  const sim = new Simulation(spec.genome, simConfig(spec));
  holdController(sim, spec.hz);
  const farSide = spec.step ? addStep(sim, spec.step) : null;
  const motion = finish(sim, spec.hz);
  const m = sim.metrics();
  const rear = rearmost(sim);
  return {
    valid: m.valid,
    dqReason: m.dqReason,
    distance: m.distance,
    rear,
    farSide,
    crossed: farSide === null ? null : hasCrossed(m.valid, rear, farSide),
    maxJointSeparation: m.integrity!.maxJointSeparation,
    energyCreated: m.integrity!.energyCreated,
    steps: m.steps,
    motion,
  };
}

/** The app's own run at its default settings, with nothing added. */
export function runApp(genome: Genome): { motion: string; distance: number } {
  const sim = new Simulation(genome, DEFAULT_SIM);
  const motion = finish(sim, CONTROL_HZ);
  return { motion, distance: sim.metrics().distance };
}

export interface Champion {
  seed: number;
  genome: Genome;
  /** The distance the champion was selected for [m]: its single scoring run at 240/64. */
  claim: number;
  fitness: number;
  evaluations: number;
}

/** One search with the app's settings: "Go far", 16 organisms, 184 evaluations. */
export function evolveChampion(seed: number): Champion {
  const budget = 184;
  const evo = new Evolution({ populationSize: 16, eliteCount: 2, immigrants: 1, validateTop: 4, seed, robust: false, generations: 12 }, DEFAULT_SIM, { ...OBJECTIVE_PRESETS[0].weights });
  evo.evaluateAll();
  while (evo.cost + 14 <= budget) evo.stepGeneration();
  const best = evo.champion!;
  return { seed, genome: best.genome, claim: best.evaluation!.metrics.distance, fitness: best.evaluation!.fitness, evaluations: evo.simRuns };
}

const PLAIN = { hz: 240, iterations: 64, change: null };

/** The two checks every champion must pass before its runs count. Returns the problems found. */
export function checkChampion(c: Champion): string[] {
  const problems: string[] = [];
  const app = runApp(c.genome);
  const flat = runWorld({ genome: c.genome, ...PLAIN, step: null });
  if (app.motion !== flat.motion || app.distance !== flat.distance) problems.push('the runner does not reproduce the app');
  if (evaluateGenome(c.genome, DEFAULT_SIM, { ...OBJECTIVE_PRESETS[0].weights }).metrics.distance !== c.claim) problems.push('the claimed distance does not reproduce');
  const away = runWorld({ genome: c.genome, ...PLAIN, step: { height: 0.1, ahead: 1000 } });
  if (away.motion !== flat.motion) problems.push('a step out of reach changes the run');
  return problems;
}
