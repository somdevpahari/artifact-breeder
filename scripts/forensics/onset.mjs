import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,save,read,output} from './common.mjs';
import {snapshot,difference} from './trajectory.mjs';
for(const p of panel){
 const sims=[256,512].map(velocityIterations=>simulate(p,{velocityIterations}));
 const ids=sims.map(fixtureIDs),first={}, peaks={position:0,angle:0,velocity:0}, series=[];
 let pairSteps=0,motorSteps=0,limitSteps=0;
 while(!sims[0].finished){
   sims.forEach(s=>s.step());
   const states=sims.map((s,i)=>snapshot(s,ids[i]));
   const delta=difference(...states),step=sims[0].steps;
   const flags={bodyBits:delta.bodyBits,positionPm:delta.position>1e-12,positionMm:delta.position>0.001,
     angle10mrad:delta.angle>0.01,contactPairs:delta.pairs,manifoldFeatures:delta.features,motorSaturation:delta.motors.length>0,limitState:delta.limits.length>0};
   for(const [key,hit] of Object.entries(flags))if(hit && !first[key])first[key]={step,time:sims[0].time,delta,states};
   for(const key of Object.keys(peaks))peaks[key]=Math.max(peaks[key],delta[key]);
   pairSteps+=Number(delta.pairs);motorSteps+=Number(delta.motors.length>0);limitSteps+=Number(delta.limits.length>0);
   if(step%16===0||step===1)series.push({step,...delta});
 }
 for(const s of sims)assert.deepEqual(s.metrics(),read(output+'/stock-'+p.id+'-'+s.cfg.velocityIterations+'.json').evaluation.metrics);
 save('onset-'+p.id+'.json.gz',{first,peaks,series,pairSteps,motorSteps,limitSteps,steps:sims[0].steps});
 console.log(p.id,Object.fromEntries(Object.entries(first).map(([k,v])=>[k,v.step])));
}
