"""Support predicates follow dev.18 score.py; clearance uses exact analytical step endpoints."""
from math import hypot,isfinite
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'obstacle'))
from geometry import Pose,fixture_distance

def loaded(points, design, pose_at, spec, hz):
    if points is None: return None
    seen=set()
    impulse=0.
    for p in points:
        if (p.point_id in seen or type(p.part)!=int or not 0<=p.part<len(design.shapes)
            or not all(isfinite(v) for v in (p.x,p.y,p.nx,p.ny,p.impulse))
            or abs(hypot(p.nx,p.ny)-1)>1e-8 or p.impulse<0):
            return None
        seen.add(p.point_id)
        shape=design.shapes[p.part]
        fixtures=('box',) if shape.kind=='chassis' else ('box','proximal','distal')
        if p.fixture not in fixtures: return None
        if (p.terrain=='flat' and p.x>=spec['finish'] and abs(p.y)<=spec['support_y_band']
            and p.ny>=spec['support_normal_y']
            and fixture_distance(shape,pose_at(p.part),p.x,p.y,p.fixture)<=spec['support_y_band']):
            impulse+=p.impulse*p.ny
    return impulse>=spec['support_force_weight']*design.mass*9.81/hz

def clear_step(rear_a,rear_b,lo,hi,threshold,eps):
    # All parts share a translation; rear extent is affine throughout each declared segment.
    dx=rear_b-rear_a
    return min(rear_a+lo*dx,rear_a+hi*dx)+eps>=threshold

def consecutive(o,design,endpoints,spec):
    first=int((spec['deadline']-spec['sustain'])*o.hz)//o.stride
    threshold=spec['finish']+spec['margin']
    eps=spec['roundoff']
    suffix=0
    for i in range(first,len(o.frames)-1):
        a,b=o.frames[i:i+2]
        left,right=endpoints[i:i+2]
        for k in range(a.step+1,b.step+1):
            hi=(k-a.step)/o.stride
            lo=(k-a.step-1)/o.stride
            def pose_at(part):
                p,q=a.poses[part],b.poses[part]
                return Pose(p.x+hi*(q.x-p.x),p.y+hi*(q.y-p.y),p.angle)
            valid=(abs(left.angle)<=spec['upright']+eps and
                   clear_step(left.rear,right.rear,lo,hi,threshold,eps) and
                   loaded(o.support.get(k),design,pose_at,spec,o.hz) is True)
            suffix=suffix+1 if valid else 0
    return suffix
