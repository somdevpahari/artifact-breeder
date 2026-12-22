import fs from 'node:fs';
import assert from 'node:assert/strict';
import {construct} from './engine.mjs';
import {Observer} from './observer.mjs';
import {POINT,WIDTH,encode,endpoint} from './codec.mjs';
const dir=process.argv[2],claim=JSON.parse(fs.readFileSync(dir+'/claim.json'));
const {design,hz,iterations,physical,ordinal}=claim;
const {sim,tags,meta}=construct(design,hz,iterations,physical);
const limit=14*hz;
fs.writeFileSync(dir+'/assembly.json',JSON.stringify(meta),{flag:'wx'});
const handles=Object.fromEntries(['endpoints.f64','sparse.f64','points.bin','counts.u16'].map(k=>[k,fs.openSync(dir+'/'+k,'wx')]));
const batch=Buffer.alloc(44*POINT),count=Buffer.alloc(2);
let used=0;
const obs=new Observer(tags,p=>{assert(used<44,'point overflow');encode(batch,POINT*used++,p);},ordinal===0);
sim.world.on('pre-solve',c=>obs.install(c));
sim.world.on('end-contact',c=>obs.ended(c));
sim.world.on('post-solve',(c,imp)=>obs.report(c,imp));
function frame(){const row=endpoint(sim,meta);assert.equal(row.length,WIDTH);const b=Buffer.from(Float64Array.from(row).buffer);
  fs.writeFileSync(handles['endpoints.f64'],b);if(sim.steps%(hz/120)===0)fs.writeFileSync(handles['sparse.f64'],b);}
frame();
while(!sim.finished){
  assert(sim.steps<limit);used=0;obs.begin(sim.steps+1);sim.step();obs.end();
  count.writeUInt16LE(used);fs.writeFileSync(handles['counts.u16'],count);
  fs.writeFileSync(handles['points.bin'],batch.subarray(0,used*POINT));frame();
}
Object.values(handles).forEach(fs.closeSync);
fs.writeFileSync(dir+'/metrics.json',JSON.stringify({metrics:sim.metrics(),checks:obs.checks,steps:sim.steps}),{flag:'wx'});
