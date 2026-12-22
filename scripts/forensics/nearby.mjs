import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,save,read,output} from './common.mjs';
import {snapshot,difference} from './trajectory.mjs';
for(const p of panel.filter(p=>p.id.startsWith('evolved'))){
 const evidence=[];
 for(const change of ['lift20um','iterations']){
   const sims=[simulate(p,{dt:1/1920,velocityIterations:512}),
     simulate(p,{dt:1/1920,velocityIterations:change==='iterations'?256:512,spawnLift:change==='lift20um'?2e-5:0})];
   const ids=sims.map(fixtureIDs),rows=[],peaks={position:0,angle:0},first={},offset=change==='lift20um'?2e-5:0;
   let pairSteps=0,motorSteps=0;
   while(!sims[0].finished){
     sims.forEach(s=>s.step());
     const states=sims.map((s,i)=>snapshot(s,ids[i]));
     for(const b of states[1].bodies)b[1]-=offset;
     const delta=difference(...states),step=sims[0].steps;
     for(const k of Object.keys(peaks))peaks[k]=Math.max(peaks[k],delta[k]);
     if(delta.position>0.001 && !first.positionMm)first.positionMm=step;
     if(delta.angle>0.01 && !first.angle10mrad)first.angle10mrad=step;
     if(delta.pairs)pairSteps++;
     if(delta.motors.length)motorSteps++;
     if(step%32===0||step===1)rows.push({step,...delta});
   }
   const ensemble=read(output+'/ensemble-'+p.id+'.json');
   for(const s of sims)assert.deepEqual(s.metrics(),ensemble.find(r=>r.hz===1920&&r.iterations===s.cfg.velocityIterations&&r.height===s.cfg.spawnLift&&r.change==='base').evaluation.metrics);
   evidence.push({change,rows,peaks,first,pairSteps,motorSteps,steps:sims[0].steps});
 }
 save('nearby-'+p.id+'.json.gz',evidence);
}
