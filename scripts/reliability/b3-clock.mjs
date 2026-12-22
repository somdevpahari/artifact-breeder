// Independent streaming control for observation-grid versus actuation-clock differences.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';
import {panel,simulate,score,read} from '../forensics/common.mjs';
import {horizon} from '../../src/core/reliability.ts';
const [dir,dest]=process.argv.slice(2),p=panel.find(q=>q.id==='evolved-B3'),hz=1920,rows=[];
const historic=read('release-v033/'+p.id+'-comparison.json.gz').rows.find(r=>r.a==='fine'&&r.b==='fine512');
for(const controllerHz of [1920,960]){
 const sims=[256,512].map(velocityIterations=>simulate(p,{dt:1/hz,velocityIterations}));
 if(controllerHz===960)for(const s of sims)for(const {joint} of s.joints){
   // Independent zero-order hold, checking the applied speed even on intervening steps.
   const set=joint.setMotorSpeed.bind(joint);let held=joint.getMotorSpeed();
   joint.setMotorSpeed=(v)=>{if(s.steps%2===0)held=v;set(held);};
 }
 const all=[];
 function sample(){
   let maximum=0;
   for(let i=0;i<sims[0].bodies.length;i++){
     const a=sims[0].bodies[i].getWorldCenter(),b=sims[1].bodies[i].getWorldCenter();
     maximum=Math.max(maximum,Math.hypot(a.x-b.x,a.y-b.y));
   }
   all.push(maximum);
 }
 sample();while(!sims[0].finished){assert(!sims[1].finished);sims.forEach(s=>s.step());sample();}
 assert(sims[1].finished);assert.equal(all.length,14*hz+1);
 const evaluations=sims.map(score);
 for(const [i,v] of ['fine','fine512'].entries()){
   const prior=read(join(controllerHz===960?dir:'release-v033',p.id+'-'+v+'.json.gz'));
   assert.deepEqual(evaluations[i],prior.evaluation);
 }
 const observations=[60,120,1920].map(f=>{
   const series=all.filter((_,i)=>i%(hz/f)===0);
   return {hz:f,all:horizon(series,f,0,.001),settling:horizon(series.slice(0,4*f+1),f,0,.001),scored:horizon(series.slice(4*f),f,4,.001)};
 });
 if(controllerHz===1920)assert(Math.abs(observations[2].all.peak-historic.pose.position)<1e-12);
 if(controllerHz===960){
   const report=read(join(dir,p.id+'-report.json.gz')).rows.find(r=>r.left==='fine');
   assert(Math.abs(observations[1].scored.peak-report.pose.scored.body.peak)<1e-12);
 }
 rows.push({controllerHz,physicsHz:hz,sweeps:[256,512],evaluations,observations,everyTickMaxBodyErrorM:all});
}
writeFileSync(dest,gzipSync(JSON.stringify({genome:p.genome,rows})),{flag:'wx'});
