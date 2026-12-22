"""Pure analysis of authenticated AB21 files. Run from the restored project root."""
import csv,gzip,hashlib,io,itertools,json,math,sys
from collections import Counter
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'dev21-review'))
from assessment import R,extents
from analyze import read,P,Shape,Pose,fixture_distance
from retention import loads
ORDER='posture geometry empty location normal proximity impulse qualifying'.split()
# Independent reviewer table: qualifying, empty, location, impulse, longest, suffix, min rear rounded.
REF={
'd0-g3-05-B':(256,187,0,37,171,0,.33502),'d0-g3-05-C':(260,202,0,18,176,0,.33121),
'd0-g4-02-B':(147,122,189,22,66,0,.45174),'d0-g4-02-C':(152,119,186,23,75,0,.45787),
'd1-g3-05-B':(289,129,0,62,112,47,.32725),'d1-g3-05-C':(256,185,8,31,179,0,.32298),
'd1-g4-02-A':(123,49,52,16,73,0,.46667),'d1-g4-02-B':(228,103,116,33,179,0,.46410),
'd1-g4-02-C':(200,101,155,24,95,0,.45634)}
def save(path,obj):path.write_text(json.dumps(obj,indent=2,sort_keys=True,allow_nan=False)+'\n')
def table(path,rows):
    rows=iter(rows);first=next(rows)
    with path.open('wb') as f,gzip.GzipFile(filename='',mode='wb',fileobj=f,mtime=0,compresslevel=3) as gz,io.TextIOWrapper(gz,encoding='utf8',newline='') as s:
        w=csv.DictWriter(s,fieldnames=first);w.writeheader();w.writerow(first);w.writerows(rows)
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def verify():
    manifest=R/'SHA256SUMS';lines=manifest.read_text().splitlines()
    assert len(lines)==275
    for line in lines:
        h,n=line.split('  ',1);assert digest(Path(n))==h,n
