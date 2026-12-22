"""Ideal convex body geometry. Signed distance to the configuration-space obstacle."""
from dataclasses import dataclass
from functools import lru_cache
from math import cos,sin,hypot

@dataclass(frozen=True)
class Shape:
    kind:str
    length:float
    width:float

@dataclass(frozen=True)
class Pose:
    x:float
    y:float
    angle:float

def extent(s,p):
    c,t=abs(cos(p.angle)),abs(sin(p.angle))
    r=s.width/2
    hx=s.length*c/2+(r*t if s.kind=='chassis' else r)
    hy=s.length*t/2+(r*c if s.kind=='chassis' else r)
    return p.x-hx,p.y-hy,p.x+hx,p.y+hy

def core(s,a):
    c,t=cos(a),sin(a)
    return [(x*c-y*t,x*t+y*c) for x in (-s.length/2,s.length/2)
            for y in ((-s.width/2,s.width/2) if s.kind=='chassis' else (0,))]

def cross(a,b,c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])

@lru_cache(maxsize=512)
def forbidden(s,a,box):
    x,y,X,Y=box
    points=sorted(set((u-i,v-j) for u in (x,X) for v in (y,Y) for i,j in core(s,a)))
    def half(points):
        out=[]
        for p in points:
            while len(out)>=2 and cross(out[-2],out[-1],p)<=0:out.pop()
            out.append(p)
        return out[:-1]
    hull=half(points)+half(points[::-1])
    return list(zip(hull,hull[1:]+hull[:1]))

def distance(p,a,b):
    u,v=b[0]-a[0],b[1]-a[1]
    t=max(0,min(1,((p[0]-a[0])*u+(p[1]-a[1])*v)/(u*u+v*v)))
    return hypot(p[0]-a[0]-t*u,p[1]-a[1]-t*v)

def gap(s,p,box):
    edges=forbidden(s,p.angle,tuple(box));point=(p.x,p.y)
    d=min(distance(point,a,b) for a,b in edges)
    inside=all(cross(a,b,point)>=0 for a,b in edges)
    return (-d if inside else d)-(s.width/2 if s.kind=='segment' else 0)

def fixture_distance(s,p,x,y,fixture):
    c,t=cos(p.angle),sin(p.angle)
    dx,dy=x-p.x,y-p.y
    u,v=dx*c+dy*t,-dx*t+dy*c
    if fixture=='box':
        return hypot(max(0,abs(u)-s.length/2),max(0,abs(v)-s.width/2))
    if s.kind=='segment' and fixture in ('proximal','distal'):
        return max(0,hypot(u-(-1 if fixture=='proximal' else 1)*s.length/2,v)-s.width/2)
    return float('inf')
