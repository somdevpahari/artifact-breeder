// E1 JavaScript non-stepping preflight (T1-T9 JS parts). No world is integrated: World.step and Simulation.step
// are never called. Run: node --import tsx scripts/e1/preflight_e1.mjs <out.json> [vectors.json]
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {endianness} from 'node:os';
import {World,Vec2,Box,Circle} from 'planck';
import {construct,constructE1,build,PLACEMENTS,names,applyClock} from './engine_e1.mjs';
import {Observer} from '../dev21/observer.mjs';
import {POINT,encode} from '../dev21/codec.mjs';
import {Reflex,LimbState,PARAMS,EVENT,STATE,limbTopology,threshold,LOG_DOUBLES_PER_LIMB} from './reflex.mjs';
import {targetAngle,Simulation} from '../../src/core/physics.ts';

const out={runtime:{node:process.version,v8:process.versions.v8,arch:process.arch,endianness:endianness(),
  planck:JSON.parse(fs.readFileSync('node_modules/planck/package.json')).version},tests:{},worldSteps:0};
const res=(id,name,pass,detail={})=>{out.tests[id]=out.tests[id]||[];out.tests[id].push({name,pass:!!pass,...detail});};
// Guard: fail loudly if anything tries to integrate.
const origStep=World.prototype.step;World.prototype.step=function(){throw new Error('world stepping is forbidden in preflight');};
const origSimStep=Simulation.prototype.step;Simulation.prototype.step=function(){throw new Error('Simulation.step is forbidden in preflight');};
const E0={lift:0.0018734493693190095,angle:-0.0018227061480745894,friction:0.9510752390928578,vx:-0.005783154283681256};
assert.equal(process.version,'v24.22.3');assert.equal(process.versions.v8,'13.6.233.17-node.63');assert.equal(process.arch,'x64');

// ---------------- T2: construction, translated geometry, spawn clearance, k0 identity
function snapshot({sim,meta}){
  const bodies=sim.bodies.map(b=>{const p=b.getPosition(),v=b.getLinearVelocity();return [p.x,p.y,b.getAngle(),v.x,v.y,b.getAngularVelocity(),b.getMass()];});
  const world=[];for(let b=sim.world.getBodyList();b;b=b.getNext()){const fx=[];for(let f=b.getFixtureList();f;f=f.getNext()){const s=f.getShape();fx.push([s.getType(),f.getFriction(),f.getRestitution(),f.getDensity(),f.getFilterGroupIndex(),s.getRadius(),s.m_vertices?s.m_vertices.map(v=>[v.x,v.y]):[s.getCenter().x,s.getCenter().y]]);}world.push([b.getType(),b.getPosition().x,b.getPosition().y,b.getAngle(),fx]);}
  const joints=sim.joints.map(({joint})=>[joint.getLowerLimit(),joint.getUpperLimit(),joint.getReferenceAngle(),joint.getMaxMotorTorque(),joint.getMotorSpeed(),joint.isMotorEnabled(),joint.isLimitEnabled()]);
  return {bodies,world,joints,meta:JSON.parse(JSON.stringify(meta)),steps:sim.steps,contacts:sim.world.getContactCount()};
}
for(const name of names)for(const hz of [960,1920]){
  const a=snapshot(construct(name,hz,256,E0)),b=snapshot(constructE1(name,hz,256,E0,'k0'));
  let same=true;try{assert.deepStrictEqual(b,a);}catch{same=false;}
  res('T2',`constructE1(k0) equals dev.21 construct() exactly: ${name} ${hz} Hz`,same);
  for(const [k,P] of Object.entries(PLACEMENTS)){
    const {sim,meta}=build(name,hz,256,E0,k);       // constructE1 asserts obstacle vertices within 1e-10 of [xo,xo+.4]x[0,.1]
    const ob=meta.terrain[1].vertices,xs=ob.map(v=>v[0]),ys=ob.map(v=>v[1]);
    let front=-Infinity;
    for(const [i,p] of sim.plan.parts.entries()){const body=sim.bodies[i],an=body.getAngle();
      const radius=p.kind==='chassis'?Math.abs(Math.sin(an))*p.width/2:p.width/2;front=Math.max(front,body.getPosition().x+Math.abs(Math.cos(an))*p.length/2+radius);}
    res('T2',`placement ${k} ${name} ${hz} Hz: obstacle [${Math.min(...xs)},${Math.max(...xs)}]x[${Math.min(...ys)},${Math.max(...ys)}], spawn front ${front.toFixed(4)} <= xo-0.02`,
      Math.abs(Math.min(...xs)-P.xo)<1e-10&&Math.abs(Math.max(...xs)-P.xo-.4)<1e-10&&front<=P.xo-0.02&&sim.steps===0,{xo:P.xo,front});
  }
}

