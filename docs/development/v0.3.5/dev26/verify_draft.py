"""Read-only AB26-R1 design checks. Standard library only. No simulator or launcher."""
import csv
import hashlib
import itertools
import json
from collections import Counter, defaultdict
from pathlib import Path

base = Path(__file__).resolve().parent
identity = json.loads((base / 'design.json').read_text(encoding='utf8'))
git = json.loads((base / 'source.json').read_text(encoding='utf8'))
def require(ok, field):
    if not ok:
        raise ValueError(field)

require(identity['protocol'] == 'AB26-R1' and identity['status'] == 'DRAFT_ONLY'
        and identity['authorized_trials'] == 0 and identity['activated'] is False, 'scope')
for name, key in [('AB26-R1.md','protocol_text'), ('slots.csv','slots'), ('source.json','source_list')]:
    require(hashlib.sha256((base/name).read_bytes()).hexdigest() == identity[key+'_sha256'], name)
for walker, digest in identity['walkers'].items():
    require(git['files']['release-v035-dev16/designs/'+walker+'.json']['sha256'] == digest, walker)
require(git['commit'] == '6efb6427f6bb109ae95969894e89e34a4bae126f' and len(git['files']) == 21, 'source')
settings = {'B':[960,256,3], 'T':[1920,256,3], 'I':[960,512,3]}
require(identity['numerics']==settings and identity['settle_s']==4 and identity['score_s']==10
        and identity['command_hz']==480, 'clocks')
with (base/'slots.csv').open(encoding='utf8', newline='') as stream:
    rows = list(csv.DictReader(stream))
cells, pairs = defaultdict(list), defaultdict(list)
for i,row in enumerate(rows,1):
    require(row['status']=='DRAFT_ONLY' and row['slot']==f'D{i:03}', 'IDs')
    key = tuple(row[k] for k in ['design','assembly','friction','tilt_rad','setting'])
    require((i <= 36) == (key[2:4] == ('0.90','0.000')), 'quality gate')
    n = settings[key[-1]]
    require([int(row[k]) for k in ['hz','velocity_iterations','position_iterations']]==n, 'settings')
    require(int(row['steps_max'])==n[0]*14,'duration')
    cells[key].append(row)
    require(row['parent_primary']==cells[key][0]['slot'] and row['pair']==cells[key][0]['pair'], 'QA parent')
    if row['role']=='PRIMARY_ON':
        pairs[row['pair']].append(key)
possible=set(itertools.product(('g3-05','g4-02'),'PL',('0.90','0.80'),('0.000','0.001','-0.001'),settings))
require(set(cells)==possible and len(pairs)==36,'full grid')
for key, group in cells.items():
    roles=['PRIMARY_ON']
    if key[2:4]==('0.90','0.000'):
        roles+=['REPEAT_ON','TWIN_OFF']
    require([r['role'] for r in group]==roles,'triplets')
for j in range(1,37):
    a,b=pairs[f'P{j:02}']
    require(a[:1]+a[2:]==b[:1]+b[2:] and a[1]+b[1]==('PL' if j%2 else 'LP'), 'matched pair')
roles=Counter(row['role'] for row in rows)
require(roles=={'PRIMARY_ON':72,'REPEAT_ON':12,'TWIN_OFF':12},'roles')
steps=sum(int(r['steps_max']) for r in rows)
primary=sum(int(r['steps_max']) for r in rows if r['role']=='PRIMARY_ON')
ticks=sum(int(r['steps_max'])//(int(r['hz'])//480) for r in rows)
limits=identity['proposed_limits']
require(primary==limits['steps_primary']==1290240 and steps==limits['steps_total']==1720320
        and ticks==limits['ticks_total']==645120, 'arithmetic')
require(limits['primary']==72 and limits['checks']==24 and limits['total']==len(rows)==96,'ceiling')
for kind in ('cpu','wall'):
    require(len(rows)*limits['slot_'+kind+'_s']+limits[kind+'_reserve_s']<=limits[kind+'_s'],kind)
ceiling=(26881*1024+26880*(2+limits['points_per_step']*128)+16*2**20)
require(ceiling<=limits['slot_MiB']*2**20 and limits['slot_MiB']*96+1024*limits['shared_GiB']
        <=1024*limits['per_copy_GiB'],'storage')
print(json.dumps(dict(status='DRAFT_ONLY', roles=roles, matched_pairs=len(pairs), primary_steps_cap=primary,
                      total_steps_cap=steps, command_ticks_cap=ticks, proposed_worst_record_bytes=ceiling,
                      mechanical_runs_started=0),indent=2))
