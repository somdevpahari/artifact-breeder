// Read only numbers and existing arrays. Do not call any mutating Planck math helper.
export function projected(impulse, velocity, mass, lower, upper) {
  if (!(mass>0)) return null;
  return (impulse - Math.max(lower,Math.min(upper,impulse-mass*velocity)))/mass;
}
function relative(a,b,ra,rb) {
  const av=a.c_velocity, bv=b.c_velocity;
  return [bv.v.x-bv.w*rb.y-av.v.x+av.w*ra.y, bv.v.y+bv.w*rb.x-av.v.y-av.w*ra.x];
}
function jointRow(j,id,dt) {
  const [rx,ry]=relative(j.m_bodyA,j.m_bodyB,j.m_rA,j.m_rB);
  const omega=j.m_bodyB.c_velocity.w-j.m_bodyA.c_velocity.w;
  const state=j.m_limitState, mass=j.m_motorMass;
  const cap=dt*j.m_maxMotorTorque, motor=j.m_motorImpulse, lambda=j.m_impulse;
  const enabled=j.m_enableMotor && state!==3 && mass>0;
  const K=j.m_mass, a=K.ex.x,b=K.ey.x,d=K.ey.y;
  const large=(a+d+Math.hypot(a-d,2*b))/2, det=a*d-b*b;
  return {id,anchor:[rx,ry],pointImpulse:[lambda.x,lambda.y],pointBlockCondition:det>0?large*large/det:null,
    angularMass:mass,limitState:state,limitImpulse:lambda.z,omega,
    limitResidual:!j.m_enableLimit||!state||!mass?null:state===3?omega:projected(lambda.z,omega,mass,state===1?0:-Infinity,state===2?0:Infinity),
    motorImpulse:motor,cap,command:j.m_motorSpeed,motorState:!enabled?'inactive':cap===0?'zero-bound':motor>=cap?'upper':motor<=-cap?'lower':'interior',
    motorResidual:enabled?projected(motor,omega-j.m_motorSpeed,mass,-cap,cap):null};
}
function contactRow(c,ids) {
  const n=c.v_normal, points=[];
  for(let i=0;i<c.v_pointCount;i++){
    const p=c.v_points[i];
    const [vx,vy]=relative(c.m_fixtureA.m_body,c.m_fixtureB.m_body,p.rA,p.rB);
    const vn=vx*n.x+vy*n.y-p.velocityBias, vt=vx*n.y-vy*n.x-c.v_tangentSpeed;
    const bound=c.v_friction*p.normalImpulse;
    points.push({id:c.m_manifold.points[i].id.key,vn,vt,bias:p.velocityBias,normalImpulse:p.normalImpulse,tangentImpulse:p.tangentImpulse,
      normalMass:p.normalMass,tangentMass:p.tangentMass,frictionBound:bound,
      normalResidual:projected(p.normalImpulse,vn,p.normalMass,0,Infinity),
      tangentResidual:projected(p.tangentImpulse,vt,p.tangentMass,-bound,bound),
      frictionExcess:Math.max(0,Math.abs(p.tangentImpulse)-bound)});
  }
  return {pair:[ids.get(c.m_fixtureA),ids.get(c.m_fixtureB)],manifoldCount:c.m_manifold.pointCount,points};
}
export function recorder(sim,ids){
  const indices=new Map(sim.joints.map((j,i)=>[j.joint,i]));
  const rows=[];
  function observe(island,step,sweep){
    rows.push({step:sim.steps+1,sweep,joints:island.m_joints.map(j=>jointRow(j,indices.get(j),step.dt)),contacts:island.m_contacts.map(c=>contactRow(c,ids))});
  }
  return {rows,observe};
}
