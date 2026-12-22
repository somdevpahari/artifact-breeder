import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,read,save,output,selectedSteps,score} from './common.mjs';
import {snapshot,difference} from './trajectory.mjs';
import {recorder} from './residuals.mjs';

const treatments=['control','pulse512','sustained512','reversePulse','coldPulse'];
const levels=new Set([0,1,2,4,8,16,32,64,128,255,256,257,511,512]);
const horizons=new Set([1,8,77,480]);
for(const p of panel){
 const onset=read(output+'/onset-'+p.id+'.json.gz').first;
 const schedule={...selectedSteps(p),firstPositionPm:onset.positionPm.step,
   firstContactDisagreement:onset.contactPairs.step,firstPositionMm:onset.positionMm.step};
 const results=[];
 for(const step of new Set(Object.values(schedule))){
   const trials=treatments.map(treatment=>{
     const sim=simulate(p),ids=fixtureIDs(sim);
     while(sim.steps<step-1)sim.step();
     const prefix=snapshot(sim,ids);
     const obs=recorder(sim,ids);
     sim.world.forensicsObserver=(island,ts,i)=>{if(levels.has(i))obs.observe(island,ts,i);};
     if(treatment==='pulse512'||treatment==='sustained512')sim.cfg.velocityIterations=512;
     if(treatment==='reversePulse')sim.world.forensicsReverseJoints=true;
     if(treatment==='coldPulse')sim.world.setWarmStarting(false);
     return {sim,ids,prefix,obs,treatment,records:[],peak:0};
   });
   const base=trials[0];
   for(const t of trials)assert.deepEqual(t.prefix,base.prefix);
   for(let h=1;h<=480;h++){
     for(const t of trials){
       t.sim.step();
       if(h===1){
         delete t.sim.world.forensicsObserver;
         t.sim.world.forensicsReverseJoints=false;
         t.sim.world.setWarmStarting(true);
         if(t.treatment!=='sustained512')t.sim.cfg.velocityIterations=256;
       }
     }
     const reference=snapshot(base.sim,base.ids);
     for(const t of trials.slice(1)){
       const delta=difference(reference,snapshot(t.sim,t.ids));
       t.peak=Math.max(t.peak,delta.position);
       if(horizons.has(h))t.records.push({h,...delta});
     }
   }
   // Repeatability of observed 256 sweeps from the common fixed state, including
   // the initialized velocities' residuals, active rows and warm-start impulses.
   for(const t of trials.slice(1,3)){
     assert.deepEqual(t.obs.rows.filter(r=>r.sweep<=256),base.obs.rows);
   }
   const endpoints={};
   if(step===1)for(const t of trials.slice(0,2)){
     t.sim.runToEnd();endpoints[t.treatment]=score(t.sim);
   }
   results.push({step,timeStart:(step-1)/960,labels:Object.keys(schedule).filter(k=>schedule[k]===step),
     prefix:base.prefix,endpoints,groups:trials.map(t=>({treatment:t.treatment,records:t.records,peak:t.peak,sweeps:t.obs.rows}))});
 }
 save('branches-'+p.id+'.json.gz',results);
 console.log(p.id,results.length,'unique branch states');
}
