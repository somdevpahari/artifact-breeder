"""Read-only traversal contract. A linear certificate is external evidence for synthetic paths."""
from dataclasses import dataclass
from math import hypot,isfinite,pi,remainder
from geometry import Pose,Shape,extent,gap,fixture_distance

@dataclass(frozen=True)
class Design:
    shapes:tuple[Shape,...]
    mass:float
    eligible:bool

@dataclass(frozen=True)
class Point:
    part:int
    fixture:str
    terrain:str
    x:float
    y:float
    nx:float
    ny:float
    impulse:float
    point_id:int

@dataclass(frozen=True)
class Frame:
    step:int
    poses:tuple[Pose,...]

@dataclass(frozen=True)
class Observation:
    hz:int
    stride:int
    frames:list[Frame]
    support:dict[int,list[Point]|None]
    validity:str
    complete:bool
    analytic_linear:bool

def score(spec:dict,design:Design,obs:Observation)->dict:
    parts=design.shapes; hz=obs.hz; fs=obs.frames
    names=('structure','numerical','record','start','interval','geometry','finish','upright','support')
    checks=dict.fromkeys(names,'UNRESOLVED')
    info=dict(first_crossing_endpoint_s=None,min_terminal_clearance_m=None,terminal_suffix_s=0.,
              min_obstacle_gap_m=None,min_ground_gap_m=None,obstacle_touch_endpoints=0,
              upright_fraction=None,supported_finish_steps=0)
    def result(outcome,reason):
        return dict(outcome=outcome,reason=reason,numerical=obs.validity,components=checks,**info)
    checks['structure']='PASS' if design.eligible else 'FAIL'
    if obs.validity=='guard':
        checks['numerical']='FAIL'
        return result('FAIL','numerical_dq')
    if obs.validity!='valid':return result('UNRESOLVED','numerical')
    checks['numerical']='PASS'
    if not obs.complete or hz<=0 or obs.stride<=0:return result('UNRESOLVED','record')
    start=int(spec['settle']*hz); end=int(spec['deadline']*hz); tail=end-spec['sustain']*hz
    if (tail!=int(tail) or any(v%obs.stride for v in (start,end,tail)) or
        [f.step for f in fs]!=list(range(0,end+1,obs.stride)) or
        any(len(f.poses)!=len(parts) or not all(isfinite(z) for p in f.poses for z in (p.x,p.y,p.angle)) for f in fs)):
        return result('UNRESOLVED','record')
    checks['record']='PASS'
    if not design.eligible:return result('FAIL','structure')
    box=spec['box'];eps=spec['roundoff'];limit=spec['upright'];finish=spec['finish']
    geometry='PASS'; min_obs=min_ground=float('inf'); mins=[]; good=0; support_unknown=False;support_bad=False
    right=[];angles=[];bounds=[];gaps=[]
    for f in fs:
        ex=[extent(s,p) for s,p in zip(parts,f.poses)]
        gs=[gap(s,p,box) for s,p in zip(parts,f.poses)]
        bounds.append(ex);gaps.append(gs)
        min_obs=min(min_obs,*gs);min_ground=min(min_ground,*(e[1] for e in ex))
        info['obstacle_touch_endpoints']+=int(any(abs(g)<=eps for g in gs))
        right.append(max(e[2] for e in ex));mins.append(min(e[0] for e in ex)-finish)
        angles.append(abs(remainder(f.poses[0].angle,2*pi)))
        if f.step>start and mins[-1]+eps>=spec['margin'] and info['first_crossing_endpoint_s'] is None:
            info['first_crossing_endpoint_s']=f.step/hz
    info.update(min_obstacle_gap_m=min_obs,min_ground_gap_m=min_ground,min_terminal_clearance_m=min(mins[int(tail)//obs.stride:]))
    checks['start']='PASS' if max(right[0],right[start//obs.stride])<=box[0]-spec['margin']+eps else 'FAIL'
    depth=-min(min_obs,min_ground)
    if depth>spec['definite_depth']+eps:
        checks['geometry']='FAIL'
        return result('FAIL','penetration')
    if depth>spec['allowed_depth']+eps:geometry='UNRESOLVED'
    if not obs.analytic_linear or any(p.angle!=q.angle for a,b in zip(fs,fs[1:]) for p,q in zip(a.poses,b.poses)):
        return result('UNRESOLVED','interval')
    checks['interval']='PASS'
    tail_ok=True;tail_upright=True
    for i,(a,b) in enumerate(zip(fs,fs[1:])):
        for j,(p,q) in enumerate(zip(a.poses,b.poses)):
            l,r=bounds[i][j],bounds[i+1][j]
            # Axis separation for the entire fixed-orientation sweep, or a Lipschitz lower bound
            # from the nearest temporal endpoint. Ground extrema occur at endpoints.
            lower=max(box[0]-max(l[2],r[2]),min(l[0],r[0])-box[2],min(l[1],r[1])-box[3],
                      box[1]-max(l[3],r[3]),min(gaps[i][j],gaps[i+1][j])-hypot(q.x-p.x,q.y-p.y)/2)
            if lower < -spec['allowed_depth']-eps:geometry='UNRESOLVED'
        upright=angles[i]<=limit+eps
        if a.step>=start and upright:good+=b.step-a.step
        if a.step<tail:continue
        cleared=min(mins[i],mins[i+1])+eps>=spec['margin']
        tail_ok &= cleared;tail_upright &= upright
        for k in range(a.step+1,b.step+1):
            points=obs.support.get(k);ok=None
            if points is not None:
                impulse=0.;seen=set();valid=True
                for c in points:
                    if (c.point_id in seen or type(c.part)!=int or not 0<=c.part<len(parts) or
                        not all(isfinite(z) for z in (c.x,c.y,c.nx,c.ny,c.impulse)) or
                        abs(hypot(c.nx,c.ny)-1)>1e-8 or c.impulse<0):
                        valid=False;break
                    seen.add(c.point_id)
                    p=a.poses[c.part];q=b.poses[c.part];t=(k-a.step)/(b.step-a.step)
                    pose=Pose(p.x+t*(q.x-p.x),p.y+t*(q.y-p.y),p.angle)
                    if c.fixture not in (('box',) if parts[c.part].kind=='chassis' else ('box','proximal','distal')):
                        valid=False;break
                    if (c.terrain=='flat' and c.x>=finish and abs(c.y)<=spec['support_y_band'] and c.ny>=spec['support_normal_y']
                        and fixture_distance(parts[c.part],pose,c.x,c.y,c.fixture)<=spec['support_y_band']):
                        impulse+=c.impulse*c.ny
                if valid:ok=impulse>=spec['support_force_weight']*design.mass*9.81/hz
            support_unknown |= ok is None;support_bad |= ok is False
            info['supported_finish_steps']+=int(ok is True)
            if ok and upright and cleared:info['terminal_suffix_s']+=1/hz
            else:info['terminal_suffix_s']=0.
    info['upright_fraction']=good/(end-start)
    checks.update(geometry=geometry,finish='PASS' if tail_ok else 'FAIL',
                  upright='PASS' if tail_upright and info['upright_fraction']+eps>=spec['fraction'] else 'FAIL',
                  support='UNRESOLVED' if support_unknown else 'FAIL' if support_bad else 'PASS')
    for key in ('start','finish','upright','support'):
        if checks[key]=='FAIL':return result('FAIL',key)
    for key in names:
        if checks[key]=='UNRESOLVED':return result('UNRESOLVED',key)
    return result('PASS','complete')
