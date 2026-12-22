// Research-only E1 contact reflex (revised E1 protocol, section 4, with the dev.24 trigger-only load-gate amendment).
// Production controller, genome, morphology and mechanics are not modified. The only coupling to the production
// command path is a wrapper on each limb's proximal joint setMotorSpeed, installed outside applyClock(); with a zero
// offset it forwards the production speed value unchanged.
import assert from 'node:assert/strict';
import {targetAngle} from '../../src/core/physics.ts';

export const PARAMS=Object.freeze({c:0.05,horiz:0.7,jmin:0.05,delta:0.5,resp:120,refr:120,ctrlHz:480,g:9.81,loadGate:true,upNy:0.9});
// Event codes (log column 4 = 10*stateAtEmission + event).
export const EVENT=Object.freeze({none:0,trigger:1,ignoredResponse:2,ignoredRefractory:3,gated:4,abstain:5,reset:9});
export const STATE=Object.freeze({idle:0,response:1,refractory:2});
export const LOG_DOUBLES_PER_LIMB=8;

// Limb topology from the compiled plan: proximal joint has the chassis (part 0) as parent; the distal part is the leaf.
export function limbTopology(plan){
  const out=[];
  plan.joints.forEach((j,i)=>{
    if(j.parent!==0)return;
    let part=j.child;
    for(;;){const next=plan.joints.find(q=>q.parent===part);if(!next)break;part=next.child;}
    out.push({proximalJoint:i,distalPart:part,distalLength:plan.parts[part].length});
  });
  return out;
}

export function threshold(totalMass,p=PARAMS){return p.c*totalMass*p.g/p.ctrlHz;}

// Pure state machine, identical semantics to e1_reflex_reference.LimbReflex.tick.
export class LimbState{
  constructor(p=PARAMS){this.p=p;this.reset();}
  reset(){this.state=STATE.idle;this.left=0;this.sign=0;}
  // Returns [offset, code]. scoring=false resets the limb and emits no offset.
  tick(Jn,Jh,Jup,jac,th,scoring){
    if(!scoring){this.reset();return [0,EVENT.reset];}
    let event=EVENT.none;
    const candidate=Jh>=th&&Jh>=this.p.horiz*Jn;
    if(candidate){
      if(this.state===STATE.response)event=EVENT.ignoredResponse;
      else if(this.state===STATE.refractory)event=EVENT.ignoredRefractory;
      else if(this.p.loadGate&&Jup>=th)event=EVENT.gated;
      else if(Math.abs(jac)<this.p.jmin)event=EVENT.abstain;
      else{this.state=STATE.response;this.left=this.p.resp;this.sign=jac>0?1:-1;event=EVENT.trigger;}
    }
    const emitState=this.state;
    const offset=this.state===STATE.response?this.sign*this.p.delta:0;
    if(this.state!==STATE.idle){
      this.left-=1;
      if(this.left===0){
        if(this.state===STATE.response){this.state=STATE.refractory;this.left=this.p.refr;}
        else this.reset();
      }
    }
    return [offset,10*emitState+event];
  }
}

