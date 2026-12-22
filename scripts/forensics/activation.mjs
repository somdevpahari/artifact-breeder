// One-step counterfactual at spawn. Interventions end with this solve.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,save} from './common.mjs';
import {snapshot,difference} from './trajectory.mjs';
import {recorder} from './residuals.mjs';
for(const p of panel){
 const rows=[];
 for(const change of ['original','noGroundContact','frictionless','motorDisabled']){
   const trials=[256,512].map(velocityIterations=>{
     const sim=simulate(p,{velocityIterations}), ids=fixtureIDs(sim),obs=recorder(sim,ids);
     if(change==='motorDisabled')sim.joints.forEach(j=>j.joint.enableMotor(false));
     if(change==='noGroundContact')sim.world.on('pre-solve',c=>c.setEnabled(false));
     if(change==='frictionless')sim.world.on('pre-solve',c=>c.setFriction(0));
     sim.world.forensicsObserver=(island,ts,i)=>{if([0,1,64,256,512].includes(i))obs.observe(island,ts,i);};
     sim.step();
     assert(obs.rows.length>=4);
     return {state:snapshot(sim,ids),sweeps:obs.rows};
   });
   assert.deepEqual(trials[0].sweeps,trials[1].sweeps.slice(0,-1));
   rows.push({change,delta:difference(trials[0].state,trials[1].state),trials});
 }
 save('activation-'+p.id+'.json.gz',rows);
 console.log(p.id,rows.map(r=>[r.change,r.delta.velocity]));
}
