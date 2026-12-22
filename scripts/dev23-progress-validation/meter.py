"""Append actual wall and child-tree CPU for one supervised campaign operation."""
import json, resource, subprocess, sys, time
from pathlib import Path
path,stage,*args=sys.argv[1:]
def cpu():
    r=resource.getrusage(resource.RUSAGE_CHILDREN)
    return r.ru_utime+r.ru_stime
begin=time.monotonic();before=cpu()
p=subprocess.run(args)
with Path(path).open('a') as f:
    print(json.dumps(dict(stage=stage,cpu_s=cpu()-before,wall_s=time.monotonic()-begin,exit=p.returncode)),file=f,flush=True)
sys.exit(p.returncode)
