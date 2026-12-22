import {describe,it,expect} from 'vitest';
import { capture,type RecordRun,type Episode } from '../src/core/reliabilityCapture';
import { compareRuns,horizon } from '../src/core/reliability';
import { eventComparison } from '../src/core/reliabilityEvents';
import { runPair } from '../src/core/reliabilityPair';
import { DEFAULT_WEIGHTS,scoreMetrics } from '../src/core/fitness';
import { Simulation } from '../src/core/physics';
import { simpleBiped,FAST_SIM } from './helpers';

const sim={...FAST_SIM,settleTime:.1,evalTime:.3};
const options={controllerHz:240,sampleHz:120}, genome=simpleBiped();
const ref=capture(genome,sim,DEFAULT_WEIGHTS,options);
const copy=()=>structuredClone(ref);
const ep=(key:string,start:number,end:number,normal=1):Episode=>({key,start,end,normal,tangent:0,nx:0,ny:normal});
const events=(a:Episode[],b:Episode[])=>eventComparison(a,b,100,1,1);
describe('Reliability evidence v1',()=>{
 it('identical recordings agree on every observed axis',()=>{
   const r=compareRuns(ref,copy()); expect([r.endpoint,r.trajectory,r.contactStatus,r.pose?.finalStateStatus]).toEqual(Array(4).fill('AGREEMENT'));
   expect(r.pose?.scored.body.first).toBeNull();
 });
 it('recognizes a translation while preserving root-frame geometry',()=>{
   const b=copy();for(const f of b.frames){f.bodies.forEach(p=>p[0]+=.02); f.com[0]+=.02;}
   const r=compareRuns(ref,b);expect(r.pose?.settling.body.first).toBe(0);
   expect(r.pose?.scored.shape.peak).toBeLessThan(1e-12);expect(r.pose?.scored.com.peak).toBeCloseTo(.02);
 });
 it('detects a gradual drift and a sustained departure',()=>{
   const h=horizon([0,.001,.002,.003,.004,.005,.006,.007],100,4,.001);
   expect(h.first).toBe(4.02);expect(h.persistent).toBe(4.02);expect(h.longestSpan).toBe(.05);
 });
 it('does not join short disjoint excursions',()=>{
   const h=horizon([0,2,2,0,2,2,0,0],100,0,1);
   expect(h.first).toBe(.01);expect(h.persistent).toBeNull();expect(h.fractionAbove).toBe(.5);
 });
 it('wraps whole turns at body and joint level',()=>{
   const b=copy();for(const f of b.frames){f.bodies[0][2]+=2*Math.PI;f.joints[0][0]-=2*Math.PI;}
   expect(compareRuns(ref,b).trajectory).toBe('AGREEMENT');
 });
 it('keeps endpoint success separate from limb and terminal speed discrepancies',()=>{
   const b=copy();b.frames.at(-1)!.joints[0][1]+=.5;
   const r=compareRuns(ref,b);expect(r.endpoint).toBe('AGREEMENT');expect(r.trajectory).toBe('SENSITIVE');expect(r.pose?.finalStateStatus).toBe('SENSITIVE');
 });
 it('matches small shifts, separates duration and order errors',()=>{
   expect(events([ep('a',.1,.2)],[ep('a',.11,.21)]).status).toBe('AGREEMENT');
   expect(events([ep('a',.1,.2)],[ep('a',.11,.31)]).status).toBe('SENSITIVE');
   expect(events([ep('a',.1,.3),ep('b',.13,.3)],[ep('a',.12,.3),ep('b',.111,.3)]).reversals).toBe(1);
 });
 it('separates contact substitution from simultaneous order ties',()=>{
   expect(events([ep('a',.1,.2)],[ep('b',.1,.2)]).unmatched).toBe(2);
   const e=[ep('a',.1,.2),ep('b',.1,.2)];expect(events(e,e.slice().reverse()).status).toBe('AGREEMENT');
 });
 it('flags load direction and impulse differences',()=>{
   const original=ep('a',.1,.2),changed={...original,nx:1,ny:0};
   expect(events([original],[changed]).maxNormalAngle).toBeCloseTo(Math.PI/2);
   expect(events([original],[{...original,tangent:.2}]).status).toBe('SENSITIVE');
   expect(events([original],[{...original,nx:0,ny:0}]).status).toBe('INCONCLUSIVE');
 });
 it('marks an internal gap or truncated contacts independently',()=>{
   const b=copy();b.frames.splice(2,1);expect(compareRuns(ref,b).trajectory).toBe('INCONCLUSIVE');
   b.truncated=true;expect(compareRuns(ref,b).contactStatus).toBe('INCONCLUSIVE');
 });
 it('handles a missing frame array or ill-formed body sample independently of score',()=>{
   const b=copy();Reflect.deleteProperty(b,'frames');
   expect(compareRuns(ref,b).trajectory).toBe('INCONCLUSIVE');expect(compareRuns(b,ref).endpoint).toBe('AGREEMENT');
   const c=copy();Reflect.deleteProperty(c.frames[0],'bodies');
   expect(compareRuns(c,ref).pose).toBeNull();
 });
 it('retains disqualification and early termination',()=>{
   const b=copy();b.steps--;b.evaluation.metrics.valid=false;b.evaluation.metrics.dqReason='guard';
   const r=compareRuns(ref,b);expect(r.endpoint).toBe('INCONCLUSIVE');expect(r.reason[1]).toBe('guard');
 });
 it('uses only exact common samples and rejects nonfinite states',()=>{
   const b=copy();b.frames=b.frames.filter((_,i)=>i%2===0);b.options.sampleHz=60;
   expect(compareRuns(ref,b).pose?.commonHz).toBe(60);expect(compareRuns(ref,b).trajectory).toBe('AGREEMENT');
   b.frames[0].com[0]=NaN;expect(compareRuns(ref,b).pose).toBeNull();
 });
 it('applies feedback at the requested rate and holds it over fine substeps',()=>{
   const b=capture(genome,{...sim,dt:1/480},DEFAULT_WEIGHTS,{controllerHz:240,sampleHz:480});
   for(let i=2;i<b.frames.length;i+=2)expect(b.frames[i].joints.map(j=>j[2])).toEqual(b.frames[i-1].joints.map(j=>j[2]));
   expect(()=>capture(genome,sim,DEFAULT_WEIGHTS,{...options,controllerHz:101})).toThrow();
   const changed:RecordRun={...ref,options:{...options,controllerHz:120}};
   expect(compareRuns(ref,changed).trajectory).toBe('INCONCLUSIVE');
 });
 it('observes the untouched native evaluation and serializes deterministically',()=>{
   const stock=new Simulation(genome,sim);while(!stock.finished)stock.step();
   expect(ref.evaluation).toEqual(scoreMetrics(stock.metrics(),DEFAULT_WEIGHTS,sim.gravity));
   const req={genome,sim,weights:DEFAULT_WEIGHTS,choice:'time' as const};
   const a=runPair(req);expect(JSON.parse(JSON.stringify(a))).toEqual(JSON.parse(JSON.stringify(runPair(req))));
   expect(a.runs[0].settings.dt).toBe(sim.dt);expect(a.runs[1].options.controllerHz).toBe(240);
 });
});
