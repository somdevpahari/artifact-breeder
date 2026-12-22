import { gcd, type Frame, type RecordRun } from './reliabilityCapture';
import { eventComparison } from './reliabilityEvents';
export const SPEC = 'artifact-breeder/reliability/1';
export const limits = {body:.001, root:.001, com:.001, shape:.001, angle:.01, joint:.01, speed:.1, command:.1, progress:.10};
export type Axis = keyof typeof limits;
const axes = Object.keys(limits) as Axis[];
const wrap = (v:number) => Math.abs(Math.atan2(Math.sin(v),Math.cos(v)));
const local = (f:Frame,i:number) => {
  const root=f.bodies[0], p=f.bodies[i], x=p[0]-root[0],y=p[1]-root[1];
  return [x*Math.cos(root[2])+y*Math.sin(root[2]),-x*Math.sin(root[2])+y*Math.cos(root[2])];
};
function errors(a:Frame,b:Frame) {
  const d = {body:0,root:0,com:Math.hypot(a.com[0]-b.com[0],a.com[1]-b.com[1]),shape:0,angle:0,joint:0,speed:0,command:0,progress:Math.abs(a.progress-b.progress)};
  for(const [i,p] of a.bodies.entries()) {
    const q=b.bodies[i], e=Math.hypot(p[0]-q[0],p[1]-q[1]);
    const u=local(a,i),v=local(b,i);
    if(i===0) d.root=e;
    d.body=Math.max(d.body,e); d.shape=Math.max(d.shape,Math.hypot(u[0]-v[0],u[1]-v[1]));
    d.angle=Math.max(d.angle,wrap(p[2]-q[2]));
  }
  a.joints.forEach(([angle,speed,command],i)=>{
    const q=b.joints[i];
    d.joint=Math.max(d.joint,wrap(angle-q[0])); d.speed=Math.max(d.speed,Math.abs(speed-q[1]));
    d.command=Math.max(d.command,Math.abs(command-q[2]));
  });
  return d;
}

