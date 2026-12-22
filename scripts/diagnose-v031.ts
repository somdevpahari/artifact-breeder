import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Simulation,DEFAULT_SIM,type SimConfig} from '../src/core/physics';
import {SimulationTrace,compareTraces} from '../src/core/trace';
import {buildPanel,unpowered} from './lib/panel';
const out='release-v031/diagnosis';fs.mkdirSync(out,{recursive:true});
const configs:{id:string;patch:Partial<SimConfig>;control?:'hold'|'off'}[]=[
 {id:'vi256',patch:{}},{id:'vi512',patch:{velocityIterations:512}},
 {id:'vi128',patch:{velocityIterations:128}},{id:'hz1920',patch:{dt:1/1920}},
 {id:'no-warm',patch:{warmStarting:false}},{id:'no-block',patch:{blockSolve:false}},
 {id:'position12',patch:{positionIterations:12}},{id:'toi',patch:{continuousPhysics:true}},
 {id:'lift20um',patch:{spawnLift:0.00002}},
 {id:'hold256',patch:{},control:'hold'},{id:'hold512',patch:{velocityIterations:512},control:'hold'},
 {id:'off256',patch:{},control:'off'},{id:'off512',patch:{velocityIterations:512},control:'off'},
];
const data:any={protocol:'D01: four fixed organisms, 4s settle + 10s actuation; 960Hz/256 baseline; one-factor probes. Motor-off and rest-holding controls are separate interventions, not locomotion comparisons. Trace cadence 1/60s. First divergence thresholds 1mm body position, 0.01rad wrapped body angle. Same start, no seed.',runtime:process.version,units:'SI',configs,organisms:[]};
for(const p of buildPanel().filter(p=>['champion-A','champion-B','evolved-B2','evolved-B3'].includes(p.id))){
 const traces=new Map<string,SimulationTrace>();const o:any={id:p.id,genomeSha256:createHash('sha256').update(JSON.stringify(p.genome)).digest('hex'),runs:[],pairs:[]};data.organisms.push(o);
 for(const c of configs){
  const s=new Simulation(c.control==='hold'?unpowered(p.genome):p.genome,{...DEFAULT_SIM,dt:1/960,velocityIterations:256,...c.patch});
  if(c.control==='off')for(const j of s.joints)j.joint.enableMotor(false);
  const t=new SimulationTrace(s,{samplePeriod:1/60,maxSamples:1000,maxEvents:6000});
  const cpu=process.cpuUsage(),start=performance.now();const metrics=t.runToEnd();const used=process.cpuUsage(cpu);
  const file=`${p.id}-${c.id}.json.gz`;fs.writeFileSync(`${out}/${file}`,gzipSync(JSON.stringify(t.export())));
  o.runs.push({id:c.id,settings:s.cfg,control:c.control??null,metrics,cpuMs:(used.user+used.system)/1000,wallMs:performance.now()-start,file,samples:t.samples.length,events:t.events.length,droppedSamples:t.droppedSamples,droppedEvents:t.droppedEvents});traces.set(c.id,t);
 }
 for(const [a,b] of [['vi256','vi512'],['vi256','vi128'],['vi256','hz1920'],['vi256','no-warm'],['vi256','no-block'],['vi256','position12'],['vi256','toi'],['vi256','lift20um'],['hold256','hold512'],['off256','off512']]){
  const comparison=compareTraces(traces.get(a)!.samples,traces.get(b)!.samples);o.pairs.push({a,b,...comparison});
 }
 fs.writeFileSync(`${out}/summary.json`,JSON.stringify(data,null,2));console.log(`${p.id}: ${o.runs.length} runs done`);
}
