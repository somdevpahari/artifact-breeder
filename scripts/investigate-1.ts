// Investigation step 1 (v0.1 physics, unmodified): reproduce the champions' timestep
// sensitivity and collect diagnostics.   npx tsx scripts/investigate-1.ts
import fs from 'node:fs';
import { diagnose } from '../src/core/diagnostics';
import { evaluateGenome } from '../src/core/fitness';
import { V01_EXPERIMENTS as EXAMPLE_EXPERIMENTS } from './lib/v01';
import type { Genome } from '../src/core/genome';

const f = (v: number, d = 2) => v.toFixed(d);
for (const ex of EXAMPLE_EXPERIMENTS) {
  const genome: Genome = JSON.parse(fs.readFileSync(`baseline/v0.1/experiments/${ex.id}.champion.genome.json`, 'utf8')).genome;
  console.log(`\n=== ${ex.id} champion: ${genome.limbs.length} limbs, f=${f(genome.frequency)} Hz`);
  console.log('limbs:', genome.limbs.map((l) => l.segments.map((s) => `L${f(s.length)} w${f(s.width, 3)} rho${f(s.density, 1)} T${f(s.maxTorque, 0)} v${f(s.maxSpeed, 1)} A${f(s.amplitude)} h${s.harmonic} mu${f(s.friction)}`).join(' | ')).join('  ||  '));
  console.log(`chassis: L${f(genome.chassis.length)} H${f(genome.chassis.height)} rho${f(genome.chassis.density, 1)} mu${f(genome.chassis.friction)}`);
  console.log('dt        dist   late   fit    E_abs  W_sgn  E_created  jointSep  limitOver  penetr  contacts/s  meanC  air   vmax  wmax  sat   lim   track');
  for (const div of [0.5, 1, 2, 4, 8]) {
    const cfg = { ...ex.sim, dt: ex.sim.dt / div };
    const d = diagnose(genome, cfg);
    const fit = evaluateGenome(genome, cfg, ex.weights).fitness;
    const m = d.metrics;
    console.log(
      `1/${String(Math.round(1 / cfg.dt)).padEnd(5)} ${f(m.distance).padStart(6)} ${f(m.distanceLate).padStart(6)} ${f(fit).padStart(6)} ${f(m.energy, 0).padStart(6)} ${f(d.workSigned, 0).padStart(6)} ${f(d.energyCreated, 2).padStart(9)} ${f(d.maxJointSeparation * 1000, 1).padStart(7)}mm ${f(d.maxLimitOvershoot, 3).padStart(8)} ${f(d.maxPenetration * 1000, 1).padStart(6)}mm ${f(d.contactRate, 1).padStart(8)} ${f(d.meanContacts).padStart(6)} ${f(d.airborneFraction).padStart(5)} ${f(d.maxSpeed, 1).padStart(5)} ${f(d.maxSpin, 1).padStart(5)} ${f(d.torqueSaturation).padStart(5)} ${f(d.limitFraction).padStart(5)} ${f(d.trackingError, 3)}`,
    );
  }
}
