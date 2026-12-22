"""Prospective 22-P1 read-only assessment, after the frozen AB21 mission assessment."""
from collections import Counter
from math import isfinite, pi
from pathlib import Path
import sys
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'dev21-review'))
from assessment import extents, terminal
from analyze import read, P, Shape, Pose, fixture_distance, raw
from retention import loads

def aggregate(hz, initial, rear, qualified, eligible, outcome):
    if (hz not in (480,960) or type(eligible) is not bool or
        len(rear)!=hz//2+1 or len(qualified)!=hz//2 or
        not all(type(v) is bool for v in qualified) or
        not all(isinstance(v,(int,float)) and type(v) is not bool and isfinite(v) for v in [initial,*rear])):
        raise ValueError('Incomplete or malformed terminal evidence')
    if eligible and outcome not in ('PASS_STEP_RESOLVED','FAIL'):
        raise ValueError('Unknown eligible mission status')
    a=min(1.,max(0.,(min(rear)-initial)/3.020))
    o=sum(qualified)/len(qualified)
    return dict(A=a,O=o,S=a*o if eligible and outcome=='FAIL' else None,
        rank=([1,0] if outcome=='PASS_STEP_RESOLVED' else [0,a*o]) if eligible else None)

def world(d,mission):
    c=read(d,'claim.json');h=c['hz'];n=14*h
    snapshot={k:v for k,v in mission.items() if k!='sparse_contact_sets'}
    if not mission['coverage']:
        return dict(mission=snapshot,rank=None,A=None,O=None,S=None)
    rear,front,b=extents(d)
    assert len(rear)==n+1
    plan=read(Path('release-v035-dev18'),'static.json')[c['design']]['plan']
    shapes=[Shape(s['kind'],s['length'],s['width']) for s in plan['parts']]
    counts=np.fromfile(d/'counts.u16',dtype='<u2');buf=(d/'points.bin').read_bytes()
    k0=n-h//2
    offset=int(counts[:k0].sum())*P.size
    angle=b[:,0,2]
    upright=np.abs(np.arctan2(np.sin(angle),np.cos(angle)))<=pi/3+1e-10
    approach=(front>=1.9-1e-10)&(b[:,0,0]>=1.-1e-10)
    mask=[];reasons=Counter()
    for k in range(k0+1,n+1):
        pts=[];location=normal=proximity=False
        for _ in range(counts[k-1]):
            cid,key,j,sub,tr,flip,ix,solved,man,x,y,nx,ny,ox,oy,ang,N,T=P.unpack_from(buf,offset);offset+=P.size
            dist=fixture_distance(shapes[j],Pose(ox,oy,ang),x,y,('box','proximal','distal')[sub])
            loc=(tr==0 and abs(y)<=.025) or (tr==1 and 2<=x<=2.4 and abs(y-.10)<=.025)
            location|=loc;normal|=loc and ny>=.90;proximity|=loc and ny>=.90 and dist<=.025
            pts.append(((cid,key),('floor','crest')[tr],x,y,nx,ny,N,dist))
        load=loads(pts,plan['totalMass'],h)
        if load is None:raise ValueError('Invalid solved support record')
        causes=[('posture',not all(upright[k-1:k+1])),('geometry',not all(approach[k-1:k+1])),
                ('empty',not pts),('location',not location),('normal',not normal),
                ('proximity',not proximity),('impulse',not load[0]),('qualifying',True)]
        reason=next(s for s,test in causes if test)
        mask.append(reason=='qualifying');reasons[reason]+=1
    assert offset==len(buf)
    support=terminal(d)
    assert sum(mask)==support['qualifying_steps'][0]
    eligible=mission['eligibility']==['eligible'];assert eligible==(mission['rank'] is not None)
    initial=float(rear[4*h]);w=rear[k0:]
    return dict(**aggregate(h,initial,w.tolist(),mask,eligible,mission['outcome']),
        slot=c['slot'],mission=snapshot,qualifying=sum(mask),terminal_steps=h//2,
        categories=dict(reasons),rear_start_m=initial,rear_min_m=float(w.min()),rear_mean_m=float(w.mean()),rear_end_m=float(w[-1]),
        retained_gain_m=float(w.min()-initial),chassis_translation_m=float(b[-1,0,0]-b[4*h,0,0]),
        span_spawn_m=float(front[0]-rear[0]),span_start_m=float(front[4*h]-initial),span_end_m=float(front[-1]-rear[-1]),
        support=support,steps=n,frames=len(raw(d,'sparse.f64')))

def discrimination(scores):
    g3a,g3b,g4a,g4b=scores
    da=g4a-g3a;db=g4b-g3b;e3=g3b-g3a;e4=g4b-g4a
    l=min(abs(da),abs(db));e=max(abs(e3),abs(e4))
    winner=lambda x:'G4' if x>0 else 'G3' if x<0 else 'tie'
    return dict(D_A=da,D_B=db,change_G3=e3,change_G4=e4,L=l,E=e,margin=l-e,
                winner_A=winner(da),winner_B=winner(db),passed=da!=0 and db!=0 and winner(da)==winner(db) and l>e)

def assess(rows):
    assert len(rows)==8
    draws=[]
    for i in (0,1):
        block=rows[4*i:4*i+4]
        excluded=[r['mission']['slot'] for r in block if r['rank'] is None]
        successes=[r['mission']['slot'] for r in block if r['mission']['outcome']=='PASS_STEP_RESOLVED']
        stable=all(block[j]['mission']['outcome']==block[j+1]['mission']['outcome'] for j in (0,2))
        gate=None if excluded or successes else discrimination([r['S'] for r in block])
        draws.append(dict(draw=i,excluded=excluded,successes=successes,matched_status=stable,gate=gate))
    return dict(draws=draws,decision='A' if all(x['matched_status'] and x['gate'] and x['gate']['passed'] for x in draws) else 'B')

def trajectory(d1,d2):
    a,b=[raw(d,'sparse.f64')[:,3:39].reshape(-1,6,6) for d in (d1,d2)]
    delta=np.linalg.norm(b[:,:,:2]-a[:,:,:2],axis=2)
    ca,cb=[read(d,'result.json')['sparse_contact_sets'] for d in (d1,d2)]
    return dict(left=d1.name,right=d2.name,max_body_offset_m=float(delta.max()),
        deadline_max_offset_m=float(delta[-1].max()),different_contact_sets=sum(x!=y for x,y in zip(ca,cb,strict=True)),aligned_contact_samples=len(ca))
