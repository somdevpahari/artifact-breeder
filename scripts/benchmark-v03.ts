import fs from 'node:fs';
import {buildPanel} from './lib/panel';
import {DEFAULT_SIM,type SimConfig} from '../src/core/physics';
import {evaluateGenome,DEFAULT_WEIGHTS} from '../src/core/fitness';
import {MECHANICAL_PROBES,spread} from '../src/core/robustness';
import {unpoweredTwin} from '../src/core/integrity';
const out='release-v03';fs.mkdirSync(out,{recursive:true});
const ids=['champion-A','champion-B','evolved-B2','evolved-B3','biped','random-06'];
const panel=buildPanel().filter(p=>ids.includes(p.id));
panel.push({id:'v02-robust-D',group:'v0.1 evolved',genome:JSON.parse(fs.readFileSync('experiments/D-robust-go-far.champion.genome.json','utf8')).genome,world:DEFAULT_SIM});
const settings:Array<{id:string,patch:Partial<SimConfig>}>=[];
for(const [hz,vis] of [[240,[32,64,128,256,512]],[480,[64,128,256]],[960,[128,256,512]]] as const)for(const vi of vis)settings.push({id:`hz${hz}-vi${vi}`,patch:{dt:1/hz,velocityIterations:vi}});
for(const [id,patch] of Object.entries({position6:{positionIterations:6},position12:{positionIterations:12},toi:{continuousPhysics:true},noWarm:{warmStarting:false},noBlock:{blockSolve:false}}))settings.push({id,patch});
const shifts=[0,0.00002,0.00004,0.00006];
const data:any={protocol:'v0.3 predeclared deterministic probes; 4 s settle + 10 s actuation',runtime:process.version,shifts,settings,organisms:[]};
function run(g:any,cfg:SimConfig){const t=performance.now(),cpu=process.cpuUsage();const e=evaluateGenome(g,cfg,DEFAULT_WEIGHTS);const used=process.cpuUsage(cpu);return {sim:cfg,evaluation:e,wallMs:performance.now()-t,cpuMs:(used.user+used.system)/1000};}
for(const p of panel){
 const o:any={id:p.id,genome:p.genome,numerical:[],mechanical:[],control:[]};data.organisms.push(o);
 for(const setting of settings){const cfg={...DEFAULT_SIM,...setting.patch};const runs=shifts.map(dy=>run(p.genome,{...cfg,spawnLift:dy}));o.numerical.push({id:setting.id,runs,summary:spread(runs.map(r=>r.evaluation.metrics),runs[0].evaluation.metrics.distance)});}
 // Cross physical changes with two strict resolutions, so apparent physical fragility is not automatically attributed to mechanics.
 for(const hz of [480,960])for(const c of MECHANICAL_PROBES){const cfg=c.sim({...DEFAULT_SIM,dt:1/hz,velocityIterations:256});const runs=shifts.slice(0,3).map(dy=>run(p.genome,{...cfg,spawnLift:(cfg.spawnLift??0)+dy}));o.mechanical.push({id:c.id,hz,runs,summary:spread(runs.map(r=>r.evaluation.metrics),0)});}
 for(const vi of [64,256])o.control.push(run(unpoweredTwin(p.genome),{...DEFAULT_SIM,velocityIterations:vi}));
 fs.writeFileSync(`${out}/physics.json`,JSON.stringify(data,null,2));console.log(`${p.id} complete (${o.numerical.length*4+o.mechanical.length*3+2} runs)`);
}
