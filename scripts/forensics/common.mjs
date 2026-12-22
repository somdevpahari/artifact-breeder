import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { buildPanel } from '../lib/panel.ts';
import { DEFAULT_SIM, Simulation } from '../../src/core/physics.ts';
import { DEFAULT_WEIGHTS, scoreMetrics } from '../../src/core/fitness.ts';

const ids = ['champion-A','champion-B','evolved-B2','evolved-B3'];
export const panel = buildPanel().filter(p => ids.includes(p.id));
export const output = resolve(process.env.AB_EVIDENCE_DIR || 'release-v032');
mkdirSync(output,{recursive:true});
export const read = path => JSON.parse(path.endsWith('.gz') ? gunzipSync(readFileSync(path)) : readFileSync(path,'utf8'));
export function save(name, data) {
  const json = JSON.stringify(data, (_,value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Non-finite evidence in '+name);
    return value;
  });
  writeFileSync(resolve(output,name), name.endsWith('.gz') ? gzipSync(json) : json+'\n',{flag:'wx'});
}
export const simulate = (p,patch={}) => new Simulation(p.genome,{...DEFAULT_SIM,dt:1/960,velocityIterations:256,...patch});
export const score = sim => scoreMetrics(sim.metrics(),DEFAULT_WEIGHTS,sim.cfg.gravity);
export function fixtureIDs(s) {
  const ids=new Map();
  [s.ground,...s.bodies].forEach((b,index)=>{
    let n=0;
    for(let f=b.getFixtureList(); f; f=f.getNext()) ids.set(f,index===0?'g'+n++:'b'+(index-1)+'f'+n++);
  });
  return ids;
}
export function selectedSteps(p) {
  const historical=read('release-v031/diagnosis/'+p.id+'-vi256.json.gz');
  const begins=historical.events.filter(e=>e.kind==='begin' && e.step>1);
  const active=begins.find(e=>e.step>3840);
  const saturated=historical.samples.find((s,i,all)=>i>0 && s.time>4 && s.joints.some((j,k)=>j.saturation>=0.999999 && all[i-1].joints[k].saturation>=0.999999));
  return {spawn:1,settlingBeforeContact:Math.max(1,begins[0].step-1),settlingContact:begins[0].step,
    afterSettlingContact:begins[0].step+1,activeContact:active.step,sustainedSaturation:saturated.step};
}
