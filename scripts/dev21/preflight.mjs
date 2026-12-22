import fs from 'node:fs';
import assert from 'node:assert/strict';
import {endianness} from 'node:os';
import {World,Vec2,Box} from 'planck';
import {construct,names,near,applyClock} from './engine.mjs';
import {Observer} from './observer.mjs';
import {WIDTH,POINT,encode,endpoint} from './codec.mjs';
assert.equal(process.version,'v24.22.3');assert.equal(process.versions.v8,'13.6.233.17-node.63');assert.equal(process.arch,'x64');assert.equal(endianness(),'LE');
assert.equal(JSON.parse(fs.readFileSync('node_modules/planck/package.json')).version,'1.4.2');
let summaries=[];
for(const name of names){
 const {sim,meta}=construct(name,960,256,{lift:0,angle:0,vx:0,friction:.9});
 assert.equal(sim.steps,0);const row=endpoint(sim,meta);assert.equal(row.length,WIDTH);
 let front=-Infinity;
 for(const [i,p] of sim.plan.parts.entries()){
   const body=sim.bodies[i],a=body.getAngle();
   const radius=p.kind==='chassis'?Math.abs(Math.sin(a))*p.width/2:p.width/2;
   front=Math.max(front,body.getPosition().x+Math.abs(Math.cos(a))*p.length/2+radius);
 }
 assert(front<1.98);
 summaries.push({name,mass:sim.totalMass,front,meta,endpoint:row});
}
const fake={steps:0,joints:[{joint:{setMotorSpeed(v){this.speed=v;}}}]};applyClock(fake,960);
for(let k=0;k<6;k++){fake.steps=k;fake.joints[0].joint.setMotorSpeed(k);assert.equal(fake.joints[0].joint.speed,k-k%2);}
// Actual two-point manifold. A fixed rotation gives a singular block, deterministically discarding point 1.
const probes=[];
for(const reverse of [false,true])for(const locked of [false,true]){
 const world=new World();let d,f,part,floor;
 function flat(){f=world.createBody();floor=f.createFixture(new Box(3,.1,new Vec2(0,-.1),0));}
 function box(){d=world.createDynamicBody({position:new Vec2(0,.1),fixedRotation:locked});part=d.createFixture(new Box(.2,.1),1);}
 if(reverse){box();flat();}else{flat();box();}
 world.findNewContacts();world.updateContacts();const c=world.getContactList();assert(c?.isTouching());
 const wm=c.getWorldManifold(null),reference=wm.points.map(p=>[p.x,p.y]);
 for(const b of [f,d]){b.c_position.c.x=b.getWorldCenter().x;b.c_position.c.y=b.getWorldCenter().y;b.c_position.a=b.getAngle();}
 const args={blockSolve:true,warmStarting:false};const rows=[];const obs=new Observer(new Map([[floor,{terrain:0}],[part,{part:0,sub:0}]]),p=>rows.push(p),true);
 let calls=0;const orig=c.initVelocityConstraint;
 c.initVelocityConstraint=function(s){assert.equal(s,args);calls++;orig.call(this,s);return 42;};
 obs.install(c);obs.install(c);
 for(let k=1;k<=2;k++){
   obs.begin(k);c.initConstraint(args);assert.equal(c.initVelocityConstraint(args),42);
   assert.equal(c.v_pointCount,locked?1:2);
   for(let i=0;i<c.v_pointCount;i++){c.v_points[i].normalImpulse=.3+i;c.v_points[i].tangentImpulse=-.01;}
   obs.report(c,c.m_impulse);obs.end();assert.throws(()=>obs.report(c,c.m_impulse));obs.ended(c);
 }
 assert.equal(calls,2);assert.equal(rows.length,2*(locked?1:2));assert.notEqual(rows[0].id,rows.at(-1).id);
 for(const p of rows){near(p.ny,1);near(p.x,reference[p.i][0]);near(p.y,reference[p.i][1]);near(p.N,.3+p.i);near(p.T,-.01);}
 obs.begin(3);obs.end();const bytes=Buffer.alloc(POINT);encode(bytes,0,rows[0]);near(bytes.readDoubleLE(16),rows[0].x);
 probes.push({reverse,locked,flip:rows[0].flip,solved:c.v_pointCount,manifold:c.getManifold().pointCount});
}
const worst=13441*WIDTH*8+1681*WIDTH*8+13440*(2+44*POINT)+512*1024;
assert(worst<64*2**20);
console.log(JSON.stringify({runtime:process.versions.node,v8:process.versions.v8,planck:'1.4.2',summaries,probes,worstBytes:worst,worldSteps:0}));
