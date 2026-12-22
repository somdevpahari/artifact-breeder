// Research-only E1 constructor. Placement k = 0 uses the unmodified dev.21 construct().
// Every other placement uses constructE1(), a copy of dev.21 construct() whose only change is the
// obstacle centre. Preflight T2 proves constructE1 at x_o = 2.00 equals construct() exactly.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Box,Vec2} from 'planck';
import {Simulation,DEFAULT_SIM} from '../../src/core/physics.ts';
import {construct,names,near,applyClock} from '../dev21/engine.mjs';
export {construct,names,near,applyClock};
const hashes=['485d4099c49096a14eec298cd7951698c7b724c4302a7fb255a2f5686cc3dffb','03a06361c2489e18c9600a51b550ca92597967cba241168d8ba74da4b207e685'];
// Frozen placement table: leading face x_o and obstacle centre (literals, not arithmetic).
export const PLACEMENTS=Object.freeze({
  k0:{xo:2.0,cx:2.2},k1:{xo:2.1,cx:2.3},k2:{xo:2.2,cx:2.4},k3:{xo:2.3,cx:2.5},
  k4:{xo:2.4,cx:2.6},k5:{xo:2.5,cx:2.7},k6:{xo:2.6,cx:2.8},k7:{xo:2.7,cx:2.9},far:{xo:30.0,cx:30.2}});
const xy=v=>[v.x,v.y];
export function constructE1(name,hz,iterations,e,placement){
  const P=PLACEMENTS[placement];assert(P,`unknown placement ${placement}`);
  const bytes=fs.readFileSync('release-v035-dev16/designs/'+name+'.json');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),hashes[names.indexOf(name)]);
  const cfg={...DEFAULT_SIM,dt:1/hz,velocityIterations:iterations,spawnLift:e.lift,spawnAngle:e.angle,groundFriction:e.friction};
  const sim=new Simulation(JSON.parse(bytes),cfg);
  const expected=JSON.parse(fs.readFileSync('release-v035-dev18/static.json'))[name];
  assert.deepEqual(sim.plan,expected.plan);
  near(sim.totalMass,expected.plan.totalMass);
  assert(sim.joints.length===5 && expected.torque<=225 && expected.proxy<=1350 && sim.totalMass>=3.367433605270158 && sim.totalMass<=5.612389342116931);
  const block=sim.world.createBody({type:'static'});
  const obstacle=block.createFixture({shape:new Box(.20,.05,new Vec2(P.cx,.05),0),friction:e.friction,restitution:0});
  const floor=sim.ground.getFixtureList(),tags=new Map([[floor,{terrain:0}],[obstacle,{terrain:1}]]);
  const terrain=[floor,obstacle].map((f,i)=>{
    assert(f.getBody().isStatic());near(f.getRestitution(),0);near(f.getFriction(),e.friction);near(f.getShape().getRadius(),.01);
    const vertices=f.getShape().m_vertices.map(xy);
    const targets=i?[P.xo,P.xo+.4,0,.1]:[-2000,2000,-5,0];
    const xs=vertices.map(p=>p[0]),ys=vertices.map(p=>p[1]);
    [Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)].forEach((v,j)=>near(v,targets[j]));
    return {vertices,group:f.getFilterGroupIndex(),skin:f.getShape().getRadius(),friction:f.getFriction()};
  });
  const bodies=sim.bodies.map((body,i)=>{
    const p=sim.plan.parts[i];near(body.getMass(),p.mass);body.setLinearVelocity(new Vec2(e.vx,0));
    const fixtures=[];
    for(let f=body.getFixtureList();f;f=f.getNext()){
      const s=f.getShape();assert.equal(f.getFilterGroupIndex(),-1);assert(f.shouldCollide(floor)&&f.shouldCollide(obstacle));
      let sub=0;
      if(s.getType()==='circle'){
        sub=s.getCenter().x<0?1:2;near(s.getCenter().x,(sub===1?-1:1)*p.length/2);near(s.getCenter().y,0);near(s.getRadius(),p.width/2);
      }else{
        assert.equal(s.getType(),'polygon');near(s.getRadius(),.01);
        assert.equal(s.m_vertices.length,4);
        for(const v of s.m_vertices){near(Math.abs(v.x),p.length/2);near(Math.abs(v.y),p.width/2);}
      }
      tags.set(f,{part:i,sub});fixtures.push(sub);
    }
    assert.deepEqual(fixtures.sort(),i?[0,1,2]:[0]);
    return {id:i,mass:body.getMass(),fixtures,localCenter:xy(body.getLocalCenter())};
  });
  const joints=sim.joints.map(({joint},i)=>{
    const p=sim.plan.joints[i],a=sim.bodies.indexOf(joint.getBodyA()),b=sim.bodies.indexOf(joint.getBodyB());
    assert.equal(p.parent,a);assert.equal(p.child,b);near(joint.getLowerLimit(),p.lower);near(joint.getUpperLimit(),p.upper);
    const la=xy(joint.getLocalAnchorA()),lb=xy(joint.getLocalAnchorB());
    for(const [id,local] of [[a,la],[b,lb]]){
      const q=sim.plan.parts[id],dx=p.x-q.x,dy=p.y-q.y;
      near(local[0],Math.cos(q.angle)*dx+Math.sin(q.angle)*dy);near(local[1],-Math.sin(q.angle)*dx+Math.cos(q.angle)*dy);
    }
    return {parent:a,child:b,la,lb,ref:joint.getReferenceAngle(),lower:p.lower,upper:p.upper};
  });
  applyClock(sim,hz);
  return {sim,tags,meta:{cfg,terrain,bodies,joints}};
}
// k0 must use the original constructor; all other placements the parametrized copy.
export function build(name,hz,iterations,e,placement){
  return placement==='k0'?construct(name,hz,iterations,e):constructE1(name,hz,iterations,e,placement);
}
