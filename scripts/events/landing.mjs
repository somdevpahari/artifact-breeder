// Intervene on the first actually load-bearing B2 cap solve at each lift.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,score} from '../forensics/common.mjs';
import {snapshot,difference} from '../forensics/trajectory.mjs';
import {store} from './io.mjs';
const p=panel.find(p=>p.id==='evolved-B2');
const rows=[];
for(const hz of [960,1920])for(const lift of [0,20e-6,60e-6]){
 const config={dt:1/hz,spawnLift:lift};
 const survey=simulate(p,config),ids=fixtureIDs(survey);
 const target=(c,ids)=>[c.getFixtureA(),c.getFixtureB()].some(f=>ids.get(f)==='b7f0');
 let loaded=null;
 survey.world.on('post-solve',(c,imp)=>{
   if(target(c,ids)&&imp.normalImpulses[0]>1e-9&&loaded===null)loaded=survey.steps+1;
 });
 while(loaded===null&&survey.steps<32)survey.step();
 assert(loaded!==null);
 const arms=[];let reference;
 for(const [pulse,suppressOffset] of [[false,null],[true,null],[false,1],[true,1],[false,0]]){
   const s=simulate(p,config),f=fixtureIDs(s);
   while(s.steps<loaded-1)s.step();
   const prefix=snapshot(s,f);if(!reference)reference=prefix;else assert.deepEqual(prefix,reference);
   let loads=[],states=[];
   s.world.on('pre-solve',c=>{
     if(suppressOffset!==null&&s.steps+1===loaded+suppressOffset&&target(c,f))c.setEnabled(false);
   });
   s.world.on('post-solve',(c,i)=>{
     if(s.steps+1<=loaded+2&&target(c,f))loads.push({step:s.steps+1,normal:i.normalImpulses[0],tangent:i.tangentImpulses[0]});
   });
   for(let k=0;k<3;k++){
     s.cfg.velocityIterations=pulse&&k===0?512:256;s.step();states.push(snapshot(s,f));
   }
   s.runToEnd();
   arms.push({pulse,suppressOffset,loads,states,evaluation:score(s),
     firstDelta:arms.length?difference(arms[0].states[0],states[0]):null});
 }
 rows.push({hz,lift,loaded,prefix:reference,arms});
 console.log(hz,lift,loaded,arms.map(a=>a.evaluation.metrics.distance));
}
store('landing.json.gz',rows);
