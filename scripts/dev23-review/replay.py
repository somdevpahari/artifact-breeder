"""Offline verification of the closed AB23 archive. Never dispatch workers."""
from pathlib import Path
import hashlib, io, json, os, subprocess, sys, tempfile, zipfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'dev23-progress-validation'))
from campaign23 import R,SRC,abstract,draw,sha,obj,world_dir,hashed
from science import world,assess,trajectory,extents
from analyze import analyze
from assessment import terminal
from science import raw

def verify(root,path):
    names=set()
    for line in path.read_text().splitlines():
        h,n=line.split('  ',1)
        assert n not in names and sha(root/n)==h,n
        names.add(n)
    return names

def normalized(x):
    return json.loads(json.dumps(x,allow_nan=False))

def packet(d,layout):
    f=io.BytesIO()
    with zipfile.ZipFile(f,'w') as z:
        for item in layout:
            n=item['name'];p=zipfile.ZipInfo(n,tuple(item['time']))
            p.create_system=item['system'];p.external_attr=item['attr']
            z.writestr(p,(d/Path(n).name).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=3)
    return f.getvalue()

def main():
    os.environ.update(OPENBLAS_NUM_THREADS='1',PYTHONDONTWRITEBYTECODE='1')
    old=[Path('release-v035-dev21/SHA256SUMS'),Path('release-v035-dev22/SHA256SUMS')]
    manifests=old+[R/'SHA256SUMS']
    before=[len(verify(Path('.'),m)) for m in manifests];assert before[:2]==[275,52]
    freeze=R/'freeze.sha256';verify(Path('.'),freeze)
    for script in [SRC/'test_score.py',Path('scripts/dev21/test_policy.py'),Path('scripts/dev21/decode_test.py'),Path('scripts/dev22-support-forensics/contract_checks.py')]:
        subprocess.run([sys.executable,str(script)],check=True)
    activation=obj(R/'activation.json');ro=obj(R/'roster.json');closure=obj(R/'closure.json');layouts=obj(R/'packet-layouts.json')
    assert (R/'nonstepping.json').read_bytes()==Path('release-v035-dev21/nonstepping.json').read_bytes()
    assert sha(Path('package-lock.json'))=='760083870221b5257c43a5de50a0af94aba73f9c4110a8390d39f527ee0fce66'
    assert [sha(Path('release-v035-dev16/designs')/(n+'.json')) for n in ['g3-05','g4-02']]==['485d4099c49096a14eec298cd7951698c7b724c4302a7fb255a2f5686cc3dffb','03a06361c2489e18c9600a51b550ca92597967cba241168d8ba74da4b207e685']
    assert activation['freeze']==sha(freeze) and activation['seed'].startswith('AB23/prospective-P1/physical-v1/')
    assert activation['draws']==[draw(activation['seed'],i) for i in (0,1)]
    assert ro['activation']==sha(R/'activation.json') and closure['roster']==sha(R/'roster.json')
    assert ro['slots']==[dict(**s,ordinal=i,physical=activation['draws'][s['draw']]) for i,s in enumerate(abstract())]
    for label in ['probe','freeze-readback','activation-readback']+[f'claim-{i:02d}' for i in range(8)]:
        ent=obj(R/(label+'.json'));p=R/'small-packets'/ent['name']
        assert ent['id'].startswith('libfile_') and hashed(p)=={k:ent[k] for k in ('bytes','sha256')}
        if p.suffix=='.zip':
            with zipfile.ZipFile(p) as z:
                for n in z.namelist():
                    path=Path(n.removeprefix('artifact-breeder/'));sealed=z.read(n)
                    if path==R/'cost.jsonl':assert path.read_bytes().startswith(sealed)
                    else:assert path.read_bytes()==sealed,n
    rows=[];dirs=[];total_steps=0;scored_steps=0;frames=0;solved=0;worker_cpu=0
    for i,s in enumerate(ro['slots']):
        d=world_dir(s);dirs.append(d)
        meta=obj(d/'assembly.json')
        assert [v['friction'] for v in meta['terrain']]==[s['physical']['friction']]*2
        assert meta['cfg']['velocityIterations']==256 and meta['cfg']['dt']==1/s['hz']
        names=verify(d,d/'SHA256SUMS')
        assert names=={p.name for p in d.iterdir() if p.name!='SHA256SUMS'}
        claim=obj(d/'claim.json');rec=obj(d/'receipt.json');sett=obj(d/'settled.json')
        assert {k:v for k,v in claim.items() if k!='admission'}==dict(**s,roster=sha(R/'roster.json'),freeze=sha(freeze))
        disp=obj(d/'dispatch.json');assert disp['claim']==rec['claim']==sha(d/'claim.json') and disp['claim_readback']==sha(R/f'claim-{i:02d}.json')
        assert sett==dict(status='complete',receipt=sha(d/'receipt.json'),mission=sha(d/'result.json'),score=sha(d/'score.json'))
        assert rec['returncode']==0 and rec['raw_bytes']==sum(v['bytes'] for v in rec['files'].values())<=64*2**20
        assert rec['cpu_s']<=60 and rec['wall_s']<=120
        for n,v in rec['files'].items():assert hashed(d/n)==v,n
        frozen_cfg=obj(R/'nonstepping.json')['summaries'][0]['meta']['cfg'].copy()
        frozen_cfg.update(dt=1/s['hz'],spawnLift=s['physical']['lift'],spawnAngle=s['physical']['angle'],groundFriction=s['physical']['friction'])
        assert meta['cfg']==frozen_cfg
        cl=closure['ledger'][i];ent=obj(R/f'world-{i:02d}.json')
        assert cl==dict(accession=ent,claim=obj(R/f'claim-{i:02d}.json'),manifest=sha(d/'SHA256SUMS'),settlement=sha(d/'settled.json'))
        rawpacket=packet(d,layouts[d.name])
        assert len(rawpacket)==ent['bytes'] and hashlib.sha256(rawpacket).hexdigest()==ent['sha256'] and ent['id'].startswith('libfile_')
        for budget in [disp['admission'],claim['admission']]:
            assert budget['charged_cpu_s']+budget['reserve_cpu_s']<=600
            assert budget['charged_wall_s']+budget['reserve_wall_s']<=1200
        m=normalized(analyze(d));assert m==obj(d/'result.json')
        assert i!=0 or m['passive_checks']>0
        r=world(d,m);assert r==obj(d/'score.json');rows.append(r)
        # Separate calculation uses the frozen geometry and contact aggregation from AB21 review.
        if m['coverage']:
            rear,_,_=extents(d);h=s['hz'];a=max(0.,min(1.,(min(rear[-h//2-1:])-rear[4*h])/3.020))
            o=terminal(d)['qualifying_steps'][0]/(h//2)
            assert a==r['A'] and o==r['O']
            assert r['rank']==(None if m['rank'] is None else [1,0] if m['outcome']=='PASS_STEP_RESOLVED' else [0,a*o])
        total_steps+=obj(d/'metrics.json')['steps'];frames+=(d/'sparse.f64').stat().st_size//512
        scored_steps+=int(raw(d,'endpoints.f64')[:,1].sum());solved+=m['solved_points'];worker_cpu+=rec['cpu_s']
    partials=obj(R/'available-contrasts.json')
    for i,item in enumerate(partials):
        b=rows[4*i:4*i+4]
        for key,left,right in [('D_A',0,2),('D_B',1,3),('G3_B_minus_A',0,1),('G4_B_minus_A',2,3)]:
            v=None if b[left]['S'] is None or b[right]['S'] is None else b[right]['S']-b[left]['S']
            assert item['draw']==i and item['available_incomplete_contrasts'][key]==v
    paired=assess(rows);out=dict(**paired,worlds=rows,trajectories=[trajectory(dirs[i],dirs[i+1]) for i in range(0,8,2) if rows[i]['mission']['coverage'] and rows[i+1]['mission']['coverage']])
    assert out==obj(R/'assessment.json')
    assert len(set(x['accession']['id'] for x in closure['ledger']))==8
    assert len(set(x['claim']['id'] for x in closure['ledger']))==8
    assert total_steps<=80640 and scored_steps<=57600 and frames<=13448
    costs=[json.loads(line) for line in (R/'cost.jsonl').read_text().splitlines()]
    assert sum(c['stage']=='advance' for c in costs)==8
    assert worker_cpu<=sum(c['cpu_s'] for c in costs if c['stage']=='advance')
    assert all(c['exit']==0 for c in costs)
    assert 25+sum(c['cpu_s'] for c in costs)<600 and 55+sum(c['wall_s'] for c in costs)<1200
    after=[len(verify(Path('.'),m)) for m in manifests];assert before==after
    print(json.dumps(dict(manifests_before=before,manifests_after=after,world_packets_exact=8,claim_chains=8,raw_missions_and_components_reproduced=8,
        integration_steps=total_steps,scored_steps=scored_steps,sparse_frames=frames,solved_points=solved,worker_cpu_s=worker_cpu,decision=paired['decision'],
        per_draw=paired['draws'],mechanical_worlds_rerun=0),indent=2))
if __name__=='__main__':main()
