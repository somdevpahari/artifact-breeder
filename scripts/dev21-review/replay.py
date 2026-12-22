"""Scientific replay from a delivered copy. No physical worlds or seed generation."""
import hashlib,json,os,sys,subprocess,tempfile
from pathlib import Path
from assessment import suite,R,read
from analyze import analyze
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def check(root,path):
    seen=set()
    for line in path.read_text().splitlines():
        h,n=line.split('  ',1);assert n not in seen and sha(root/n)==h,n
        seen.add(n)
    return seen
def main():
    os.environ['PYTHONDONTWRITEBYTECODE']='1'
    check(Path('.'),R/'SHA256SUMS')
    check(Path('.'),R/'freeze.sha256')
    with tempfile.TemporaryDirectory() as d:
        subprocess.run([sys.executable,'scripts/obstacle-progress/replay.py',str(Path(d)/'baseline')],check=True,stdout=subprocess.DEVNULL)
    for prog in ('test_policy','decode_test'):
        subprocess.run([sys.executable,f'scripts/dev21/{prog}.py'],check=True)
    assert json.loads(subprocess.check_output(['node','--import','tsx','scripts/dev21/preflight.mjs']))==read(R,'nonstepping.json')
    ss=read(R,'roster.json')
    assert ss['activation']==sha(R/'activation.json') and read(R,'activation.json')['freeze']==sha(R/'freeze.sha256')
    closure=read(R,'closure.json')
    for s in ss['slots']:
        d=R/'worlds'/s['slot'];files=check(d,d/'SHA256SUMS')
        assert files=={p.name for p in d.iterdir() if p.name!='SHA256SUMS'}
        assert read(d,'claim.json')==dict(**s,roster=sha(R/'roster.json'),freeze=sha(R/'freeze.sha256'))
        rec=read(d,'receipt.json');sett=read(d,'settled.json')
        assert rec['claim']==sha(d/'claim.json') and sett['receipt']==sha(d/'receipt.json') and sett['result']==sha(d/'result.json')
        ent=closure['worlds'][s['ordinal']]
        assert ent['settlement']==sha(d/'settled.json') and ent['manifest']==sha(d/'SHA256SUMS')
        for n,v in rec['files'].items():assert v==dict(sha256=sha(d/n),bytes=(d/n).stat().st_size)
        result=json.loads(json.dumps(analyze(d),allow_nan=False));assert result==read(d,'result.json'),s['slot']
        print(s['slot'],result['outcome'])
    assert suite()==read(R,'assessment.json')
    check(Path('.'),R/'SHA256SUMS')
    print('12 records and outcomes, 8 arm contrasts, 6 design comparisons, terminal diagnostics, both generations of synthetic tests and final manifest verified.')
if __name__=='__main__':main()
