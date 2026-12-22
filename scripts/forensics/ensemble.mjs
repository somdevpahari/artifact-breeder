import assert from 'node:assert/strict';
import { panel,simulate,score,read,save } from './common.mjs';
import { DEFAULT_WEIGHTS,scoreMetrics } from '../../src/core/fitness.ts';
const historical=read('release-v03/physics.json');
for(const p of panel){
 const rows=[];
 for(const hz of [960,1920])for(const iterations of [256,512]){
   const settings=['base'];
   if(hz===1920 && iterations===512 && p.id.startsWith('evolved'))settings.push('friction95','gain105');
   for(const change of settings)for(const height of [0,2e-5,4e-5,6e-5]){
     const sim=simulate(p,{dt:1/hz,velocityIterations:iterations,spawnLift:height});
     if(change==='friction95'||change==='gain105'){
       // The world/fixtures must be constructed using the altered parameters.
       const patch=change==='friction95'?{groundFriction:sim.cfg.groundFriction*0.95}:{kp:sim.cfg.kp*1.05};
       const modified=simulate(p,{...sim.cfg,...patch});modified.runToEnd();
       rows.push({hz,iterations,height,change,source:'new',settings:modified.cfg,evaluation:score(modified)});
     }else if(hz===960){
       const original=historical.organisms.find(x=>x.id===p.id).numerical.find(x=>x.id==='hz960-vi'+iterations).runs.find(x=>x.sim.spawnLift===height);
       assert.deepEqual(original.sim,sim.cfg);
       rows.push({hz,iterations,height,change,source:'release-v03/physics.json',settings:original.sim,
         evaluation:scoreMetrics(original.evaluation.metrics,DEFAULT_WEIGHTS,sim.cfg.gravity)});
     }else{
       sim.runToEnd();rows.push({hz,iterations,height,change,source:'new',settings:sim.cfg,evaluation:score(sim)});
     }
   }
 }
 save('ensemble-'+p.id+'.json',rows);console.log(p.id,rows.length);
}
