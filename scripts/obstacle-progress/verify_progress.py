"""Run only analytical tests. OUTPUT must be a new directory."""
import itertools
import json
from pathlib import Path
import sys

from cases import build, spec, registry
from progress import compare,evaluate,level,Endpoint
from geometry import Shape,Pose,extent
from fixtures import fixture,design
from score import score

def check(condition,message):
    if not condition:raise AssertionError(message)

def save(out,name,data):
    (out/name).write_text(json.dumps(data,sort_keys=True,indent=2,allow_nan=False)+'\n')

def main(out):
    out.mkdir(parents=True,exist_ok=False)
    expected=json.loads(Path(__file__).with_name('expected.json').read_bytes())
    check(len(expected['families'])==16,'roster')
    rows={}
    differences=[]
    for family,variants in expected['families'].items():
        for variant,pred in variants.items():
            name=family+'.'+variant
            rows[name]={}
            for rate in expected['rates']:
                t=build(family,variant,rate)
                r=evaluate(t,spec,registry)
                rows[name][rate]=r
                actual=[r['eligibility'],r['mission']['outcome'],r['achieved'],r['retained'],r['terminal_steps']]
                if actual!=pred:differences.append([name,rate,pred,actual])
    save(out,'progress-results.json',rows)
    save(out,'expectation-differences.json',differences)
    check(not differences,str(differences))
    for name,grid in rows.items():
        for r in grid.values():
            check(r['rank']==grid[2]['rank'],(name,'grid rank'))
            if r['rank'] is not None:
                check(all(0<=x<=1 for x in r['rank'][3:]),(name,'bounds'))
                check(sum(s is not None for s in r['first_endpoint_s'])==r['achieved'],(name,'unique events'))
                times=[s for s in r['first_endpoint_s'] if s is not None]
                check(times==sorted(times),(name,'chronology'))
    mid={name:v[4] for name,v in rows.items()}
    def rel(a,b,**kw):return compare(mid[a],mid[b],**kw)
    for a,b,sign in [('stationary.base','stationary.backward',0),('stationary.base','stationary.vertical',0),
                     ('partial.base','approach.base',1),('clear.base','finish_rollback.base',1),
                     ('repeated.base','finish_rollback.base',0),('sustained.base','sustained.overshoot',0),
                     ('interrupted.base','interrupted.late_gap',1)]:
        check(rel(a,b)==sign,(a,b,'retained ordering'))
    check(rel('clear.base','finish_rollback.base',achieved_first=True)==-1,'achievement-first')
    check(mid['interrupted.base']['mission']['supported_finish_steps']==192,'distributed count')
    check(mid['missing.support']['support_complete'] is False and mid['interrupted.base']['support_complete'] is True,'unknown vs empty')
    check(mid['tip_only.base']['observed_endpoints'][-1]['front']>=2,'distal tip actually at obstacle')
    check(mid['missing.sparse']['observed_endpoints'] and mid['missing.sparse']['rank'] is None,'endpoint-only')
    eligible=[r for r in mid.values() if r['rank'] is not None]
    for a,b in itertools.product(mid.values(),repeat=2):
        ab=compare(a,b)
        if a['rank'] is None or b['rank'] is None:check(ab is None,'incomparability')
        else:check(ab==-compare(b,a) and ab==compare(a,b) and ab==compare(a,b,within_first=True),'ordering')
    for a,b,c in itertools.product(eligible,repeat=3):
        if compare(a,b)>=0 and compare(b,c)>=0:check(compare(a,c)>=0,'transitivity')
    # Scalar threshold probes use no new trajectory or fixture family.
    for rear,k in [(2.42,2),(3.02,3),(2.42-2e-10,1),(3.02-2e-10,2)]:
        check(level(Endpoint(0,4,rear,0,0,2,0),spec)==k,'boundary')
    check(level(Endpoint(0,2,.5,0,0,.999,0),spec)==0,'chassis gate')
    check(level(Endpoint(0,1.899,.5,0,0,1,0),spec)==0,'front gate')
    for k in ('chassis','segment'):
        ex=extent(Shape(k,.4,.2),Pose(2,.5,0))
        check(abs(ex[0]-(1.8 if k=='chassis' else 1.7))<1e-12,'rear projection')
    original={n:{rate:score(spec,design,fixture(n,rate)) for rate in expected['rates']} for n in spec['fixtures']}
    encoded=json.dumps(original,sort_keys=True,indent=2).encode()
    check(encoded==Path('release-v035-dev18/results.json').read_bytes(),'all original diagnostics')
    (out/'dev18-reproduced.json').write_bytes(encoded)
    summary=dict(families=len(expected['families']),variants=len(mid),rates=expected['rates'],records=len(mid)*3,
                 eligible_variants=len(eligible),pair_checks=len(mid)**2,triple_checks=len(eligible)**3,
                 original_exact_objects=36,expectation_differences=len(differences))
    save(out,'verification.json',summary)
    print(json.dumps(summary))

if __name__=='__main__':main(Path(sys.argv[1]))
