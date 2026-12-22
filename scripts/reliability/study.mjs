import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { panel, read } from '../forensics/common.mjs';
import { DEFAULT_SIM } from '../../src/core/physics.ts';
import { DEFAULT_WEIGHTS } from '../../src/core/fitness.ts';
import { MECHANICAL_HOLDOUTS } from '../../src/core/robustness.ts';
import { capture } from '../../src/core/reliabilityCapture.ts';
import { compareRuns, SPEC } from '../../src/core/reliability.ts';
const out=process.argv[2];
if(!out || existsSync(out)) throw Error('Provide a new study directory.');
mkdirSync(out,{recursive:true});
const write=(name,obj)=>writeFileSync(join(out,name+'.json.gz'),gzipSync(JSON.stringify(obj)),{flag:'wx'});
const base={...DEFAULT_SIM,dt:1/960,velocityIterations:256};
const variants=[
 ['reference','nominal',{}],['iter512','numerical',{velocityIterations:512}],['fine','numerical',{dt:1/1920}],
 ['fine512','numerical',{dt:1/1920,velocityIterations:512}],['height','mechanical',{spawnLift:.00002}],
 ['angle','mechanical',{spawnAngle:.0001}],['vx','mechanical',{}],['friction','mechanical',{groundFriction:.855}],
 ['mesh0','geometry control',{terrain:'rough',roughness:0,terrainFlatRadius:0}],
 ['bump','mechanical',{terrain:'rough',roughness:.0005,terrainFlatRadius:0}],
 ...MECHANICAL_HOLDOUTS.map(h=>[h.id,'historical holdout',h.sim(DEFAULT_SIM)]),
];
const costs=[],summaries=[];
for(const p of panel) {
 const extra=p.id.startsWith('evolved')?[['position','numerical',{positionIterations:12}],['cold','numerical',{warmStarting:false}],['scalar','numerical',{blockSolve:false}]]:[];
 const rows=[], references=new Map(), metrics={};
 for(const [id,kind,patch] of [...variants,...extra]) {
   const cfg={...base,...patch}, options={controllerHz:960,sampleHz:120,initialVx:id==='vx'?.001:0};
   const start=process.cpuUsage(),clock=performance.now(),run=capture(p.genome,cfg,DEFAULT_WEIGHTS,options);
   const cost=process.cpuUsage(start);
   costs.push({genome:p.id,id,steps:run.steps,cpuMs:(cost.user+cost.system)/1000,wallMs:performance.now()-clock});
   if(['reference','iter512','height','angle','vx','friction','mesh0','bump'].includes(id))
     assert.deepEqual(run.evaluation,read('release-v033/'+p.id+'-'+id+'.json.gz').evaluation);
   const solveSeconds=cfg.settleTime+cfg.evalTime, loaded=run.episodes.filter(e=>e.normal>=.01*run.mass*cfg.gravity/960 && e.end>cfg.settleTime);
   const spans=loaded.map(e=>e.end-Math.max(cfg.settleTime,e.start)).sort((a,b)=>a-b);
   metrics[id]={evaluation:run.evaluation,settings:cfg,options,complete:run.steps===Math.round(solveSeconds/run.settings.dt),
      saturation:run.saturationFraction,loadedStartsPerSecond:loaded.filter(e=>e.start>=cfg.settleTime).length/cfg.evalTime,
      medianClippedDuration:spans.length?(spans[(spans.length-1)>>1]+spans[spans.length>>1])/2:null,meanPower:run.evaluation.metrics.energy/cfg.evalTime};
   write(p.id+'-'+id,run);
   if(id!=='reference') {
     const parents=id==='fine512'?['fine','iter512']:id==='bump'?['mesh0']:['reference'];
     for(const parent of parents) {
       const clock=process.cpuUsage(),report=compareRuns(references.get(parent),run),cost=process.cpuUsage(clock);
       costs.push({genome:p.id,id:parent+' vs '+id,analysisCpuMs:(cost.user+cost.system)/1000});
       rows.push({left:parent,right:id,kind,...report});
     }
   }
   if(['reference','iter512','fine','mesh0'].includes(id)) references.set(id,run);
 }
 const summary={schema:SPEC,genomeId:p.id,genome:p.genome,weights:DEFAULT_WEIGHTS,metrics,rows,clock:'960 Hz sampled feedback, 120 Hz recorded states, every solved contact'};
 write(p.id+'-report',summary);
 summaries.push({id:p.id,count:rows.length,worlds:Object.keys(metrics).length});
 console.log(p.id,JSON.stringify(summaries.at(-1)));
}
write('index',{schema:SPEC,runtime:process.version,v8:process.versions.v8,planck:'1.4.2',concurrency:1,genomes:summaries});
writeFileSync(join(out,'cost.json'),JSON.stringify(costs,null,2)+'\n');
