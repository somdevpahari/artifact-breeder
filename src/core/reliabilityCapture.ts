import type { Contact, Fixture } from 'planck';
import { Simulation, type SimConfig } from './physics';
import type { Genome } from './genome';
import { scoreMetrics, type FitnessWeights } from './fitness';

export type BodyState = [number, number, number, number, number, number];
export type JointState = [number, number, number];
export interface Frame {
  step: number; com: [number, number]; bodies: BodyState[]; joints: JointState[]; progress: number;
}
export interface Episode {
  key: string; start: number; end: number; normal: number; tangent: number; nx: number; ny: number;
}
export interface CaptureOptions { controllerHz: number; sampleHz: number; initialVx?: number }
export function rate(dt: number) {
  const hz = Math.round(1 / dt);
  if (!Number.isSafeInteger(hz) || hz < 1 || Math.abs(dt * hz - 1) > 1e-10) throw Error('Requires an integer physics rate in Hz.');
  return hz;
}
export function gcd(a: number, b: number): number { return b === 0 ? a : gcd(b, a % b); }

/** Separate diagnostic world. Control updates remain aligned to the coarser physical clock. */
export function capture(genome: Genome, cfg: SimConfig, weights: FitnessWeights, options: CaptureOptions) {
  const hz = rate(cfg.dt);
  for (const f of [options.controllerHz, options.sampleHz]) {
    if (!Number.isSafeInteger(f) || f < 1 || hz % f) throw Error('Unsupported sampling or controller grid.');
  }
  const total = cfg.settleTime + cfg.evalTime;
  if (total * options.sampleHz > 20000 || total * hz > 500000) throw Error('Run exceeds the diagnostic recording budget.');
  for (const t of [cfg.settleTime, total]) for (const f of [options.controllerHz, options.sampleHz]) {
    if (Math.abs(t * f - Math.round(t * f)) > 1e-8) throw Error('Phase boundary falls between diagnostic clock ticks.');
  }
  const sim = new Simulation(genome, cfg);
  if (options.initialVx) for (const b of sim.bodies) b.setLinearVelocity({ x: options.initialVx, y: 0 });
  const controlStride = hz / options.controllerHz;
  if (controlStride > 1) for (const {joint} of sim.joints) {
    const apply = joint.setMotorSpeed.bind(joint);
    joint.setMotorSpeed = speed => { if (sim.steps % controlStride === 0) apply(speed); };
  }
  const ids = new Map<Fixture, string>();
  for (const [i, body] of [sim.ground, ...sim.bodies].entries()) {
    let j = 0;
    for (let f = body.getFixtureList(); f; f = f.getNext()) ids.set(f, i === 0 ? 'g'+j++ : 'b'+(i-1)+'f'+j++);
  }
  const episodes: Episode[] = [], last = new Map<string, Episode>();
  let truncated = false;
  sim.world.on('post-solve', (contact, impulse) => {
    // 1.4.2 reports backing arrays of length two even if the block solver discarded a point.
    const c = contact as Contact & {v_pointCount: number; v_normal: {x: number; y: number}};
    const a = c.getFixtureA(), b = c.getFixtureB(), groundA = a.getBody() === sim.ground;
    const key = ids.get(groundA ? b : a) + '/' + ids.get(groundA ? a : b);
    const start = sim.steps/hz, end = (sim.steps+1)/hz;
    let e = last.get(key);
    if (!e || e.end < start) {
      if (episodes.length >= 150000) { truncated = true; return; }
      e = {key, start, end, normal:0, tangent:0, nx:0, ny:0};
      last.set(key,e); episodes.push(e);
    }
    e.end = end;
    for (let i=0; i<c.v_pointCount; i++) {
      const n = impulse.normalImpulses[i], sign = groundA ? 1 : -1;
      e.normal += n; e.tangent += Math.abs(impulse.tangentImpulses[i]);
      e.nx += sign*n*c.v_normal.x; e.ny += sign*n*c.v_normal.y;
    }
  });
  function sample(): Frame {
    const com = sim.com();
    return {step:sim.steps, com:[com.x,com.y], progress:sim.distanceSoFar,
      bodies:sim.bodies.map(b => {const p=b.getWorldCenter(), v=b.getLinearVelocity();
        return [p.x,p.y,b.getAngle(),v.x,v.y,b.getAngularVelocity()];}),
      joints:sim.joints.map(({joint}) => [joint.getJointAngle(),joint.getJointSpeed(),joint.getMotorSpeed()])};
  }
  const frames = [sample()];
  let saturated = 0, motorSteps = 0;
  while (!sim.finished) {
    const scored = sim.phase === 'actuate';
    sim.step();
    if (scored) for (const {joint,torque} of sim.joints) {
      motorSteps++;
      if (joint.getMaxMotorTorque()>0 && Math.abs(torque)>=joint.getMaxMotorTorque()*(1-1e-9)) saturated++;
    }
    if (sim.steps % (hz/options.sampleHz) === 0) frames.push(sample());
  }
  const evaluation = scoreMetrics(sim.metrics(), weights, cfg.gravity);
  return {settings:cfg, options, hz, steps:sim.steps, mass:sim.totalMass, frames, episodes, truncated,
    evaluation, saturationFraction:motorSteps ? saturated/motorSteps : null};
}
export type RecordRun = ReturnType<typeof capture>;
