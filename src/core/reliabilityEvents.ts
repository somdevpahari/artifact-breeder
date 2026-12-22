import type { Episode } from './reliabilityCapture';
export function eventComparison(a: Episode[], b: Episode[], hz: number, weight: number, duration: number) {
  const tolerance = 2/hz, floor = .01*weight/hz, scale = weight*duration;
  const sorted = (xs: Episode[]) => xs.filter(e => e.normal >= floor).slice().sort((x,y) => x.key.localeCompare(y.key) || x.start-y.start);
  const x=sorted(a), y=sorted(b), matched: [Episode,Episode][] = [], missing: Episode[] = [];
  let i=0, j=0;
  while (i<x.length && j<y.length) {
    const l=x[i], r=y[j], order=l.key.localeCompare(r.key);
    if (!order && Math.abs(l.start-r.start)<=tolerance+1e-12) { matched.push([l,r]); i++; j++; }
    else if (order<0 || (!order && l.start<r.start)) missing.push(x[i++]);
    else missing.push(y[j++]);
  }
  for (;i<x.length;i++) missing.push(x[i]);
  for (;j<y.length;j++) missing.push(y[j]);
  let first: number|null=null, endError=0, durationError=0, onsetError=0, direction=0, reversals=0, normal=0, tangent=0;
  const flag = (t:number) => {first=first===null?t:Math.min(first,t);};
  for(const e of missing) {flag(e.start); normal+=e.normal; tangent+=e.tangent;}
  let unresolvedDirection=false;
  for(const [l,r] of matched) {
    const end=Math.abs(l.end-r.end), span=Math.abs((l.end-l.start)-(r.end-r.start));
    endError=Math.max(endError,end); durationError=Math.max(durationError,span);
    onsetError=Math.max(onsetError,Math.abs(l.start-r.start));
    normal+=Math.abs(l.normal-r.normal); tangent+=Math.abs(l.tangent-r.tangent);
    if (Math.hypot(l.nx,l.ny)<1e-12*l.normal || Math.hypot(r.nx,r.ny)<1e-12*r.normal) unresolvedDirection=true;
    else {
      const angle=Math.abs(Math.atan2(l.nx*r.ny-l.ny*r.nx,l.nx*r.nx+l.ny*r.ny));
      direction=Math.max(direction,angle);
      if(angle>.05) flag(Math.max(l.end,r.end));
    }
    if(end>tolerance+1e-12 || span>2*tolerance+1e-12) flag(Math.min(l.end,r.end));
  }
  matched.sort((l,r)=>l[0].start-r[0].start);
  for(let k=0;k<matched.length;k++) for(let q=k+1;q<matched.length;q++) {
    const left=matched[q][0].start-matched[k][0].start;
    if(left>2*tolerance+1e-12) break;
    const right=matched[k][1].start-matched[q][1].start;
    if(left>1e-12 && right>1e-12 && Math.max(left,right)>tolerance+1e-12) {
      reversals++; flag(Math.min(matched[k][0].start,matched[q][1].start));
    }
  }
  const totalPass=normal/scale<=.05 && tangent/scale<=.05;
  return {status:first!==null || !totalPass?'SENSITIVE':unresolvedDirection?'INCONCLUSIVE':'AGREEMENT',
    firstLocalDifference:first, tolerance, impulseFloor:floor, loaded:[x.length,y.length],matched:matched.length,unmatched:missing.length,
    onsetError,endError,durationError,reversals,maxNormalAngle:unresolvedDirection?null:direction,
    normalImpulseFraction:normal/scale,tangentImpulseFraction:tangent/scale};
}
