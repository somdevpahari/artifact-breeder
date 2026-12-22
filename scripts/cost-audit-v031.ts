import fs from 'node:fs';import assert from 'node:assert/strict';
import {Evolution} from '../src/core/evolution';import {evaluateGenome} from '../src/core/fitness';import {DEFAULT_SIM} from '../src/core/physics';
const ref=JSON.parse(fs.readFileSync('release-v03/evolution.json','utf8'));
const rows=[];
for(const seed of [11,101])for(const mode of (seed===11?['single','robust','adaptive']:['adaptive','robust','single'])){
 const e=new Evolution({seed,populationSize:16,eliteCount:2,validateTop:4,robust:mode!=='single',adaptive:mode==='adaptive'},DEFAULT_SIM);
 const byCondition:Record<string,{runs:number;cpuMs:number;steps:number}>={};let batches=0;
 const start=process.cpuUsage();
 outer:while(e.generation<100){const tasks=e.pendingTasks();if(!tasks.length){e.recordStats();e.nextGeneration();continue;}batches++;
  for(const t of tasks){if(e.cost+t.cost>192+1e-9)break outer;
   const cpu=process.cpuUsage();const ev=evaluateGenome(t.genome,t.sim,t.weights);const used=process.cpuUsage(cpu);e.applyResult(t,ev);
   const c=byCondition[t.condition]??={runs:0,cpuMs:0,steps:0};c.runs++;c.cpuMs+=(used.user+used.system)/1000;c.steps+=ev.metrics.steps;
  }e.recordStats();
 }e.recordStats();const used=process.cpuUsage(start);
 const original=ref.runs.find((r:any)=>r.seed===seed&&r.mode===mode);
 assert.deepEqual(e.champion,original.champion);assert.equal(e.simRuns,original.simRuns);
 rows.push({seed,mode,budget:192,cost:e.cost,generation:e.generation,simRuns:e.simRuns,batches,byCondition,cpuMs:(used.user+used.system)/1000,championExactlyReproduced:true});
 fs.writeFileSync('release-v031/cost-audit.json',JSON.stringify({runtime:process.version,protocol:'C01: fixed modeled budget; actual CPU observed, not CPU-matched search. Two preselected seeds 11 and 101 from prior study (101 was the sole adaptive improvement). Diagnostic audit, not independent efficacy test. No holdouts rerun or tuned.',rows},null,2));console.log(seed,mode,e.simRuns,rows.at(-1)?.cpuMs);
}
