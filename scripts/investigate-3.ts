// Investigation step 3 (v0.1 physics): (a) is control tied to physical time? (b) velocity
// vs position iterations, (c) do organisms come to rest before scoring, and how far does
// an unpowered twin drift?   npx tsx scripts/investigate-3.ts
import fs from 'node:fs';
import { diagnose } from '../src/core/diagnostics';
import { V01_EXPERIMENTS as EXAMPLE_EXPERIMENTS } from './lib/v01';
import { randomGenome, cloneGenome, type Genome } from '../src/core/genome';
import { LEGACY_SIM_V01 as DEFAULT_SIM, Simulation, targetAngle } from '../src/core/physics';
import { Rng } from '../src/core/rng';

const f = (v: number, d = 2) => v.toFixed(d);
const B: Genome = JSON.parse(fs.readFileSync('baseline/v0.1/experiments/B-efficient.champion.genome.json', 'utf8')).genome;
const exB = EXAMPLE_EXPERIMENTS[1];

console.log('(a) Timing audit on champion B: physical duration and commanded waveform at each timestep');
console.log('dt       steps   sim time  scored time  target zero-crossings (joint 1)  max |target(dt) − target(reference)| sampled every 1/60 s');
for (const div of [0.5, 1, 2, 4, 8]) {
  const cfg = { ...exB.sim, dt: exB.sim.dt / div };
  const sim = new Simulation(B, cfg);
  const gene = sim.joints[0].gene;
  let crossings = 0;
  let prev = 0;
  let worst = 0;
  const every = Math.round(1 / 60 / cfg.dt);
  while (sim.step()) {
    const cur = sim.joints[0].target - gene.bias;
    if (sim.actuationTime > cfg.rampTime && prev !== 0 && Math.sign(cur) !== Math.sign(prev)) crossings++;
    prev = cur;
    if (sim.steps % every === 0) {
      // The controller was last called with the time at the start of this step.
      const tau = sim.actuationTime - cfg.dt;
      worst = Math.max(worst, Math.abs(sim.joints[0].target - targetAngle(gene, B.frequency, tau, cfg.rampTime)));
    }
  }
  const m = sim.metrics();
  console.log(`1/${String(Math.round(1 / cfg.dt)).padEnd(6)} ${String(m.steps).padStart(6)} ${f(m.simTime, 4).padStart(9)} ${f(m.simTime - cfg.settleTime, 4).padStart(11)} ${String(crossings).padStart(12)} ${worst.toExponential(1).padStart(40)}`);
}
console.log(`expected zero crossings ≈ 2 · harmonic · f · (evalTime − ramp) = ${f(2 * B.limbs[0].segments[0].harmonic * B.frequency * (exB.sim.evalTime - exB.sim.rampTime), 1)}`);

console.log('\n(b) Champion B at dt = 1/120 s, TOI off: velocity and position iterations varied separately');
console.log('vel/pos   distance  jointSep  penetration  motor work');
for (const [vi, pi] of [[4, 3], [8, 3], [16, 3], [32, 3], [64, 3], [128, 3], [8, 1], [8, 6], [8, 12], [8, 24], [64, 24]]) {
  const d = diagnose(B, { ...exB.sim, continuousPhysics: false, velocityIterations: vi, positionIterations: pi });
  console.log(`${`${vi}/${pi}`.padEnd(8)} ${f(d.metrics.distance).padStart(8)} ${f(d.maxJointSeparation * 1000, 1).padStart(7)}mm ${f(d.maxPenetration * 1000, 1).padStart(9)}mm ${f(d.metrics.energy, 0).padStart(10)} J`);
}

console.log('\n(c) 300 random genomes, v0.1 settings: are they at rest when scoring starts, and does an unpowered twin drift?');
const rng = new Rng(4242);
const speeds: number[] = [];
const drifts: number[] = [];
const actives: number[] = [];
for (let i = 0; i < 300; i++) {
  const g = randomGenome(rng);
  const sim = new Simulation(g, DEFAULT_SIM);
  const settleSteps = Math.round(DEFAULT_SIM.settleTime / DEFAULT_SIM.dt);
  let x0 = 0;
  while (sim.steps < settleSteps) {
    if (sim.steps === settleSteps - 12) x0 = sim.com().x;
    sim.step();
  }
  speeds.push(Math.abs(sim.com().x - x0) / (12 * DEFAULT_SIM.dt));
  actives.push(sim.runToEnd().distance);
  const passive = cloneGenome(g);
  passive.limbs.forEach((l) => l.segments.forEach((s) => ((s.amplitude = 0), (s.bias = 0))));
  drifts.push(new Simulation(passive, DEFAULT_SIM).runToEnd().distance);
}
const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
const abs = (a: number[]) => a.map(Math.abs);
console.log(`COM speed at the end of settling [m/s]: median ${f(q(speeds, 0.5), 4)}, 90th pct ${f(q(speeds, 0.9), 4)}, max ${f(q(speeds, 1), 3)}; moving faster than 0.05 m/s: ${speeds.filter((s) => s > 0.05).length} of 300`);
console.log(`|unpowered-twin displacement| in the scored window [m]: median ${f(q(abs(drifts), 0.5), 4)}, 90th pct ${f(q(abs(drifts), 0.9), 3)}, 99th pct ${f(q(abs(drifts), 0.99), 3)}, max ${f(q(abs(drifts), 1), 3)}; larger than 0.10 m: ${drifts.filter((d) => Math.abs(d) > 0.1).length} of 300`);
console.log(`for scale, |powered displacement|: median ${f(q(abs(actives), 0.5))}, 90th pct ${f(q(abs(actives), 0.9))} m`);
