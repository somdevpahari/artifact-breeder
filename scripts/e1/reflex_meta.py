"""Design facts used by the E1 settlement: base frequency and limb topology from the frozen genome and compiled plan."""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]


def design_info(design):
    g = json.loads((ROOT / 'release-v035-dev16' / 'designs' / f'{design}.json').read_bytes())
    g = g.get('genome', g)
    plan = json.loads((ROOT / 'release-v035-dev18' / 'static.json').read_bytes())[design]['plan']
    distal = []
    for j in plan['joints']:
        if j['parent'] != 0: continue
        part = j['child']
        while True:
            nxt = [q for q in plan['joints'] if q['parent'] == part]
            if not nxt: break
            part = nxt[0]['child']
        distal.append(part)
    segs = [s for limb in g['limbs'] for s in limb['segments']]
    return dict(frequency=g['frequency'], distal_parts=distal, total_mass=plan['totalMass'],
                max_torque=[s['maxTorque'] for s in segs], limits=[(s['limitLo'], s['limitHi']) for s in segs])
