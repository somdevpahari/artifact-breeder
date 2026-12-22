import fs from 'node:fs';import {gzipSync} from 'node:zlib';
import {Simulation,DEFAULT_SIM} from '../src/core/physics';
import {SimulationTrace,compareTraces} from '../src/core/trace';
import {buildPanel} from './lib/panel';
const windows:Record<string,[number,number]>={'champion-A':[1.2,1.6],'champion-B':[4,4.4],'evolved-B2':[4.8,5.1],'evolved-B3':[4,6]};
const early=process.argv.includes('--early-b3');
if(early)windows['evolved-B3']=[0.2,0.5];
const out=early?'release-v031/focus-early-b3':'release-v031/focus';fs.mkdirSync(out,{recursive:true});const results=[];
for(const p of buildPanel().filter(p=>p.id in windows&&(!early||p.id==='evolved-B3'))){
 const [startTime,endTime]=windows[p.id];const traces:SimulationTrace[]=[];
 for(const velocityIterations of [256,512]){
  const s=new Simulation(p.genome,{...DEFAULT_SIM,dt:1/960,velocityIterations});
  const t=new SimulationTrace(s,{samplePeriod:s.cfg.dt,startTime,endTime,maxSamples:2500,maxEvents:3000});t.runToEnd();traces.push(t);
  fs.writeFileSync(`${out}/${p.id}-${velocityIterations}.json.gz`,gzipSync(JSON.stringify(t.export())));
 }
 const cmp=compareTraces(traces[0].samples,traces[1].samples);
 // Inspect both trajectories at each threshold crossing, with the preceding sample.
 const times=[cmp.firstPosition?.time,cmp.firstAngle?.time,cmp.firstContactMismatch?.time].filter((t):t is number=>t!==undefined);
 const evidence=times.map(time=>({time,runs:traces.map(t=>t.samples.filter(s=>Math.abs(s.time-time)<1e-9||Math.abs(s.time-(time-1/960))<1e-9))}));
 results.push({id:p.id,window:[startTime,endTime],comparison:cmp,evidence});console.log(p.id,cmp.firstPosition?.time,cmp.firstContactMismatch?.time);
 fs.writeFileSync(`${out}/summary.json`,JSON.stringify(results,null,2));
}
