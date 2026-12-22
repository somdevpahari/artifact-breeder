"""Offline delivered-copy replay for dev.24 (no mechanics, no dispatch).

Run from a clean root into which the dev.21, dev.22, dev.23 and dev.24 archives were extracted in that order:
    OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 python3 -I scripts/dev24-review/replay.py [RECEIPT_PATH]
Checks every manifest, every world packet, the claim chain, G0 and inertness, then recomputes AB21-M (unmodified dev.21
analyzer on translated copies) and E1-T (independent implementation) for all 44 worlds and compares them, and the Q1-Q4
readings, with the archived analysis. Writes a JSON receipt outside the tree if a path is given, and prints it.
"""
import csv, hashlib, json, os, platform, subprocess, sys, tempfile, time
from pathlib import Path
import numpy as np

ROOT = Path.cwd()
assert (ROOT / 'release-v035-dev24').is_dir(), 'run from the restored artifact-breeder root'
c0, w0 = time.process_time(), time.time()
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
out = {'checks': {}, 'python': sys.version, 'numpy': np.__version__, 'platform': platform.platform()}
def check(name, ok, detail=None):
    out['checks'][name] = {'ok': bool(ok), **({'detail': detail} if detail is not None else {})}

# 1. manifests of all four increments and path disjointness
counts, sets = {}, {}
for rel in ('release-v035-dev21/SHA256SUMS', 'release-v035-dev22/SHA256SUMS', 'release-v035-dev23/SHA256SUMS', 'release-v035-dev24/SHA256SUMS'):
    lines = [l.split(None, 1) for l in (ROOT / rel).read_text().splitlines() if l.strip()]
    base = ROOT if rel != 'release-v035-dev24/SHA256SUMS' else ROOT
    bad = [f for h, f in lines if sha(base / f.strip()) != h]
    counts[rel] = (len(lines), len(lines) - len(bad))
    sets[rel] = {f.strip() for _, f in lines}
check('all manifest entries verify', all(a == b for a, b in counts.values()), counts)
d24 = sets['release-v035-dev24/SHA256SUMS']
overlap = sum(len(d24 & sets[k]) for k in sets if k != 'release-v035-dev24/SHA256SUMS')
check('dev.24 paths are disjoint from dev.21, dev.22 and dev.23', overlap == 0, overlap)

# 2. world packets, claim chain, G0 and inertness
R = ROOT / 'release-v035-dev24'
roster = json.loads((R / 'roster.json').read_text())['slots']
d21 = {}
for w in ('d0-g3-05-B', 'd0-g4-02-B'):
    for l in (ROOT / f'release-v035-dev21/worlds/{w}/SHA256SUMS').read_text().splitlines():
        h, f = l.split(); d21[(w, f)] = h
bad_packet, bad_chain, raw = [], [], {}
for i, s in enumerate(roster):
    d = R / 'worlds' / s['slot']
    sums = dict((l.split()[1], l.split()[0]) for l in (d / 'SHA256SUMS').read_text().splitlines())
    if any(sha(d / f) != h for f, h in sums.items()):
        bad_packet.append(s['slot'])
    claim = json.loads((d / 'claim.json').read_text())
    rec, disp = json.loads((d / 'receipt.json').read_text()), json.loads((d / 'dispatch.json').read_text())
    if not (claim['slot'] == s['slot'] and claim['ordinal'] == i and rec['claim'] == sha(d / 'claim.json') == disp['claim'] and rec['returncode'] == 0):
        bad_chain.append(s['slot'])
    raw[s['slot']] = {f: sums[f] for f in ('endpoints.f64', 'counts.u16', 'points.bin', 'sparse.f64')}