// ---------------- T1: zero-offset command identity on the real installed wrapper, and non-zero composition vectors
const vectors=[];
for(const name of names)for(const hz of [960,1920]){
  const A=construct(name,hz,256,E0),B=construct(name,hz,256,E0);
  const reflex=new Reflex(B.sim,hz,'active');reflex.install();
  const r=hz/480;let identical=true,checked=0;
  const rnd=(()=>{let s=1234567;return ()=>((s=Math.imul(48271,s)%2147483647)&0x7fffffff)/2147483647;})();
  // (a) the production controller loop of Simulation.step, executed without world.step, at many actuation times
  for(let trial=0;trial<400;trial++){
    const steps=B.sim.settleSteps+r*Math.floor(rnd()*4800);
    for(const S of [A.sim,B.sim])S.steps=steps;
    for(const S of [A.sim,B.sim]){
      const scoring=S.steps>=S.settleSteps,tau=S.actuationTime;
      for(const jr of S.joints){
        const target=scoring?targetAngle(jr.gene,S.genome.frequency,tau,S.cfg.rampTime):0;
        const error=target-jr.joint.getJointAngle();
        const speed=Math.min(jr.gene.maxSpeed,Math.max(-jr.gene.maxSpeed,S.cfg.kp*error));
        jr.joint.setMotorSpeed(speed);
      }
    }
    A.sim.joints.forEach((jr,i)=>{checked++;if(!Object.is(jr.joint.getMotorSpeed(),B.sim.joints[i].joint.getMotorSpeed()))identical=false;});
  }
  // (b) raw IEEE values, including signed zero and extremes, through the zero-offset wrapper
  const specials=[0,-0,5e-324,-5e-324,1e-300,Number.MIN_VALUE,8,-8,0.1+0.2,Math.PI,-Math.PI/3];
  // wrapped joint versus an unwrapped production joint fed the same IEEE sequence (Planck itself drops -0 after +0)
  A.sim.steps=0;B.sim.steps=0;for(const v of specials)for(const L of reflex.limbs){const ja=A.sim.joints[L.proximalJoint].joint,jb=B.sim.joints[L.proximalJoint].joint;ja.setMotorSpeed(v);jb.setMotorSpeed(v);checked++;if(!Object.is(ja.getMotorSpeed(),jb.getMotorSpeed()))identical=false;}
  res('T1',`zero-offset wrapper reproduces the production joint command exactly (Object.is), ${name} ${hz} Hz`,identical,{checked});
  // argument identity: the value handed to the inner setter is the very double received, including -0
  {const C=construct(name,hz,256,E0);const rec=[];for(const jr of C.sim.joints)jr.joint.setMotorSpeed=v=>{rec.push(v);};
   const rc=new Reflex(C.sim,hz,'active');rc.install();let same=true;
   for(const v of specials)for(const L of rc.limbs){const n=rec.length;C.sim.joints[L.proximalJoint].joint.setMotorSpeed(v);if(rec.length!==n+1||!Object.is(rec[n],v))same=false;}
   res('T1',`zero-offset wrapper passes the received double to the inner setter unchanged, ${name} ${hz} Hz`,same);}
  // (c) non-zero offsets: record wrapper output for Python comparison against the reference composition
  for(let trial=0;trial<200;trial++){
    const L=reflex.limbs[trial%reflex.limbs.length],jr=B.sim.joints[L.proximalJoint];
    B.sim.steps=B.sim.settleSteps+r*Math.floor(1+rnd()*4799);
    const ang=(rnd()-0.5)*2.4;   // rotate the child subtree rigidly so the joint reads a different angle
    const child=B.sim.bodies[B.sim.plan.joints[L.proximalJoint].child];child.setTransform(child.getPosition(),B.sim.bodies[0].getAngle()+jr.joint.getReferenceAngle()+ang);
    const off=(rnd()<0.5?-1:1)*PARAMS.delta;
    reflex.offset.set(L.proximalJoint,off);
    jr.joint.setMotorSpeed(12345);         // production value ignored when offset != 0
    const base=targetAngle(jr.gene,B.sim.genome.frequency,B.sim.actuationTime,B.sim.cfg.rampTime);
    vectors.push({base,off,lo:jr.gene.limitLo,hi:jr.gene.limitHi,angle:jr.joint.getJointAngle(),kp:B.sim.cfg.kp,ms:jr.gene.maxSpeed,speed:jr.joint.getMotorSpeed()});
    reflex.offset.set(L.proximalJoint,0);
  }
}

