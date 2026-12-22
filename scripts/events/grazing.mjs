// Map changes in the first two narrow-phase decisions, then measure detailed cases
// over the same 1/240 s window. Commands come from a single 960 Hz donor.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs} from '../forensics/common.mjs';
import {snapshot} from '../forensics/trajectory.mjs';
import {recorder} from '../forensics/residuals.mjs';
import {store} from './io.mjs';
const p=panel.find(p=>p.id==='evolved-B2'), donor=simulate(p), commands=[];
for(let i=0;i<4;i++){donor.step();commands.push(donor.joints.map(j=>j.joint.getMotorSpeed()));}
const configs=[
 ['base',960,256,{}],['v512',960,512,{}],['v1024',960,1024,{}],
 ['fine',1920,256,{}],['fine512',1920,512,{}],['finer',3840,256,{}],
 ['p12',960,256,{positionIterations:12}],['cold',960,256,{warmStarting:false}],
 ['scalar',960,256,{blockSolve:false}],['toi',960,256,{continuousPhysics:true}]
];
function trial(config,h,detail=false){
 const [,hz,iterations,extra]=config;
 const sim=simulate(p,{dt:1/hz,velocityIterations:iterations,spawnLift:h,...extra}), ids=fixtureIDs(sim);
 const fixture=[...ids].find(([,id])=>id==='b7f0')[0], body=fixture.getBody(),shape=fixture.getShape();
 const ground=sim.ground.getFixtureList().getShape();
 function geometry(){
   const center=body.getWorldPoint(shape.m_p),radius=shape.m_radius;
   const point={x:center.x,y:center.y-radius},velocity=body.getLinearVelocityFromWorldPoint(point);
   return {center:[center.x,center.y],radius,angle:body.getAngle(),margin:center.y-radius-ground.m_radius,
     clearance:center.y-radius,normalSpeed:velocity.y,tangentSpeed:velocity.x};
 }
 const target=c=>c.getFixtureA()===fixture||c.getFixtureB()===fixture;
 let events=[],current=null,rows=[],signature='';
 sim.joints.forEach(({joint},i)=>{const apply=joint.setMotorSpeed.bind(joint);
   joint.setMotorSpeed=()=>apply(commands[Math.floor(sim.steps*960/hz)][i]);});
 sim.world.on('pre-solve',c=>{if(target(c))current.touch=true;});
 sim.world.on('post-solve',(c,imp)=>{if(target(c)){
   const n=c.v_pointCount;current.impulses.push({normal:imp.normalImpulses.slice(0,n),tangent:imp.tangentImpulses.slice(0,n),
    direction:[c.v_normal.x,c.v_normal.y]});}});
 for(const key of ['begin-contact','end-contact'])sim.world.on(key,c=>{if(target(c))events.push([sim.steps+1,key]);});
 const observer=recorder(sim,ids);
 if(detail)sim.world.forensicsObserver=(island,step,i)=>{if(i===0||i===1||i===iterations)observer.observe(island,step,i);};
 for(let i=0;i<(detail?hz/240:2);i++){
   current={step:i+1,before:geometry(),touch:false,impulses:[]};
   if(detail)current.stateBefore=snapshot(sim,ids);
   sim.step();current.after=geometry();
   if(detail)current.stateAfter=snapshot(sim,ids);
   if(i<2)signature+=current.touch?'1':'0';
   rows.push(current);
 }
 return {height:h,signature,rows,events,sweeps:observer.rows};
}
const output=[];
for(const cfg of configs){
 const cache=new Map();
 function signature(h){if(!cache.has(h))cache.set(h,trial(cfg,h).signature);return cache.get(h);}
 const anchors=[-3e-6,-1e-8,-1e-10,-1e-12,0,1e-12,1e-10,1e-8,1e-6,4e-6,12e-6,20e-6,60e-6];
 const brackets=[];
 function split(lo,hi){
   if(signature(lo)===signature(hi))return;
   if(hi-lo<=1e-14){brackets.push({lo,hi,left:signature(lo),right:signature(hi)});return;}
   const mid=(lo+hi)/2;split(lo,mid);split(mid,hi);
 }
 for(let i=1;i<anchors.length;i++)split(anchors[i-1],anchors[i]);
 const heights=[...new Set([0,2e-5,...brackets.flatMap(b=>[b.lo,b.hi])])];
 const details=heights.map(h=>trial(cfg,h,true));
 assert(details.every(t=>t.sweeps.length>0),'run with Planck observer');
 output.push({cfg,brackets,probes:[...cache].sort((a,b)=>a[0]-b[0]),details});
 console.log(cfg[0],brackets.map(b=>[b.left,b.right,b.lo*1e6,b.hi*1e6]));
}
store('grazing.json.gz',{commands,configs:output});
