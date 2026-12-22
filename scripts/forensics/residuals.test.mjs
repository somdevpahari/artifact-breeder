import test from 'node:test';
import assert from 'node:assert/strict';
import {projected} from './residuals.mjs';
test('unilateral normal permits separation at zero normal impulse',()=>{
 assert.equal(projected(0,2,0.5,0,Infinity),0);
 assert.equal(projected(0,-2,0.5,0,Infinity),-2);
 assert.equal(projected(1,0,0.5,0,Infinity),0);
});
test('friction allows outward slip at either bound and flags inward error',()=>{
 assert.equal(projected(1,-2,1,-1,1),0);
 assert.equal(projected(-1,2,1,-1,1),0);
 assert.equal(projected(1,1,1,-1,1),1);
 assert.equal(projected(0,10,1,0,0),0);
 assert.equal(projected(2,0,1,-1,1),1);
});
test('saturated servo may have nonzero speed error and zero projected residual',()=>{
 assert.equal(projected(0.25,-4,0.1,-0.25,0.25),0);
 assert.equal(projected(0,1,0.1,-0.25,0.25),1);
 assert.equal(projected(0,0,0,-1,1),null);
});
import {classifyPair} from './reliability.mjs';
const full={valid:true,endpointA:0,endpointB:0,expectedSteps:10,comparedSteps:10,position:0,angle:0};
test('scope requires a valid pair and complete time coverage',()=>{
 for(const patch of [{valid:false},{comparedSteps:9},{angle:NaN},{position:-1},{expectedSteps:0,comparedSteps:0},{endpointA:Infinity}]){
   assert.equal(classifyPair({...full,...patch}),'INCONCLUSIVE');
 }
});
test('endpoint and trajectory agreement can differ',()=>{
 assert.equal(classifyPair({...full,endpointA:0.2}),'NUMERICALLY_UNRESOLVED');
 assert.equal(classifyPair({...full,position:0.002}),'ENDPOINT_AGREEMENT_ONLY');
 assert.equal(classifyPair({...full,angle:0.02}),'ENDPOINT_AGREEMENT_ONLY');
 assert.equal(classifyPair(full),'TRAJECTORY_AGREEMENT_ON_TESTED_PAIR');
});