check('every per-world manifest verifies (44)', not bad_packet and len(roster) == 44, bad_packet)
check('claim chain and worker exit codes (44)', not bad_chain, bad_chain)
g0 = all(raw[roster[i]['slot']][f] == d21[(w, f)] for i, w in ((0, 'd0-g3-05-B'), (1, 'd0-g4-02-B')) for f in raw[roster[0]['slot']])
check('G0: slots 01 and 02 equal dev.21 d0-*-B raw arrays (complete SHA-256)', g0)
act = json.loads((R / 'activation.json').read_text())
check('activation bound the eight complete G0 hashes', all(act['g0_expected'][dsg][f] == d21[(w, f)] for dsg, w in (('g3-05', 'd0-g3-05-B'), ('g4-02', 'd0-g4-02-B')) for f in raw[roster[0]['slot']]))
by = {(s['design'], s['placement'], s['hz'], s['controller']): s['slot'] for s in roster}
inert = []
for (dsg, pl, hz, c), slot in by.items():
    if c == 'R':
        meta = json.loads((R / 'worlds' / slot / 'reflex.json').read_text())
        if meta['commands_modified'] == 0:
            inert.append(raw[slot] == raw[by[(dsg, pl, hz, 'O')]])
check('inertness: every R world without applied offset equals its O twin', all(inert), len(inert))

# 3. recompute outcomes and readings, compare with the archived analysis
with tempfile.TemporaryDirectory() as tmp:
    env = dict(os.environ, OPENBLAS_NUM_THREADS='1', PYTHONDONTWRITEBYTECODE='1')
    p = subprocess.run([sys.executable, '-I', str(ROOT / 'scripts/dev24-review/independent_e1.py'), str(R / 'worlds'), str(ROOT),
                        str(R / 'roster.json'), tmp], capture_output=True, text=True, env=env)
    check('independent re-analysis ran', p.returncode == 0, p.stderr[-500:] if p.returncode else None)
    q = subprocess.run([sys.executable, '-I', str(ROOT / 'scripts/dev24-review/readings.py'), tmp], capture_output=True, text=True, env=env)
    check('readings ran', q.returncode == 0, q.stderr[-500:] if q.returncode else None)
    def close(a, b):
        if isinstance(a, dict): return a.keys() == b.keys() and all(close(a[k], b[k]) for k in a)
        if isinstance(a, list): return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b))
        if isinstance(a, float) or isinstance(b, float):
            return a is not None and b is not None and abs(float(a) - float(b)) <= 1e-9 * max(1.0, abs(float(b)))
        return a == b
    new = list(csv.DictReader(open(Path(tmp) / 'independent_outcomes.csv')))
    old = list(csv.DictReader(open(R / 'analysis/independent_outcomes.csv')))
    def num(v):
        try: return float(v)
        except ValueError: return v
    mism = [o['slot'] for n, o in zip(new, old) if not close({k: num(v) for k, v in n.items()}, {k: num(v) for k, v in o.items()})]
    check('per-world outcomes reproduce the archived analysis (44)', not mism and len(new) == 44, mism)
    check('every AB21-M result equals the settled result.json', all(r['ab21m_matches_stored'] == 'True' for r in new))
    check('every E1-T result equals the settled e1t.json', all(r['e1t_matches_stored'] == 'True' for r in new))
    check('command holds exact at 2 (960 Hz) and 4 (1920 Hz) steps per tick', all(r['command_hold_ok'] == 'True' for r in new))
    check('Q1-Q4 readings reproduce the archived readings.json',
          close(json.loads((Path(tmp) / 'readings.json').read_text()), json.loads((R / 'analysis/readings.json').read_text())))
    rd = json.loads((Path(tmp) / 'readings.json').read_text())
out['summary'] = dict(worlds=len(new), ab21m_passes=sum(r['ab21m'] == 'PASS_STEP_RESOLVED' for r in new), e1t_passes=sum(r['e1t'] == 'PASS' for r in new),
                      q2=dict(g3=rd['Q2']['e1t/g3-05']['reading'], g4=rd['Q2']['e1t/g4-02']['reading']),
                      q3_e1t=dict((k, rd['Q3']['e1t'][k]) for k in ('scheduled', 'determinate', 'concordant', 'discordant', 'nonassessable')),
                      manifests=counts, mechanical_worlds_run=0)
out['all_ok'] = all(v['ok'] for v in out['checks'].values())
out['replay_cpu_s'] = time.process_time() - c0
out['child_cpu_s'] = sum(getattr(os.times(), k) for k in ('children_user', 'children_system'))
out['replay_wall_s'] = time.time() - w0
text = json.dumps(out, indent=1, sort_keys=True)
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_text(text)
print(text)
sys.exit(0 if out['all_ok'] else 1)
