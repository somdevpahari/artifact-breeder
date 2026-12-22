"""Verify both checkpoints and replay new scientific outputs in a temporary directory."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path('release-v035-dev22')
scripts = Path('scripts/dev22-support-forensics')
def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def verify(manifest):
    entries = manifest.read_text().splitlines()
    for line in entries:
        expected, name = line.split('  ', 1)
        if digest(Path(name)) != expected:
            raise ValueError(f'Checksum mismatch for {name}')
    return len(entries)

def run(script, *args):
    return subprocess.check_output([sys.executable, str(scripts/script), *map(str,args)], text=True,
        env={**os.environ, 'PYTHONDONTWRITEBYTECODE':'1','OPENBLAS_NUM_THREADS':'1','PYTHONOPTIMIZE':''}).strip()

def main():
    manifests = [Path('release-v035-dev21/SHA256SUMS'), root/'SHA256SUMS']
    before = [verify(m) for m in manifests]
    if before[0] != 275:
        raise ValueError('Unexpected parent manifest count')
    with tempfile.TemporaryDirectory() as temp:
        temp = Path(temp)
        result = run('audit.py', temp/'data')
        expected = {p.name: digest(p) for p in (root/'data').iterdir()}
        actual = {p.name: digest(p) for p in (temp/'data').iterdir()}
        if actual != expected or len(expected) != 39:
            raise ValueError('Scientific output mismatch')
        fixtures = run('contract_checks.py')
        if fixtures != (root/'contract-checks.log').read_text().strip():
            raise ValueError('Analytical fixture replay mismatch')
        run('report.py', temp/'report.html')
        if digest(temp/'report.html') != digest(root/'REPORT.html'):
            raise ValueError('Report mismatch')
    after = [verify(m) for m in manifests]
    print(json.dumps(dict(manifest_entries_before=before,manifest_entries_after=after,
        comparison='byte-identical', matched_diagnostic_files=len(expected), report_reproduced=True,
        analysis_log=result, analytical_log=fixtures,new_physics_worlds=0),indent=2))

if __name__=='__main__':
    main()
