"""Offline replay, writing only to a fresh output directory. Launch from project root."""
from pathlib import Path
import filecmp,hashlib,json,os,resource,subprocess,sys,time
out=Path(sys.argv[1]).resolve()
out.mkdir(parents=True,exist_ok=False)
os.environ['PYTHONDONTWRITEBYTECODE']='1'
r=Path('release-v035-dev20')
tools=Path('scripts/obstacle-progress')
def verify_manifest(path,old=False):
    for line in path.read_text().splitlines():
        h,n=line.split('  ',1)
        f=Path(n)
        if old and (r/'v20.1-source'/f.name).exists(): f=r/'v20.1-source'/f.name
        if hashlib.sha256(f.read_bytes()).hexdigest()!=h:raise ValueError(f)
verify_manifest(r/'SHA256SUMS')
for name in ['protocol-freeze','source-freeze','amendment-freeze','amendment-source']:
    verify_manifest(r/(name+'.sha256'),old=name=='source-freeze')
log=[]
for args in [[sys.executable,'scripts/obstacle/verify.py'],[sys.executable,str(tools/'boundaries.py')],
             [sys.executable,str(tools/'verify_progress.py'),str(out/'final')]]:
    t=time.monotonic()
    p=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
    log.append(dict(script=args[1],exit=p.returncode,stdout=p.stdout,wall_s=time.monotonic()-t))
    if p.returncode:raise SystemExit(p.stdout)
for f in (r/'final').iterdir():
    if not filecmp.cmp(f,out/'final'/f.name,shallow=False):raise ValueError(f)
verify_manifest(r/'SHA256SUMS')
print(json.dumps(dict(checks=log,byte_equal_outputs=sorted(f.name for f in (r/'final').iterdir()),
                      manifest_before_and_after='verified'),indent=2))
