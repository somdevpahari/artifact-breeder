// Record all event episodes and compare poses on every common integration tick.
// Temporary full-precision pose arrays are released after each organism.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,score,read} from '../forensics/common.mjs';
import {intervalRecorder,match,wrapped,reliability} from './episodes.mjs';
import {store} from './io.mjs';
const variants=[
 ['reference',{}],['iter512',{velocityIterations:512}],['fine',{dt:1/1920}],['fine512',{dt:1/1920,velocityIterations:512}],
 ['height',{spawnLift:20e-6}],['angle',{spawnAngle:1e-4}],['vx',{}],['friction',{groundFriction:.855}],
 ['mesh0',{terrain:'rough',roughness:0,terrainFlatRadius:0}],['bump',{terrain:'rough',roughness:.0005,terrainFlatRadius:0}]
];
function measure(p,id,settings){
 const s=simulate(p,settings),ids=fixtureIDs(s);
 if(id==='vx')for(const b of s.bodies)b.setLinearVelocity({x:.001,y:0});
 const hz=Math.round(1/s.cfg.dt),stride=3*s.bodies.length+s.joints.length,poses=new Float64Array((14*hz+1)*stride);
 const load=new Map(),pairs=intervalRecorder(),feet=intervalRecorder(),modes=intervalRecorder(),samples=[];
 function label(c){
   const a=ids.get(c.getFixtureA()),b=ids.get(c.getFixtureB());return a.startsWith('g')?[b,a]:[a,b];
 }
 s.world.on('post-solve',(c,imp)=>{
   const k=label(c).join('/'),v=load.get(k)||[0,0];
   const n=imp.normalImpulses,t=imp.tangentImpulses;
   for(let i=0;i<c.v_pointCount;i++){v[0]+=n[i];v[1]+=Math.abs(t[i]);}
   load.set(k,v);
 });
 function pose(){
   let k=stride*s.steps;
   for(const b of s.bodies){const x=b.getPosition();poses[k++]=x.x;poses[k++]=x.y;poses[k++]=b.getAngle();}
   for(const jr of s.joints)poses[k++]=jr.joint.getJointAngle();
   if(s.steps%(hz/60)===0)samples.push([...poses.slice(k-stride,k)]);
 }
 pose();
 while(!s.finished){
   load.clear();s.step();pose();
   const start=(s.steps-1)/hz,end=s.steps/hz,contacts=new Map();
   for(let c=s.world.getContactList();c;c=c.getNext())if(c.isTouching()){
     const [foot,ground]=label(c),k=foot+'/'+ground,imp=load.get(k)||[0,0];
     pairs.observe(k,start,end,...imp);
     const v=contacts.get(foot)||[0,0];v[0]+=imp[0];v[1]+=imp[1];contacts.set(foot,v);
   }
   for(const [foot,imp] of contacts)feet.observe(foot,start,end,...imp);
   for(const [j,{joint}] of s.joints.entries()){
     const cap=s.cfg.dt*joint.m_maxMotorTorque;
     if(joint.m_enableMotor&&joint.m_limitState!==3&&cap>0&&Math.abs(joint.m_motorImpulse)>=cap*(1-1e-9))
       modes.observe('motor/'+j+'/'+Math.sign(joint.m_motorImpulse),start,end);
     if(joint.m_limitState)modes.observe('limit/'+j+'/'+joint.m_limitState,start,end);
   }
 }
 const data={id,settings:s.cfg,initialVx:id==='vx'?.001:0,hz,steps:s.steps,evaluation:score(s),
   gravity:s.cfg.gravity,mass:s.bodies.reduce((acc,b)=>acc+b.getMass(),0),bodies:s.bodies.length,
   pairs:pairs.episodes,feet:feet.episodes,modes:modes.episodes,samples60:samples};
 if(['reference','iter512','fine','fine512','height'].includes(id)){
   const historical=read('release-v032/ensemble-'+p.id+'.json').find(r=>r.hz===hz&&r.iterations===s.cfg.velocityIterations&&r.height===s.cfg.spawnLift&&r.change==='base');
   assert.deepEqual(data.evaluation,historical.evaluation);
 }
 return {data,poses,stride};
}
function compare(a,b){
 const x=a.data,y=b.data,hz=Math.min(x.hz,y.hz),steps=Math.floor(Math.min(x.steps/x.hz,y.steps/y.hz)*hz+1e-8);
 let pos=0,angle=0,joint=0,ss=0,n=0;const timeline=[];
 for(let i=0;i<=steps;i++){
   let u=i*x.hz/hz*a.stride,v=i*y.hz/hz*b.stride,local=0;
   for(let j=0;j<x.bodies;j++){
     const dx=a.poses[u++]-b.poses[v++],dy=a.poses[u++]-b.poses[v++],d=Math.hypot(dx,dy);
     local=Math.max(local,d);ss+=d*d;n++;angle=Math.max(angle,wrapped(a.poses[u++]-b.poses[v++]));
   }
   for(let j=3*x.bodies;j<a.stride;j++)joint=Math.max(joint,wrapped(a.poses[u++]-b.poses[v++]));
   pos=Math.max(pos,local);if(i%(hz/60)===0)timeline.push(local);
 }
 const pose={complete:steps===14*hz&&x.steps===14*x.hz&&y.steps===14*y.hz,commonHz:hz,position:pos,angle,joint,rms:Math.sqrt(ss/n)};
 const tolerance=2/hz,weight=x.mass*x.gravity,impulseFloor=.01*weight/hz;
 const mesh=x.settings.terrain!==y.settings.terrain;
 const input=d=>mesh?d.feet:d.pairs;
 const loaded=d=>input(d).filter(e=>e.normal>=impulseFloor);
 const contact=match(loaded(x),loaded(y),tolerance);
 Object.assign(contact,{tolerance,impulseFloor,footOnly:mesh,normalFraction:contact.normalImpulseDifference/(14*weight),frictionFraction:contact.frictionImpulseDifference/(14*weight),
   allEpisodes:[input(x).length,input(y).length],loadedEpisodes:[loaded(x).length,loaded(y).length]});
 const mode={...match(x.modes,y.modes,tolerance),tolerance};
 return {a:x.id,b:y.id,pose,contact,mode,verdict:reliability(x.evaluation,y.evaluation,pose,contact,mode),timeline60:timeline};
}
for(const p of panel){
 const summary=[],refs=new Map();
 for(const [id,cfg] of variants){
   const run=measure(p,id,cfg);
   store(p.id+'-'+id+'.json.gz',run.data);
   if(id!=='reference')summary.push(compare(refs.get(id==='fine512'?'fine':id==='bump'?'mesh0':'reference'),run));
   if(id==='fine512')summary.push(compare(refs.get('iter512'),run));
   if(['reference','fine','iter512','mesh0'].includes(id))refs.set(id,run);
 }
 store(p.id+'-comparison.json.gz',{genome:p.genome,rows:summary});
 console.log(p.id,summary.map(r=>[r.a,r.b,r.verdict.status]));
}
