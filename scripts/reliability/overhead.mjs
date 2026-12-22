import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {panel,simulate,score} from '../forensics/common.mjs';
import {capture} from '../../src/core/reliabilityCapture.ts';
import {DEFAULT_SIM} from '../../src/core/physics.ts';
import {DEFAULT_WEIGHTS} from '../../src/core/fitness.ts';
const cfg={...DEFAULT_SIM,dt:1/960,velocityIterations:256},options={controllerHz:960,sampleHz:120};
const times=[];
function timed(task) {
 const before=process.cpuUsage(),start=performance.now(),value=task(),cost=process.cpuUsage(before);
 return {value,cpuMs:(cost.user+cost.system)/1000,wallMs:performance.now()-start};
}
for(const p of panel){
 const baseline=()=>{const s=simulate(p);s.runToEnd();return score(s);};
 const observed=()=>capture(p.genome,cfg,DEFAULT_WEIGHTS,options);
 for(const order of [['stock','recorder'],['recorder','stock']]) {
   const rows={};
   for(const key of order)rows[key]=timed(key==='stock'?baseline:observed);
   assert.deepEqual(rows.stock.value,rows.recorder.value.evaluation);
   times.push({id:p.id,order,stock:rows.stock.cpuMs,recorder:rows.recorder.cpuMs,wall:[rows.stock.wallMs,rows.recorder.wallMs]});
 }
 // Independent stock replay. Check every stored body and joint against the read-only recorder.
 const stock=simulate(p),run=observed();let seen=0;
 for(const f of run.frames){
   while(stock.steps<f.step)stock.step();
   assert.deepEqual(stock.bodies.map(b=>{const v=b.getLinearVelocity(),c=b.getWorldCenter();return [c.x,c.y,b.getAngle(),v.x,v.y,b.getAngularVelocity()];}),f.bodies);
   assert.deepEqual(stock.joints.map(({joint})=>[joint.getJointAngle(),joint.getJointSpeed(),joint.getMotorSpeed()]), f.joints);
   const com=stock.com();assert.deepEqual([com.x,com.y,stock.distanceSoFar],[...f.com,f.progress]);seen++;
 }
 assert.equal(seen,1681);assert.deepEqual(score(stock),run.evaluation);
 console.log(p.id,seen,'exact stock sample frames and final evaluation');
}
writeFileSync(process.argv[2],JSON.stringify({unit:'process CPU ms; wall times ms',concurrency:1,times},null,2)+'\n',{flag:'wx'});
