"""Verify three predecessor ZIPs and included dev.18 selectors; no restoration writes."""
from pathlib import Path
from zipfile import ZipFile
import hashlib,json,sys
def digest(data):
    return hashlib.sha256(data).hexdigest()
def main(folder):
    archives=[
      ('18-obstacle-mission','f3f0b453116107d33fc3b757833d37e606e24eddca0545432db3aab3233f5e2b','artifact-breeder/','release-v035-dev18/SHA256SUMS',33),
      ('19-recovery','10193a5451a276bb73962b610eac91d5377b6f2e027b5e5a48ab2888e8b6153e','dev19-recovery/','SHA256SUMS',13),
      ('19-R-evidence-closeout','adba28e4aca7d85359f35bdfc1fa6b78f4b4188098e7d95aa385c7fe40dd6f8c','dev19-R/','SHA256SUMS',10)]
    results=[]
    for key,want,root,manifest,total in archives:
        p=folder/('artifact-breeder-v0.3.5-dev.'+key+'.zip')
        assert digest(p.read_bytes())==want
        with ZipFile(p) as z:
            records=[l.split('  ',1) for l in z.read(root+manifest).decode().splitlines()]
            assert len(z.namelist())==len(set(z.namelist()))==total+1 and len(records)==total
            assert set(z.namelist())=={root+n for h,n in records}|{root+manifest}
            for h,n in records:
                assert digest(z.read(root+n))==h
                if key.startswith('18') and Path(n).is_file(): assert digest(Path(n).read_bytes())==h
        results.append(dict(name=p.name,sha256=want,entries=total))
    print(json.dumps(results,indent=2))
if __name__=='__main__':main(Path(sys.argv[1]))
