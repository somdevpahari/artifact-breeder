// Isolate feedback in the loaded-step comparison. Equal-time, equal-torque-bound
// replicas receive the complete donor commanded speed sequence, including settling.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {panel,simulate,fixtureIDs,score,read} from '../forensics/common.mjs';
import {snapshot,difference} from '../forensics/trajectory.mjs';
import {out,store} from './io.mjs';
const p=panel.find(p=>p.id==='evolved-B2'),rows=[];
for(const original of read(join(out,'landing.json.gz'))){
 const {hz,lift,loaded}=original;
 const sims=[0,1,2].map(()=>simulate(p,{dt:1/hz,spawnLift:lift})),ids=sims.map(fixtureIDs);
 const [donor,sham,pulse]=sims;let cmd;const hash=createHash('sha256');
 for(const s of [sham,pulse])for(const [i,{joint}] of s.joints.entries()){
   const apply=joint.setMotorSpeed.bind(joint);joint.setMotorSpeed=()=>apply(cmd[i]);
 }
 let peak=0,first=null;const samples=[];
 while(!donor.finished){
   donor.step();cmd=donor.joints.map(j=>j.joint.getMotorSpeed());
   hash.update(Buffer.from(Float64Array.from(cmd).buffer));
   sham.step();
   pulse.cfg.velocityIterations=donor.steps===loaded?512:256;
   assert(!pulse.finished);pulse.step();
   for(const s of [sham,pulse])assert.deepEqual(s.joints.map(j=>j.joint.getMotorSpeed()),cmd);
   const [ref,rep,changed]=sims.map((s,i)=>snapshot(s,ids[i]));
   assert.deepEqual(ref,rep);
   const delta=difference(ref,changed);
   if(donor.steps===loaded)first=delta;
   peak=Math.max(peak,delta.position);
   if(donor.steps%(hz/60)===0)samples.push([donor.steps,delta.position,delta.angle]);
 }
 assert.deepEqual(score(donor),original.arms[0].evaluation);
 assert.deepEqual(score(sham),score(donor));
 assert.deepEqual(first,original.arms[1].firstDelta);
 rows.push({hz,lift,loaded,first,commandHash:hash.digest('hex'),peak,samples,donor:score(donor),pulse:score(pulse)});
 console.log(hz,lift,score(pulse).metrics.distance-score(donor).metrics.distance);
}
store('landing-command-replay.json.gz',rows);
