"""Log child CPU and elapsed time even on failed exit. No live physics."""
import json,resource,subprocess,sys,time
from pathlib import Path
log=Path(sys.argv[1])
def cpu():
 r=resource.getrusage(resource.RUSAGE_CHILDREN)
 return r.ru_utime+r.ru_stime
start=time.monotonic()
before=cpu()
run=subprocess.run(sys.argv[2:],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
with log.open('x') as f:json.dump(dict(command=sys.argv[2:],exit=run.returncode,wall_s=time.monotonic()-start,
    process_tree_cpu_s=cpu()-before,output=run.stdout),f,indent=2)
print(run.stdout)
sys.exit(run.returncode)
