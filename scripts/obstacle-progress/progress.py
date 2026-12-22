"""Read-only analytical adapter. Imports the authenticated dev.18 implementation."""
from dataclasses import dataclass
from math import cos, isclose, isfinite, pi, remainder, sin
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'obstacle'))
from support_steps import consecutive
from score import Design, Frame, Observation, Shape, extent, gap, score

@dataclass(frozen=True)
class Trace:
    design_id: str
    design: Design
    obs: Observation
    part_ids: tuple[tuple[int, ...], ...]
    certificate: str | None

@dataclass(frozen=True)
class Endpoint:
    step: int
    front: float
    rear: float
    lowest: float
    obstacle_gap: float
    chassis_x: float
    angle: float

def load_inputs():
    root = Path(__file__).resolve().parents[2] / 'release-v035-dev18'
    return tuple(json.loads((root / name).read_bytes()) for name in ('contract.json','static.json'))

def read_pose(frame, shapes, box):
    bounds = [extent(s,p) for s,p in zip(shapes,frame.poses,strict=True)]
    return Endpoint(frame.step,max(b[2] for b in bounds),min(b[0] for b in bounds),
                    min(b[1] for b in bounds),min(gap(s,p,box) for s,p in zip(shapes,frame.poses)),
                    frame.poses[0].x,remainder(frame.poses[0].angle,2*pi))

def assembled(frame: Frame, parts: list[dict]) -> bool:
    ref, origin = parts[0], frame.poses[0]
    a = origin.angle-ref['angle']
    for p,q in zip(frame.poses,parts,strict=True):
        dx,dy = q['x']-ref['x'], q['y']-ref['y']
        if max(abs(p.x-origin.x-cos(a)*dx+sin(a)*dy),
               abs(p.y-origin.y-sin(a)*dx-cos(a)*dy),
               abs(remainder(p.angle-q['angle']-a,2*pi))) > 1e-9:
            return False
    return True

def level(p, spec):
    eps = spec['roundoff']
    if abs(p.angle)>spec['upright']+eps: return 0
    if p.rear+eps>=spec['finish']+spec['margin']: return 3
    if p.rear+eps>=spec['box'][2]+spec['margin']: return 2
    return int(p.front+eps>=1.90 and p.chassis_x+eps>=1.00)

def bounded(value):
    return max(0.,min(1.,value))

def refinement(stage, start, end):
    if stage==0: return bounded(min((end.front-start.front)/1.90,end.chassis_x-start.chassis_x))
    if stage==1: return bounded((end.rear-2.00)/.420)
    if stage==2: return bounded((end.rear-2.420)/.600)
    return 0.

def evaluate(t: Trace, spec, registry):
    o=t.obs
    mission=score(spec,t.design,o)
    c=mission['components']
    data=registry[t.design_id]['plan']
    parts=data['parts']
    ids=tuple(p['id'] for p in parts)
    identity=(len(t.part_ids)==len(o.frames) and all(x==ids for x in t.part_ids)
              and all(len(f.poses)==len(ids) for f in o.frames))
    shapes=tuple(Shape(p['kind'],p['length'],p['width']) for p in parts)
    design_ok=t.design.shapes==shapes and t.design.mass==data['totalMass']
    finite=all(isfinite(v) for f in o.frames for p in f.poses for v in (p.x,p.y,p.angle))
    observed=[read_pose(f,shapes,spec['box']) for f in o.frames] if identity and design_ok and finite else []
    assembly_ok=bool(observed) and all(assembled(f,parts) for f in o.frames)
    analytic=(t.certificate=='analytic-knots-rigid-v1' and c['interval']=='PASS')
    category='eligible'
    if o.validity=='guard': category='disqualified'
    elif not t.design.eligible or not design_ok: category='structural'
    elif not identity or c['record']!='PASS' or o.validity!='valid': category='unresolved_observation'
    elif not assembly_ok: category='unresolved_assembly'
    elif c['geometry']=='FAIL': category='penetration'
    elif not analytic: category='unresolved_interval'
    elif c['geometry']!='PASS': category='unresolved_geometry'
    elif c['support']=='UNRESOLVED': category='unresolved_observation'
    elif c['start']!='PASS' or c['upright']!='PASS': category='mission_component'
    support_checked=(analytic and c['upright']!='UNRESOLVED')
    suffix_steps=None
    if (support_checked and assembly_ok and identity and c['start']=='PASS' and
        c['geometry']=='PASS' and c['upright']=='PASS'):
        suffix_steps=consecutive(o,t.design,observed,spec)
    result=dict(mission=mission,eligibility=category,numerical=o.validity,part_identity_coverage=identity,
                assembled=assembly_ok,interval_verified=analytic,interval_progress_unresolved=not analytic,
                support_complete=(c['support']!='UNRESOLVED') if support_checked else None,
                terminal_steps=suffix_steps,terminal_consecutive_s=None if suffix_steps is None else suffix_steps/o.hz,
                observed_endpoints=[dict(**vars(p),ground_gap=p.lowest) for p in observed],
                achieved=None,retained=None,first_endpoint_s=[None]*4,rank=None,refinement=None)
    if category!='eligible': return result
    scoring=[p for p in observed if p.step>=spec['settle']*o.hz]
    stages=[level(p,spec) for p in scoring]
    times=[next((p.step/o.hz for p,s in zip(scoring,stages) if s>=k),None) for k in (1,2,3)]
    success=mission['outcome']=='PASS'
    achieved=4 if success else max(stages)
    retained=4 if success else stages[-1]
    within=refinement(retained,scoring[0],scoring[-1])
    result.update(achieved=achieved,retained=retained,first_endpoint_s=times+[spec['deadline'] if success else None],
                  refinement=within,rank=[int(success),retained,achieved,bounded(suffix_steps/o.hz/spec['sustain']),within])
    return result

def compare(a,b,*,achieved_first=False,within_first=False):
    def key(r):
        success,retained,achieved,duration,within=r['rank']
        return (success,*( (achieved,retained) if achieved_first else (retained,achieved)),
                *( (within,duration) if within_first else (duration,within)))
    if a['rank'] is None or b['rank'] is None: return None
    left,right=key(a),key(b)
    return (left>right)-(left<right)
