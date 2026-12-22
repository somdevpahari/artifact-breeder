from pathlib import Path
import json,math,struct,sys
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'obstacle'))
from geometry import Shape,Pose,extent,gap,fixture_distance
from retention import rank,measure
P=struct.Struct('<Ii7Bx9d')
WIDTH=64
def read(d,n):return json.loads((d/n).read_bytes())
def raw(d,n):return np.fromfile(d/n,dtype='<f8').reshape(-1,WIDTH)
def geometry(parts,poses):
    extrema=[extent(s,p) for s,p in zip(parts,poses,strict=True)]
    return max(e[2] for e in extrema),min(e[0] for e in extrema),min(e[1] for e in extrema),[gap(s,p,(2.,0.,2.4,.1)) for s,p in zip(parts,poses)]
def geomlevel(front,rear,cx,up):
    if not up:return 0
    eps=1e-10
    if rear+eps>=3.02:return 3
    if rear+eps>=2.42:return 2
    return int(front+eps>=1.9 and cx+eps>=1)
def topology(meta,plan,poses,joints):
    gapmax=over=0.
    for i,(m,j) in enumerate(zip(meta['joints'],plan['joints'],strict=True)):
        assert (m['parent'],m['child'])==(j['parent'],j['child'])
        ends=[]
        for ix,loc in ((j['parent'],m['la']),(j['child'],m['lb'])):
            x,y,a=poses[:,ix,:3].T
            ends.append(np.stack([x+np.cos(a)*loc[0]-np.sin(a)*loc[1],y+np.sin(a)*loc[0]+np.cos(a)*loc[1]],axis=1))
        sep=np.linalg.norm(ends[0]-ends[1],axis=1)
        angle=poses[:,j['child'],2]-poses[:,j['parent'],2]-m['ref']
        np.testing.assert_allclose(sep,joints[:,i,0],atol=1e-10,rtol=0)
        np.testing.assert_allclose(angle,joints[:,i,1],atol=1e-10,rtol=0)
        gapmax=max(gapmax,float(sep.max()));over=max(over,float((angle-j['upper']).max()),float((j['lower']-angle).max()))
    return gapmax,over
