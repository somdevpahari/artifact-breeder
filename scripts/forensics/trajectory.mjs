// Step-aligned continuous and discrete diagnostics. Fixture order within a pair
// is canonical; feature keys retain Planck's directed A/B orientation.
export function snapshot(s,ids) {
  const bodies=s.bodies.map(b=>{
    const p=b.getPosition(),v=b.getLinearVelocity();
    return [p.x,p.y,b.getAngle(),v.x,v.y,b.getAngularVelocity()];
  });
  const joints=s.joints.map(({joint:j})=>{
    const cap=s.cfg.dt*j.m_maxMotorTorque;
    return {impulses:[j.m_impulse.x,j.m_impulse.y,j.m_impulse.z,j.m_motorImpulse],limit:j.m_limitState,
      saturated:j.m_enableMotor && j.m_limitState!==3 && cap>0 && Math.abs(j.m_motorImpulse)>=cap*(1-1e-9)?Math.sign(j.m_motorImpulse):0};
  });
  const contacts=[];
  for(let c=s.world.getContactList();c;c=c.getNext()){
    const m=c.getManifold(),pair=[ids.get(c.getFixtureA()),ids.get(c.getFixtureB())];
    contacts.push({pair,touching:c.isTouching(),points:m.points.slice(0,m.pointCount).map(p=>[p.id.key,p.normalImpulse,p.tangentImpulse])});
  }
  return {bodies,joints,contacts};
}
export function difference(a,b){
  let position=0,angle=0,velocity=0,angularVelocity=0,bodyBits=false;
  for(let i=0;i<a.bodies.length;i++){
    const x=a.bodies[i], y=b.bodies[i], da=x[2]-y[2];
    position=Math.max(position,Math.hypot(x[0]-y[0],x[1]-y[1]));
    angle=Math.max(angle,Math.abs(Math.atan2(Math.sin(da),Math.cos(da))));
    velocity=Math.max(velocity,Math.hypot(x[3]-y[3],x[4]-y[4]));
    angularVelocity=Math.max(angularVelocity,Math.abs(x[5]-y[5]));
    bodyBits ||= x.some((n,j)=>!Object.is(n,y[j]));
  }
  function signatures(s){
    const contacts=s.contacts.filter(c=>c.touching);
    return [contacts.map(c=>[...c.pair].sort().join('/')).sort().join(';'),
      contacts.flatMap(c=>c.points.map(p=>c.pair.join('/')+':'+p[0])).sort().join(';')];
  }
  const [ac,af]=signatures(a),[bc,bf]=signatures(b);
  const differing=(key)=>a.joints.flatMap((j,i)=>j[key]===b.joints[i][key]?[]:[i]);
  return {position,angle,velocity,angularVelocity,bodyBits,pairs:ac!==bc,features:af!==bf,limits:differing('limit'),motors:differing('saturated')};
}
