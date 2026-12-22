"""E1 Python non-stepping preflight: reference conformance, T9 comparison, T10, T11, T12.
Usage: python -I scripts/e1/preflight_e1.py <js_preflight.json> <vectors.json> <out.json> <scratch_dir> <hosted_dir>
"""
import csv, json, math, os, shutil, sys, time
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts' / 'e1'))
import analyze_e1 as A                      # noqa: E402
import e1_reflex_reference as rr            # noqa: E402

js, vec, outp, scratch, hosted = sys.argv[1:6]
js = json.loads(Path(js).read_text()); vec = json.loads(Path(vec).read_text())
scratch = Path(scratch); hosted = Path(hosted)
out = dict(tests={}); t0 = time.process_time()
def res(i, name, ok, **kw): out['tests'].setdefault(i, []).append(dict(name=name, passed=bool(ok), **kw))

# ---------------- conformance: JS composition and state machine against the Python reference
bad = 0
for v in vec['compose']:
    ref = rr.command(v['base'], v['off'], v['lo'], v['hi'], v['angle'], v['kp'], v['ms'])
    bad += ref != v['speed']
res('CONF', f"JS wrapper composition equals reference command() bitwise for {len(vec['compose'])} non-zero-offset vectors", bad == 0, mismatches=bad)
EV = {'trigger': 1, 'ignored_response': 2, 'ignored_refractory': 3, 'gated': 4, 'abstain_singular': 5}
mism = 0; total = 0
for s in vec['sequences']:
    L = rr.LimbReflex(rr.ReflexParams())
    for m, (Jn, Jh, Jup, jac, scoring, off_js, code_js) in enumerate(s['steps']):
        n_log = len(L.log)
        off = L.tick(m, Jn, Jh, Jup, jac, s['th'], scoring=bool(scoring))
        ev = EV[L.log[-1][1]] if len(L.log) > n_log else (9 if not scoring else 0)
        total += 1
        if off != off_js or ev != int(code_js) % 10: mism += 1
res('CONF', f"JS LimbState equals reference LimbReflex on {total} random ticks (offsets and events)", mism == 0, mismatches=mism)

# ---------------- T9: JS archived replay equals the Python replay published with the review bundle
ref = {}
with open(ROOT / 'scripts' / 'e1' / 'sensor_replay_archived_worlds.csv') as f:
    for row in csv.DictReader(f):
        if row['load_gate'] == 'True': ref[(row['world'], int(row['limb']))] = row
agree = 0; n = 0
for w in js['archived_replay']:
    for limb, ft in enumerate(w['first_trigger_by_limb']):
        r = ref[(w['world'], limb)]; n += 1
        if ft is None: agree += r['first_t'] == ''
        else: agree += (r['first_t'] != '' and abs(float(r['first_t']) - ft['t']) < 5e-5 and abs(float(r['first_jac']) - ft['jac']) < 5e-5)
res('T9', 'JS replay of archived dev.21 worlds reproduces the reviewed Python replay (first trigger time and Jacobian per limb)', agree == n, agreed=agree, of=n)
pre = [c for w in js['archived_replay'] for c in []]
res('T9', 'no candidate before any obstacle contact in the archived approach (reviewed replay)',
    all(int(r['candidates_before_any_obstacle_contact']) == 0 for r in ref.values()))

# ---------------- T10: translated analyzer equals archived dev.21 results at zero shift; translation invariance
W = ROOT / 'release-v035-dev21' / 'worlds'
same = 0; base = {}
for d in sorted(W.iterdir()):
    X, M, T = A.evaluate(d, 0.0)
    base[d.name] = (M, T)
    same += json.loads(json.dumps(M, sort_keys=True, allow_nan=False)) == json.loads((d / 'result.json').read_bytes())
res('T10', 'translated analyzer at delta = 0 reproduces all twelve archived dev.21 result.json files exactly', same == 12, identical=same)

