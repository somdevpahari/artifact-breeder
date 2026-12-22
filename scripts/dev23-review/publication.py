"""Bind each already downloaded packet to its local scientific chain and released files."""
import json,shutil,sys,zipfile
from pathlib import Path
from replay import R,obj,world_dir,hashed,packet
def seal():
    host=Path('../../returned23');(R/'small-packets').mkdir()
    labels=['probe','freeze-readback','activation-readback']+[f'claim-{i:02d}' for i in range(8)]
    for label in labels:
        rec=obj(R/(label+'.json'));p=host/rec['name']
        assert hashed(p)=={k:rec[k] for k in ('bytes','sha256')}
        shutil.copyfile(p,R/'small-packets'/p.name)
    layouts={}
    for i,s in enumerate(obj(R/'roster.json')['slots']):
        rec=obj(R/f'world-{i:02d}.json');p=host/rec['name'];d=world_dir(s)
        assert hashed(p)=={k:rec[k] for k in ('bytes','sha256')}
        with zipfile.ZipFile(p) as z:
            assert sorted(z.namelist())==sorted(d.name+'/'+v.name for v in d.iterdir())
            for n in z.namelist():assert z.read(n)==(d/Path(n).name).read_bytes()
            layouts[d.name]=[dict(name=m.filename,time=m.date_time,attr=m.external_attr,system=m.create_system) for m in z.infolist()]
        assert packet(d,layouts[d.name])==p.read_bytes()
    (R/'packet-layouts.json').write_text(json.dumps(layouts,indent=2)+'\n')
    rows=obj(R/'assessment.json')['worlds'];partial=[]
    for i in (0,1):
        b=rows[4*i:4*i+4];v={}
        for label,l,r in [('D_A',0,2),('D_B',1,3),('G3_B_minus_A',0,1),('G4_B_minus_A',2,3)]:
            left,right=b[l]['S'],b[r]['S']
            v[label]=None if left is None or right is None else right-left
        partial.append(dict(draw=i,available_incomplete_contrasts=v))
    (R/'available-contrasts.json').write_text(json.dumps(partial,indent=2)+'\n')
if __name__=='__main__':seal()
