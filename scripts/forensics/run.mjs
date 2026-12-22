import {mkdirSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const dest=process.argv[2];
if(!dest)throw new Error('Supply an empty evidence directory, e.g. npm run forensics -- ../repeat-v032');
const output=resolve(dest);
mkdirSync(output,{recursive:true});
if(readdirSync(output).length)throw new Error('Evidence directory must be empty for a complete repeat.');
const steps=[
 ['gate','stock'],['gate','observed',true],['guard','stock'],['guard','observed',true],
 ['onset'],['activation',null,true],['branches',null,true],['extension',null,true],
 ['modes',null,true],['coupling',null,true],['ensemble'],['nearby'],['contact-boundary'],['contact-pulse'],['pulse-grid'],['commands'],['assess']
];
for(const [script,arg,observed] of steps){
 const args=['--import','tsx'];
 if(observed)args.push('--import','./scripts/forensics/engine.mjs');
 args.push('scripts/forensics/'+script+'.mjs');
 if(arg)args.push(arg);
 const label=[script,arg].filter(Boolean).join('-');
 console.log(label);
 const result=spawnSync(process.execPath,args,{env:{...process.env,AB_EVIDENCE_DIR:output},encoding:'utf8'});
 writeFileSync(join(output,label+'.log'),(result.stdout||'')+(result.stderr||''),{flag:'wx'});
 if(result.status!==0)throw new Error('Experiment failed. See '+join(output,label+'.log'));
}
