/** Separate numerical agreement from mechanical sensitivity. No result here feeds selection. */
import type { SimConfig, Metrics } from './physics';
import type { Condition } from './integrity';

export const NUMERICAL_PROBES: Condition[] = [
  { id: 'fourfold-iterations', label: 'Fourfold iterations', role: 'convergence', detail: 'Same timestep and physical start; four times the velocity iterations.', sim: s => ({...s, velocityIterations:s.velocityIterations*4}) },
  { id: 'strict-half', label: 'Half step / fourfold solver', role: 'convergence', detail: 'Refine time at the fourfold solver effort; unchanged initial state.', sim: s => ({...s, dt:s.dt/2, velocityIterations:s.velocityIterations*4}) },
  { id: 'strict-quarter', label: 'Quarter step / fourfold solver', role: 'convergence', detail: 'Second time refinement at fourfold solver effort; unchanged initial state.', sim: s => ({...s, dt:s.dt/4, velocityIterations:s.velocityIterations*4}) },
];
export const MECHANICAL_PROBES: Condition[] = [
  { id:'pitch-plus', label:'Start tilted +1°', role:'mechanical', detail:'Rotate the whole articulated pose; restore clearance if needed.', sim:s=>({...s,spawnAngle:(s.spawnAngle??0)+Math.PI/180}) },
  { id:'pitch-minus', label:'Start tilted −1°', role:'mechanical', detail:'Opposite rigid starting tilt; restore clearance if needed.', sim:s=>({...s,spawnAngle:(s.spawnAngle??0)-Math.PI/180}) },
  { id:'friction-low', label:'Ground friction −20%', role:'mechanical', detail:'Change ground material only.', sim:s=>({...s,groundFriction:s.groundFriction*0.8}) },
  { id:'friction-high', label:'Ground friction +20%', role:'mechanical', detail:'Change ground material only.', sim:s=>({...s,groundFriction:s.groundFriction*1.2}) },
  { id:'terrain-probe', label:'40 mm rough terrain', role:'mechanical', detail:'Deterministic polygon terrain, phase 0.7 rad; bumps begin at spawn.', sim:s=>({...s,terrain:'rough',roughness:0.04,terrainPhase:0.7,terrainFlatRadius:0}) },
  { id:'contact-probe', label:'Restitution 0.05', role:'mechanical', detail:'Slightly elastic ground impacts; a physical contact parameter, not a solver setting.', sim:s=>({...s,groundRestitution:0.05}) },
];
/** Fixed before benchmarking. These are never imported by evolution.ts. */
export const MECHANICAL_HOLDOUTS: Condition[] = [
  { id:'holdout-low', label:'Holdout: low friction / tilt', role:'held-out', detail:'Ground friction ×0.7, tilt +0.5°, lift 0.7 mm; strict numerics.', sim:s=>({...strict(s),groundFriction:s.groundFriction*0.7,spawnAngle:Math.PI/360,spawnLift:(s.spawnLift??0)+0.0007}) },
  { id:'holdout-high', label:'Holdout: high friction / tilt', role:'held-out', detail:'Ground friction ×1.3, tilt −0.5°, restitution 0.03; strict numerics.', sim:s=>({...strict(s),groundFriction:s.groundFriction*1.3,spawnAngle:-Math.PI/360,groundRestitution:0.03}) },
  { id:'holdout-terrain', label:'Holdout: new rough ground', role:'held-out', detail:'30 mm bumps, phase 2.1 rad, flat radius 0; strict numerics.', sim:s=>({...strict(s),terrain:'rough',roughness:0.03,terrainPhase:2.1,terrainFlatRadius:0}) },
];
export function strict(s:SimConfig):SimConfig { return {...s,dt:s.dt/4,velocityIterations:s.velocityIterations*4}; }
export interface Spread {
  count:number; valid:number; dq:number; mean:number|null; sd:number|null; min:number|null; max:number|null;
  /** Conditional on valid runs; always report alongside DQ rate. */
  retained:number|null;
}
export function spread(metrics:Metrics[], nominal:number):Spread {
  const ds=metrics.filter(m=>m.valid).map(m=>m.distance);
  const mean=ds.length?ds.reduce((a,b)=>a+b,0)/ds.length:null;
  return {count:metrics.length,valid:ds.length,dq:metrics.length-ds.length,mean,
    sd:ds.length>1?Math.sqrt(ds.reduce((a,d)=>a+(d-mean!)**2,0)/(ds.length-1)):null,
    min:ds.length?Math.min(...ds):null,max:ds.length?Math.max(...ds):null,
    retained:ds.length&&nominal>0.5?Math.min(...ds)/nominal:null};
}
export interface Agreement { status:'incomplete'|'disqualified'|'unresolved'|'agreement'; maxDelta:number|null; tolerance:number; explanation:string; }
/** Symmetric comparison: a large increase on refinement also fails agreement. */
export function numericalAgreement(runs:Record<string,Metrics>, baseId='nominal'):Agreement {
  const ids=[baseId,'double-iterations','fourfold-iterations','strict-half','strict-quarter'];
  const ms=ids.map(id=>runs[id]);
  if(ms.some(m=>!m)) return {status:'incomplete',maxDelta:null,tolerance:0,explanation:'Numerical refinement ladder not complete.'};
  if(ms.some(m=>!Number.isFinite(m.distance)||!m.integrity||[m.integrity.maxJointSeparation,m.integrity.maxPenetration].some(v=>!Number.isFinite(v)||v<0))) return {status:'unresolved',maxDelta:null,tolerance:0,explanation:'Missing, non-finite or invalid diagnostic evidence; re-evaluate before claiming agreement.'};
  if(ms.some(m=>!m.valid)) return {status:'disqualified',maxDelta:null,tolerance:0,explanation:'A numerical refinement run was disqualified.'};
  // Explicit engineering threshold; not a statistical proof or discretization error bound.
  const tolerance=Math.max(0.1,0.1*Math.abs(ms[4].distance));
  const maxDelta=Math.max(...ms.slice(0,-1).map(m=>Math.abs(m.distance-ms[4].distance)));
  const residualFailure=ms.some(m=>!m.integrity || m.integrity.maxJointSeparation>0.005 || m.integrity.maxPenetration>0.03);
  const status=maxDelta<=tolerance&&!residualFailure?'agreement':'unresolved';
  return {status,maxDelta,tolerance,explanation:status==='agreement'
    ?'Agreement within max(0.10 m, 10% of the finest result) across this finite ladder, with joint and penetration guards. This is evidence, not proof of convergence.'
    :'Numerical agreement is unresolved: displacement spread or constraint/contact residuals exceed the declared limits. Initial-condition ensembles are needed to separate systematic numerical bias from sensitivity to initial conditions.'};
}