export function horizon(series:number[],hz:number,start:number,limit:number) {
  let first:number|null=null, persistent:number|null=null, count=0, streak=0, longest=0, sum2=0, peak=0;
  for(let i=0;i<series.length;i++) {
    const e=series[i]; sum2+=e*e; peak=Math.max(peak,e);
    if(e<=limit) { streak=0; continue; }
    count++; streak++; longest=Math.max(longest,streak);
    if(first===null) first=start+i/hz;
    if(persistent===null && (streak-1)/hz>=.05-1e-12) persistent=start+(i-streak+1)/hz;
  }
  return {first,persistent,peak,rms:Math.sqrt(sum2/series.length),last:series[series.length-1],
    fractionAbove:count/series.length,longestSpan:Math.max(0,longest-1)/hz};
}
function validFrames(r:RecordRun, bodies:number, joints:number) {
  const hz=r.options.sampleHz;
  return Number.isSafeInteger(hz) && hz>0 && r.hz%hz===0 && Array.isArray(r.frames) && r.frames.length===Math.round((r.settings.settleTime+r.settings.evalTime)*hz)+1 &&
    r.frames.every((f,i)=>f && f.step===i*(r.hz/hz) && Array.isArray(f.com) && f.com.length===2 && f.com.every(Number.isFinite) &&
      Number.isFinite(f.progress) && Array.isArray(f.bodies) && f.bodies.length===bodies && Array.isArray(f.joints) && f.joints.length===joints &&
      f.bodies.every(p=>Array.isArray(p) && p.length===6 && p.every(Number.isFinite)) && f.joints.every(q=>Array.isArray(q) && q.length===3 && q.every(Number.isFinite)));
}
export function compareRuns(a:RecordRun,b:RecordRun) {
  const duration=a.settings.settleTime+a.settings.evalTime, settle=a.settings.settleTime;
  const complete=(r:RecordRun)=>r.evaluation.metrics.valid && r.steps===Math.round(duration*r.hz);
  const comparable=complete(a)&&complete(b)&&b.settings.settleTime===settle&&b.settings.evalTime===a.settings.evalTime &&
    a.options.controllerHz===b.options.controllerHz;
  const finite=[a.evaluation.fitness,b.evaluation.fitness,a.evaluation.metrics.distance,b.evaluation.metrics.distance].every(Number.isFinite);
  const within=(x:number,y:number)=>Math.abs(x-y)<=Math.max(.1,.1*Math.max(Math.abs(x),Math.abs(y)));
  const endpoint = !comparable || !finite?'INCONCLUSIVE':
    within(a.evaluation.fitness,b.evaluation.fitness)&&within(a.evaluation.metrics.distance,b.evaluation.metrics.distance)?'AGREEMENT':'SENSITIVE';
  const n=a.frames?.[0]?.bodies?.length??0, m=a.frames?.[0]?.joints?.length??0;
  function poses() {
    if(!comparable || n===0 || !validFrames(a,n,m)||!validFrames(b,n,m)) return null;
    const hz=gcd(a.options.sampleHz,b.options.sampleHz);
    if (![settle,duration].every(t=>Math.abs(t*hz-Math.round(t*hz))<1e-8)) return null;
    const at=(r:RecordRun,i:number)=>r.frames[i*(r.options.sampleHz/hz)];
    const samples=Array.from({length:Math.round(duration*hz)+1},(_,i)=>errors(at(a,i),at(b,i)));
    const cut=Math.round(settle*hz);
    function phase(rows:typeof samples,start:number) {
      const result={} as Record<Axis,ReturnType<typeof horizon>>;
      for(const k of axes) result[k]=horizon(rows.map(d=>d[k]),hz,start,limits[k]);
      return result;
    }
    const finalA=a.frames[a.frames.length-1],finalB=b.frames[b.frames.length-1];
    let linearSpeed=0,angularSpeed=0;
    finalA.bodies.forEach((p,i)=>{const q=finalB.bodies[i];linearSpeed=Math.max(linearSpeed,Math.hypot(p[3]-q[3],p[4]-q[4]));angularSpeed=Math.max(angularSpeed,Math.abs(p[5]-q[5]));});
    const finalState={...samples[samples.length-1],linearSpeed,angularSpeed};
    return {commonHz:hz,settling:phase(samples.slice(0,cut+1),0),scored:phase(samples.slice(cut),settle),finalState,
      finalStateStatus:finalState.body<=limits.body&&finalState.angle<=limits.angle&&finalState.joint<=limits.joint&&linearSpeed<=.01&&angularSpeed<=.1&&finalState.speed<=limits.speed?'AGREEMENT':'SENSITIVE'};
  }
  const pose=poses();
  const validEvents=(r:RecordRun)=>Array.isArray(r.episodes)&&!r.truncated&&r.episodes.every(e=>e.key&&[e.start,e.end,e.normal,e.tangent,e.nx,e.ny].every(Number.isFinite)&&e.start>=0&&e.end>e.start&&e.end<=duration+1e-10&&e.normal>=0&&e.tangent>=0);
  const weight=a.mass*a.settings.gravity;
  const sameTerrain=a.settings.terrain===b.settings.terrain;
  const contact=comparable && sameTerrain && weight>0 && a.mass===b.mass && a.settings.gravity===b.settings.gravity && validEvents(a)&&validEvents(b) ?
    eventComparison(a.episodes,b.episodes,Math.min(a.hz,b.hz),weight,duration):null;
  return {schema:SPEC,endpoint,pose,contact,trajectory:!pose?'INCONCLUSIVE':
    (['body','angle','joint','speed'] as Axis[]).some(k=>pose.settling[k].first!==null||pose.scored[k].first!==null)?'SENSITIVE':'AGREEMENT',
    contactStatus:contact?.status??'INCONCLUSIVE',status:[a.evaluation.metrics.valid,b.evaluation.metrics.valid],
    reason:[a.evaluation.metrics.dqReason,b.evaluation.metrics.dqReason],thresholds:limits,persistenceSeconds:.05};
}
