import fs from 'node:fs';import assert from 'node:assert/strict';
import {Simulation,DEFAULT_SIM} from '../src/core/physics';import {SimulationTrace} from '../src/core/trace';import {buildPanel} from './lib/panel';
const branchTimes:Record<string,number>={'champion-B':4.23,'evolved-B2':4.935,'evolved-B3':0.35};const rows=[];
for(const p of buildPanel().filter(p=>p.id in branchTimes)){
 const branchStep=Math.round(branchTimes[p.id]*960),time=branchStep/960;let prefix:string|undefined;
 for(const vi of [128,256,512,1024]){
  const sim=new Simulation(p.genome,{...DEFAULT_SIM,dt:1/960,velocityIterations:256});
  const trace=new SimulationTrace(sim,{startTime:time,endTime:time+0.08,samplePeriod:1/960,maxSamples:100,maxEvents:500});
  while(sim.steps<branchStep)trace.step();
  const state=JSON.stringify(trace.samples[0]);if(prefix===undefined)prefix=state;else assert.equal(state,prefix);
  sim.cfg.velocityIterations=vi;
  while(sim.time<time+0.08&&!sim.finished)trace.step();trace.detach();
  rows.push({id:p.id,prefixIterations:256,branchStep,branchTime:time,iterationsAfter:vi,identicalPrefix:true,trace:trace.export()});
 }
}
fs.writeFileSync('release-v031/branches.json',JSON.stringify({protocol:'D03 identical-prefix intervention; all runs 256 iterations until branch, then change only iteration count. Preserves warm-start caches by running each prefix from spawn; equality of observed prefix state asserted. No reset of velocities/contacts. Runs end after 80 ms, not scored locomotion tests.',runtime:process.version,rows},null,2));
console.log('12 branches completed with identical observed prefix states');
