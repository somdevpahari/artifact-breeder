import { describe, expect, it } from 'vitest';
import { DEFAULT_SIM, Simulation, roughHeight, targetAngle, wrapAngle } from '../src/core/physics';
import { compileGenome, SPAWN_CLEARANCE } from '../src/core/morphology';
import { repairGenome } from '../src/core/genome';
import { FAST_SIM, genomes, simpleBiped } from './helpers';

describe('initial conditions in the physics world', () => {
  it('starts every organism at rest, at x = 0, just above the ground', () => {
    for (const g of genomes(40, 11)) {
      const sim = new Simulation(g, FAST_SIM);
      expect(Math.abs(sim.com().x)).toBeLessThan(1e-6);
      for (const b of sim.bodies) {
        expect(b.getLinearVelocity().x).toBe(0);
        expect(b.getLinearVelocity().y).toBe(0);
        expect(b.getAngularVelocity()).toBe(0);
      }
      expect(sim.plan.bounds.minY).toBeCloseTo(SPAWN_CLEARANCE, 9);
      expect(sim.time).toBe(0);
      expect(sim.phase).toBe('settle');
    }
  });

  it('gives the physics bodies the masses the build plan predicts', () => {
    for (const g of genomes(40, 12)) {
      const sim = new Simulation(g, FAST_SIM);
      sim.plan.parts.forEach((p, i) => expect(sim.bodies[i].getMass()).toBeCloseTo(p.mass, 6));
      expect(sim.totalMass).toBeCloseTo(sim.plan.totalMass, 6);
    }
  });

  it('uses the same duration and step count for every organism', () => {
    const steps = genomes(10, 13).map((g) => new Simulation(g, FAST_SIM).runToEnd().steps);
    const expected = Math.round(FAST_SIM.settleTime / FAST_SIM.dt) + Math.round(FAST_SIM.evalTime / FAST_SIM.dt);
    expect(new Set(steps)).toEqual(new Set([expected]));
  });
});

describe('collision and ground contact', () => {
  it('rests a passive organism on the ground without sinking or drifting', () => {
    const g = simpleBiped();
    g.limbs.forEach((l) => l.segments.forEach((s) => (s.amplitude = 0)));
    const sim = new Simulation(g, FAST_SIM);
    const m = sim.runToEnd();
    expect(m.valid).toBe(true);
    // Legs are 0.5 m + rounded foot: the chassis must stay propped up, not fall through.
    const chassisY = sim.chassis.getPosition().y;
    expect(chassisY).toBeGreaterThan(0.5);
    expect(chassisY).toBeLessThan(0.75);
    for (const b of sim.bodies) expect(Math.hypot(b.getLinearVelocity().x, b.getLinearVelocity().y)).toBeLessThan(0.05);
    // No actuation, no locomotion.
    expect(Math.abs(m.distance)).toBeLessThan(0.02);
    expect(m.energy).toBeLessThan(1);
  });

  it('never lets any body pass below the ground surface in 60 random runs', () => {
    for (const g of genomes(60, 21)) {
      const sim = new Simulation(g, FAST_SIM);
      const plan = sim.plan;
      let lowest = Infinity;
      while (sim.step()) {
        if (sim.steps % 10 !== 0) continue;
        sim.bodies.forEach((b, i) => {
          const p = plan.parts[i];
          const reach = p.kind === 'chassis' ? Math.hypot(p.length, p.width) / 2 : p.length / 2 + p.width / 2;
          // Centre height plus the part's furthest reach must stay above ground (small solver slop allowed).
          lowest = Math.min(lowest, b.getPosition().y + reach);
        });
        // Body centres themselves must stay above the surface minus a small penetration tolerance.
        for (const b of sim.bodies) expect(b.getPosition().y).toBeGreaterThan(-0.03);
      }
      expect(lowest).toBeGreaterThan(0);
    }
  });

  it('makes contact with the ground: contacts exist after settling', () => {
    const sim = new Simulation(simpleBiped(), FAST_SIM);
    for (let i = 0; i < 120; i++) sim.step();
    let touching = 0;
    for (let c = sim.world.getContactList(); c; c = c.getNext()) if (c.isTouching()) touching++;
    expect(touching).toBeGreaterThan(0);
  });

  it('falls under gravity before touching down', () => {
    const sim = new Simulation(simpleBiped(), FAST_SIM);
    sim.step();
    for (const b of sim.bodies) expect(b.getLinearVelocity().y).toBeLessThan(0);
  });

  it('builds rough terrain that is flat at the spawn point and bounded elsewhere', () => {
    for (let x = -2; x <= 2; x += 0.1) expect(roughHeight(x, 0.06)).toBe(0);
    let max = 0;
    for (let x = -30; x <= 100; x += 0.05) {
      const hgt = roughHeight(x, 0.06);
      expect(hgt).toBeGreaterThanOrEqual(0);
      max = Math.max(max, hgt);
    }
    expect(max).toBeGreaterThan(0.02);
    expect(max).toBeLessThanOrEqual(0.06 + 1e-9);
    const m = new Simulation(simpleBiped(), { ...FAST_SIM, terrain: 'rough' }).runToEnd();
    expect(m.valid).toBe(true);
  });
});

