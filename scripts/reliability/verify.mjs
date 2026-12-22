import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {read,panel} from '../forensics/common.mjs';
import {compareRuns} from '../../src/core/reliability.ts';
const [dir,thresholdFile,output,replicate]=process.argv.slice(2);
const threshold=read(thresholdFile);assert.equal(threshold.results.length,5);
for(const r of threshold.results) {
 assert(r.hi-r.lo<1e-14 && r.predicted>=r.lo-1e-14 && r.predicted<=r.hi+1e-14);
 assert.deepEqual(r.loaded.map(v=>v.rows[1].present),[true,false,false]);
}
const vertical=[],historical=read('release-v033/vertical-balance.json.gz');
const records=[],counts={worlds:0,pairs:0,valid:0};
const hashes=path=>Object.fromEntries(readdirSync(path).filter(n=>n.endsWith('.json.gz')).sort()
 .map(n=>[n,createHash('sha256').update(readFileSync(join(path,n))).digest('hex')]));
for(const p of panel) {
 const summary=read(join(dir,p.id+'-report.json.gz')),runs=new Map();
 assert.deepEqual(summary.genome,p.genome);
 for(const id of Object.keys(summary.metrics)) {
   const run=read(join(dir,p.id+'-'+id+'.json.gz'));runs.set(id,run);
   assert.equal(run.options.controllerHz,960);assert.equal(run.options.sampleHz,120);
   assert.deepEqual(summary.metrics[id].evaluation,run.evaluation);counts.worlds++;
   if(run.evaluation.metrics.valid)counts.valid++;
 }
 const reference=runs.get('reference'),check=historical.find(r=>r.genome===p.id);
 const impulse=reference.episodes.reduce((sum,e)=>sum+e.ny,0);
 const residual=impulse-(check.weightImpulse+check.finalPy-check.initialPy);
 assert(Math.abs(residual)<1e-10);
 vertical.push({id:p.id,residualNs:residual});
 for(const row of summary.rows){
   const {left,right,kind,...expected}=row;
   assert.deepEqual(compareRuns(runs.get(left),runs.get(right)),expected);
   counts.pairs++;
 }
 // These controls measure whether a changed option was active on these particular trajectories.
 if(p.id.startsWith('evolved'))for(const id of ['position','scalar']){
   const a=runs.get('reference'),b=runs.get(id);
   records.push({genome:p.id,comparison:id,evaluationsEqual:JSON.stringify(a.evaluation)===JSON.stringify(b.evaluation),
     framesEqual:JSON.stringify(a.frames)===JSON.stringify(b.frames),solvedEpisodesEqual:JSON.stringify(a.episodes)===JSON.stringify(b.episodes)});
 }
}
const files=hashes(dir);
if(replicate)assert.deepEqual(hashes(replicate),files);
writeFileSync(output,JSON.stringify({counts,vertical,checks:records,independentRepeat:!!replicate,files},null,2)+'\n',{flag:'wx'});
console.log(counts,Object.keys(files).length,'deterministic study files. Repeat comparison:',!!replicate);
