import {panel,read,save,output} from './common.mjs';
import {classifyPair} from './reliability.mjs';
import {strict as assert} from 'node:assert';
const readData=name=>read(output+'/'+name);
const rows=[];
for(const p of panel){
 const onset=readData('onset-'+p.id+'.json.gz'), grid=readData('ensemble-'+p.id+'.json');
 const expected960=14*960;
 function endpoint(hz,it,height=0,change='base'){
   return grid.find(r=>r.hz===hz&&r.iterations===it&&r.height===height&&r.change===change).evaluation;
 }
 const pair=(h,peaks,steps)=>{
   const a=endpoint(h,256),b=endpoint(h,512);
   const evidence={valid:a.metrics.valid&&b.metrics.valid,endpointA:a.metrics.distance,endpointB:b.metrics.distance,
     expectedSteps:h*14,comparedSteps:steps,...peaks};
   return {evidence,status:classifyPair(evidence)};
 };
 const iterationPair=pair(960,onset.peaks,onset.steps);
 assert.equal(onset.steps,expected960);
 const finePair=p.id.startsWith('evolved')?readData('nearby-'+p.id+'.json.gz').find(x=>x.change==='iterations'):null;
 const numericalEdges=[];
 for(const height of [0,2e-5,4e-5,6e-5]){
   for(const [a,b] of [[[960,256],[960,512]],[[1920,256],[1920,512]],[[960,256],[1920,256]],[[960,512],[1920,512]]]){
     const x=endpoint(...a,height),y=endpoint(...b,height),delta=y.metrics.distance-x.metrics.distance;
     numericalEdges.push({height,a,b,delta,fitnessDelta:y.fitness-x.fitness,valid:x.metrics.valid&&y.metrics.valid,
       withinEndpointBand:Math.abs(delta)<=Math.max(.1,.1*Math.abs(y.metrics.distance))});
   }
 }
 const changed=numericalEdges.filter(e=>!e.withinEndpointBand).length;
 const paired=numericalEdges.every(e=>e.valid) ? (changed?'NUMERICALLY_UNRESOLVED':'ENDPOINT_AGREEMENT_ON_GRID'):'INCONCLUSIVE';
 const mechanical={};
 for(const change of ['height','friction95','gain105']){
   const subset=grid.filter(r=>r.hz===1920&&r.iterations===512&&r.change===(change==='height'?'base':change));
   const differences=subset.map(r=>{
     const ref=endpoint(1920,512,change==='height'?0:r.height);
     return {height:r.height,delta:r.evaluation.metrics.distance-ref.metrics.distance,valid:r.evaluation.metrics.valid&&ref.metrics.valid,
       tolerance:Math.max(.10,.10*Math.abs(ref.metrics.distance))};
   });
   const status=differences.length!==4||differences.some(v=>!v.valid)?'INCONCLUSIVE':
     differences.some(v=>Math.abs(v.delta)>v.tolerance)?'SENSITIVE_AT_TESTED_SETTING':'WITHIN_ENDPOINT_BAND_AT_TESTED_SETTING';
   mechanical[change]={status,differences};
 }
 rows.push({organism:p.id,iterationPair,fineIterationPair:finePair?pair(1920,finePair.peaks,finePair.steps):{status:'INCONCLUSIVE'},
   gridEndpointStatus:paired,edgeFailures:changed,numericalEdges,mechanical,contactMismatchFraction:onset.pairSteps/onset.steps,
   motorStateMismatchFraction:onset.motorSteps/onset.steps,fullTrajectoryConvergence:'INCONCLUSIVE'});
}
save('assessment.json',rows);