// ---------------- command holds at 2 and 4 physics steps per controller tick, with the reflex wrapper outermost
for(const hz of [960,1920]){
  const r=hz/480;
  const fake={steps:0,joints:[{joint:{setMotorSpeed(v){this.speed=v;},getMotorSpeed(){return this.speed;}}}]};applyClock(fake,hz);
  let ok=true;for(let k=0;k<8*r;k++){fake.steps=k;fake.joints[0].joint.setMotorSpeed(k);if(fake.joints[0].joint.speed!==k-k%r)ok=false;}
  res('T1',`applyClock holds commands for exactly ${r} physics steps at ${hz} Hz (synthetic)`,ok);
  const {sim}=construct('g3-05',hz,256,E0);const rf=new Reflex(sim,hz,'shadow');rf.install();
  let ok2=true;for(let k=0;k<8*r;k++){sim.steps=k;for(const jr of sim.joints)jr.joint.setMotorSpeed(k+0.25);for(const jr of sim.joints)if(jr.joint.getMotorSpeed()!==k-k%r+0.25)ok2=false;}
  res('T1',`real joints with reflex wrapper installed hold commands ${r} steps at ${hz} Hz`,ok2);
}

// ---------------- T5/T7/T8: state machine semantics, boundary vectors, trigger-only load gate witnesses
{
  const th=threshold(4.0);
  const one=(Jn,Jh,Jup,jac=0.3)=>{const s=new LimbState();return s.tick(Jn,Jh,Jup,jac,th,true);};
  res('T7','threshold boundary',one(th,th,0)[1]===EVENT.trigger+10&&one(th*(1-1e-6),th*(1-1e-6),0)[1]===EVENT.none);
  res('T7','horizontal share 0.71 triggers, 0.69 does not',one(th/0.71,th,0)[1]%10===EVENT.trigger&&one(th/0.69,th,0)[1]===EVENT.none);
  res('T7','load gate suppresses initiation',one(8*th,7*th,th)[1]===EVENT.gated&&one(8*th,7*th,0.99*th)[1]%10===EVENT.trigger);
  res('T7','near-zero Jacobian abstains',one(th,th,0,0.049)[1]===EVENT.abstain&&one(th,th,0,-0.06)[0]===-PARAMS.delta);
  // reviewer witness: trigger, then reacquired upward load with no backward impulse -> offset persists
  {const s=new LimbState();const a=s.tick(th,th,0,0.3,th,true),b=s.tick(2*th,0,2*th,0.3,th,true);
   res('T5','trigger-only gate: +0.50 on trigger tick, +0.50 persists when upward load is reacquired next tick',a[0]===0.5&&b[0]===0.5&&b[1]===10,{first:a,second:b});}
  {const s=new LimbState();const offs=[s.tick(th,th,0,0.3,th,true)[0]];for(let i=0;i<119;i++)offs.push(s.tick(0,0,5*th,-0.3,th,true)[0]);
   const after=s.tick(0,0,0,0.3,th,true)[0];
   res('T5','sign fixed at trigger for 120 ticks despite Jacobian sign reversal and loaded ticks',offs.every(v=>v===0.5)&&after===0&&s.state===STATE.refractory);}
  {const s=new LimbState();let trig=[];for(let m=0;m<600;m++){const [o,c]=s.tick(th,th,0,0.3,th,true);if(c%10===EVENT.trigger)trig.push(m);}
   res('T5','persistent contact retriggers every 240 ticks; response 120, refractory 120',JSON.stringify(trig)===JSON.stringify([0,240,480]),{trig});}
  {const s=new LimbState();s.tick(th,th,0,0.3,th,true);const [o,c]=s.tick(th,th,0,0.3,th,false);
   res('T5','non-scoring tick resets the limb and emits zero',o===0&&c===EVENT.reset&&s.state===STATE.idle);}
  {const s=new LimbState();let any=false;for(let m=0;m<2000;m++){const [o,c]=s.tick(50*th,0,50*th,0.3,th,true);if(o!==0||c!==EVENT.none)any=true;}
   res('T8','pure upward (floor) impulse of any size never triggers',!any);}
}

