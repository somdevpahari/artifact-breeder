// Research-only E1 worker. Same recording contract as scripts/dev21/worker.mjs plus reflex.f64 and reflex.json.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {build} from './engine_e1.mjs';
import {Observer} from '../dev21/observer.mjs';
import {POINT,WIDTH,encode,endpoint} from '../dev21/codec.mjs';
import {Reflex,PARAMS,LOG_DOUBLES_PER_LIMB} from './reflex.mjs';
const dir=process.argv[2],claim=JSON.parse(fs.readFileSync(dir+'/claim.json'));
const {design,hz,iterations,physical,ordinal,controller,placement}=claim;
assert(controller==='O'||controller==='R');
const {sim,tags,meta}=build(design,hz,iterations,physical,placement);
const reflex=new Reflex(sim,hz,controller==='R'?'active':'shadow');
reflex.install();                       // installed in both arms; shadow mode never applies an offset
const limit=14*hz,r=hz/480;
fs.writeFileSync(dir+'/assembly.json',JSON.stringify(meta),{flag:'wx'});
const handles=Object.fromEntries(['endpoints.f64','sparse.f64','points.bin','counts.u16','reflex.f64'].map(k=>[k,fs.openSync(dir+'/'+k,'wx')]));
const batch=Buffer.alloc(44*POINT),count=Buffer.alloc(2);
let used=0,emitted=0;
const obs=new Observer(tags,p=>{assert(used<44,'point overflow');encode(batch,POINT*used++,p);reflex.accumulate(p);emitted++;},ordinal===0);
sim.world.on('pre-solve',c=>obs.install(c));
sim.world.on('end-contact',c=>obs.ended(c));
sim.world.on('post-solve',(c,imp)=>obs.report(c,imp));
function frame(){const row=endpoint(sim,meta);assert.equal(row.length,WIDTH);const b=Buffer.from(Float64Array.from(row).buffer);
  fs.writeFileSync(handles['endpoints.f64'],b);if(sim.steps%(hz/120)===0)fs.writeFileSync(handles['sparse.f64'],b);}
function log(row){assert.equal(row.length,reflex.limbs.length*LOG_DOUBLES_PER_LIMB);fs.writeFileSync(handles['reflex.f64'],Buffer.from(row.buffer));}
frame();
while(!sim.finished){
  assert(sim.steps<limit);
  if(sim.steps%r===0)log(reflex.tick());
  used=0;obs.begin(sim.steps+1);sim.step();obs.end();
  count.writeUInt16LE(used);fs.writeFileSync(handles['counts.u16'],count);
  fs.writeFileSync(handles['points.bin'],batch.subarray(0,used*POINT));frame();
}
let finalLogged=false;
if(sim.steps%r===0){log(reflex.tick(true));finalLogged=true;}   // observation-only row: no physics follows it
Object.values(handles).forEach(fs.closeSync);
assert.equal(emitted,reflex.points);
fs.writeFileSync(dir+'/metrics.json',JSON.stringify({metrics:sim.metrics(),checks:obs.checks,steps:sim.steps}),{flag:'wx'});
fs.writeFileSync(dir+'/reflex.json',JSON.stringify({mode:reflex.mode,params:PARAMS,threshold_Ns:reflex.th,limbs:reflex.limbs,
  ticks:reflex.ticks,final_tick_logged:finalLogged,points_seen:reflex.points,points_emitted:emitted,commands_modified:reflex.modified,
  log_doubles_per_limb:LOG_DOUBLES_PER_LIMB}),{flag:'wx'});
