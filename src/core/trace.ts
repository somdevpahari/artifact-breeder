/** Opt-in, bounded observer. Never writes to physics bodies, joints, contacts or fitness. */
import type {Contact, ContactImpulse, Fixture} from 'planck';
import {Simulation, wrapAngle, type Metrics} from './physics';
import {partExtent} from './morphology';
import {groundHeight} from './physics';

export interface TraceOptions {
  /** All times are absolute seconds from spawn; sample cadence in seconds. */
  samplePeriod?: number;
  startTime?: number;
  endTime?: number;
  maxSamples?: number;
  maxEvents?: number;
  /** Capture extra snapshots at contact changes and DQ; still obey maxSamples. */
  eventSnapshots?: boolean;
}
export interface TraceEvent {
  step:number; time:number; kind:'begin'|'end'|'dq';
  /** Stable fixture IDs: ground gN, organism bNfN (compound capsules have 3 fixtures). */
  fixtures?:string[]; reason?:string;
}
export interface TraceSample {
  step:number; time:number; actuationTime:number; phase:string; terminal:boolean;
  /** The motor command applied over the preceding step was sampled at this time. */
  commandTime:number|null;
  com:{x:number;y:number};
  bodies:{x:number;y:number;angle:number;vx:number;vy:number;omega:number}[];
  joints:{angle:number;speed:number;target:number;commandSpeed:number;torque:number;motorImpulse:number;saturation:number;gap:number;anchorSpeed:number;limitOvershoot:number}[];
  contacts:{fixtures:string[];normal:{x:number;y:number};points:{x:number;y:number}[];separations:number[]}[];
  /** Impulse totals for this single integration step, not the whole sampling interval. */
  stepContact:{callbacks:number;normalImpulse:number;tangentImpulseAbs:number;maxNormalImpulse:number};
  /** Geometry probe; approximate on rough terrain. Not a solver residual. */
  penetrationProbe:number;
  dqReason:string|null;
}
export class SimulationTrace {
  readonly samples:TraceSample[]=[];
  readonly events:TraceEvent[]=[];
  readonly options:Required<TraceOptions>;
  droppedSamples=0; droppedEvents=0;
  private nextSample:number;
  private detached=false;
  private changed=false;
  private ids=new Map<Fixture,string>();
  private stepContact={callbacks:0,normalImpulse:0,tangentImpulseAbs:0,maxNormalImpulse:0};
  constructor(readonly simulation:Simulation,options:TraceOptions={}) {
    if(simulation.steps!==0) throw new Error('Attach trace before stepping');
    this.options={samplePeriod:1/60,startTime:0,endTime:simulation.cfg.settleTime+simulation.cfg.evalTime,maxSamples:5000,maxEvents:2000,eventSnapshots:false,...options};
    const o=this.options;
    if(!Number.isFinite(o.samplePeriod)||o.samplePeriod<=0||!Number.isFinite(o.startTime)||o.startTime<0||!Number.isFinite(o.endTime)||o.endTime<o.startTime) throw new Error('Invalid trace time window/cadence');
    for(const n of [o.maxSamples,o.maxEvents]) if(!Number.isInteger(n)||n<0) throw new Error('Invalid trace capacity');
    const fixtureIds=(body:Simulation['ground'],prefix:string)=>{let i=0;for(let f=body.getFixtureList();f;f=f.getNext())this.ids.set(f,`${prefix}${i++}`);};
    fixtureIds(simulation.ground,'g');simulation.bodies.forEach((b,i)=>fixtureIds(b,`b${i}f`));
    this.nextSample=o.startTime;
    simulation.world.on('begin-contact',this.begin);
    simulation.world.on('end-contact',this.end);
    simulation.world.on('post-solve',this.post);
    this.captureIfDue();
  }
  private pair(c:Contact):string[]{return [this.ids.get(c.getFixtureA())!,this.ids.get(c.getFixtureB())!].sort();}
  private inWindow(t:number){return t+1e-10>=this.options.startTime&&t<=this.options.endTime+1e-10;}
  private event(kind:'begin'|'end',c:Contact){
    // Callbacks occur inside world.step, before Simulation increments its step counter.
    const step=this.simulation.steps+1,time=step*this.simulation.cfg.dt;
    if(!this.inWindow(time))return;
    this.changed=true;
    this.recordEvent({step,time,kind,fixtures:this.pair(c)});
  }
  private recordEvent(e:TraceEvent){if(this.events.length<this.options.maxEvents)this.events.push(e);else this.droppedEvents++;}
  private begin=(c:Contact)=>this.event('begin',c);
  private end=(c:Contact)=>this.event('end',c);
  private post=(_c:Contact,i:ContactImpulse)=>{
    // Copy values during the callback: Planck recycles impulse arrays.
    this.stepContact.callbacks++;
    for(const n of i.normalImpulses){this.stepContact.normalImpulse+=n;this.stepContact.maxNormalImpulse=Math.max(this.stepContact.maxNormalImpulse,n);}
    for(const t of i.tangentImpulses)this.stepContact.tangentImpulseAbs+=Math.abs(t);
  };
  private snapshot():TraceSample {
    const s=this.simulation;
    const contacts:TraceSample['contacts']=[];
    for(let c=s.world.getContactList();c;c=c.getNext())if(c.isTouching()){
      const wm=c.getWorldManifold(null);if(!wm)continue;
      const n=c.getManifold().pointCount;
      contacts.push({fixtures:this.pair(c),normal:{x:wm.normal.x,y:wm.normal.y},points:wm.points.slice(0,n).map(p=>({x:p.x,y:p.y})),separations:wm.separations.slice(0,n)});
    }
    contacts.sort((a,b)=>a.fixtures.join(':').localeCompare(b.fixtures.join(':')));
    let penetrationProbe=0;
    s.bodies.forEach((b,i)=>{const p=b.getPosition(),plan=s.plan.parts[i];
      // Flat ground exact AABB lower extent; rough surface is only an approximate center probe.
      const e=partExtent({...plan,x:p.x,y:p.y,angle:b.getAngle()});
      penetrationProbe=Math.max(penetrationProbe,groundHeight(p.x,s.cfg)-e.minY);
    });
    return {step:s.steps,time:s.time,actuationTime:s.actuationTime,phase:s.phase,terminal:s.finished,commandTime:s.steps? s.time-s.cfg.dt:null,com:s.com(),
      bodies:s.bodies.map(b=>{const p=b.getPosition(),v=b.getLinearVelocity();return {x:p.x,y:p.y,angle:b.getAngle(),vx:v.x,vy:v.y,omega:b.getAngularVelocity()};}),
      joints:s.joints.map(j=>{const a=j.joint.getAnchorA(),b=j.joint.getAnchorB(),va=j.joint.getBodyA().getLinearVelocityFromWorldPoint(a),vb=j.joint.getBodyB().getLinearVelocityFromWorldPoint(b),angle=j.joint.getJointAngle();return {
        angle,speed:j.joint.getJointSpeed(),target:j.target,commandSpeed:j.joint.getMotorSpeed(),torque:j.torque,motorImpulse:j.torque*s.cfg.dt,saturation:j.gene.maxTorque>0?Math.abs(j.torque)/j.gene.maxTorque:0,gap:Math.hypot(a.x-b.x,a.y-b.y),anchorSpeed:Math.hypot(va.x-vb.x,va.y-vb.y),limitOvershoot:Math.max(0,j.gene.limitLo-angle,angle-j.gene.limitHi)};}),
      contacts,stepContact:{...this.stepContact},penetrationProbe,dqReason:s.dqReason};
  }
  private captureIfDue(){
    const s=this.simulation;if(!this.inWindow(s.time))return;
    const due=s.time+1e-10>=this.nextSample;
    if(due||s.finished||(this.options.eventSnapshots&&this.changed)){
      if(this.samples.length<this.options.maxSamples)this.samples.push(this.snapshot());else this.droppedSamples++;
      if(due)this.nextSample=this.options.startTime+(Math.floor((s.time-this.options.startTime+1e-10)/this.options.samplePeriod)+1)*this.options.samplePeriod;
    }
  }
  step():boolean {
    if(this.detached)throw new Error('Trace is detached');
    const s=this.simulation;if(s.finished)return false;
    this.changed=false;this.stepContact={callbacks:0,normalImpulse:0,tangentImpulseAbs:0,maxNormalImpulse:0};
    const more=s.step();
    if(s.dqReason&&this.inWindow(s.time))this.recordEvent({step:s.steps,time:s.time,kind:'dq',reason:s.dqReason});
    this.captureIfDue();return more;
  }
  runToEnd():Metrics {try{while(this.step()){/* observe */}return this.simulation.metrics();}finally{this.detach();}}
  detach(){if(this.detached)return;this.detached=true;const w=this.simulation.world;w.off('begin-contact',this.begin);w.off('end-contact',this.end);w.off('post-solve',this.post);}
  export(){return {schemaVersion:1,units:{time:'s',length:'m',angle:'rad',velocity:'m/s',angularVelocity:'rad/s',torque:'N m',impulse:'N s',motorImpulse:'N m s'},settings:this.simulation.cfg,genome:this.simulation.genome,options:this.options,samples:this.samples,events:this.events,droppedSamples:this.droppedSamples,droppedEvents:this.droppedEvents,metrics:this.simulation.metrics(),scope:'Post-step public API observations; not internal solver residuals. Contact callbacks timestamped at step end, not exact TOI. No hardware validation.'};}
}
/** Compare matching physical timestamps, never interpolate discontinuous contact trajectories. */
export function compareTraces(a:TraceSample[],b:TraceSample[],positionThreshold=0.001,angleThreshold=0.01){
  const byTime=new Map(b.map(s=>[Math.round(s.time*1e9),s]));
  const rows=a.flatMap(x=>{const y=byTime.get(Math.round(x.time*1e9));if(!y)return [];
    if(x.bodies.length!==y.bodies.length)throw new Error('Trace topology differs');
    return [{time:x.time,maxPosition:Math.max(...x.bodies.map((p,i)=>Math.hypot(p.x-y.bodies[i].x,p.y-y.bodies[i].y))),maxAngle:Math.max(...x.bodies.map((p,i)=>Math.abs(wrapAngle(p.angle-y.bodies[i].angle)))),comDistance:Math.hypot(x.com.x-y.com.x,x.com.y-y.com.y),contactsDiffer:JSON.stringify(x.contacts.map(c=>c.fixtures))!==JSON.stringify(y.contacts.map(c=>c.fixtures))}];});
  return {positionThreshold,angleThreshold,matchedSamples:rows.length,firstPosition:rows.find(r=>r.maxPosition>positionThreshold)??null,firstAngle:rows.find(r=>r.maxAngle>angleThreshold)??null,firstContactMismatch:rows.find(r=>r.contactsDiffer)??null,rows};
}
