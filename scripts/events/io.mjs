import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {gzipSync} from 'node:zlib';
export const out=resolve(process.env.AB_EVENT_DIR||'release-v033');
mkdirSync(out,{recursive:true});
export function store(name,obj){
 const json=JSON.stringify(obj,(k,v)=>{
   if(typeof v==='number'&&!Number.isFinite(v))throw Error('Nonfinite '+k);
   return v;
 });
 writeFileSync(join(out,name),name.endsWith('.gz')?gzipSync(json):json+'\n',{flag:'wx'});
}
