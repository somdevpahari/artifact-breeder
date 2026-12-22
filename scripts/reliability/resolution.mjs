import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {panel,read} from '../forensics/common.mjs';
import {compareRuns} from '../../src/core/reliability.ts';
const input=process.argv[2],dest=process.argv[3],rows=[];
const get=(p,id)=>read(join(input,p.id+'-'+id+'.json.gz'));
for(const p of panel){
 const report=get(p,'report'),runs=new Map();
 for(const row of report.rows) {
   for(const id of [row.left,row.right])if(!runs.has(id))runs.set(id,get(p,id));
   const a=runs.get(row.left),b=runs.get(row.right),scales=[];
   if(['iter512','fine','fine512'].includes(row.right)){
     for(const hz of [30,60,120]){
       const thin=r=>({...r,frames:r.frames.filter((_,i)=>i%(120/hz)===0),options:{...r.options,sampleHz:hz}});
       const result=hz===120?row:compareRuns(thin(a),thin(b));
       scales.push({hz,settle:result.pose?.settling.body??null,scored:result.pose?.scored.body??null});
     }
   }
   const loads=r=>{
     const groups=new Map();
     for(const e of r.episodes){
       const foot=e.key.split('/')[0],v=groups.get(foot)??[0,0];v[0]+=e.normal;v[1]+=e.tangent;groups.set(foot,v);
     }
     return groups;
   };
   const x=loads(a),y=loads(b),net=[0,0];
   for(const foot of new Set([...x.keys(),...y.keys()])){
     for(let i=0;i<2;i++)net[i]+=Math.abs((x.get(foot)?.[i]??0)-(y.get(foot)?.[i]??0));
   }
   const scale=a.mass*a.settings.gravity*(a.settings.settleTime+a.settings.evalTime);
   rows.push({id:p.id,left:row.left,right:row.right,kind:row.kind,scales,
     complete:a.evaluation.metrics.valid&&b.evaluation.metrics.valid&&!a.truncated&&!b.truncated,
     anatomicalNormalL1:net[0]/scale,anatomicalTangentL1:net[1]/scale});
 }
}
writeFileSync(dest,JSON.stringify(rows),{flag:'wx'});