// ---------------- T3: rate-invariant aggregation on the real Reflex class (no stepping; steps advanced by assignment)
function runSynthetic(hz,force,t0,t1){
  const {sim}=construct('g4-02',hz,256,E0);const rf=new Reflex(sim,hz,'active');rf.install();
  const rows=[];const r=hz/480;
  for(let n=0;n<=14*hz;n++){
    sim.steps=n;
    if(n%r===0)rows.push(Array.from(rf.tick(n===14*hz)));
    const k=n+1;if(k<=14*hz&&k/hz>t0&&k/hz<=t1)rf.accumulate({part:4,N:force/hz,nx:-1,ny:0});
  }
  return {rows,rf};
}
{
  const F=1.2*threshold(4.6955)*480;   // mean backward force 1.2 x threshold
  const a=runSynthetic(960,F,6.6,6.7),b=runSynthetic(1920,F,6.6,6.7);
  const codes=x=>x.rows.map(r=>[r[4],r[12],r[20],r[28],r[5],r[13],r[21],r[29]]);
  const sumsClose=a.rows.every((r,i)=>[0,1,2,8,9,10,16,17,18,24,25,26].every(j=>Math.abs(r[j]-b.rows[i][j])<=1e-15*Math.max(1,Math.abs(r[j]))));
  res('T3','identical tick count, event codes and offsets at 960 and 1920 Hz for one physical force history',
    a.rows.length===6721&&b.rows.length===6721&&JSON.stringify(codes(a))===JSON.stringify(codes(b))&&sumsClose,{ticks:a.rows.length});
  const trig=a.rows.findIndex(r=>r[20]%10===EVENT.trigger);
  res('T3','first scoring tick is m=1920 at both rates and the trigger lands on the tick after the first loaded interval',
    trig===3169&&a.rf.ticks===6721,{trigger_tick:trig});
  // spike: one-step impulse at 960 versus the same impulse split over the four steps of one tick at 1920
  const th=threshold(4.6955);
  const s1=construct('g4-02',960,256,E0).sim,r1=new Reflex(s1,960,'active');const s2=construct('g4-02',1920,256,E0).sim,r2=new Reflex(s2,1920,'active');
  s1.steps=4000;s2.steps=8000;r1.ticks=2000;r2.ticks=2000;
  r1.accumulate({part:4,N:1.5*th,nx:-1,ny:0});for(let i=0;i<4;i++)r2.accumulate({part:4,N:0.375*th,nx:-1,ny:0});
  const x1=r1.tick(),x2=r2.tick();
  res('T3','single-step spike decided identically to the same impulse spread over one interval',x1[20]===x2[20]&&x1[21]===x2[21]&&x1[20]%10===EVENT.trigger);
  // final tick never leaves an offset applied
  res('T5','final logged tick applies no offset and clears all offsets',[...a.rf.offset.values()].every(v=>v===0)&&a.rows.at(-1)[21]===0);
  // first scoring tick index at both rates
  const s3=construct('g3-05',1920,256,E0).sim;res('T5','settle ends at step 4*hz: first scoring tick m0 = 1920 at 960 and 1920 Hz',
    s1.settleSteps===3840&&s3.settleSteps===7680&&3840/2===1920&&7680/4===1920);
}

