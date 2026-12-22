"""Only explicit synthetic knots or dev.18 analytical fixtures issue certificates."""
from dataclasses import replace
from math import cos, sin, pi
from progress import Trace, load_inputs
from fixtures import fixture, design
from score import Design, Frame, Observation, Pose, Shape

spec,registry=load_inputs()

def wrap(o, name='g3-05', d=design):
    ids=tuple(p['id'] for p in registry[name]['plan']['parts'])
    return Trace(name,d,o,tuple(ids for f in o.frames),'analytic-knots-rigid-v1' if o.analytic_linear else None)

def prescribed(rate, knots, name='g3-05', turn=0.):
    """Every knot on the coarsest grid. Empty terminal witnesses explicitly prescribed."""
    plan=registry[name]['plan']
    parts=plan['parts']
    d=Design(tuple(Shape(p['kind'],p['length'],p['width']) for p in parts),plan['totalMass'],True)
    hz=480
    frames=[]
    for k in range(0,14*hz+1,hz//rate):
        t=k/hz
        for (s,x,y),(u,X,Y) in zip(knots,knots[1:]):
            if s<=t<=u:break
        f=(t-s)/(u-s)
        dx,dy=x+f*(X-x),y+f*(Y-y)-plan['bounds']['minY']
        poses=tuple(Pose(cos(turn)*p['x']-sin(turn)*p['y']+dx,
                         sin(turn)*p['x']+cos(turn)*p['y']+dy,p['angle']+turn) for p in parts)
        frames.append(Frame(k,poses))
    return wrap(Observation(hz,hz//rate,frames,{k:[] for k in range(6481,6721)},'valid',True,True),name,d)

def flight(rate,targets):
    return prescribed(rate,[(0,0,0),(4,0,0),(5,0,.18),*[(t,x,.18) for t,x in targets]])

def build(family,variant,rate):
    if family=='stationary':
        return prescribed(rate,[(0,0,0),(4,0,0),(14,-1 if variant=='backward' else 0,.5 if variant=='vertical' else 0)])
    if family=='approach':
        return prescribed(rate,[(0,0,0),(4,0,0),(8,1.15,0),(14,0 if variant=='retreat' else 1.15,0)],'B0')
    routes={'tip_only':[(8,.65),(14,.65)],'partial':[(8,3.4),(14,3.4)],
            'clear':[(8,3.8),(14,3.8)],'clear_rollback':[(8,3.8),(14,3.4)],
            'finish_rollback':[(8,4.5),(14,3.4)],'repeated':[(7,4.5),(9,3.4),(11,4.5),(14,3.4)]}
    if family in routes:return flight(rate,routes[family])
    if family=='posture' and variant=='inverted':
        return prescribed(rate,[(0,0,1.1),(4,0,1.1),(8,4.5,1.1),(14,4.5,1.1)],turn=pi)
    old={'unsupported_finish':'airborne','posture':'airborne','penetration':'penetration','band':'grazing'}
    if family in old:return wrap(fixture(old[family],rate))
    if (family,variant)==('invalid','guard'):return wrap(fixture('guard',rate))
    if (family,variant)==('missing','sparse'):return wrap(fixture('sparse',rate))
    t=wrap(fixture('clean',rate))
    o=t.obs
    if family=='interrupted' or (family,variant)==('missing','support'):
        # 48 nonqualifying steps, then 96 qualifying; 192/240 loaded in aggregate.
        end=6720 if variant=='late_gap' else 6624
        points=o.support|{k:None if family=='missing' else [] for k in range(end-47,end+1)}
        return replace(t,obs=replace(o,support=points))
    if variant=='structure':return replace(t,design=replace(t.design,eligible=False))
    if variant=='certificate':return replace(t,certificate=None,obs=replace(o,analytic_linear=False))
    if variant=='duplicate_id':
        ids=list(t.part_ids)
        ids[-1]=ids[-1][:-1]+(0,)
        return replace(t,part_ids=tuple(ids))
    if variant in ('wrong_origin','overshoot'):
        def shift(k):return 4 if variant=='wrong_origin' or k>=9*480 else max(0.,(k/480-8)*4)
        frames=[replace(f,poses=tuple(replace(p,x=p.x+shift(f.step)) for p in f.poses)) for f in o.frames]
        points={k:[replace(p,x=p.x+shift(k)) for p in pts] for k,pts in o.support.items()}
        return replace(t,obs=replace(o,frames=frames,support=points))
    if variant in ('trailing_part','detached'):
        frames=list(o.frames)
        f=frames[-1]
        j=min(range(len(f.poses)),key=lambda i:f.poses[i].x)
        poses=list(f.poses)
        if variant=='trailing_part':del poses[j]
        else: poses[j]=replace(poses[j],x=poses[j].x+.01)
        frames[-1]=replace(f,poses=tuple(poses))
        return replace(t,obs=replace(o,frames=frames))
    if (family,variant)==('sustained','base'):return t
    raise ValueError((family,variant))
