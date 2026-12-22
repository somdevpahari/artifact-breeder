"""Twelve analytic families. Knots are exact model definitions, never live observations."""
import json
from dataclasses import replace
from math import pi,sin,cos
from pathlib import Path
from score import *
R=Path('release-v035-dev18')
spec=json.loads((R/'contract.json').read_bytes())
plan=json.loads((R/'static.json').read_bytes())['g3-05']['plan']
parts=plan['parts']
design=Design(tuple(Shape(p['kind'],p['length'],p['width']) for p in parts),plan['totalMass'],True)
def fixture(case,rate=4):
    assert case in spec['fixtures']
    hz=480
    final={'trailing':3.8,'distal':1.85,'timeout':0}.get(case,4.5)
    travel=final if case!='rollback' else 4.5
    height={'crest':.1,'grazing':.096,'penetration':.08}.get(case,.18)
    ground=-plan['bounds']['minY']; last=height if case in ('distal','airborne') else 0
    knots=[(0,0,0),(4,0,0),(5,0,height),(8,travel,height),(9,final,last),(13.5,final,last),
           (14,3.8 if case=='rollback' else final,last)]
    def poses(t):
        for (a,x,y),(b,X,Y) in zip(knots,knots[1:]):
            if t<=b:
                u=(t-a)/(b-a)
                hidden=-.40*max(0,1-abs(t-13.5625)/.03125) if case=="sparse" else 0.
                return tuple(Pose(p['x']+x+u*(X-x)+hidden,p['y']+ground+y+u*(Y-y),
                                  p['angle']+(pi if case=='inverted' and p['id']==0 else 0)) for p in parts)
    fs=[Frame(k,poses(k/hz)) for k in range(0,14*hz+1,hz//rate)]
    support={}
    for k in range(int(13.5*hz)+1,14*hz+1):
        ps=poses(k/hz); candidates=[]
        for j,(s,p) in enumerate(zip(design.shapes,ps)):
            if s.kind=='chassis':continue
            for sign,name in [(-1,'proximal'),(1,'distal')]:
                x=p.x+sign*s.length*cos(p.angle)/2;y=p.y+sign*s.length*sin(p.angle)/2-s.width/2
                if abs(y)<1e-8 and x>=3:candidates.append(Point(j,name,'flat',x,0,0,1,design.mass*9.81/hz,0))
        support[k]=candidates[:1]
    if case=='guard':fs=fs[:len(fs)//2]
    return Observation(hz,hz//rate,fs,support,'guard' if case=='guard' else 'valid',True,case!='sparse')