// ---------------- invalid contact evidence is rejected by the sensor
{
  const {sim}=construct('g3-05',960,256,E0);const rf=new Reflex(sim,960,'shadow');
  const bad=[{part:4,N:NaN,nx:-1,ny:0},{part:4,N:-1e-9,nx:-1,ny:0},{part:4,N:1,nx:-0.9,ny:0},{part:4,N:1,nx:Infinity,ny:0}];
  res('T5','invalid contact evidence (NaN, negative impulse, non-unit or non-finite normal) is rejected',bad.every(p=>{try{rf.accumulate(p);return false;}catch{return true;}}));
  rf.accumulate({part:0,N:1,nx:-1,ny:0});rf.accumulate({part:2,N:1,nx:-1,ny:0});
  res('T5','points on non-distal parts are counted for provenance but not sensed; distal part 2 maps to limb 1',rf.points===2&&rf.acc[1][1]===1&&rf.acc[0][0]===0);
}

// ---------------- T4: normal convention on real initialized Planck contacts (both fixture orders), observer provenance
{
  const cases=[];
  for(const [label,shape,wallFirst] of [['box core, wall created first',new Box(.1,.02),true],['box core, organism created first',new Box(.1,.02),false],
                                         ['end circle, wall created first',new Circle(.02),true],['end circle, organism created first',new Circle(.02),false]]){
    const world=new World();let wall,part,body,wb;
    const mkWall=()=>{wb=world.createBody();wall=wb.createFixture(new Box(.2,.05,new Vec2(.2,.05),0));};
    const mkPart=()=>{const halfx=shape.getType()==='circle'?.02:.1;body=world.createDynamicBody({position:new Vec2(-halfx+0.005,.05)});part=body.createFixture(shape,1);};
    if(wallFirst){mkWall();mkPart();}else{mkPart();mkWall();}
    world.findNewContacts();world.updateContacts();const c=world.getContactList();assert(c?.isTouching(),label);
    for(const b of [wb,body]){b.c_position.c.x=b.getWorldCenter().x;b.c_position.c.y=b.getWorldCenter().y;b.c_position.a=b.getAngle();}
    const rows=[];const {sim}=construct('g4-02',960,256,E0);const rf=new Reflex(sim,960,'shadow');
    const obs=new Observer(new Map([[wall,{terrain:1}],[part,{part:4,sub:0}]]),p=>{rows.push(p);rf.accumulate(p);},true);
    obs.install(c);obs.begin(1);c.initConstraint({blockSolve:true,warmStarting:false});c.initVelocityConstraint({blockSolve:true,warmStarting:false});
    for(let i=0;i<c.v_pointCount;i++){c.v_points[i].normalImpulse=.3;c.v_points[i].tangentImpulse=0;}
    obs.report(c,c.m_impulse);obs.end();
    const ok=rows.length>=1&&rows.every(p=>p.nx<-0.999&&Math.abs(p.ny)<1e-3&&p.terrain===1)&&rf.points===rows.length&&Math.abs(rf.acc[2][1]-0.3*rows.length)<1e-15;
    cases.push({label,flip:rows[0]?.flip,fixtureAisTerrain:c.getFixtureA()===wall,nx:rows.map(p=>p.nx),ok});
    res('T4',`face ahead of organism gives terrain-to-organism nx = -1 (${label}); every emitted point reaches the sensor`,ok,{flip:rows[0]?.flip,fixtureAisTerrain:c.getFixtureA()===wall});
  }
  res('T4','both fixture orders exercised',new Set(cases.map(c=>c.fixtureAisTerrain)).size===2);
  // floor below the organism gives ny = +1
  const world=new World();const fb=world.createBody();const floor=fb.createFixture(new Box(3,.1,new Vec2(0,-.1),0));
  const db=world.createDynamicBody({position:new Vec2(0,.015)});const part=db.createFixture(new Circle(.02),1);
  world.findNewContacts();world.updateContacts();const c=world.getContactList();
  for(const b of [fb,db]){b.c_position.c.x=b.getWorldCenter().x;b.c_position.c.y=b.getWorldCenter().y;b.c_position.a=b.getAngle();}
  const rows=[];const obs=new Observer(new Map([[floor,{terrain:0}],[part,{part:4,sub:2}]]),p=>rows.push(p),true);
  obs.install(c);obs.begin(1);c.initConstraint({blockSolve:true,warmStarting:false});c.initVelocityConstraint({blockSolve:true,warmStarting:false});
  for(let i=0;i<c.v_pointCount;i++)c.v_points[i].normalImpulse=.3;obs.report(c,c.m_impulse);obs.end();
  res('T4','floor below the organism gives ny = +1',rows.length>=1&&rows.every(p=>p.ny>0.999));
}

