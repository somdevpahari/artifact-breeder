import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Evolution} from '../src/core/evolution';
import {DEFAULT_SIM} from '../src/core/physics';
import {evaluateGenome} from '../src/core/fitness';
import {HELD_OUT} from '../src/core/integrity';
const ref=JSON.parse(fs.readFileSync('release-v03/evolution.json','utf8')).runs.find((r:any)=>r.seed===11&&r.mode==='adaptive');
const e=new Evolution({seed:11,populationSize:16,eliteCount:2,validateTop:4,robust:true,adaptive:true},DEFAULT_SIM);
outer:while(e.generation<100){
 const tasks=e.pendingTasks();if(!tasks.length){e.recordStats();e.nextGeneration();continue;}
 for(const t of tasks){if(e.cost+t.cost>192+1e-9)break outer;e.applyResult(t,evaluateGenome(t.genome,t.sim,t.weights));}e.recordStats();
}
e.recordStats();assert.deepEqual(e.champion,ref.champion);assert.equal(e.cost,ref.cost);assert.equal(e.simRuns,ref.simRuns);
assert.deepEqual(evaluateGenome(e.champion!.genome,HELD_OUT.sim(e.sim),e.weights),ref.holdouts[0].evaluation);
console.log(JSON.stringify({seed:11,mode:'adaptive',budget:192,cost:e.cost,simRuns:e.simRuns,generation:e.generation,championAndHoldout:'exactly reproduced'},null,2));
