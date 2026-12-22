// Bisect only the positive free-flight onset and separately inspect the already loaded zero-lift case.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {panel,simulate,fixtureIDs} from '../forensics/common.mjs';
const p=panel.find(p=>p.id==='evolved-B2'),results=[];
function probe(hz,lift,sweeps){
 const s=simulate(p,{dt:1/hz,spawnLift:lift,velocityIterations:sweeps}),ids=fixtureIDs(s),rows=[];
 // Common zero initial motor speed, held for both steps at every rate.
 for(const {joint} of s.joints){const apply=joint.setMotorSpeed.bind(joint);joint.setMotorSpeed=()=>apply(0);}
 let row;
 const target=c=>[c.getFixtureA(),c.getFixtureB()].some(f=>ids.get(f)==='b7f0');
 s.world.on('pre-solve',c=>{if(target(c))row.present=true;});
 s.world.on('post-solve',(c,i)=>{if(target(c))for(let j=0;j<c.v_pointCount;j++)row.impulse+=i.normalImpulses[j];});
 for(let i=0;i<2;i++){row={present:false,impulse:0};s.step();rows.push(row);}
 return rows;
}
for(const hz of [960,1920,3840,7680,15360]){
 const predicted=9.81/hz**2;
 let lo=predicted*.3, hi=predicted*2.1;
 const history=[];
 function code(x){const entry=probe(hz,x,256);history.push({lift:x,rows:entry});return entry.map(r=>Number(r.present)).join('');}
 assert.equal(code(lo),'01');assert.equal(code(hi),'00');
 while(hi-lo>1e-14){const m=(hi+lo)/2;if(code(m)==='01')lo=m;else {assert.equal(history.at(-1).rows.some(e=>e.present),false);hi=m;}}
 results.push({hz,predicted,lo,hi,history,loaded:[256,512,1024].map(sweeps=>({sweeps,rows:probe(hz,0,sweeps)}))});
}
writeFileSync(process.argv[2],JSON.stringify({genome:p.genome,controller:'Both initial steps, commanded speed zero',results}),{flag:'wx'});