def analyze(d):
    claim=read(d,'claim.json');h=claim['hz'];meta=read(d,'assembly.json');m=read(d,'metrics.json')
    p=read(Path('release-v035-dev18'),'static.json')[claim['design']]['plan']
    shapes=[Shape(s['kind'],s['length'],s['width']) for s in p['parts']]
    mass=p['totalMass'];q=raw(d,'endpoints.f64');n=len(q)-1
    assert np.isfinite(q).all() and n==m['steps']
    assert np.array_equal(q[:,0],np.arange(n+1)) and np.array_equal(q[:,1],q[:,0]>4*h)
    assert np.array_equal(raw(d,'sparse.f64'),q[::h//120])
    assert not np.any(q[:-1,2]) and bool(q[-1,2])==bool(m['metrics']['dqReason'])
    counts=np.fromfile(d/'counts.u16',dtype='<u2');buf=(d/'points.bin').read_bytes()
    assert len(counts)==n and max(counts,default=0)<=44 and len(buf)==int(counts.sum())*P.size
    poses=q[:,3:39].reshape(-1,6,6);js=q[:,39:].reshape(-1,5,5)
    sep,over=topology(meta,p,poses,js)
    if h==960:assert np.array_equal(js[2::2,:,2],js[1:-1:2,:,2])
    masses=np.array([b['mass'] for b in meta['bodies']])
    np.testing.assert_allclose(masses,[a['mass'] for a in p['parts']],atol=1e-11,rtol=0)
    com=poses[:,:,0]@masses/masses.sum()
    groups=[];history=[];offset=0;normals={};transitions=0
    for k,count in enumerate(counts,1):
        points=[];signature=[];seen=set()
        for _ in range(count):
            cid,key,j,sub,tr,flip,ix,solved,manifold,x,y,nx,ny,ox,oy,ang,N,T=P.unpack_from(buf,offset);offset+=P.size
            assert 0<=ix<solved<=manifold<=2 and sub in meta['bodies'][j]['fixtures'] and tr in (0,1)
            assert (cid,key) not in seen and math.isfinite(T) and math.isfinite(N) and N>=0 and abs(math.hypot(nx,ny)-1)<1e-8
            seen.add((cid,key));tag=(tr,j,sub);signature.append(tag)
            if tag in normals and nx*normals[tag][0]+ny*normals[tag][1]<.8:transitions+=1
            normals[tag]=(nx,ny)
            prox=fixture_distance(shapes[j],Pose(ox,oy,ang),x,y,('box','proximal','distal')[sub])
            points.append(((cid,key),('floor','crest')[tr],x,y,nx,ny,N,prox))
        history.append(sorted(set(signature)))
        if k>int(13.5*h):groups.append(points)
    geom=[];warn=0;near=0
    delta=np.linalg.norm(np.diff(poses[:,:,:2],axis=0),axis=2)
    rot=np.abs(np.diff(poses[:,:,2],axis=0))
    radii=np.array([(s.length+s.width)/2 for s in shapes])
    last=None
    for k,row in enumerate(poses):
        front,rear,bottom,gaps=geometry(shapes,[Pose(*v[:3]) for v in row])
        if last is not None:
            close=np.minimum(last,gaps)<=.025
            near+=int(np.any(close))
            swept=delta[k-1]+radii*rot[k-1]
            leap=(np.minimum(poses[k-1,:,0],row[:,0])<2)&(np.maximum(poses[k-1,:,0],row[:,0])>2.4)&(np.minimum(poses[k-1,:,1],row[:,1])-radii<.1)
            warn+=int(np.any((close&(swept>=.10))|leap))
        geom.append((front,rear,bottom,min(gaps)));last=gaps
    g=np.array(geom);start=4*h;end=14*h
    up=np.abs(np.arctan2(np.sin(poses[:,0,2]),np.cos(poses[:,0,2])))<=math.pi/3+1e-10
    levels=[geomlevel(v[0],v[1],float(row[0,0]),u) for v,row,u in zip(g,poses,up)]
    achieved=max(levels[start:],default=0);ret=levels[-1]
    gt=None if n<=start else float(np.mean(up[start+1:]))
    reason=[]
    if not m['metrics']['valid']:reason.append('numerical_dq')
    if n!=end:reason.append('incomplete')
    if sep>.020+1e-10:reason.append('joint_separation')
    if max(g[0,0],g[min(start,n),0])>1.98+1e-10:reason.append('origin')
    depth=-g[:,2:].min()
    if depth>.006+1e-10:reason.append('definite_penetration')
    elif depth>.002+1e-10:reason.append('unresolved_geometry')
    if warn:reason.append('suspect_sweep')
    if gt is not None and (gt+1e-10<.90 or not np.all(up[-h//2-1:])):reason.append('posture')
    within=(min((g[-1,0]-g[min(start,n),0])/1.9,poses[-1,0,0]-poses[min(start,n),0,0]) if ret==0 else
            (g[-1,1]-2)/.42 if ret==1 else (g[-1,1]-2.42)/.60 if ret==2 else 0)
    hold=measure(levels[-h//2-1:],groups,mass,h,float(within),not reason) if n==end else None
    if hold is None:reason.append('missing_terminal')
    clear=bool(n==end and min(levels[-h//2-1:])>=3)
    support=bool(hold and hold['suffix_steps'][2]==h//2)
    outcome=('PASS_STEP_RESOLVED' if not reason and hold and hold['success'] else 'FAIL' if
        any(r in reason for r in ('numerical_dq','definite_penetration','posture','origin','joint_separation')) or
        (n==end and (not clear or hold is not None and not support)) else 'UNRESOLVED')
    first=[next((k/h for k in range(start,n+1) if levels[k]>=i),None) for i in (1,2,3)]
    return dict(slot=claim['slot'],valid=m['metrics']['valid'],structure=True,coverage=n==end,assembly_max_gap_m=sep,
        max_limit_overshoot_rad=over,initial_front_m=g[0,0],score_start_front_m=g[min(start,n),0],
        signed_displacement_m=float(com[-1]-com[min(start,n)]),front_m=g[-1,0],rear_m=g[-1,1],min_ground_m=g[:,2].min(),
        min_obstacle_m=g[:,3].min(),upright_fraction=gt,geometric_achieved=4 if outcome.startswith('PASS') else achieved,
        geometric_retained=4 if outcome.startswith('PASS') else ret,first_s=first+[14 if outcome.startswith('PASS') else None],
        supported_retained=hold['supported'] if hold and not reason else None,qualifying_suffix_s=hold['suffix_steps'][2]/h if hold else None,
        rank=rank(hold,achieved,not reason),eligibility=reason or ['eligible'],outcome=outcome,finish=clear,full_support=support,
        energy_J=m['metrics']['energy'],max_step_translation_m=float(delta.max()),max_step_rotation_rad=float(rot.max()),near_steps=near,
        suspicious_steps=warn,normal_transitions=transitions,solved_points=int(counts.sum()),passive_checks=m['checks'],
        contact_steps=sum(bool(v) for v in history),sparse_contact_sets=history[h//120-1::h//120])
if __name__=='__main__':print(json.dumps(analyze(Path(sys.argv[1])),sort_keys=True,allow_nan=False))
