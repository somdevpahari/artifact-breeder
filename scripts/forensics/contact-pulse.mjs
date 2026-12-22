import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,read,output,save,score} from './common.mjs';
// B2 first-step pulse crossed a load-bearing cap contact on step two.
// Test suppressing just this contact in each arm. Effects are conditional on this start.
const p=panel.find(p=>p.id==='evolved-B2');
const split=read(output+'/boundary-'+p.id+'.json');
assert.equal(split.step,2);
assert.equal(split.rows.length,1);
const target=split.rows[0].id, rows=[];
for(const firstIterations of [256,512])for(const suppress of [false,true]){
 const sim=simulate(p,{velocityIterations:firstIterations}),ids=fixtureIDs(sim);
 let calls=0;
 const postSolve=[];
 sim.world.on('post-solve',(c,impulse)=>{
   if(sim.steps===1 && [ids.get(c.getFixtureA()),ids.get(c.getFixtureB())].includes(target)){
     postSolve.push({normal:[...impulse.normalImpulses],tangent:[...impulse.tangentImpulses]});
   }
 });
 sim.world.on('pre-solve',c=>{
   if(sim.steps===1 && [ids.get(c.getFixtureA()),ids.get(c.getFixtureB())].includes(target)){
     calls++;if(suppress)c.setEnabled(false);
   }
 });
 sim.step();sim.cfg.velocityIterations=256;sim.step();
 
 sim.runToEnd();
 rows.push({firstIterations,suppress,calls,postSolve,evaluation:score(sim)});
}
assert.deepEqual(rows[2].evaluation,rows[3].evaluation);
assert.equal(rows[0].postSolve.length,1);
assert(rows[0].postSolve[0].normal[0]>0);
for(const row of rows.slice(1))assert.equal(row.postSolve.length,0);
save('b2-contact-applied.json',{target,rows});