// ---------------- T6: compiled lift Jacobians and parent-side anchors (static kinematics, finite differences)
function rotateSubtree(sim,jointIndex,dq){
  const j=sim.joints[jointIndex].joint,anc=j.getAnchorA();
  const kids=new Set([sim.plan.joints[jointIndex].child]);let grow=true;
  while(grow){grow=false;for(const q of sim.plan.joints)if(kids.has(q.parent)&&!kids.has(q.child)){kids.add(q.child);grow=true;}}
  const c=Math.cos(dq),s=Math.sin(dq);
  for(const id of kids){const b=sim.bodies[id],p=b.getPosition(),dx=p.x-anc.x,dy=p.y-anc.y;
    b.setTransform(new Vec2(anc.x+c*dx-s*dy,anc.y+s*dx+c*dy),b.getAngle()+dq);}
}
for(const name of names){
  const {sim,meta}=construct(name,960,256,E0);const rf=new Reflex(sim,960,'shadow');
  let maxErr=0,maxAnchorErr=0,cases=0;
  const tipY=i=>{const L=rf.limbs[i],b=sim.bodies[L.distalPart];return b.getPosition().y+Math.sin(b.getAngle())*L.distalLength/2;};
  for(const [i,L] of rf.limbs.entries()){
    const jr=sim.joints[L.proximalJoint],lo=jr.joint.getLowerLimit(),hi=jr.joint.getUpperLimit();
    const qs=Array.from({length:9},(_,k)=>lo+(hi-lo)*k/8);
    for(const qTarget of qs){
      rotateSubtree(sim,L.proximalJoint,qTarget-jr.joint.getJointAngle());
      // parent-side anchor equals parent pose applied to local anchor la (meta) and coincides with the child-side anchor
      const pa=sim.bodies[meta.joints[L.proximalJoint].parent],la=meta.joints[L.proximalJoint].la,p=pa.getPosition(),a=pa.getAngle();
      const ax=p.x+Math.cos(a)*la[0]-Math.sin(a)*la[1],ay=p.y+Math.sin(a)*la[0]+Math.cos(a)*la[1];
      const A=jr.joint.getAnchorA(),B=jr.joint.getAnchorB();
      maxAnchorErr=Math.max(maxAnchorErr,Math.hypot(A.x-ax,A.y-ay),Math.hypot(A.x-B.x,A.y-B.y));
      const J=rf.jacobian(i),h=1e-6;
      rotateSubtree(sim,L.proximalJoint,h);const yp=tipY(i);rotateSubtree(sim,L.proximalJoint,-2*h);const ym=tipY(i);rotateSubtree(sim,L.proximalJoint,h);
      maxErr=Math.max(maxErr,Math.abs((yp-ym)/(2*h)-J));cases++;
    }
  }
  res('T6',`compiled ${name}: analytic dy_tip/dq = x_tip - x_anchor matches central differences over 9 proximal angles per limb`,maxErr<1e-6,{maxErr,cases});
  res('T6',`compiled ${name}: getAnchorA equals parent pose o la and the child-side anchor`,maxAnchorErr<1e-12,{maxAnchorErr});
}