def audit(d,out):
    slot=d.name;claim=read(d,'claim.json');h=claim['hz'];n=14*h;start=4*h
    r=read(d,'result.json');eligible=r['rank'] is not None
    rear,front,b=extents(d);cx=b[:,0,0];angle=np.arctan2(np.sin(b[:,0,2]),np.cos(b[:,0,2]))
    upright=np.abs(angle)<=math.pi/3+1e-10;approach=(front>=1.90-1e-10)&(cx>=1.-1e-10)
    counts=np.fromfile(d/'counts.u16',dtype='<u2');buf=(d/'points.bin').read_bytes()
    assert len(counts)==n and len(rear)==n+1 and len(buf)==P.size*int(sum(map(int,counts)))
    plan=read(Path('release-v035-dev18'),'static.json')[claim['design']]['plan']
    mass=plan['totalMass'];shapes=[Shape(p['kind'],p['length'],p['width']) for p in plan['parts']]
    mass_dt=mass*9.81/h
    step_rows=[];runs=[];episodes=[];last={};streak=0;rolling=[];categories=[];force=[];index=int(counts[:start].sum());geomsteps=0
    for k in range(start+1,n+1):
        begin=index;points=[];located=normal=prox=0;imp=0.;floor=crest=other=side=0
        for _ in range(counts[k-1]):
            cid,key,j,sub,tr,flip,ix,solved,manifold,x,y,nx,ny,ox,oy,a,N,T=P.unpack_from(buf,P.size*index);index+=1
            assert 0<=ix<solved<=manifold<=2 and tr in (0,1) and 0<=sub<=(2 if j else 0)
            dist=fixture_distance(shapes[j],Pose(ox,oy,a),x,y,('box','proximal','distal')[sub])
            top=tr==1 and 2<=x<=2.4 and abs(y-.1)<=.025
            loc=(tr==0 and abs(y)<=.025) or top
            ok=loc and ny>=.9 and dist<=.025
            floor+=int(tr==0);crest+=int(top);other+=int(tr==1 and not top);side+=int(tr==1 and N>0 and abs(nx)>=.9)
            located+=int(loc);normal+=int(loc and ny>=.9);prox+=int(ok)
            if ok:imp+=N*ny
            points.append(((cid,key),('floor','crest')[tr],x,y,nx,ny,N,dist))
            ident=(cid,key,j,sub,tr)
            if ident not in last or last[ident]['end']!=k-1:
                seg=dict(episode=cid,feature=key,part=j,subfixture=sub,terrain=tr,start=k,end=k);episodes.append(seg);last[ident]=seg
            else:last[ident]['end']=k
        support=loads(points,mass,h);assert support is not None and support[0]==(imp>=.05*mass_dt)
        u=bool(upright[k-1] and upright[k]);g=bool(approach[k-1] and approach[k]);geomsteps+=int(u and g)
        cat=next(name for name,trigger in zip(ORDER,[not u,not g,not points,not located,not normal,not prox,not support[0],True]) if trigger)
        streak=streak+1 if cat=='qualifying' else 0
        if streak==1:runs.append(dict(first=k,last=k,steps=1,seconds=1/h,interruption='deadline'))
        elif streak:runs[-1].update(last=k,steps=streak,seconds=streak/h)
        elif runs and runs[-1]['last']==k-1:runs[-1]['interruption']=cat
        categories.append(cat);force.append(imp/mass_dt)
        step_rows.append(dict(k=k,reason=cat,point_index=begin,point_count=index-begin,floor_points=floor,crest_position_points=crest,other_obstacle_points=other,side_proxy_points=side,
            Iup_Ns=imp,normalized_Iup=force[-1],rear_m=rear[k],front_m=front[k],chassis_x_m=cx[k],chassis_angle_rad=angle[k],suffix_steps=streak))
        if k>n-h//2:rolling.append(dict(k=k,time_s=k/h,suffix_s=streak/h,prior_100ms_occupancy=categories[-h//10:].count('qualifying')/(h//10)))
    assert index*P.size==len(buf)
    table(out/(slot+'-steps.csv.gz'),step_rows);table(out/(slot+'-episodes.csv.gz'),episodes);table(out/(slot+'-phase.csv.gz'),rolling)
    tail=step_rows[-h//2:];rc=Counter(v['reason'] for v in tail);tc={k:rc[k] for k in ORDER}
    longest=max([min(v['last'],n)-max(v['first'],n-h//2+1)+1 for v in runs]+[0]);suffix=min(h//2,streak)
    if eligible:
        assert tuple(tc[k] for k in ('qualifying','empty','location','impulse'))+(longest,suffix)==REF[slot][:6],slot
        assert sum(tc[k] for k in ('geometry','posture','normal','proximity'))==0
        assert all(row['floor_points']==0 for row in tail if row['reason']=='location')
    arr=rear[-h//2-1:];mn=arr.min()
    if eligible:assert abs(mn-REF[slot][6])<.000005001
    obs=dict(rear_min_m=mn,rear_mean_m=arr.mean(),rear_max_m=arr.max(),rear_end_m=rear[-1],rear_start_m=rear[start],
             rear_min_gain_m=mn-rear[start],rear_end_gain_m=rear[-1]-rear[start],front_end_m=front[-1],chassis_end_m=cx[-1],
             span_end_m=front[-1]-rear[-1],span_start_m=front[start]-rear[start],terminal_occupancy=tc['qualifying']/(h//2),
             terminal_longest_s=longest/h,terminal_suffix_s=suffix/h,scored_occupancy=categories.count('qualifying')/(10*h),
             scored_longest_s=max((v['seconds'] for v in runs),default=0))
    mask=np.flatnonzero((upright&approach)[start:])
    return dict(slot=slot,hz=h,eligible=eligible,eligibility=r['eligibility'],original_rank=r['rank'],outcome=r['outcome'],observables=obs,
        first_M1_s=(start+int(mask[0]))/h if len(mask) else None,M1_step_seconds=geomsteps/h,run_count=len(runs),runs=runs,
        scored_counts=dict(Counter(categories)),terminal_counts=tc,terminal_longest_steps=longest,terminal_suffix_steps=suffix,
        final_reason=categories[-1],penultimate_reason=categories[-2],last_run=runs[-1] if runs else None,
        phase_passing_endpoints=sum(v['suffix_s']>=.1 for v in rolling),terminal_location_with_side_proxy=sum(v['side_proxy_points']>0 for v in tail if v['reason']=='location'),
        impulse_quantiles_scored=np.quantile(force,[0,.25,.5,.75,.95,1]).tolist(),impulse_quantiles_terminal=np.quantile(force[-h//2:],[0,.25,.5,.75,.95,1]).tolist(),
        formula_M1_unclipped=(rear[-1]-2)/.42,formula_M1_clipped=float(np.clip((rear[-1]-2)/.42,0,1)),
        M1_suppressed=(r['supported_retained']!=r['geometric_retained']) if eligible else None)
def main(out):
    verify();out.mkdir(exist_ok=False,parents=True)
    data={d.name:audit(d,out) for d in sorted((R/'worlds').iterdir())}
    pairs=[]
    def compare(l,r,kind):
        a,b=data[l],data[r];ok=a['eligible'] and b['eligible']
        pairs.append(dict(kind=kind,left=l,right=r,eligible=ok,excluded=[v['slot'] for v in (a,b) if not v['eligible']],
            right_minus_left={k:b['observables'][k]-a['observables'][k] for k in a['observables']} if ok else None))
    for draw,g,arms in itertools.product((0,1),('g3-05','g4-02'),('AB','BC')):
        base=f'd{draw}-{g}-';compare(base+arms[0],base+arms[1],arms)
    for draw,arm in itertools.product((0,1),'ABC'):compare(f'd{draw}-g3-05-{arm}',f'd{draw}-g4-02-{arm}','G4-G3')
    old=read(R,'assessment.json')
    cross=[{k:w[k] for k in ('slot','signed_displacement_m','eligibility','qualifying_suffix_s','min_ground_m','rank','geometric_retained')} for w in old['worlds'] if w['slot'].startswith('d0-g4')]
    save(out/'coarse.json',dict(worlds=cross,contrasts=[p for p in old['contrasts'] if p['left'].startswith('d0-g4')]))
    save(out/'worlds.json',data);save(out/'pairs.json',pairs);verify()
    print('275 parent entries verified before and after; 12 archived worlds; all 9 independent row counts, run maxima, deadline suffixes and rounded rear minima reproduced.')
if __name__=='__main__':main(Path(sys.argv[1]))
