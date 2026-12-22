"""Write-once, sequential AB23 execution. Only the explicitly dispatched worker steps physics."""
import hashlib,json,os,resource,secrets,signal,subprocess,sys,time,zipfile
from pathlib import Path
from science import world,assess,trajectory
from analyze import analyze
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'dev21'))
from campaign import write,sha,obj,manifest,check,archive
R=Path('release-v035-dev23');D=Path('../../packets23');HOST=Path('../../returned23')
SRC=Path('scripts/dev23-progress-validation');DOC=Path('docs/development/v0.3.5/dev23')
def hashed(path):return {'bytes':path.stat().st_size,'sha256':sha(path)}
def world_dir(s):return R/'worlds'/s['slot']
def readonly_files(d):return sorted(p for p in d.rglob('*') if p.is_file() and '__pycache__' not in p.parts)
def quota(reserve_cpu,reserve_wall):
    costs=[json.loads(x) for x in (R/'cost.jsonl').read_text().splitlines()]
    cpu=25+sum(c['cpu_s'] for c in costs);wall=55+sum(c['wall_s'] for c in costs)
    if cpu+reserve_cpu>600 or wall+reserve_wall>1200:raise RuntimeError('Insufficient remaining campaign budget')
    return dict(charged_cpu_s=cpu,charged_wall_s=wall,reserve_cpu_s=reserve_cpu,reserve_wall_s=reserve_wall)
def accession(label,name,id):
    assert id.startswith('libfile_') and sha(D/name)==sha(HOST/name)
    write(R/(label+'.json'),dict(name=name,id=id,**hashed(HOST/name)))
def bound(label):
    rec=obj(R/(label+'.json'));assert hashed(HOST/rec['name'])=={k:rec[k] for k in ('bytes','sha256')}
    return rec
def abstract():
    return [dict(slot=f'd{i}-{design}-{arm}',draw=i,design=design,arm=arm,hz=h,iterations=256)
        for i in (0,1) for design in ('g3-05','g4-02') for arm,h in [('A',480),('B',960)]]
def freeze():
    bound('probe');write(R/'abstract-roster.json',abstract())
    files=readonly_files(SRC)+[DOC/'PROTOCOL.md',R/'abstract-roster.json',R/'probe.json',R/'preflight.log',R/'score-tests.log',R/'nonstepping.json',R/'parents.json',Path('release-v035-dev21/SHA256SUMS'),Path('release-v035-dev22/SHA256SUMS')]
    manifest(Path('.'),files,R/'freeze.sha256')
    archive(Path('.'),files+[R/'freeze.sha256'],D/'AB23-frozen-source.zip','artifact-breeder/')
def draw(seed,i):
    def field(key,lo,hi):
        pre=json.dumps(['AB-stress-v1',seed,i,key],separators=(',',':')).encode()
        u=(int.from_bytes(hashlib.sha256(pre).digest()[:8],'big')>>11)/2**53
        return lo+(hi-lo)*u
    return dict(lift=field('spawnLift',0,.002),angle=field('spawnAngle',-.01,.01),
        friction=field('groundFriction',.8,1.),vx=field('initialVx',-.01,.01))
def activate():
    bound('freeze-readback');check(Path('.'),R/'freeze.sha256');assert not (R/'activation.json').exists()
    seed='AB23/prospective-P1/physical-v1/'+secrets.token_hex(32)
    draws=[draw(seed,i) for i in range(2)]
    write(R/'activation.json',dict(seed=seed,draws=draws,freeze=sha(R/'freeze.sha256')))
    slots=[dict(**s,ordinal=i,physical=draws[s['draw']]) for i,s in enumerate(abstract())]
    write(R/'roster.json',dict(activation=sha(R/'activation.json'),slots=slots))
    archive(Path('.'),[R/'activation.json',R/'roster.json',R/'freeze-readback.json'],D/'AB23-activation.zip')
def slot(i):
    check(Path('.'),R/'freeze.sha256');ro=obj(R/'roster.json');assert ro['activation']==sha(R/'activation.json')
    return ro['slots'][i]
