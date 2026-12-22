import fs from 'node:fs';
import {Evolution} from '../src/core/evolution';
import {evaluateGenome} from '../src/core/fitness';
import {DEFAULT_SIM} from '../src/core/physics';
import {HELD_OUT} from '../src/core/integrity';
import {MECHANICAL_HOLDOUTS} from '../src/core/robustness';
const budget=192,seeds=[11,29,47,71,101,131,173,211];
const data:any={runtime:process.version,budget,seeds,protocol:'Full 4+10 s runs; hard model-cost cap; no holdouts in selection; partial final generation allowed; 16 population, 2 elites, top 4 validated',runs:[]};
for(const [si,seed] of seeds.entries()){
 const modes=['single','robust','adaptive'];modes.push(...modes.splice(0,si%3));
 for(const mode of modes){
  const e=new Evolution({seed,populationSize:16,eliteCount:2,validateTop:4,robust:mode!=='single',adaptive:mode==='adaptive'},DEFAULT_SIM);
  const t=performance.now(),cpu=process.cpuUsage();let actualSteps=0,iterationWork=0;
  outer:while(e.generation<100){
   const tasks=e.pendingTasks();
   if(!tasks.length){e.recordStats();e.nextGeneration();continue;}
   for(const task of tasks){if(e.cost+task.cost>budget+1e-9)break outer;
    const ev=evaluateGenome(task.genome,task.sim,task.weights);e.applyResult(task,ev);
    actualSteps+=ev.metrics.steps;iterationWork+=ev.metrics.steps*(task.sim.velocityIterations+task.sim.positionIterations);
   }
   e.recordStats();
  }
  e.recordStats();const used=process.cpuUsage(cpu);
  const result:any={seed,mode,cost:e.cost,wallMs:performance.now()-t,cpuMs:(used.user+used.system)/1000,actualSteps,iterationWork,simRuns:e.simRuns,generation:e.generation,completeGeneration:e.isEvaluated,champion:e.champion,history:e.history,holdouts:[]};
  // Holdouts measured AFTER search and never supplied to Evolution.
  if(e.champion)for(const c of [HELD_OUT,...MECHANICAL_HOLDOUTS]){const sim=c.sim(e.sim),t0=performance.now();result.holdouts.push({id:c.id,sim,evaluation:evaluateGenome(e.champion.genome,sim,e.weights),wallMs:performance.now()-t0});}
  data.runs.push(result);fs.writeFileSync('release-v03/evolution.json',JSON.stringify(data,null,2));
  console.log(`${seed} ${mode}: gen ${e.generation}, cost ${e.cost.toFixed(2)}, runs ${e.simRuns}, cpu ${(result.cpuMs/1000).toFixed(1)}s, holdout ${result.holdouts[0]?.evaluation.metrics.distance.toFixed(3)} m`);
 }
}
