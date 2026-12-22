// Sensitivity of episode matching and a coarser per-foot load distribution.
import {join} from 'node:path';
import {panel,read} from '../forensics/common.mjs';
import {match} from './episodes.mjs';
import {out,store} from './io.mjs';
const rows=[];
for(const p of panel){
 const summaries=read(join(out,p.id+'-comparison.json.gz')).rows;
 for(const r of summaries){
   const [a,b]=[r.a,r.b].map(id=>read(join(out,p.id+'-'+id+'.json.gz')));
   const hz=r.pose.commonHz,weight=a.mass*a.gravity,scale=14*weight;
   const input=r.contact.footOnly?'feet':'pairs';
   const profiles=[a,b].map(d=>{
     const byFoot={};
     for(const e of d.feet){
       const v=byFoot[e.key]??=[0,0,0];v[0]+=e.normal;v[1]+=e.tangent;v[2]+=e.end-e.start;
     }
     return byFoot;
   });
   const discrepancy=[0,0,0];
   for(const key of new Set(profiles.flatMap(Object.keys))){
     const u=profiles[0][key]??[0,0,0],v=profiles[1][key]??[0,0,0];
     for(let j=0;j<3;j++)discrepancy[j]+=Math.abs(u[j]-v[j]);
   }
   const settings=[];
   for(const floor of [.001,.01,.1])for(const ticks of [1,2,8,32]){
     const t=ticks/hz,loaded=d=>d[input].filter(e=>e.normal>=weight*floor/hz);
     const c=match(loaded(a),loaded(b),t);
     settings.push({floor,ticks,...c,normalFraction:c.normalImpulseDifference/scale});
   }
   rows.push({genome:p.id,a:r.a,b:r.b,profiles,normalRedistribution:discrepancy[0]/scale,
     frictionRedistribution:discrepancy[1]/scale,dutyL1:discrepancy[2]/14,settings});
 }
}
store('alignment-sensitivity.json.gz',rows);
