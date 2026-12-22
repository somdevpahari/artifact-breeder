// Separate fixed-first-solve refinement from refining every step of the gait.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,score} from '../forensics/common.mjs';
import {recorder} from '../forensics/residuals.mjs';
import {snapshot} from '../forensics/trajectory.mjs';
import {store} from './io.mjs';
const p=panel.find(x=>x.id==='evolved-B2'),rows=[];
for(const hz of [960,1920])for(const iterations of [256,512,1024,2048,4096,8192]){
 const s=simulate(p,{dt:1/hz,velocityIterations:iterations}),ids=fixtureIDs(s),
   f=[...ids].find(([,name])=>name==='b7f0')[0],obs=recorder(s,ids);
 s.world.forensicsObserver=(is,ts,i)=>{if(i===iterations)obs.observe(is,ts,i);};
 s.step();delete s.world.forensicsObserver;
 assert.equal(obs.rows.length,1);const x=f.getBody().getWorldPoint(f.getShape().m_p);
 const margin=x.y-f.getShape().m_radius-s.ground.getFixtureList().getShape().m_radius;
 const impulses=[];s.world.on('post-solve',(c,imp)=>{
   if(s.steps===1&&[c.getFixtureA(),c.getFixtureB()].includes(f))impulses.push([imp.normalImpulses[0],imp.tangentImpulses[0]]);
 });
 s.cfg.velocityIterations=256;s.step();const state=snapshot(s,ids);
 s.runToEnd();rows.push({hz,iterations,margin,impulses,finalSweep:obs.rows[0],state,evaluation:score(s)});
 console.log(hz,iterations,margin,impulses.length,score(s).metrics.distance);
}
store('first-solve-refinement.json.gz',rows);