def shifted(src, dst, delta):
    dst.mkdir(parents=True)
    for f in ('claim.json', 'assembly.json', 'metrics.json', 'counts.u16'): shutil.copy(src / f, dst / f)
    q = np.fromfile(src / 'endpoints.f64', '<f8').reshape(-1, 64).copy()
    for i in range(6): q[:, 3 + 6 * i] += delta
    q.astype('<f8').tofile(dst / 'endpoints.f64')
    h = json.loads((src / 'claim.json').read_bytes())['hz']
    q[::h // 120].astype('<f8').tofile(dst / 'sparse.f64')
    pts = np.fromfile(src / 'points.bin', np.dtype([('a', 'V16'), ('px', '<f8'), ('py', '<f8'), ('nx', '<f8'), ('ny', '<f8'), ('ox', '<f8'), ('rest', 'V32')])).copy()
    pts['px'] += delta; pts['ox'] += delta
    pts.tofile(dst / 'points.bin')

KEYS = ('outcome', 'eligibility', 'geometric_achieved', 'geometric_retained', 'first_s', 'supported_retained', 'finish', 'full_support',
        'qualifying_suffix_s', 'suspicious_steps', 'near_steps', 'contact_steps', 'normal_transitions', 'coverage', 'valid')
plan = [(w, dl) for w in sorted(base) for dl in (0.3, 0.7, 28.0)] + [(w, dl) for w in ('d0-g3-05-B', 'd0-g4-02-A') for dl in (0.1, 0.2, 0.4, 0.5, 0.6)]
mismatch = []; maxdiff = 0.0
if scratch.exists(): shutil.rmtree(scratch)
for w, dl in plan:
    dst = scratch / f'{w}+{dl}'
    shifted(W / w, dst, dl)
    X, M, T = A.evaluate(dst, dl)
    M0, T0 = base[w]
    for k in KEYS:
        if json.dumps(M[k]) != json.dumps(M0[k]): mismatch.append((w, dl, k))
    if (M['rank'] is None) != (M0['rank'] is None) or (M['rank'] and M['rank'][:4] != M0['rank'][:4]): mismatch.append((w, dl, 'rank'))
    for k in ('outcome', 'failed_requirements', 'support_steps', 'eligible', 'posture', 'clearance'):
        if T.get(k) != T0.get(k): mismatch.append((w, dl, 'e1t.' + k))
    for k in ('min_obstacle_m', 'min_ground_m', 'upright_fraction', 'max_step_translation_m', 'signed_displacement_m'):
        maxdiff = max(maxdiff, abs((M[k] or 0) - (M0[k] or 0)))
    maxdiff = max(maxdiff, abs((M['rear_m'] - dl) - M0['rear_m']), abs((M['front_m'] - dl) - M0['front_m']))
    shutil.rmtree(dst)
res('T10', f'translation invariance: {len(plan)} shifted copies (all worlds at 0.3, 0.7, 28.0 m; two worlds at five more shifts) give identical AB21-M and E1-T classifications',
    not mismatch, mismatches=mismatch[:10], max_abs_numeric_difference=maxdiff)
res('T10', 'translated support predicate boundaries', all([
    A.loads([((1, 0), 'floor', 3.0 + 0.4, 0.0, 0.0, 1.0, 1.0, 0.0)], 1.0, 960, 0.4)[2] is True,
    A.loads([((1, 0), 'floor', 3.0 + 0.4 - 1e-9, 0.0, 0.0, 1.0, 1.0, 0.0)], 1.0, 960, 0.4)[2] is False,
    A.loads([((1, 0), 'crest', 2.0 + 0.4, 0.1, 0.0, 1.0, 1.0, 0.0)], 1.0, 960, 0.4)[0] is True,
    A.loads([((1, 0), 'crest', 2.0 + 0.4 - 1e-9, 0.1, 0.0, 1.0, 1.0, 0.0)], 1.0, 960, 0.4)[0] is False,
    A.geomlevel(0, 3.02 + 0.7 - 0.5e-10, 0, True, 0.7) == 3, A.geomlevel(0, 3.02 + 0.7 - 2e-10, 0, True, 0.7) == 2]))

# ---------------- T11: E1-T witnesses at both rates
def synth(h, delta, support_steps, rear_drop_at=None, upright_drop_at=None, reasons=None):
    n = 14 * h; w = 512 * (h // 480)
    g = np.zeros((n + 1, 4)); g[:, 1] = 3.02 + delta + 0.05; g[:, 3] = 0.01
    if rear_drop_at is not None: g[n - w + rear_drop_at, 1] = 3.02 + delta - 2e-10
    up = np.ones(n + 1, bool)
    if upright_drop_at is not None: up[n - w + upright_drop_at] = False
    good = [((1, 0), 'floor', 3.5 + delta, 0.0, 0.0, 1.0, 10.0, 0.0)]
    wg = [good if i < support_steps else [] for i in range(w)]
    X = dict(h=h, n=n, end=n, g=g, up=up, start=4 * h, wgroups=wg, mass=4.0)
    M = dict(eligibility=reasons or ['eligible'])
    return A.e1t(None, delta, X, M)
cases = []
for h in (960, 1920):
    need = 128 * (h // 480)
    cases += [(f'{h} Hz support {need} of {4*need} steps passes', synth(h, 0.3, need)['outcome'] == 'PASS'),
              (f'{h} Hz support {need-1} fails on support only', synth(h, 0.3, need - 1)['failed_requirements'] == ['support']),
              (f'{h} Hz clearance lost at one window endpoint fails', synth(h, 0.3, need, rear_drop_at=7)['failed_requirements'] == ['clearance']),
              (f'{h} Hz clearance lost at the first window endpoint fails', synth(h, 0.3, need, rear_drop_at=0)['failed_requirements'] == ['clearance']),
              (f'{h} Hz upright lost at the last endpoint fails', synth(h, 0.3, need, upright_drop_at=512 * (h // 480))['failed_requirements'] == ['posture']),
              (f'{h} Hz depth in (2, 6] mm with criteria met is UNRESOLVED', synth(h, 0.3, need, reasons=['unresolved_geometry'])['outcome'] == 'UNRESOLVED'),
              (f'{h} Hz depth > 6 mm is INVALID', synth(h, 0.3, need, reasons=['definite_penetration'])['outcome'] == 'INVALID'),
              (f'{h} Hz suspect sweep with criteria met is UNRESOLVED', synth(h, 0.3, need, reasons=['suspect_sweep'])['outcome'] == 'UNRESOLVED'),
              (f'{h} Hz documented failure with unresolved geometry is FAIL and ineligible',
               (lambda T: T['outcome'] == 'FAIL' and T['eligible'] is False)(synth(h, 0.3, need - 1, reasons=['unresolved_geometry']))),
              (f'{h} Hz window sizes', (lambda T: (T['window_steps'], T['window_endpoints'], T['support_required_steps']) == ((1024, 1025, 256) if h == 960 else (2048, 2049, 512)))(synth(h, 0.3, need)))]
for name, ok in cases: res('T11', name, ok)

# ---------------- T12: resource ceilings and storage
def worst(hz):
    steps = 14 * hz
    return (steps + 1) * 512 + (14 * 120 + 1) * 512 + steps * (2 + 44 * 88) + 512 * 1024 + 6721 * 4 * 8 * 8
w960, w1920 = worst(960), worst(1920)
total = 36 * w960 + 8 * w1920
st_local = os.statvfs(str(ROOT)); st_host = os.statvfs(str(hosted))
local_free = st_local.f_bavail * st_local.f_frsize; host_free = st_host.f_bavail * st_host.f_frsize
out['resources'] = dict(worst_world_960=w960, worst_world_1920=w1920, worst_raw_total=total, steps_total=36 * 13440 + 8 * 26880,
                        local_free_bytes=local_free, hosted_free_bytes=host_free,
                        local_required_bytes=16 * 2**30, hosted_required_bytes=8 * 2**30,
                        worst_staging_need=4 * total + 64 * 2**20)
res('T12', 'worst-case raw bytes per world (44-point cap plus reflex log) match the ledger', w960 == 62053888 and w1920 == 121001728)
res('T12', 'worst-case roster raw total within ledger and 698,880 steps', total == 3201953792 and out['resources']['steps_total'] == 698880)
res('T12', 'local staging capacity at least 16 GiB and above four times worst-case raw', local_free >= 16 * 2**30 and local_free >= 4 * total)
res('T12', 'hosted evidence capacity at least 8 GiB', host_free >= 8 * 2**30)
out['cpu_s'] = time.process_time() - t0
allt = [t for v in out['tests'].values() for t in v]
out['summary'] = dict(tests=len(allt), passed=sum(t['passed'] for t in allt))
Path(outp).write_text(json.dumps(out, indent=1, sort_keys=True))
print(json.dumps(out['summary']), round(out['cpu_s'], 1))
sys.exit(0 if out['summary']['passed'] == out['summary']['tests'] else 1)
