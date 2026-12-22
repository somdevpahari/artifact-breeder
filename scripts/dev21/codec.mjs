export const POINT=88, WIDTH=3+6*6+5*5;
const floats=['x','y','nx','ny','ox','oy','angle','N','T'];
export function encode(b,o,p){
  b.writeUInt32LE(p.id,o);b.writeInt32LE(p.key,o+4);
  for(const [j,k] of ['part','sub','terrain','flip','i','count','total'].entries())b.writeUInt8(p[k],o+8+j);
  for(const [j,k] of floats.entries())b.writeDoubleLE(p[k],o+16+8*j);
}
export function endpoint(sim,meta){
  const row=[sim.steps,Number(sim.steps>sim.settleSteps),Number(Boolean(sim.dqReason))];
  for(const b of sim.bodies){const p=b.getPosition(),v=b.getLinearVelocity();row.push(p.x,p.y,b.getAngle(),v.x,v.y,b.getAngularVelocity());}
  for(const [i,{joint,torque}] of sim.joints.entries()){
    const j=meta.joints[i];if(joint.getBodyA()!==sim.bodies[j.parent]||joint.getBodyB()!==sim.bodies[j.child]||joint.getBodyA().getWorld()!==sim.world||sim.world.getJointCount()!==5)throw Error('assembly');
    const a=joint.getAnchorA(),b=joint.getAnchorB();
    row.push(Math.hypot(a.x-b.x,a.y-b.y),joint.getJointAngle(),joint.getMotorSpeed(),torque,joint.getJointSpeed());
  }
  return row;
}
