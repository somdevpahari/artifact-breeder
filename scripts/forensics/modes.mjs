import {panel,simulate,fixtureIDs,save,read,output} from './common.mjs';
import {recorder} from './residuals.mjs';
for(const p of panel){
 const s=simulate(p), onset=read(output+'/onset-'+p.id+'.json.gz').first;
 let firstActive=null;
 while(!s.finished && firstActive===null){
   s.step();
   if(s.joints.some(j=>j.joint.m_limitState!==0))firstActive=s.steps;
 }
 const labels={firstActiveLimit256:firstActive,firstMotorStateDifference:onset.motorSaturation?.step??null,
   firstLimitStateDifference:onset.limitState?.step??null};
 const trials=[];
 for(const target of new Set(Object.values(labels).filter(x=>x!==null))){
   const sim=simulate(p),obs=recorder(sim,fixtureIDs(sim));
   while(sim.steps<target-1)sim.step();
   sim.cfg.velocityIterations=512;
   sim.world.forensicsObserver=(island,dt,i)=>{if([0,1,16,64,128,255,256,511,512].includes(i))obs.observe(island,dt,i);};
   sim.step();
   trials.push({target,rows:obs.rows});
 }
 save('modes-'+p.id+'.json.gz',{labels,trials});
}
