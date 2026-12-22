// Deliver the identical closed-loop donor speed to each motor on each step.
// This is an open-loop counterfactual on separate stock-engine worlds.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {panel,simulate,fixtureIDs,score,save,read,output} from './common.mjs';
import {difference,snapshot} from './trajectory.mjs';

for(const p of panel){
  const donor=simulate(p), selfReplay=simulate(p), refined=simulate(p,{velocityIterations:512});
  const ids=[donor,selfReplay,refined].map(fixtureIDs);
  const hash=createHash('sha256');
  let command, maxOverride=0, maxPosition=0, maxAngle=0, firstPairs=null, firstMm=null;
  for(const replica of [selfReplay,refined]){
    replica.joints.forEach(({joint},i)=>{
      const apply=joint.setMotorSpeed.bind(joint);
      joint.setMotorSpeed=requested=>{
        if(replica===refined)maxOverride=Math.max(maxOverride,Math.abs(requested-command[i]));
        else assert(Object.is(requested,command[i]));
        apply(command[i]);
      };
    });
  }
  const samples=[];
  while(!donor.finished){
    donor.step();
    command=donor.joints.map(j=>j.joint.getMotorSpeed());
    hash.update(Buffer.from(Float64Array.from(command).buffer));
    for(const replica of [selfReplay,refined]){
      assert(!replica.finished);
      replica.step();
      assert.deepEqual(replica.joints.map(j=>j.joint.getMotorSpeed()),command);
    }
    const ref=snapshot(donor,ids[0]);
    assert.deepEqual(snapshot(selfReplay,ids[1]),ref);
    const delta=difference(ref,snapshot(refined,ids[2]));
    maxPosition=Math.max(maxPosition,delta.position);
    maxAngle=Math.max(maxAngle,delta.angle);
    if(delta.pairs&&firstPairs===null)firstPairs=donor.steps;
    if(delta.position>0.001&&firstMm===null)firstMm=donor.steps;
    if(donor.steps===1||donor.steps%16===0)samples.push({step:donor.steps,...delta});
  }
  assert.deepEqual(score(selfReplay),score(donor));
  assert.deepEqual(score(donor),read(output+'/stock-'+p.id+'-256.json').evaluation);
  save('command-replay-'+p.id+'.json.gz',{frequencyHz:960,steps:donor.steps,joints:donor.joints.length,
    donor:score(donor),refined:score(refined),commandDigest:hash.digest('hex'),
    nominal512:read(output+'/stock-'+p.id+'-512.json').evaluation,maxOverride,maxPosition,maxAngle,firstPairs,firstMm,samples});
}
