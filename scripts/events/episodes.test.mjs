import test from 'node:test';
import assert from 'node:assert/strict';
import {wrapped,match,intervalRecorder,reliability} from './episodes.mjs';
const e=(key,start,end,normal=1)=>({key,start,end,normal,tangent:0});
test('aggregate adjacent steps, retain separated episodes and normal loads',()=>{
 const r=intervalRecorder();r.observe('cap',0,.001,.1);r.observe('cap',.001,.002,.2);r.observe('cap',.003,.004,0);
 assert.equal(r.episodes.length,2);assert.equal(r.episodes[0].end,.002);assert(Math.abs(r.episodes[0].normal-.3)<1e-15);
});
test('match small time shifts but count a competing fixture and a load change',()=>{
 const a=[e('cap',0,1),e('foot',1,2)],b=[e('cap',.001,1.001,.5),e('box',1,2)];
 const m=match(a,b,.002);assert.equal(m.matched,1);assert.equal(m.unmatched,2);assert.equal(m.normalImpulseDifference,2.5);
});
test('order reversals distinguish close ties from resolvable changes',()=>{
 const a=[e('a',0,1),e('b',.015,1)],b=[e('a',.01,1),e('b',.005,1)];
 assert.equal(match(a,b,.01).orderReversals,1);
 const c=[e('a',0,1),e('b',.002,1)];assert.equal(match(c,b,.01).closeReversals,1);
});
test('one interval cannot match two fragments; wrapping is principal angular separation',()=>{
 assert.equal(match([e('a',0,1)],[e('a',0,.2),e('a',.3,1)],1).unmatched,1);
 assert(Math.abs(wrapped(2*Math.PI-.002)-.002)<1e-12);
});
const ev={fitness:1,metrics:{distance:1,valid:true}},po={complete:true,position:.0001,joint:.0001,angle:.0001};
const co={normalFraction:0,frictionFraction:0,maxEnd:0,maxDuration:0,unmatched:0,orderReversals:0,tolerance:.002};
test('scores all three axes and distinguishes endpoint-only and event-sensitive cases',()=>{
 assert.equal(reliability(ev,ev,po,co,co).status,'CONSISTENT_ON_PAIR');
 assert.equal(reliability(ev,ev,{...po,position:.01},co,co).status,'ENDPOINT_ONLY');
 assert.equal(reliability(ev,ev,po,{...co,unmatched:1},co).status,'EVENT_HISTORY_SENSITIVE');
});
test('invalid, truncated and missing metrics yield inconclusive',()=>{
 for(const m of [undefined,{}, {...co,maxEnd:NaN}])assert.equal(reliability(ev,ev,po,co,m).status,'INCONCLUSIVE');
 assert.equal(reliability(ev,ev,{...po,complete:false},co,co).status,'INCONCLUSIVE');
 assert.equal(reliability(ev,{...ev,metrics:{valid:false}},po,co,co).status,'INCONCLUSIVE');
});
