import assert from 'node:assert/strict';
// The only wrapper is installed before solve. Read the velocity arms after Planck initializes them.
export class Observer {
  constructor(tags,emit,passive=false) {
    this.tags=tags; this.emit=emit; this.passive=passive;
    this.installed=new WeakSet(); this.episodes=new WeakMap(); this.pending=new Map();
    this.serial=0; this.checks=0; this.k=0;
  }
  begin(k){assert.equal(this.pending.size,0);this.k=k;this.reported=new Set();}
  ended(c){this.episodes.delete(c);}
  snapshot(c) {
    const bodies=[c.getFixtureA().getBody(),c.getFixtureB().getBody()];
    return bodies.flatMap(b=>[b.c_position.c.x,b.c_position.c.y,b.c_position.a,
      b.c_velocity.v.x,b.c_velocity.v.y,b.c_velocity.w,b.getPosition().x,b.getPosition().y,b.getAngle()])
      .concat(c.v_pointCount,c.v_normal.x,c.v_normal.y,...c.v_points.flatMap(p=>[p.normalImpulse,p.tangentImpulse,p.rA.x,p.rA.y,p.rB.x,p.rB.y]));
  }
  read(c,fn){
    const before=this.passive?this.snapshot(c):null;
    const value=fn();
    if(before){assert.deepEqual(this.snapshot(c),before);this.checks++;}
    return value;
  }
  install(c){
    if(this.installed.has(c))return;
    this.installed.add(c);
    const original=c.initVelocityConstraint, observer=this;
    c.initVelocityConstraint=function(...args){
      const result=original.apply(this,args);
      observer.read(this,()=>observer.capture(this));
      return result;
    };
  }
  capture(c){
    assert(this.k>0 && !this.pending.has(c));
    const fa=c.getFixtureA(),fb=c.getFixtureB(), a=this.tags.get(fa),b=this.tags.get(fb);
    assert(a && b && (a.terrain!==undefined)!==(b.terrain!==undefined));
    const sign=a.terrain!==undefined?1:-1, org=sign===1?b:a,terrain=sign===1?a:b;
    const body=(sign===1?fb:fa).getBody(), center=body.c_position.c,angle=body.c_position.a;
    const lc=body.getLocalCenter(),cs=Math.cos(angle),sn=Math.sin(angle);
    let episode=this.episodes.get(c);
    if(!episode || episode.fa!==fa || episode.fb!==fb){
      episode={id:++this.serial,fa,fb};this.episodes.set(c,episode);
    }
    const count=c.v_pointCount,manifold=c.getManifold();assert(count>=1 && count<=manifold.pointCount && manifold.pointCount<=2);
    const rows=[];
    for(let i=0;i<count;i++){
      const arm=sign===1?c.v_points[i].rB:c.v_points[i].rA;
      rows.push({id:episode.id,key:manifold.points[i].id.key,part:org.part,sub:org.sub,terrain:terrain.terrain,
        flip:Number(sign<0),i,count,total:manifold.pointCount,x:center.x+arm.x,y:center.y+arm.y,
        nx:sign*c.v_normal.x,ny:sign*c.v_normal.y,ox:center.x-cs*lc.x+sn*lc.y,
        oy:center.y-sn*lc.x-cs*lc.y,angle});
    }
    this.pending.set(c,rows);
  }
  report(c,impulse){
    this.read(c,()=>{
      assert(impulse.contact===c && this.pending.has(c) && !this.reported.has(c));
      const rows=this.pending.get(c);assert.equal(rows.length,c.v_pointCount);
      for(const row of rows){
        const p=c.v_points[row.i];this.emit({...row,N:p.normalImpulse,T:p.tangentImpulse});
      }
      this.reported.add(c);this.pending.delete(c);
    });
  }
  end(){assert.equal(this.pending.size,0);}
}
