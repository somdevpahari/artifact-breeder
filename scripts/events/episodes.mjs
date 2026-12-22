// Half-open physical-time episodes. A short zero-load touch remains in the raw
// history. Load matching below uses a per-run weight-normalized resolution floor.
export function intervalRecorder(){
 const active=new Map(),episodes=[];
 function observe(key,start,end,normal=0,tangent=0){
   let e=active.get(key);
   if(!e||e.end!==start){
     e={key,start,end,normal:0,tangent:0};active.set(key,e);episodes.push(e);
   }
   e.end=end;e.normal+=normal;e.tangent+=tangent;
 }
 return {observe,episodes};
}
export function wrapped(a){return Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));}

// Earliest compatible same-key event first (monotone per key). End times
// and load are independently tested, so matching onsets cannot mask duration changes.
export function match(left,right,tolerance){
 const sort=events=>events.slice().sort((a,b)=>a.key.localeCompare(b.key)||a.start-b.start);
 const a=sort(left),b=sort(right),paired=[],unpaired=[];
 let i=0,j=0;
 while(i<a.length&&j<b.length){
   const x=a[i],y=b[j],key=x.key.localeCompare(y.key);
   if(!key&&Math.abs(x.start-y.start)<=tolerance+1e-12){paired.push([x,y]);i++;j++;}
   else if(key<0||(!key&&x.start<y.start)){unpaired.push(x);i++;}
   else {unpaired.push(y);j++;}
 }
 unpaired.push(...a.slice(i),...b.slice(j));
 let maxEnd=0,maxDuration=0,maxStart=0,orderReversals=0;
 for(const [x,y] of paired){
   maxStart=Math.max(maxStart,Math.abs(x.start-y.start));maxEnd=Math.max(maxEnd,Math.abs(x.end-y.end));
   maxDuration=Math.max(maxDuration,Math.abs((x.end-x.start)-(y.end-y.start)));
 }
 const ordered=paired.slice().sort((a,b)=>a[0].start-b[0].start);
 let closeReversals=0;
 // Later starts farther than 2*tolerance cannot cross under this matching.
 // Look over every potential crossing, including nonadjacent events.
 for(let k=0;k<ordered.length;k++)for(let q=k+1;q<ordered.length;q++){
   const before=ordered[q][0].start-ordered[k][0].start;
   if(before>2*tolerance+1e-12)break;
   const after=ordered[k][1].start-ordered[q][1].start;
   if(before<=1e-12||after<=1e-12)continue;
   if(Math.max(before,after)>tolerance+1e-12)orderReversals++;
   else closeReversals++;
 }
 const mismatch=field=>unpaired.reduce((s,e)=>s+e[field],0)+paired.reduce((s,[x,y])=>s+Math.abs(x[field]-y[field]),0);
 return {matched:paired.length,unmatched:unpaired.length,maxStart,maxEnd,maxDuration,orderReversals,closeReversals,
   normalImpulseDifference:mismatch('normal'),frictionImpulseDifference:mismatch('tangent')};
}
export function reliability(a,b,pose,contact,mode){
 if(!a?.metrics||!b?.metrics||!pose||!contact||!mode)return {status:'INCONCLUSIVE'};
 for(const row of [contact,mode]){
   if(!Number.isSafeInteger(row.unmatched)||row.unmatched<0||
     !Number.isSafeInteger(row.orderReversals)||row.orderReversals<0||
     !Number.isFinite(row.tolerance)||row.tolerance<0||!Number.isFinite(row.maxEnd)||row.maxEnd<0)
     return {status:'INCONCLUSIVE'};
 }
 const nums=[a.fitness,b.fitness,a.metrics.distance,b.metrics.distance,pose.position,pose.angle,pose.joint,
   contact.normalFraction,contact.frictionFraction,contact.maxEnd,contact.maxDuration];
 if(!a.metrics.valid||!b.metrics.valid||!pose.complete||!nums.every(Number.isFinite)||nums.slice(4).some(n=>n<0))return {status:'INCONCLUSIVE'};
 const distance=Math.abs(a.metrics.distance-b.metrics.distance)<=Math.max(.1,.1*Math.abs(b.metrics.distance));
 const fitness=Math.abs(a.fitness-b.fitness)<=Math.max(.1,.1*Math.abs(b.fitness));
 const trajectory=pose.position<=.001&&pose.angle<=.01&&pose.joint<=.01;
 const events=contact.normalFraction<=.05&&contact.frictionFraction<=.05&&contact.unmatched===0&&
   contact.orderReversals===0&&contact.maxEnd<=contact.tolerance+1e-12&&contact.maxDuration<=2*contact.tolerance+1e-12;
 const modes=mode.unmatched===0&&mode.maxEnd<=mode.tolerance+1e-12&&mode.orderReversals===0;
 const status=!distance||!fitness?'ENDPOINT_SENSITIVE':!trajectory?'ENDPOINT_ONLY':!events||!modes?'EVENT_HISTORY_SENSITIVE':'CONSISTENT_ON_PAIR';
 return {status,distance,fitness,trajectory,events,modes};
}
