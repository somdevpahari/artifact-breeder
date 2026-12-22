// A Node message-port adapter exercises the actual compiled inline worker payload.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {runPair} from '../../src/core/reliabilityPair.ts';
import {panel} from '../forensics/common.mjs';
import {DEFAULT_SIM} from '../../src/core/physics.ts';
import {DEFAULT_WEIGHTS} from '../../src/core/fitness.ts';
const html=fs.readFileSync('dist/index.html','utf8'),blobs=[];
class BlobSpy {constructor(parts){blobs.push(parts.join(''));}}
const entry=/window\.artifactBreeder=new (\w+)\(\w+\);\s*$/;
const script=html.match(/<script type="module"[^>]*>([\s\S]*?)<\/script>/)[1];assert.match(script,entry);
vm.runInNewContext(script.replace(entry,''),{self:{Blob:BlobSpy},Blob:BlobSpy,window:{},document:{getElementById:()=>({}),createElement:()=>({relList:{supports:()=>true}})},URL,console});
const payload=blobs.find(s=>s.includes('artifact-breeder/reliability/1'));assert(payload);
const prelude="const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;self.postMessage=x=>parentPort.postMessage(x);";
const start=()=>new Worker(prelude+payload+"\nparentPort.on('message',data=>self.onmessage({data}));",{eval:true});
const req={genome:panel[2].genome,sim:{...DEFAULT_SIM,settleTime:.25,evalTime:.5},weights:DEFAULT_WEIGHTS,choice:'time'};
const worker=start();
async function send(data) { const promise=once(worker,'message');worker.postMessage(data);return (await promise)[0]; }
try {
 const {report,wallMs}=await send(req);
 assert.deepEqual(JSON.parse(JSON.stringify(report)),JSON.parse(JSON.stringify(runPair(req))));
 assert(wallMs>0);
 const invalid=await send({...req,sim:{...req.sim,dt:.12345}});
 assert.match(invalid.error,/integer physics rate/);
} finally {await worker.terminate();}
const cancelled=start();await once(cancelled,'online');
let published=false;cancelled.on('message',()=>{published=true;});
cancelled.postMessage({...req,sim:DEFAULT_SIM});await cancelled.terminate();assert.equal(published,false);
console.log('Offline compiled payload: exact evidence parity, invalid request and worker termination passed (Node message-port adapter).');