def claim(i):
    s=slot(i);bound('activation-readback')
    for n in range(i):
        bound(f'world-{n:02d}');prior=world_dir(slot(n));assert obj(prior/'settled.json')['status']=='complete'
        check(prior,prior/'SHA256SUMS')
    budget=quota(60+100+20,120+160+45)
    d=world_dir(s);d.mkdir(exist_ok=False)
    write(d/'claim.json',dict(**s,freeze=sha(R/'freeze.sha256'),roster=sha(R/'roster.json'),admission=budget))
    archive(Path('.'),[d/'claim.json',R/'roster.json',R/'activation.json',R/'freeze-readback.json',R/'activation-readback.json',*R.glob('world-??.json'),R/'cost.jsonl'],D/f'AB23-claim-{i:02d}.zip')
def advance(i):
    s=slot(i);d=world_dir(s);bound(f'claim-{i:02d}')
    cl=obj(d/'claim.json');assert all(cl[k]==v for k,v in s.items()) and cl['roster']==sha(R/'roster.json')
    budget=quota(180,325);write(d/'dispatch.json',dict(claim=sha(d/'claim.json'),claim_readback=sha(R/f'claim-{i:02d}.json'),admission=budget,time_unix=time.time()))
    before=resource.getrusage(resource.RUSAGE_CHILDREN);t=time.monotonic()
    def limits():resource.setrlimit(resource.RLIMIT_CPU,(60,60))
    cmd=['node','--import','tsx','scripts/dev21/worker.mjs',str(d)]
    p=subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,preexec_fn=limits,start_new_session=True)
    try:msg=p.communicate(timeout=120)[0];rc=p.returncode
    except subprocess.TimeoutExpired:
        os.killpg(p.pid,signal.SIGKILL);msg=p.communicate()[0];rc=124
    end=resource.getrusage(resource.RUSAGE_CHILDREN);rawfiles={p.name:hashed(p) for p in d.iterdir()};size=sum(v['bytes'] for v in rawfiles.values())
    write(d/'receipt.json',dict(claim=sha(d/'claim.json'),command=cmd,returncode=rc,output=msg.decode(errors='replace'),files=rawfiles,
        raw_bytes=size,cpu_s=end.ru_utime+end.ru_stime-before.ru_utime-before.ru_stime,wall_s=time.monotonic()-t))
    try:
        assert size<=64*2**20 and rc==0
        m=analyze(d);assert i!=0 or m['passive_checks']>0
        research=world(d,m)
        status='complete'
    except Exception as e:
        m=dict(outcome='UNRESOLVED',error=repr(e),rank=None);research=dict(rank=None,S=None,error=repr(e));status='investigate'
    write(d/'result.json',m);write(d/'score.json',research)
    write(d/'settled.json',dict(status=status,receipt=sha(d/'receipt.json'),mission=sha(d/'result.json'),score=sha(d/'score.json')))
    manifest(d,list(d.iterdir()),d/'SHA256SUMS');check(d,d/'SHA256SUMS')
    name=f'AB23-world-{i:02d}-{s["slot"]}.zip'
    archive(d,list(d.iterdir()),D/name,s['slot']+'/')
    print(json.dumps(dict(status=status,name=name)))
def close():
    roster=obj(R/'roster.json')['slots'];dirs=[world_dir(s) for s in roster]
    ledger=[]
    for i,d in enumerate(dirs):
        ent=bound(f'world-{i:02d}');assert obj(d/'settled.json')['status']=='complete'
        ledger.append(dict(accession=ent,manifest=sha(d/'SHA256SUMS'),settlement=sha(d/'settled.json'),claim=bound(f'claim-{i:02d}')))
    write(R/'closure.json',dict(roster=sha(R/'roster.json'),ledger=ledger))
    rows=[obj(d/'score.json') for d in dirs]
    write(R/'assessment.json',dict(**assess(rows),worlds=rows,
          trajectories=[trajectory(dirs[i],dirs[i+1]) for i in range(0,8,2) if rows[i]['mission']['coverage'] and rows[i+1]['mission']['coverage']]))
if __name__=='__main__':
    action=sys.argv[1]
    if action=='accession':accession(*sys.argv[2:])
    elif action in ('claim','advance'):globals()[action](int(sys.argv[2]))
    else:{'freeze':freeze,'activate':activate,'close':close}[action]()
