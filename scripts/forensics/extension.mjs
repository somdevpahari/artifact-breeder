import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,selectedSteps,save,read,output} from './common.mjs';
import {recorder} from './residuals.mjs';
for(const p of panel){
 const historical=read(output+'/sweeps-'+p.id+'-256.json.gz').rows;
 const rows=[];
 for(const target of [1,selectedSteps(p).activeContact]){
   const sim=simulate(p);
   while(sim.steps<target-1)sim.step();
   sim.cfg.velocityIterations=4096;
   const obs=recorder(sim,fixtureIDs(sim));
   sim.world.forensicsObserver=(island,ts,i)=>{
     if(i===0 || (i&(i-1))===0 || i%128===0)obs.observe(island,ts,i);
   };
   sim.step();
   for(const row of obs.rows.filter(r=>r.sweep<=256)){
     // The stored JSON canonicalizes negative zero. The separate full-run binary gate preserves its sign.
     assert.deepEqual(JSON.parse(JSON.stringify(row)),historical.find(r=>r.step===target&&r.sweep===row.sweep));
   }
   rows.push(...obs.rows);
 }
 save('extension-'+p.id+'.json.gz',rows);
}
