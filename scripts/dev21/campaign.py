"""Serial, write-once scientific ledger. A delivered-copy receipt is required for admission."""
from pathlib import Path
import hashlib,json,os,resource,secrets,subprocess,sys,time,zipfile
R=Path('release-v035-dev21')
D=Path('../../delivery21')
W=R/'worlds'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def obj(p):return json.loads(p.read_bytes())
def write(p,data):
    with p.open('x') as f:json.dump(data,f,sort_keys=True,indent=2,allow_nan=False)
def manifest(root,files,path):
    with path.open('x') as f:
        for p in sorted(files):f.write(f'{sha(p)}  {p.relative_to(root)}\n')
def check(root,path):
    for l in path.read_text().splitlines():
        h,n=l.split('  ',1);assert sha(root/n)==h,n
def archive(root,files,path,prefix=''):
    with zipfile.ZipFile(path,'x',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        for p in sorted(files):z.write(p,prefix+str(p.relative_to(root)))
def inputs():
    return sorted(p for base in ('scripts/dev21','docs/development/v0.3.5/dev21','release-v035-dev16/designs','src/core','scripts/obstacle','release-v035-dev18')
                  for p in Path(base).rglob('*') if p.is_file() and '__pycache__' not in p.parts)+[Path('package-lock.json'),Path('package.json')]
def freeze():
    manifest(Path('.'),inputs(),R/'freeze.sha256')
    pre=[p for p in R.glob('*') if p.is_file()]
    archive(Path('.'),inputs()+pre,D/'AB21-frozen-preflight.zip','artifact-breeder/')
def ensure():
    assert (R/'freeze-readback.json').exists()
    check(Path('.'),R/'freeze.sha256')
    assert obj(R/'freeze-readback.json')['sha256']==sha(D/'AB21-frozen-preflight.zip')
def activate():
    ensure();assert not (R/'activation.json').exists()
    seed='AB21/fresh-flat/1/'+secrets.token_hex(32)
    draws=[]
    for i in range(2):
        e={}
        for k,key,lo,hi in [('lift','spawnLift',0,.002),('angle','spawnAngle',-.01,.01),('friction','groundFriction',.8,1),('vx','initialVx',-.01,.01)]:
            a=json.dumps(['AB-stress-v1',seed,i,key],separators=(',',':')).encode()
            e[k]=lo+(hi-lo)*((int.from_bytes(hashlib.sha256(a).digest()[:8],'big')>>11)/2**53)
        draws.append(e)
    write(R/'activation.json',dict(freeze=sha(R/'freeze.sha256'),seed=seed,draws=draws))
    slots=[]
    for i,e in enumerate(draws):
        for name in ('g3-05','g4-02'):
            for arm,h,v in [('A',480,256),('B',960,256),('C',960,512)]:
                slots.append(dict(slot=f'd{i}-{name}-{arm}',ordinal=len(slots),design=name,physical=e,arm=arm,hz=h,iterations=v))
    write(R/'roster.json',dict(activation=sha(R/'activation.json'),slots=slots))
def ledger():
    return [obj(p) for p in sorted(R.glob('readback-[0-9][0-9].json'))]
def claim(i):
    ensure();roster=obj(R/'roster.json');assert roster['activation']==sha(R/'activation.json')
    entries=ledger();assert [x['ordinal'] for x in entries]==list(range(i))
    for ent in entries:
        q=D/ent['name'];assert sha(q)==ent['sha256']
    s=roster['slots'][i];d=W/s['slot'];d.mkdir(parents=True,exist_ok=False)
    write(d/'claim.json',dict(**s,roster=sha(R/'roster.json'),freeze=sha(R/'freeze.sha256')))
    path=D/f'AB21-claim-{i:02d}.zip'
    archive(Path('.'),[d/'claim.json',R/'roster.json',R/'activation.json',R/'freeze-readback.json',*R.glob('readback-*.json')],path)
def advance(i):
    ensure();s=obj(R/'roster.json')['slots'][i];d=W/s['slot']
    assert obj(d/'claim.json')==dict(**s,freeze=sha(R/'freeze.sha256'),roster=sha(R/'roster.json'))
    assert obj(d/'claim-readback.json')['sha256']==sha(D/f'AB21-claim-{i:02d}.zip')
    write(d/'dispatch.json',dict(claim=sha(d/'claim.json'),start=time.time()))
    def limits():resource.setrlimit(resource.RLIMIT_CPU,(60,60))
    before=resource.getrusage(resource.RUSAGE_CHILDREN);t=time.monotonic()
    try:
        run=subprocess.run(['node','--import','tsx','scripts/dev21/worker.mjs',str(d)],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=120,preexec_fn=limits)
        rc=run.returncode;msg=run.stdout.decode(errors='replace')
    except subprocess.TimeoutExpired:
        rc=124;msg='wall timeout'
    after=resource.getrusage(resource.RUSAGE_CHILDREN)
    rawfiles=[p for p in d.iterdir() if p.is_file()]
    raw_bytes=sum(p.stat().st_size for p in rawfiles)
    assert raw_bytes<=64*2**20
    write(d/'receipt.json',dict(claim=sha(d/'claim.json'),returncode=rc,log=msg,raw_bytes=raw_bytes,
        cpu_s=(after.ru_utime+after.ru_stime)-(before.ru_utime+before.ru_stime),wall_s=time.monotonic()-t,
        files={p.name:{'sha256':sha(p),'bytes':p.stat().st_size} for p in rawfiles}))
    t=time.process_time();wt=time.monotonic()
    try:
        if rc:raise ValueError(msg)
        from analyze import analyze
        result=analyze(d);status='complete'
    except Exception as e:
        result={'outcome':'UNRESOLVED','error':repr(e),'rank':None};status='investigate'
    write(d/'result.json',result)
    write(d/'settled.json',dict(status=status,receipt=sha(d/'receipt.json'),result=sha(d/'result.json'),analysis_cpu_s=time.process_time()-t,analysis_wall_s=time.monotonic()-wt))
    manifest(d,list(d.iterdir()),d/'SHA256SUMS');check(d,d/'SHA256SUMS')
    archive(d,list(d.iterdir()),D/f'AB21-world-{i:02d}-{s["slot"]}.zip',s['slot']+'/')
    print(s['slot'],status,result['outcome'],result.get('eligibility'),result.get('error'))
if __name__=='__main__':
    {'freeze':freeze,'activate':activate,'claim':claim,'advance':advance}[sys.argv[1]](*map(int,sys.argv[2:]))
