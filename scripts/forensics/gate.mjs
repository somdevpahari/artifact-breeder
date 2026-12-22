import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SimulationTrace } from '../../src/core/trace.ts';
import { panel, simulate, fixtureIDs, selectedSteps, score, save, read, output } from './common.mjs';
import { recorder } from './residuals.mjs';

const mode=process.argv[2];
assert(['stock','observed'].includes(mode));
for(const p of panel){
 for(const iterations of [256,512]){
  const sim=simulate(p,{velocityIterations:iterations});
  const ids=fixtureIDs(sim), observer=recorder(sim,ids), steps=selectedSteps(p);
  const watch=new Set(Object.values(steps));
  const trace=new SimulationTrace(sim,{samplePeriod:1/60,maxSamples:1000,maxEvents:6000});
  const hash=createHash('sha256');
  // Preserve signed zeros and complete double precision for each recorded scalar.
  const fixtureNumbers=new Map([...ids.keys()].map((f,i)=>[f,i]));
  while(!sim.finished){
    if(mode==='observed') sim.world.forensicsObserver=watch.has(sim.steps+1)?observer.observe:null;
    trace.step();
    const a=[sim.steps];
    for(const b of sim.bodies){const x=b.getPosition(),v=b.getLinearVelocity();a.push(x.x,x.y,b.getAngle(),v.x,v.y,b.getAngularVelocity());}
    for(const jr of sim.joints){const j=jr.joint;a.push(jr.target,jr.torque,j.m_impulse.x,j.m_impulse.y,j.m_impulse.z,j.m_motorImpulse,j.m_limitState,j.getMotorSpeed());}
    for(let c=sim.world.getContactList();c;c=c.getNext()){
      const m=c.getManifold();a.push(fixtureNumbers.get(c.getFixtureA()),fixtureNumbers.get(c.getFixtureB()),Number(c.isTouching()),m.pointCount);
      for(let i=0;i<m.pointCount;i++){const q=m.points[i];a.push(q.id.key,q.normalImpulse,q.tangentImpulse);}
    }
    hash.update(Buffer.from(Float64Array.from([a.length,...a]).buffer));
  }
  trace.detach();
  const historical=read('release-v031/diagnosis/'+p.id+'-vi'+iterations+'.json.gz');
  assert.deepEqual(JSON.parse(JSON.stringify(trace.samples)),historical.samples);
  assert.deepEqual(trace.events,historical.events);
  assert.deepEqual(score(sim).metrics,historical.metrics);
  const result={organism:p.id,iterations,steps:sim.steps,digest:hash.digest('hex'),events:trace.events.length,samples:trace.samples.length,evaluation:score(sim)};
  const key=p.id+'-'+iterations;
  if(mode==='observed'){
    assert.deepEqual(result,read(output+'/stock-'+key+'.json'));
    for(const step of watch)assert.equal(observer.rows.filter(r=>r.step===step).length,iterations+1);
    save('sweeps-'+key+'.json.gz',{steps,rows:observer.rows});
  }
  save(mode+'-'+key+'.json',result);
  console.log(mode,key,result.digest);
 }
}
