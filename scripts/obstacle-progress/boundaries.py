"""Boundary assertions only, using the existing clean terminal witness for point tests."""
from dataclasses import replace
import json
from cases import build,spec
from progress import score
from support_steps import loaded,clear_step

def main():
    rows={}
    for rate in (2,4,8):
        stride=480//rate
        old=new=0
        for s in range(6480,6720,stride):
            left=3.020+s/480-13.625
            right=3.020+(s+stride)/480-13.625
            for j in range(stride):
                old=old+1 if min(left,right)+1e-10>=3.020 else 0
                new=new+1 if clear_step(left,right,j/stride,(j+1)/stride,3.020,1e-10) else 0
        assert old=={2:0,4:120,8:180}[rate] and new==180
        rows[rate]=[old,new]
    t=build('sustained','base',4)
    o=t.obs
    k=6720
    witness=o.support[k][0]
    threshold=spec['support_force_weight']*t.design.mass*9.81/o.hz
    cases=[None,[],[witness],[witness,witness],[replace(witness,part=-1)],
           [replace(witness,fixture='unknown')],[replace(witness,nx=float('nan'))],
           [replace(witness,impulse=-1)],[replace(witness,terrain='obstacle')],
           [replace(witness,x=witness.x+3)],[replace(witness,ny=-1)],
           [replace(witness,impulse=threshold)],[replace(witness,impulse=threshold*.999)],
           [replace(witness,y=.026)]]
    for points in cases:
        status=score(spec,t.design,replace(o,support=o.support|{k:points}))['components']['support']
        val=loaded(points,t.design,lambda j:o.frames[-1].poses[j],spec,o.hz)
        assert status=={None:'UNRESOLVED',True:'PASS',False:'FAIL'}[val]
    print(json.dumps(dict(cadence_steps_legacy_and_corrected=rows,witness_cases=len(cases))))
if __name__=='__main__':main()
