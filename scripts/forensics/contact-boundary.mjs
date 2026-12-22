import assert from 'node:assert/strict';
import {Manifold,CollidePolygonCircle,CollidePolygons} from 'planck';
import {panel,simulate,fixtureIDs,read,output,save} from './common.mjs';
function touching(s,id,ids){
 for(let c=s.world.getContactList();c;c=c.getNext()){
   if(c.isTouching() && [ids.get(c.getFixtureA()),ids.get(c.getFixtureB())].includes(id)){
     const m=c.getManifold();return m.points.slice(0,m.pointCount).map(q=>q.normalImpulse);
   }
 }
 return [];
}
for(const p of panel){
 const first=read(output+'/onset-'+p.id+'.json.gz').first.contactPairs;
 const pairs=first.states.map(s=>s.contacts.filter(c=>c.touching).map(c=>c.pair.find(v=>v!=='g0')));
 const changed=[...new Set(pairs.flat())].filter(id=>pairs[0].includes(id)!==pairs[1].includes(id));
 const sims=[256,512].map(velocityIterations=>simulate(p,{velocityIterations}));
 const maps=sims.map(fixtureIDs);
 for(const s of sims)while(s.steps<first.step-1)s.step();
 const rows=[];
 for(const id of changed){
   const fs=maps.map(m=>[...m].find(([,value])=>value===id)[0]);
   const shape=fs[0].getShape(),g=sims[0].ground.getFixtureList(),ground=g.getShape(),gxf=sims[0].ground.getTransform();
   const poses=fs.map(f=>{const t=f.getBody().getTransform();return {p:{x:t.p.x,y:t.p.y},q:{s:t.q.s,c:t.q.c}};});
   const queries=[];
   for(const centerFrom of [0,1])for(const orientationFrom of [0,1]){
     const xf={p:poses[centerFrom].p,q:poses[orientationFrom].q}, m=new Manifold();
     const circle=fs[0].getType()==='circle';
     (circle?CollidePolygonCircle:CollidePolygons)(m,ground,gxf,shape,xf);
     const vertices=circle?[shape.m_p]:shape.m_vertices;
     const low=Math.min(...vertices.map(v=>xf.p.y+xf.q.s*v.x+xf.q.c*v.y));
     queries.push({centerFrom,orientationFrom,faceGap:low-(shape.m_radius+ground.m_radius),pointCount:m.pointCount});
   }
   rows.push({id,shape:fs[0].getType(),fixtureRadius:shape.m_radius,groundSkinRadius:ground.m_radius,poses,queries});
 }
 for(const s of sims)s.step();
 for(const r of rows){
   r.observedImpulses=sims.map((s,i)=>touching(s,r.id,maps[i]));
   for(const i of [0,1])assert.equal(r.queries.find(q=>q.centerFrom===i&&q.orientationFrom===i).pointCount,r.observedImpulses[i].length);
 }
 save('boundary-'+p.id+'.json',{step:first.step,rows,fixtureTypes:[...maps[0]].map(([f,id])=>({id,type:f.getType()}))});
}
