import fs from 'node:fs';
import {describe,it,expect} from 'vitest';
import {Vec2} from 'planck';
import {Simulation,DEFAULT_SIM,groundHeight,roughHeight,targetAngle,type Metrics} from '../src/core/physics';
import {Evolution, type EvalTask} from '../src/core/evolution';
import {evaluateGenome,DEFAULT_WEIGHTS,type Evaluation} from '../src/core/fitness';
import {buildSuite,VALIDATION_CONDITIONS} from '../src/core/integrity';
import {numericalAgreement,MECHANICAL_PROBES,MECHANICAL_HOLDOUTS,spread} from '../src/core/robustness';
import {simpleBiped,FAST_SIM} from './helpers';
const sim={...FAST_SIM,settleTime:0.1,evalTime:0.2};
const base=evaluateGenome(simpleBiped(),sim,DEFAULT_WEIGHTS);
const fake=(fitness:number,valid=true):Evaluation=>({...base,fitness,metrics:{...base.metrics,valid,distance:fitness}});
describe('v0.3 physical probes and diagnostic corrections',()=>{
 it('rotates all bodies without separating anchors or changing joint rest angles',()=>{
  const s=new Simulation(simpleBiped(),{...sim,spawnAngle:0.02,spawnLift:0.003});
  expect(s.chassis.getAngle()).toBeCloseTo(0.02,12);
  for(const {joint:j} of s.joints){expect(Vec2.distance(j.getAnchorA(),j.getAnchorB())).toBeLessThan(1e-12);expect(j.getJointAngle()).toBeCloseTo(0,12);}
 });
 it('preserves joint rest angles when a tilted genome crosses the ±π branch',()=>{
  const state=JSON.parse(fs.readFileSync('baseline/v0.1/experiments/B-efficient.experiment.json','utf8'));
  for(const ind of state.population) for(const angle of [Math.PI/180,-Math.PI/180]) {
    const s=new Simulation(ind.genome,{...DEFAULT_SIM,dt:1/960,velocityIterations:256,spawnAngle:angle});
    for(const {joint:j} of s.joints){expect(j.getJointAngle()).toBeCloseTo(0,12);expect(Vec2.distance(j.getAnchorA(),j.getAnchorB())).toBeLessThan(1e-12);}
    s.step();expect(s.integrity.maxLimitOvershoot).toBeLessThan(0.01);expect(s.integrity.maxJointSeparation).toBeLessThan(0.001);
  }
 });
 it('zero-valued new physical fields preserve old dynamics exactly',()=>{
  const a=evaluateGenome(simpleBiped(),sim,DEFAULT_WEIGHTS);
  const b=evaluateGenome(simpleBiped(),{...sim,spawnAngle:0,terrainPhase:0,terrainFlatRadius:2,groundRestitution:0},DEFAULT_WEIGHTS);
  expect(b).toEqual(a);
 });
 it('detects vertical motion at scoring start even when horizontal velocity is zero',()=>{
  const s=new Simulation(simpleBiped(),{...sim,settleTime:0,spawnLift:2});
  for(const b of s.bodies)b.setLinearVelocity(new Vec2(0,-2));
  s.step();expect(s.integrity.settleSpeed).toBeCloseTo(2,12);expect(s.integrity.settleRmsSpeed).toBeCloseTo(2,12);
 });
 it('detects internal limb motion hidden by COM cancellation',()=>{
  const s=new Simulation(simpleBiped(),{...sim,settleTime:0,spawnLift:2});
  const a=s.bodies[1],b=s.bodies[2];
  a.setLinearVelocity(new Vec2(1,0));b.setLinearVelocity(new Vec2(-a.getMass()/b.getMass(),0));
  s.step();expect(s.integrity.settleSpeed).toBeLessThan(1e-12);expect(s.integrity.settleRmsSpeed).toBeGreaterThan(0.1);
 });
 it('reports the built polygon terrain height rather than a smooth curve',()=>{
  const cfg={...sim,terrain:'rough' as const,roughness:0.1,terrainPhase:0.7,terrainFlatRadius:0};
  const x=3.125;
  expect(groundHeight(x,cfg)).toBeCloseTo((roughHeight(3,0.1,0.7,0)+roughHeight(3.25,0.1,0.7,0))/2,14);
  expect(groundHeight(121,cfg)).toBe(0);
 });
 it('keeps physical durations and sampled target waveforms identical across the ladder',()=>{
  const gene=simpleBiped().limbs[0].segments[0];
  for(const hz of [240,480,960]){
   const s=new Simulation(simpleBiped(),{...sim,dt:1/hz});s.runToEnd();
   expect(s.time).toBeCloseTo(0.3,12);
   expect(targetAngle(gene,1,(hz/10)*(1/hz),0.5)).toBeCloseTo(targetAngle(gene,1,0.1,0.5),14);
  }
 });
 it('rejects invalid integration settings before a run can hang',()=>{
  for(const cfg of [{dt:0},{dt:NaN},{evalTime:Infinity},{velocityIterations:0},{spawnAngle:NaN}])expect(()=>new Simulation(simpleBiped(),{...sim,...cfg})).toThrow();
 });
 it('keeps holdouts and physical probes out of the evolutionary validation set',()=>{
  const ids=new Set(VALIDATION_CONDITIONS.map(c=>c.id));
  for(const c of [...MECHANICAL_PROBES,...MECHANICAL_HOLDOUTS])expect(ids.has(c.id)).toBe(false);
  const suite=buildSuite(DEFAULT_SIM);expect(new Set(suite.map(r=>r.id)).size).toBe(suite.length);
  for(const c of MECHANICAL_PROBES){const s=suite.find(r=>r.id===c.id)!.sim;expect(s.dt).toBe(DEFAULT_SIM.dt/4);expect(s.velocityIterations).toBe(256);}
 });
 it('never treats a large upward refinement change as numerical agreement',()=>{
  const m=(d:number):Metrics=>({...base.metrics,distance:d});
  const r={nominal:m(1),'double-iterations':m(1),'fourfold-iterations':m(4),'strict-half':m(4),'strict-quarter':m(4)};
  expect(numericalAgreement(r).status).toBe('unresolved');
  expect(numericalAgreement({}).status).toBe('incomplete');
  expect(numericalAgreement({...r,nominal:{...m(1),valid:false}}).status).toBe('disqualified');
 });
 it('does not hide disqualifications behind means of survivors',()=>{
  const s=spread([fake(2).metrics,fake(3).metrics,fake(0,false).metrics],4);
  expect(s.dq).toBe(1);expect(s.mean).toBe(2.5);expect(s.retained).toBe(0.5);
  expect(spread([fake(0,false).metrics],4).mean).toBeNull();
 });
});
describe('adaptive validation',()=>{
 const make=(adaptive=true)=>new Evolution({populationSize:8,eliteCount:1,validateTop:2,robust:true,adaptive},sim);
 function drain(e:Evolution,fn:(t:EvalTask)=>Evaluation){for(let ts=e.pendingTasks();ts.length;ts=e.pendingTasks())for(const t of ts)e.applyResult(t,fn(t));e.recordStats();}
 const response=(t:EvalTask)=>{const i=Number(t.individualId.split('-')[1]);return fake(t.condition==='nominal'?20-i:i<3?1-i:20-i);};
 it('produces the same leading group as exhaustive validation while skipping dominated checks',()=>{
  const a=make();drain(a,response);
  const b=make(false);for(const p of b.population){p.evaluation=response({individualId:p.id,condition:'nominal'} as EvalTask);for(const c of VALIDATION_CONDITIONS)b.applyResult({individualId:p.id,condition:c.id,cost:1} as EvalTask,response({individualId:p.id,condition:c.id} as EvalTask));}
  expect(a.ranked().slice(0,2).map(p=>p.id)).toEqual(b.ranked().slice(0,2).map(p=>p.id));
  expect(a.simRuns).toBeLessThan(32);expect(a.ranked().slice(0,2).every(p=>p.validation?.complete)).toBe(true);
  expect(a.population.some(p=>p.validation&&!p.validation.complete)).toBe(true);
 });
 it('never increases a partial minimum or calls an incomplete candidate a champion',()=>{
  const e=make();for(const t of e.pendingTasks())e.applyResult(t,response(t));e.recordStats();expect(e.champion).toBeNull();
  for(const t of e.pendingTasks()){const p=e.population.find(p=>p.id===t.individualId)!;const before=e.score(p);e.applyResult(t,response(t));expect(e.score(p)).toBeLessThanOrEqual(before);}
 });
 it('is independent of worker completion order and resumes a partial generation exactly',()=>{
  const a=make(),b=make();
  for(let ts=a.pendingTasks();ts.length;ts=a.pendingTasks()){
   const tb=b.pendingTasks();expect(tb.map(t=>t.key)).toEqual(ts.map(t=>t.key));
   for(const t of ts)a.applyResult(t,response(t));for(const t of [...tb].reverse())b.applyResult(t,response(t));
  }
  a.recordStats();b.recordStats();expect(a.serialize().population).toEqual(b.serialize().population);
  const partial=make();for(const t of partial.pendingTasks())partial.applyResult(t,response(t));
  const resumed=Evolution.restore(partial.serialize());drain(partial,response);drain(resumed,response);expect(resumed.serialize()).toEqual(partial.serialize());
 });
 it('makes duplicate responses idempotent and rejects holdout injection',()=>{
  const e=make();const t=e.pendingTasks()[0];e.applyResult(t,response(t));const cost=e.cost;e.applyResult(t,response(t));expect(e.cost).toBe(cost);
  expect(()=>e.applyResult({...t,condition:'holdout-low'},fake(99))).toThrow();
 });
 it('ranks a valid very negative score above a disqualified result',()=>{
  const e=make();for(const t of e.pendingTasks())e.applyResult(t,fake(-200, t.individualId==='g0-00'));
  expect(e.ranked()[0].id).toBe('g0-00');drain(e,()=>fake(-250));expect(e.champion?.id).toBe('g0-00');
 });
 it('real physics validation and resumed breeding are reproducible',()=>{
  const a=make();a.evaluateAll();const b=Evolution.restore(a.serialize());a.stepGeneration();b.stepGeneration();expect(a.serialize()).toEqual(b.serialize());
  expect(a.champion?.validation?.complete).toBe(true);
 });
});
