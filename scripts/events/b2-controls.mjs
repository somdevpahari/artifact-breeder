// Resolve cache and friction effects within the same active contact. A separate
// phase-aligned donor replay changes initial settling dwell at equal scored duration.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,score,read} from '../forensics/common.mjs';
import {snapshot} from '../forensics/trajectory.mjs';
import {store} from './io.mjs';
const p=panel.find(p=>p.id==='evolved-B2'),contact=[];
let prefix;
for(const arm of ['control','coldCap','frictionlessCap','disabledCap']){
 const s=simulate(p),ids=fixtureIDs(s);
 s.step();
 if(!prefix)prefix=snapshot(s,ids);else assert.deepEqual(snapshot(s,ids),prefix);
 const target=c=>s.steps===1&&[c.getFixtureA(),c.getFixtureB()].some(f=>ids.get(f)==='b7f0');
 const cached=[],applied=[];
 s.world.on('pre-solve',c=>{
   if(!target(c))return;
   for(const pt of c.getManifold().points.slice(0,c.getManifold().pointCount)){
     cached.push([pt.normalImpulse,pt.tangentImpulse]);
     if(arm==='coldCap'){pt.normalImpulse=0;pt.tangentImpulse=0;}
   }
   if(arm==='frictionlessCap')c.setFriction(0);
   if(arm==='disabledCap')c.setEnabled(false);
 });
 s.world.on('post-solve',(c,i)=>{if(target(c))applied.push([i.normalImpulses[0],i.tangentImpulses[0]]);});
 s.step();const after=snapshot(s,ids);
 // Planck stores the friction override in the contact; restore its usual mixture.
 if(arm==='frictionlessCap')for(let c=s.world.getContactList();c;c=c.getNext())c.resetFriction();
 s.runToEnd();contact.push({arm,cached,applied,after,evaluation:score(s)});
}
const donor=simulate(p),hold=[],drive=[];
while(!donor.finished){
 const seen=donor.steps<donor.settleSteps?hold:drive;
 donor.step();seen.push(donor.joints.map(x=>x.joint.getMotorSpeed()));
}
const dwell=[];
for(const settleTime of [3.5,4,4.5]){
 const s=simulate(p,{settleTime});
 for(const [i,{joint}] of s.joints.entries()){
   const apply=joint.setMotorSpeed.bind(joint);
   joint.setMotorSpeed=()=>apply(s.steps<s.settleSteps?hold[Math.min(s.steps,hold.length-1)][i]:drive[s.steps-s.settleSteps][i]);
 }
 s.runToEnd();const evaluation=score(s);
 if(settleTime===4)assert.deepEqual(evaluation,score(donor));
 dwell.push({settleTime,evaluation});
}
assert.deepEqual(contact[0].evaluation,score(donor));
assert.deepEqual(contact[3].evaluation,read('release-v032/b2-contact-applied.json').rows[1].evaluation);
store('b2-controls.json.gz',{prefix,contact,dwell,commands:{hz:960,hold,drive}});
console.log(contact.map(r=>[r.arm,r.applied,r.evaluation.metrics.distance]),dwell.map(r=>[r.settleTime,r.evaluation.metrics.distance]));