export class Reflex{
  // mode: 'active' applies offsets; 'shadow' runs the identical sensor and state machine and never applies them.
  constructor(sim,hz,mode,p=PARAMS){
    assert(mode==='active'||mode==='shadow');
    assert(Number.isInteger(hz/p.ctrlHz)&&hz/p.ctrlHz>=1);
    this.sim=sim;this.hz=hz;this.r=hz/p.ctrlHz;this.mode=mode;this.p=p;
    this.limbs=limbTopology(sim.plan);
    this.th=threshold(sim.totalMass,p);
    this.states=this.limbs.map(()=>new LimbState(p));
    this.offset=new Map();               // proximal joint index -> applied offset [rad]
    for(const L of this.limbs)this.offset.set(L.proximalJoint,0);
    this.partToLimb=new Map(this.limbs.map((L,i)=>[L.distalPart,i]));
    this.acc=this.limbs.map(()=>[0,0,0]);
    this.points=0;this.ticks=0;this.rows=[];this.modified=0;this.installed=false;
    this.settleSteps=sim.settleSteps;assert(Number.isInteger(this.settleSteps));
  }
  // Every observer-emitted point passes through here (complete provenance). Terrain identity is not read.
  accumulate(p){
    if(!(Number.isFinite(p.N)&&Number.isFinite(p.nx)&&Number.isFinite(p.ny))||p.N<0||Math.abs(Math.hypot(p.nx,p.ny)-1)>1e-8)
      throw new Error(`invalid contact evidence for reflex sensor: part ${p.part}`);
    this.points++;
    const i=this.partToLimb.get(p.part);if(i===undefined)return;
    const a=this.acc[i];
    a[0]+=p.N;
    a[1]+=p.N*Math.max(0,-p.nx);
    if(p.ny>=this.p.upNy)a[2]+=p.N*p.ny;
  }
  jacobian(i){
    const L=this.limbs[i],b=this.sim.bodies[L.distalPart],pos=b.getPosition(),a=b.getAngle();
    const tipx=pos.x+Math.cos(a)*L.distalLength/2;
    const anchor=this.sim.joints[L.proximalJoint].joint.getAnchorA();  // parent-side anchor in world coordinates
    return tipx-anchor.x;
  }
  baseTarget(jointIndex,scoring){
    const jr=this.sim.joints[jointIndex];
    return scoring?targetAngle(jr.gene,this.sim.genome.frequency,this.sim.actuationTime,this.sim.cfg.rampTime):0;
  }
  // Called before sim.step() whenever sim.steps % r === 0 (and once after the last step with final=true).
  tick(final=false){
    const n=this.sim.steps;assert(n%this.r===0,'tick off the 480 Hz grid');
    const m=n/this.r;assert.equal(m,this.ticks,'tick sequence');
    const scoring=n>=this.settleSteps;
    const row=new Float64Array(this.limbs.length*LOG_DOUBLES_PER_LIMB);
    this.limbs.forEach((L,i)=>{
      const [Jn,Jh,Jup]=this.acc[i];
      const jac=this.jacobian(i);
      const [off,code]=this.states[i].tick(Jn,Jh,Jup,jac,this.th,scoring);
      const applied=(this.mode==='active'&&!final)?off:0;
      const jr=this.sim.joints[L.proximalJoint];
      const base=this.baseTarget(L.proximalJoint,scoring);
      const target=applied!==0?Math.min(jr.gene.limitHi,Math.max(jr.gene.limitLo,base+applied)):base;
      this.offset.set(L.proximalJoint,applied);
      row.set([Jn,Jh,Jup,jac,code,applied,base,target],i*LOG_DOUBLES_PER_LIMB);
      this.acc[i]=[0,0,0];
    });
    if(final)for(const L of this.limbs)this.offset.set(L.proximalJoint,0);
    this.ticks++;
    return row;
  }
  // Install outside applyClock: called by Simulation.step every physics step; applyClock forwards only on tick steps.
  install(){
    assert(!this.installed);this.installed=true;
    for(const L of this.limbs){
      const jr=this.sim.joints[L.proximalJoint],inner=jr.joint.setMotorSpeed,sim=this.sim,self=this;
      jr.joint.setMotorSpeed=speed=>{
        const off=self.offset.get(L.proximalJoint);
        if(off===0)return inner(speed);
        const base=targetAngle(jr.gene,sim.genome.frequency,sim.actuationTime,sim.cfg.rampTime);
        const target=Math.min(jr.gene.limitHi,Math.max(jr.gene.limitLo,base+off));
        const error=target-jr.joint.getJointAngle();
        const s=Math.min(jr.gene.maxSpeed,Math.max(-jr.gene.maxSpeed,sim.cfg.kp*error));
        if(sim.steps%self.r===0)self.modified++;
        return inner(s);
      };
    }
  }
}
