// For each 960 Hz full-history iteration pair, locate the earliest disagreeing
// load-bearing fixture, then suppress just that contact for one step in each history.
import assert from 'node:assert/strict';
import {panel,simulate,score,fixtureIDs,read} from '../forensics/common.mjs';
import {snapshot,difference} from '../forensics/trajectory.mjs';
import {store} from './io.mjs';
function instrument(s){
 const ids=fixtureIDs(s),bodyID=c=>[ids.get(c.getFixtureA()),ids.get(c.getFixtureB())].find(x=>x.startsWith('b'));
 const current=new Map();
 s.world.on('pre-solve',c=>{current.set(bodyID(c),0);});
 s.world.on('post-solve',(c,i)=>{current.set(bodyID(c),i.normalImpulses.slice(0,c.v_pointCount).reduce((a,b)=>a+b,0));});
 return {ids,bodyID,current};
}
for(const p of panel){
 const counts=[256,512],worlds=counts.map(velocityIterations=>simulate(p,{velocityIterations})),probes=worlds.map(instrument);
 let found=null;
 while(!worlds[0].finished&&!found){
   for(let i=0;i<2;i++){probes[i].current.clear();worlds[i].step();}
   for(const id of [...new Set(probes.flatMap(x=>[...x.current.keys()]))].sort()){
     const v=probes.map(x=>x.current.get(id)??null);
     if(v.includes(null)&&Math.max(...v.map(x=>x??0))>1e-5){found={step:worlds[0].steps,id,normal:v};break;}
   }
 }
 const arms=[];
 if(found)for(const it of counts){
   let prefix;
   const sims=[false,true].map(suppress=>{
     const s=simulate(p,{velocityIterations:it});const probe=instrument(s);
     while(s.steps<found.step-1)s.step();
     const state=snapshot(s,probe.ids);if(!prefix)prefix=state;else assert.deepEqual(prefix,state);
     let applied=[],requests=0;
     s.world.on('pre-solve',c=>{
       if(s.steps+1===found.step&&probe.bodyID(c)===found.id){requests++;if(suppress)c.setEnabled(false);}
     });
     s.world.on('post-solve',(c,i)=>{if(s.steps+1===found.step&&probe.bodyID(c)===found.id)applied.push(i.normalImpulses.slice(0,c.v_pointCount));});
     return {s,ids:probe.ids,applied,requests:()=>requests};
   });
   const checkpoints=[];let peak=0;
   while(!sims[0].s.finished){
     sims.forEach(x=>x.s.step());
     const k=sims[0].s.steps-found.step+1;
     const delta=difference(...sims.map(x=>snapshot(x.s,x.ids)));peak=Math.max(peak,delta.position);
     if([1,8,77,480].includes(k))checkpoints.push({k,...delta});
   }
   const original=score(sims[0].s),suppressed=score(sims[1].s);
   assert.deepEqual(original,read('release-v032/stock-'+p.id+'-'+it+'.json').evaluation);
   if(found.normal[counts.indexOf(it)]===null)assert.deepEqual(original,suppressed);
   arms.push({iterations:it,prefix,original,suppressed,peak,checkpoints,requests:sims.map(x=>x.requests()),impulses:sims.map(x=>x.applied)});
 }
 store(p.id+'-causal.json.gz',{found,arms});console.log(p.id,found,arms.map(r=>r.suppressed.metrics.distance-r.original.metrics.distance));
}
