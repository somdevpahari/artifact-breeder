/** Rerun all orientation-dependent data after fixing joint reference angle wrap at spawn. */
import fs from 'node:fs';
import {DEFAULT_SIM,type SimConfig} from '../src/core/physics';
import {evaluateGenome,DEFAULT_WEIGHTS} from '../src/core/fitness';
import {MECHANICAL_PROBES,MECHANICAL_HOLDOUTS,spread} from '../src/core/robustness';
const folder='release-v03/superseded-orientation-bug';fs.mkdirSync(folder,{recursive:true});
for(const name of ['physics.json','evolution.json'])if(!fs.existsSync(`${folder}/${name}`))fs.copyFileSync(`release-v03/${name}`,`${folder}/${name}`);
const p=JSON.parse(fs.readFileSync('release-v03/physics.json','utf8'));
function run(g:any,cfg:SimConfig){const t=performance.now(),cpu=process.cpuUsage();const e=evaluateGenome(g,cfg,DEFAULT_WEIGHTS);const used=process.cpuUsage(cpu);return {sim:cfg,evaluation:e,wallMs:performance.now()-t,cpuMs:(used.user+used.system)/1000};}
for(const o of p.organisms){
 for(const cell of o.mechanical.filter((c:any)=>c.id.startsWith('pitch-'))){const cond=MECHANICAL_PROBES.find(c=>c.id===cell.id)!;const cfg=cond.sim({...DEFAULT_SIM,dt:1/cell.hz,velocityIterations:256});cell.runs=p.shifts.slice(0,3).map((dy:number)=>run(o.genome,{...cfg,spawnLift:dy}));cell.summary=spread(cell.runs.map((r:any)=>r.evaluation.metrics),0);}
 console.log(`${o.id}: both tilt signs rechecked at both resolutions`);
}
p.protocol=p.protocol.replace('preregistered','predeclared');p.correction='Orientation probes rerun after constructing joints after rigid spawn rotation; initial data retained under superseded-orientation-bug.';
fs.writeFileSync('release-v03/physics.json',JSON.stringify(p,null,2));
const e=JSON.parse(fs.readFileSync('release-v03/evolution.json','utf8'));
for(const r of e.runs){
 for(const c of MECHANICAL_HOLDOUTS){const sim=c.sim(DEFAULT_SIM),t=performance.now();const evaluation=evaluateGenome(r.champion.genome,sim,DEFAULT_WEIGHTS);const i=r.holdouts.findIndex((h:any)=>h.id===c.id);r.holdouts[i]={id:c.id,sim,evaluation,wallMs:performance.now()-t};}
 console.log(`${r.seed} ${r.mode}: mechanical holdouts rechecked`);
}
e.correction='Searches unchanged; all mechanical holdouts rerun after the orientation-reference fix; no results fed back into selection.';
fs.writeFileSync('release-v03/evolution.json',JSON.stringify(e,null,2));
