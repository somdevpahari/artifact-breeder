import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,read,output,save,score} from './common.mjs';
const p=panel.find(x=>x.id==='evolved-B2'),rows=[];
const grid=read(output+'/ensemble-evolved-B2.json');
for(const hz of [960,1920])for(const height of [0,2e-5,4e-5,6e-5]){
 const baseline=grid.find(r=>r.hz===hz&&r.iterations===256&&r.height===height&&r.change==='base');
 const outcomes=[];
 for(const iterations of [256,512]){
   const sim=simulate(p,{dt:1/hz,velocityIterations:iterations,spawnLift:height});
   const ids=fixtureIDs(sim),loads=[];
   function post(c,i){
     loads.push({step:sim.steps+1,pair:[ids.get(c.getFixtureA()),ids.get(c.getFixtureB())],normal:[...i.normalImpulses]});
   }
   sim.world.on('post-solve',post);sim.step();sim.cfg.velocityIterations=256;sim.step();
   sim.world.off('post-solve',post);
   if(iterations===512)sim.runToEnd();
   outcomes.push({iterations,loads,evaluation:iterations===512?score(sim):baseline.evaluation,
      endpointSource:iterations===512?'new first-step intervention':'matched baseline grid'});
 }
 if(hz===960&&height===0)assert.deepEqual(outcomes[1].evaluation,read(output+'/b2-contact-applied.json').rows[2].evaluation);
 rows.push({hz,height,outcomes});
}
save('b2-pulse-grid.json',rows);
