// Frozen-row geometry at spawn. No evaluation or perturbation of the constraint solve.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,read,save,output} from './common.mjs';
import {snapshot} from './trajectory.mjs';
function geometry(sim,island,ids){
 const bodies=sim.bodies;
 const joints=new Map(sim.joints.map((jr,i)=>[jr.joint,i]));
 const cols=bodies.length*3, rows=[];
 function add(label,group,A,B,x,y,rotA,rotB){
   const row=Array(cols).fill(0);
   for(const [body,sign,rot] of [[A,-1,rotA],[B,1,rotB]]){
     const i=bodies.indexOf(body);
     if(i<0)continue;
     row[3*i]+=sign*x*Math.sqrt(body.m_invMass);
     row[3*i+1]+=sign*y*Math.sqrt(body.m_invMass);
     row[3*i+2]+=sign*rot*Math.sqrt(body.m_invI);
   }
   rows.push({label,group,row});
 }
 const cross=(r,x,y)=>r.x*y-r.y*x;
 for(const j of island.m_joints){
   const A=j.m_bodyA,B=j.m_bodyB,label='j'+joints.get(j);
   for(const [axis,x,y] of [['x',1,0],['y',0,1]]){
     add(label+axis,'anchor',A,B,x,y,cross(j.m_rA,x,y),cross(j.m_rB,x,y));
   }
   if(j.m_enableMotor&&j.m_limitState!==3 && sim.cfg.dt*j.m_maxMotorTorque-Math.abs(j.m_motorImpulse)>1e-12){
     add(label+'motor','motor',A,B,0,0,1,1);
   }
   if(j.m_limitState===3||Math.abs(j.m_impulse.z)>1e-12)add(label+'limit','limit',A,B,0,0,1,1);
 }
 for(const c of island.m_contacts){
   const A=c.m_fixtureA.m_body,B=c.m_fixtureB.m_body,n=c.v_normal;
   for(let i=0;i<c.v_pointCount;i++){
     const p=c.v_points[i],label=[ids.get(c.m_fixtureA),ids.get(c.m_fixtureB),c.m_manifold.points[i].id.key].join('/');
     if(p.normalImpulse<=1e-12)continue;
     add(label+'normal','contact',A,B,n.x,n.y,cross(p.rA,n.x,n.y),cross(p.rB,n.x,n.y));
     if(c.v_friction*p.normalImpulse-Math.abs(p.tangentImpulse)>1e-12){
       add(label+'tangent','contact',A,B,n.y,-n.x,cross(p.rA,n.y,-n.x),cross(p.rB,n.y,-n.x));
     }
   }
 }
 return rows;
}
for(const p of panel){
 const plain=simulate(p,{velocityIterations:4096}), observed=simulate(p,{velocityIterations:4096});
 const ids=fixtureIDs(observed), rows=[];
 observed.world.forensicsObserver=(island,ts,i)=>{
   if([256,512,4096].includes(i))rows.push({sweep:i,rows:geometry(observed,island,ids)});
 };
 plain.step();observed.step();
 assert.deepEqual(snapshot(plain,fixtureIDs(plain)),snapshot(observed,ids));
 assert.equal(rows.length,3);
 // The loader must have the exact distribution hash before this probe is reached.
 assert.equal(read(output+'/observed-'+p.id+'-256.json').steps,13440);
 save('coupling-'+p.id+'.json.gz',rows);
}
