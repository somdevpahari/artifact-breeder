import {describe,it,expect} from 'vitest';
import {Simulation,DEFAULT_SIM} from '../src/core/physics';
import {SimulationTrace,compareTraces} from '../src/core/trace';
import {simpleBiped} from '../scripts/lib/panel';
const cfg={...DEFAULT_SIM,settleTime:0.1,evalTime:0.5};
describe('bounded physics observer',()=>{
 it('leaves every measured result unchanged and records both phases',()=>{
  const plain=new Simulation(simpleBiped(),cfg).runToEnd();
  const t=new SimulationTrace(new Simulation(simpleBiped(),cfg),{samplePeriod:cfg.dt});
  expect(t.runToEnd()).toEqual(plain);
  expect(t.samples[0].time).toBe(0);expect(t.samples[0].commandTime).toBeNull();
  expect(t.samples.at(-1)?.time).toBe(0.6);expect(t.samples.some(s=>s.phase==='actuate')).toBe(true);
  expect(t.samples[1].commandTime).toBeCloseTo(0,14);
  expect(t.events.some(e=>e.kind==='begin')).toBe(true);
  expect(t.samples.some(s=>s.stepContact.normalImpulse>0)).toBe(true);
  for(const s of t.samples)for(const j of s.joints){expect(j.motorImpulse).toBeCloseTo(j.torque*cfg.dt,14);expect(j.saturation).toBeLessThanOrEqual(1+1e-12);}
 });
 it('copies contact data rather than retaining Planck recycled arrays',()=>{
  const t=new SimulationTrace(new Simulation(simpleBiped(),cfg),{samplePeriod:cfg.dt});
  while(!t.samples.some(s=>s.stepContact.normalImpulse>0))t.step();
  const before=JSON.stringify(t.samples);const count=t.samples.length;t.runToEnd();
  expect(JSON.stringify(t.samples.slice(0,count))).toBe(before);
 });
 it('bounds sample/event storage and reports truncation',()=>{
  const t=new SimulationTrace(new Simulation(simpleBiped(),cfg),{samplePeriod:cfg.dt,maxSamples:2,maxEvents:0,eventSnapshots:true});t.runToEnd();
  expect(t.samples).toHaveLength(2);expect(t.events).toHaveLength(0);expect(t.droppedSamples).toBeGreaterThan(0);expect(t.droppedEvents).toBeGreaterThan(0);
 });
 it('limits capture to a focused physical interval',()=>{
  const t=new SimulationTrace(new Simulation(simpleBiped(),cfg),{startTime:0.2,endTime:0.3,samplePeriod:0.025,eventSnapshots:true});t.runToEnd();
  expect(t.samples.length).toBeGreaterThan(0);for(const s of [...t.samples,...t.events]){expect(s.time).toBeGreaterThanOrEqual(0.2-1e-10);expect(s.time).toBeLessThanOrEqual(0.3+1e-10);}
 });
 it('records the actual disqualification step and cause',()=>{
  const t=new SimulationTrace(new Simulation(simpleBiped(),{...cfg,maxLinearSpeed:0.001}));t.runToEnd();
  const e=t.events.find(e=>e.kind==='dq');expect(e?.step).toBe(1);expect(e?.time).toBe(cfg.dt);expect(e?.reason).toMatch(/body speed/);expect(t.samples.at(-1)?.terminal).toBe(true);
 });
 it('matches timestamps across different timestep grids',()=>{
  const a=new SimulationTrace(new Simulation(simpleBiped(),cfg),{samplePeriod:1/60});a.runToEnd();
  const b=new SimulationTrace(new Simulation(simpleBiped(),{...cfg,dt:cfg.dt/2}),{samplePeriod:1/60});b.runToEnd();
  const self=compareTraces(a.samples,a.samples);expect(self.firstPosition).toBeNull();expect(self.firstContactMismatch).toBeNull();
  expect(compareTraces(a.samples,b.samples).matchedSamples).toBe(a.samples.length);
 });
 it('rejects invalid bounds and late attachment',()=>{
  for(const o of [{samplePeriod:0},{startTime:-1},{endTime:NaN},{maxEvents:1.5},{maxSamples:-1}])expect(()=>new SimulationTrace(new Simulation(simpleBiped(),cfg),o)).toThrow();
  const s=new Simulation(simpleBiped(),cfg);s.step();expect(()=>new SimulationTrace(s)).toThrow(/before stepping/);
 });
});

import {numericalAgreement} from '../src/core/robustness';
it('does not certify corrupted finite-score evidence',()=>{
 const m=new Simulation(simpleBiped(),cfg).runToEnd();
 const ids=['nominal','double-iterations','fourfold-iterations','strict-half','strict-quarter'];
 for(const field of ['maxJointSeparation','maxPenetration'])for(const value of [NaN,Infinity,-1]){
  const corrupt={...m,integrity:{...m.integrity!,[field]:value}};
  expect(numericalAgreement(Object.fromEntries(ids.map(id=>[id,corrupt]))).status).toBe('unresolved');
 }
});
