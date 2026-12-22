// Independent stock-engine check of summed ground impulses against vertical momentum.
import assert from 'node:assert/strict';
import {read,panel,simulate} from '../forensics/common.mjs';
import {out,store} from './io.mjs';
import {join} from 'node:path';
const rows=[];
for(const p of panel){
 const s=simulate(p),reference=read(join(out,p.id+'-reference.json.gz'));
 const impulse=reference.pairs.reduce((a,b)=>a+b.normal,0);
 const momentum=()=>s.bodies.reduce((a,b)=>a+b.getMass()*b.getLinearVelocity().y,0);
 const initial=momentum();
 s.runToEnd();assert.deepEqual(s.metrics(),reference.evaluation.metrics);
 const final=momentum(),baseline=reference.mass*reference.gravity*14;
 const error=(impulse-baseline)-(final-initial);
 rows.push({genome:p.id,normalImpulse:impulse,weightImpulse:baseline,initialPy:initial,finalPy:final,
   residualNs:error,relativeToWeight:Math.abs(error)/baseline});
}
store('vertical-balance.json.gz',rows);
console.log(rows);
