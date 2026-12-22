"""Descriptive paired analyses of archived observations. No solver or controller."""
import itertools,json,math,sys
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'dev21'))
from analyze import P,Shape,Pose,raw,fixture_distance,read
from retention import loads
R=Path('release-v035-dev21')
def extents(d):
    claim=read(d,'claim.json')
    p=read(Path('release-v035-dev18'),'static.json')[claim['design']]['plan']['parts']
    rows=raw(d,'endpoints.f64');b=rows[:,3:39].reshape(-1,6,6)
    dx=np.column_stack([np.abs(np.cos(b[:,i,2]))*s['length']/2+
            (np.abs(np.sin(b[:,i,2])) if s['kind']=='chassis' else 1)*s['width']/2 for i,s in enumerate(p)])
    return (b[:,:,0]-dx).min(axis=1),(b[:,:,0]+dx).max(axis=1),b
def terminal(d):
    claim=read(d,'claim.json');h=claim['hz'];n=h//2
    rear,front,b=extents(d);q=b[-n-1:]
    up=np.abs(np.arctan2(np.sin(q[:,0,2]),np.cos(q[:,0,2])))<=math.pi/3+1e-10
    predicates=[up&(front[-n-1:]>=1.9-1e-10)&(q[:,0,0]>=1.-1e-10),
                up&(rear[-n-1:]>=2.42-1e-10),up&(rear[-n-1:]>=3.02-1e-10)]
    plan=read(Path('release-v035-dev18'),'static.json')[claim['design']]['plan']
    shapes=[Shape(v['kind'],v['length'],v['width']) for v in plan['parts']]
    counts=np.fromfile(d/'counts.u16',dtype='<u2');buf=(d/'points.bin').read_bytes()
    offset=P.size*int(counts[:-n].sum());runs=[0]*3;good=[0]*3;support=[0]*3
    for k,count in enumerate(counts[-n:]):
        points=[]
        for _ in range(count):
            cid,key,j,sub,tr,flip,ix,solved,manifold,x,y,nx,ny,ox,oy,ang,N,T=P.unpack_from(buf,offset);offset+=P.size
            distance=fixture_distance(shapes[j],Pose(ox,oy,ang),x,y,('box','proximal','distal')[sub])
            points.append(((cid,key),('floor','crest')[tr],x,y,nx,ny,N,distance))
        loaded=loads(points,plan['totalMass'],h)
        assert loaded is not None
        for i,mask in enumerate(predicates):
            ok=loaded[i] and mask[k] and mask[k+1];good[i]+=int(ok);support[i]+=int(loaded[i]);runs[i]=runs[i]+1 if ok else 0
    assert offset==len(buf)
    return dict(qualifying_steps=good,support_steps=support,consecutive_steps=runs,consecutive_s=[i/h for i in runs])
def suite():
    data={};worlds=[];pairs=[];orders=[]
    for s in read(R,'roster.json')['slots']:
        d=R/'worlds'/s['slot']
        w=read(d,'result.json');data[s['slot']]=w
        summary={k:v for k,v in w.items() if k!='sparse_contact_sets'}
        summary['terminal']=terminal(d)
        assert summary['terminal']['consecutive_s'][2]==summary['qualifying_suffix_s']
        worlds.append(summary)
    for draw,g,(a,b) in itertools.product(range(2),('g3-05','g4-02'),('AB','BC')):
        prefix=f'd{draw}-{g}-';left,right=prefix+a,prefix+b
        l,r=data[left],data[right]
        f,e=[raw(R/'worlds'/s,'sparse.f64')[:,3:39].reshape(-1,6,6) for s in (left,right)]
        delta=np.linalg.norm(f[:,:,:2]-e[:,:,:2],axis=2)
        first=np.flatnonzero(delta.max(axis=1)>.01)
        pairs.append(dict(left=left,right=right,agreement={k:l[k]==r[k] for k in ('outcome','eligibility','geometric_achieved','geometric_retained','supported_retained','rank')},
            difference_right_minus_left={k:r[k]-l[k] for k in ('signed_displacement_m','front_m','rear_m','min_ground_m','min_obstacle_m','qualifying_suffix_s','energy_J','solved_points','suspicious_steps')},
            left_tuple=l['rank'],right_tuple=r['rank'],max_body_center_offset_m=float(delta.max()),
            first_body_offset_over_cm_s=float(first[0]/120) if len(first) else None,
            mismatched_contact_sets=sum(x!=y for x,y in zip(l['sparse_contact_sets'],r['sparse_contact_sets'],strict=True)),
            contact_samples=len(l['sparse_contact_sets'])))
    for draw,arm in itertools.product(range(2),'ABC'):
        a,b=[data[f'd{draw}-{g}-{arm}']['rank'] for g in ('g3-05','g4-02')]
        orders.append(dict(draw=draw,arm=arm,G3=a,G4=b,ordering='incomparable' if None in (a,b) else 'G3' if a>b else 'G4' if b>a else 'tie'))
    return dict(worlds=worlds,contrasts=pairs,design_order=orders)
if __name__=='__main__':print(json.dumps(suite(),indent=2,sort_keys=True))
