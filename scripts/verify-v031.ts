import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Simulation} from '../src/core/physics';
const ref=JSON.parse(fs.readFileSync('release-v03/physics.json','utf8'));
const rows=[];
for(const o of ref.organisms.filter((o:any)=>['champion-B','evolved-B2','evolved-B3','champion-A'].includes(o.id))) {
 for(const n of o.numerical.filter((n:any)=>['hz960-vi256','hz960-vi512'].includes(n.id))) {
  for(const r of n.runs) {
   const m=new Simulation(o.genome,r.sim).runToEnd();
   assert.deepEqual(m,r.evaluation.metrics);
   rows.push({id:o.id,setting:n.id,spawnLift:r.sim.spawnLift,distance:m.distance,exact:true});
  }
 }
}
fs.writeFileSync('release-v031/baseline/reproduction.json',JSON.stringify({runtime:process.version,rows},null,2));
console.log(`${rows.length} complete metrics objects exactly reproduced from v0.3`);
