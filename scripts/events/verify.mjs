// Validate cross-experiment identities that the individual simulation programs do not see.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {panel,read} from '../forensics/common.mjs';
import {out} from './io.mjs';
const data=name=>read(join(out,name+'.json.gz'));
const map=data('grazing');
for(const r of map.configs){
 const hz=r.cfg[1],outer=r.brackets.find(b=>b.left==='01'&&b.right==='00');
 const expected=9.81/hz**2;
 assert(outer&&outer.hi-outer.lo<=1e-14&&expected>=outer.lo-1e-14&&expected<=outer.hi+1e-14);
 for(const d of r.details){assert.equal(d.rows.length,hz/240);assert.equal(d.signature,r.probes.find(([h])=>h===d.height)[1]);}
}
for(const r of data('landing')){
 const c=data('landing-command-replay').find(q=>q.hz===r.hz&&q.lift===r.lift);
 assert.deepEqual(c.first,r.arms[1].firstDelta);assert.deepEqual(r.arms[0].evaluation,c.donor);
 if(!r.lift)for(const [i,a] of r.arms.slice(0,2).entries()){
   const match=data('first-solve-refinement').find(q=>q.hz===r.hz&&q.iterations===(i?512:256));
   assert.deepEqual(match.evaluation,a.evaluation);
 }
}
const windows=data('alignment-sensitivity');
for(const p of panel){
 const fit=data(p.id+'-comparison');
 assert.deepEqual(fit.genome,p.genome);assert.equal(fit.rows.length,10);
 for(const r of fit.rows){
   const sweep=windows.find(z=>z.genome===p.id&&z.a===r.a&&z.b===r.b);
   const w=sweep.settings.find(s=>s.ticks===2&&s.floor===.01);
   for(const field of ['matched','unmatched','maxStart','maxEnd','maxDuration','orderReversals','closeReversals','normalImpulseDifference','frictionImpulseDifference'])
     assert.equal(r.contact[field],w[field],field);
   assert(r.pose.complete);assert(r.pose.position>=r.pose.rms);
 }
 const balance=data('vertical-balance').find(r=>r.genome===p.id);
 assert(balance.relativeToWeight<1e-10);
}
console.log('Boundary bracketing, durations, six exact command/pulse controls, four cross-refinement identities, 40 assessment/tolerance pairs, four momentum budgets: passed.');