describe('motors and joints', () => {
  it('keeps joint angles inside their limits and motor torque under its limit', () => {
    for (const g of genomes(25, 31)) {
      const sim = new Simulation(g, FAST_SIM);
      while (sim.step()) {
        for (const jr of sim.joints) {
          expect(Math.abs(jr.torque)).toBeLessThanOrEqual(jr.gene.maxTorque + 1e-6);
          const angle = jr.joint.getJointAngle();
          // Box2D resolves limit violations over a few steps; allow a small overshoot.
          expect(angle).toBeGreaterThan(jr.gene.limitLo - 0.15);
          expect(angle).toBeLessThan(jr.gene.limitHi + 0.15);
        }
      }
    }
  });

  it('commands targets that respect amplitude, bias, ramp and limits', () => {
    const seg = simpleBiped().limbs[0].segments[0];
    expect(targetAngle(seg, 1, -1, 0.5)).toBe(0);
    expect(targetAngle(seg, 1, 0, 0.5)).toBe(0);
    // Quarter period at 1 Hz, fully ramped: sin = 1 → amplitude.
    expect(targetAngle(seg, 1, 1.25, 0.5)).toBeCloseTo(0.6, 9);
    // Half-way through the ramp the command is halved.
    expect(targetAngle(seg, 1, 0.25, 0.5)).toBeCloseTo(0.3, 9);
    expect(targetAngle({ ...seg, direction: -1 }, 1, 1.25, 0.5)).toBeCloseTo(-0.6, 9);
    expect(targetAngle({ ...seg, amplitude: 1.2, limitHi: 0.4 }, 1, 1.25, 0.5)).toBe(0.4);
    expect(targetAngle({ ...seg, harmonic: 2 }, 1, 1.125, 0.5)).toBeCloseTo(0.6, 9);
  });

  it('moves an actuated walker but not its unpowered twin', () => {
    const powered = new Simulation(simpleBiped(), DEFAULT_SIM).runToEnd();
    const dead = simpleBiped();
    dead.limbs.forEach((l) => l.segments.forEach((s) => (s.maxTorque = 2, s.amplitude = 0)));
    const unpowered = new Simulation(repairGenome(dead), DEFAULT_SIM).runToEnd();
    expect(powered.energy).toBeGreaterThan(10);
    expect(Math.abs(unpowered.distance)).toBeLessThan(0.05);
  });

  it('wraps angles into (−π, π]', () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(-3 * Math.PI)).toBeCloseTo(Math.PI, 12);
    expect(wrapAngle(2 * Math.PI + 0.5)).toBeCloseTo(0.5, 12);
  });
});

describe('numerical guard rails', () => {
  it('disqualifies a run that breaks the speed guard instead of scoring it', () => {
    const sim = new Simulation(simpleBiped(), { ...FAST_SIM, maxLinearSpeed: 0.05 });
    const m = sim.runToEnd();
    expect(m.valid).toBe(false);
    expect(m.dqReason).toMatch(/exceeded/);
    expect(m.distance).toBe(0);
    expect(sim.finished).toBe(true);
    expect(sim.step()).toBe(false);
  });

  it('keeps every state finite and under the guards for 150 random organisms', () => {
    let dq = 0;
    for (const g of genomes(150, 41)) {
      const m = new Simulation(g, FAST_SIM).runToEnd();
      if (!m.valid) {
        dq++;
        continue;
      }
      expect(Number.isFinite(m.distance)).toBe(true);
      expect(Number.isFinite(m.energy)).toBe(true);
      expect(m.peakSpeed).toBeLessThanOrEqual(FAST_SIM.maxLinearSpeed);
    }
    // Disqualification is allowed, but should be rare for genomes inside the legal ranges.
    expect(dq).toBeLessThan(15);
  });

  it('is unaffected by spawn geometry: the plan and the world agree', () => {
    const g = genomes(1, 55)[0];
    const plan = compileGenome(g);
    const sim = new Simulation(g, FAST_SIM);
    plan.parts.forEach((p, i) => {
      expect(sim.bodies[i].getPosition().x).toBeCloseTo(p.x, 9);
      expect(sim.bodies[i].getPosition().y).toBeCloseTo(p.y, 9);
      expect(sim.bodies[i].getAngle()).toBeCloseTo(p.angle, 9);
    });
  });
});