// ---------------- conformance with the Python reference: export random sequences and JS outputs
{
  const seqs=[];let seed=97;const rnd=()=>((seed=Math.imul(48271,seed)%2147483647)&0x7fffffff)/2147483647;
  for(let s=0;s<40;s++){
    const th=threshold(3.5+2*rnd()),st=new LimbState();const steps=[];
    for(let m=0;m<900;m++){
      const scoring=m>=60;const u=rnd();
      const Jn=u<0.6?0:th*4*rnd();const Jh=Jn*(rnd()<0.5?rnd():0.6+0.4*rnd());const Jup=rnd()<0.3?Jn*rnd():0;const jac=(rnd()-0.5)*0.2;
      const [off,code]=st.tick(Jn,Jh,Jup,jac,th,scoring);steps.push([Jn,Jh,Jup,jac,scoring?1:0,off,code]);
    }
    seqs.push({th,steps});
  }
  out.conformance_sequences=seqs.length;
  fs.writeFileSync(process.argv[3]||'/tmp/e1_vectors.json',JSON.stringify({compose:vectors,sequences:seqs}));
}

// ---------------- T9 (JS): replay the JS sensor and state machine on archived dev.21 open-loop recordings
{
  const D='release-v035-dev21/worlds';const rows=[];
  for(const w of fs.readdirSync(D).sort()){
    const meta=JSON.parse(fs.readFileSync(`${D}/${w}/assembly.json`)),claim=JSON.parse(fs.readFileSync(`${D}/${w}/claim.json`));
    const hz=claim.hz,r=hz/480;if(!Number.isInteger(r)||r<1){continue;}
    const static_=JSON.parse(fs.readFileSync('release-v035-dev18/static.json'))[claim.design].plan;
    const limbs=limbTopology(static_),th=threshold(static_.totalMass);
    const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);const E=new Float64Array(ab(fs.readFileSync(`${D}/${w}/endpoints.f64`)));const counts=new Uint16Array(ab(fs.readFileSync(`${D}/${w}/counts.u16`)));
    const pts=fs.readFileSync(`${D}/${w}/points.bin`);
    const states=limbs.map(()=>new LimbState());const first=limbs.map(()=>null);const anyCand=limbs.map(()=>0);let acc=limbs.map(()=>[0,0,0]);let off=0;
    const partToLimb=new Map(limbs.map((L,i)=>[L.distalPart,i]));
    const pose=(n,b)=>[E[n*64+3+6*b],E[n*64+4+6*b],E[n*64+5+6*b]];
    for(let n=0;n<=counts.length;n++){
      if(n%r===0){
        const scoring=n>=4*hz;
        limbs.forEach((L,i)=>{const [Jn,Jh,Jup]=acc[i];
          const [x,y,a]=pose(n,L.distalPart),tipx=x+Math.cos(a)*L.distalLength/2;
          const jm=meta.joints[L.proximalJoint],[px,py,pa]=pose(n,jm.parent),ax=px+Math.cos(pa)*jm.la[0]-Math.sin(pa)*jm.la[1];
          const [o,code]=states[i].tick(Jn,Jh,Jup,tipx-ax,th,scoring);
          if([1,2,3,4,5].includes(code%10)&&scoring)anyCand[i]++;
          if(code%10===EVENT.trigger&&first[i]===null)first[i]={t:n/hz,jac:tipx-ax};
          acc[i]=[0,0,0];});
      }
      if(n<counts.length)for(let j=0;j<counts[n];j++){const o=off+88*j;const part=pts.readUInt8(o+8),N=pts.readDoubleLE(o+16+8*7),nx=pts.readDoubleLE(o+16+8*2),ny=pts.readDoubleLE(o+16+8*3);
        const i=partToLimb.get(part);if(i===undefined)continue;acc[i][0]+=N;acc[i][1]+=N*Math.max(0,-nx);if(ny>=0.9)acc[i][2]+=N*ny;}
      if(n<counts.length)off+=88*counts[n];
    }
    rows.push({world:w,first_trigger_by_limb:first.map(f=>f&&{t:+f.t.toFixed(6),jac:+f.jac.toFixed(6)}),candidate_ticks_by_limb:anyCand});
  }
  out.archived_replay=rows;
}
World.prototype.step=origStep;Simulation.prototype.step=origSimStep;
const all=Object.values(out.tests).flat();out.summary={tests:all.length,passed:all.filter(t=>t.pass).length};
fs.writeFileSync(process.argv[2],JSON.stringify(out,null,1));
console.log(JSON.stringify(out.summary));
if(out.summary.passed!==out.summary.tests)process.exit(1);
