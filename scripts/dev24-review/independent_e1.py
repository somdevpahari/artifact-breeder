"""Independent read-only re-analysis of the 44 recovered E1 worlds (dev.24).

Written after the interrupted attempt, without using scripts/e1/analyze_e1.py or assess_e1.py.
It uses only the archived raw arrays, the frozen roster, the compiled plans in release-v035-dev18/static.json,
and the ORIGINAL dev.21 primitives (scripts/obstacle/geometry.py, scripts/dev21/retention.py, analyze.py).

AB21-M is cross-checked by running the unmodified dev.21 analyzer on copies whose x coordinates are shifted by
-delta = -(x_o - 2.00); E1-T is recomputed with an independent implementation of the frozen definition.
No mechanics are executed. Usage: python3 -I independent_e1.py WORLDS_DIR DEV21_ROOT ROSTER OUT_DIR
"""
import json, math, os, shutil, struct, sys, tempfile, time
from pathlib import Path
import numpy as np

WORLDS, D21, ROSTER, OUT = map(Path, sys.argv[1:5])
OUT.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(D21 / 'scripts/obstacle'))
sys.path.insert(0, str(D21 / 'scripts/dev21'))
os.chdir(D21)                                   # analyze.py reads release-v035-dev18/static.json relative to cwd
from geometry import Shape, Pose, gap, fixture_distance   # noqa: E402  (original dev.21 primitives)
import analyze as dev21                                    # noqa: E402  (original dev.21 analyzer, unmodified)

t0c, t0w = time.process_time(), time.time()
EPS = 1e-10
WIDTH = 64
PT = np.dtype([('ep', '<u4'), ('feat', '<i4'), ('part', 'u1'), ('sub', 'u1'), ('terr', 'u1'), ('ford', 'u1'),
               ('sidx', 'u1'), ('scount', 'u1'), ('mcount', 'u1'), ('pad', 'u1'), ('px', '<f8'), ('py', '<f8'),
               ('nx', '<f8'), ('ny', '<f8'), ('ox', '<f8'), ('oy', '<f8'), ('oa', '<f8'), ('N', '<f8'), ('T', '<f8')])
assert PT.itemsize == 88
STATIC = json.loads((D21 / 'release-v035-dev18/static.json').read_text())
roster = json.loads(ROSTER.read_text())['slots']
DISTAL = {0: 1, 1: 2, 2: 4, 3: 5}; PROX = {0: 0, 1: 1, 2: 2, 3: 4}


def load(slot):
    d = WORLDS / slot
    claim = json.loads((d / 'claim.json').read_text())
    hz = claim['hz']
    E = np.fromfile(d / 'endpoints.f64', '<f8').reshape(-1, WIDTH)
    cnt = np.fromfile(d / 'counts.u16', '<u2')
    pts = np.fromfile(d / 'points.bin', PT)
    assert len(cnt) == len(E) - 1 and cnt.sum() == len(pts)
    k = np.repeat(np.arange(1, len(cnt) + 1), cnt)
    R = np.fromfile(d / 'reflex.f64', '<f8').reshape(-1, 4, 8)
    return dict(d=d, claim=claim, hz=hz, E=E, cnt=cnt, pts=pts, k=k, R=R,
                metrics=json.loads((d / 'metrics.json').read_text()),
                reflexmeta=json.loads((d / 'reflex.json').read_text()))


def plan_shapes(design):
    p = STATIC[design]['plan']
    return [Shape(s['kind'], s['length'], s['width']) for s in p['parts']], p['totalMass'], p


def extents(E, shapes):
    P = E[:, 3:39].reshape(-1, 6, 6)
    x, y, a = P[:, :, 0], P[:, :, 1], P[:, :, 2]
    L = np.array([s.length for s in shapes]); w = np.array([s.width for s in shapes]) / 2
    ch = np.array([s.kind == 'chassis' for s in shapes])
    c, t = np.abs(np.cos(a)), np.abs(np.sin(a))
    hx = L * c / 2 + np.where(ch, w * t, w)
    hy = L * t / 2 + np.where(ch, w * c, w)
    return P, x - hx, y - hy, x + hx, y + hy


def e1t_world(W, xo):
    """Independent implementation of E1-T (revised E1 protocol section 7; dev.24 amendment)."""
    E, hz, pts, k = W['E'], W['hz'], W['pts'], W['k']
    shapes, mass, plan = plan_shapes(W['claim']['design'])
    n = len(E) - 1; r = hz // 480; win = 512 * r; start = 4 * hz
    P, x0, y0, x1, y1 = extents(E, shapes)
    rear, front, bottom = x0.min(1), x1.max(1), y0.min(1)
    ang = np.arctan2(np.sin(P[:, 0, 2]), np.cos(P[:, 0, 2]))
    up = np.abs(ang) <= math.pi / 3 + EPS
    box = (xo, 0.0, xo + 0.4, 0.1)
    # obstacle gaps: exact original gap() where the part AABB is within 0.05 m of the box, else AABB lower bound
    adx = np.maximum(0, np.maximum(box[0] - x1, x0 - box[2])); ady = np.maximum(0, np.maximum(box[1] - y1, y0 - box[3]))
    aabb = np.hypot(adx, ady)
    gaps = aabb.copy()
    near_idx = np.argwhere(aabb < 0.05)
    for i, j in near_idx:
        gaps[i, j] = gap(shapes[j], Pose(*P[i, j, :3]), box)
    min_obst = gaps.min()
    depth = -min(bottom.min(), min_obst)
    # suspicious sweep, as in dev.21 analyze.py, translated
    radii = np.array([(s.length + s.width) / 2 for s in shapes])
    delta = np.linalg.norm(np.diff(P[:, :, :2], axis=0), axis=2); rot = np.abs(np.diff(P[:, :, 2], axis=0))
    close = np.minimum(gaps[:-1], gaps[1:]) <= 0.025
    swept = delta + radii * rot
    leap = (np.minimum(P[:-1, :, 0], P[1:, :, 0]) < box[0]) & (np.maximum(P[:-1, :, 0], P[1:, :, 0]) > box[2]) & \
           (np.minimum(P[:-1, :, 1], P[1:, :, 1]) - radii < 0.1)
    warn = int(np.sum(np.any((close & (swept >= 0.10)) | leap, axis=1)))
    # observation completeness of contact evidence (same validity rules as retention.loads)
    valid_pts = np.isfinite(pts['N']) & (pts['N'] >= 0) & (np.abs(np.hypot(pts['nx'], pts['ny']) - 1) <= 1e-8) & \
                np.isfinite(pts['px']) & np.isfinite(pts['py']) & np.isin(pts['terr'], [0, 1])
    # far-floor support per step k in the window (dev.21 M3 predicate translated by delta: x >= xo + 1.00)
    kw = np.arange(n - win + 1, n + 1)
    thr = 0.05 * mass * 9.81 / hz
    sel = (k >= kw[0]) & (pts['terr'] == 0) & (pts['ny'] >= 0.9) & (np.abs(pts['py']) <= 0.025) & (pts['px'] >= xo + 1.0)
    prox = np.array([fixture_distance(shapes[p['part']], Pose(p['ox'], p['oy'], p['oa']), p['px'], p['py'],
                                      ('box', 'proximal', 'distal')[p['sub']]) for p in pts[sel]]) if sel.any() else np.zeros(0)
    ok = prox <= 0.025
    up_imp = np.zeros(n + 1)
    np.add.at(up_imp, k[sel][ok], (pts['ny'] * pts['N'])[sel][ok])
    supported = up_imp[kw] >= thr
    need = -(-win // 4)
    endpoints = np.arange(n - win, n + 1)
    margin = rear[endpoints] + EPS - (xo + 1.02)
    clearance = bool(np.all(margin >= 0))
    upright_frac = float(np.mean(up[start + 1:]))
    posture = upright_frac + EPS >= 0.90 and bool(np.all(up[endpoints]))
    sep = float(E[:, 39::5].max())
    numerical = []
    if not W['metrics']['metrics']['valid']: numerical.append('numerical_dq')
    if n != 14 * hz: numerical.append('incomplete')
    if sep > 0.020 + EPS: numerical.append('joint_separation')
    if max(front[0], front[start]) > xo - 0.02 + EPS: numerical.append('origin')
    if depth > 0.006 + EPS: numerical.append('definite_penetration')
    unresolved = ['unresolved_geometry'] if 0.002 + EPS < depth <= 0.006 + EPS else []
    suspicious = warn > 0
    complete = bool(valid_pts.all()) and n == 14 * hz
    failed = [nm for nm, v in (('clearance', clearance), ('support', int(supported.sum()) >= need), ('posture', posture)) if not v]
    if not complete: outcome = 'MISSING'
    elif numerical: outcome = 'INVALID'
    elif not failed and not unresolved and not suspicious: outcome = 'PASS'
    elif not failed: outcome = 'UNRESOLVED'
    else: outcome = 'FAIL'
    eligible = complete and not numerical and not unresolved and not suspicious
    def run(b):
        best = cur = 0
        for v in b:
            cur = cur + 1 if v else 0; best = max(best, cur)
        return best
    return dict(outcome=outcome, eligible=eligible, failed=failed, clearance=clearance, support_steps=int(supported.sum()),
                support_need=need, window_steps=win, window_endpoints=len(endpoints), min_rear_window=float(rear[endpoints].min()),
                min_margin_m=float(margin.min()), longest_far_floor_run=run(supported), upright_fraction=upright_frac,
                depth_mm=1000 * depth, min_floor_mm=1000 * float(bottom.min()), min_obstacle_m=float(min_obst),
                suspicious_steps=warn, numerical=numerical, unresolved=unresolved, joint_sep_max_m=sep,
                rear_final=float(rear[-1]), front_final=float(front[-1]), chassis_angle_final=float(ang[-1]),
                upright=up, rear=rear, P=P, mass=mass)


def any_floor_support(W, mass):
    """dev.21 support predicate with the x restriction removed (any floor point), every step 1..n."""
    E, hz, pts, k = W['E'], W['hz'], W['pts'], W['k']
    shapes, _, _ = plan_shapes(W['claim']['design'])
    n = len(E) - 1
    sel = (pts['terr'] == 0) & (pts['ny'] >= 0.9) & (np.abs(pts['py']) <= 0.025)
    sub = pts[sel]
    prox = np.array([fixture_distance(shapes[p['part']], Pose(p['ox'], p['oy'], p['oa']), p['px'], p['py'],
                                      ('box', 'proximal', 'distal')[p['sub']]) for p in sub])
    ok = prox <= 0.025
    up_imp = np.zeros(n + 1)
    np.add.at(up_imp, k[sel][ok], (sub['ny'] * sub['N'])[ok])
    return up_imp >= 0.05 * mass * 9.81 / hz


def longest(b):
    best = cur = 0
    for v in b:
        cur = cur + 1 if v else 0; best = max(best, cur)
    return best


def ab21m_shifted(W, xo, tmp):
    """Run the unmodified dev.21 analyzer on a copy translated by -(xo-2)."""
    d = Path(tmp) / W['claim']['slot']; d.mkdir()
    shift = xo - 2.0
    E = W['E'].copy(); hz = W['hz']
    if shift:
        E[:, 3:39:6] -= shift
    E.astype('<f8').tofile(d / 'endpoints.f64')
    E[::hz // 120].astype('<f8').tofile(d / 'sparse.f64')
    pts = W['pts'].copy()
    if shift:
        pts['px'] -= shift; pts['ox'] -= shift
    pts.tofile(d / 'points.bin'); W['cnt'].tofile(d / 'counts.u16')
    for f in ('assembly.json', 'metrics.json'):
        shutil.copy(W['d'] / f, d / f)
    c = W['claim']; (d / 'claim.json').write_text(json.dumps({'slot': c['slot'], 'hz': hz, 'design': c['design']}))
    res = dev21.analyze(d)
    shutil.rmtree(d)
    return res


def phases(W, design):
    f = STATIC[design]['plan'] and json.loads((D21 / f'release-v035-dev16/designs/{design}.json').read_text())
    freq = (f.get('genome', f))['frequency']
    pts, k, hz = W['pts'], W['k'], W['hz']
    ob = (pts['terr'] == 1) & (pts['N'] > 0)
    face = np.where(pts['ny'] >= 0.9, 'top', np.where(np.abs(pts['nx']) >= 0.9, 'side', 'corner'))
    def first(mask):
        idx = np.where(mask)[0]
        if not len(idx): return None
        i = idx[np.argmin(k[idx])]
        t = k[i] / hz
        return dict(t=float(t), part=int(pts['part'][i]), face=str(face[i]), phase=float((freq * (t - 4)) % 1),
                    y=float(pts['py'][i]))
    return dict(any=first(ob), L2=first(ob & (pts['part'] == 4)), L2_side=first(ob & (pts['part'] == 4) & (face == 'side')),
                L2_corner=first(ob & (pts['part'] == 4) & (face == 'corner')), L2_top=first(ob & (pts['part'] == 4) & (face == 'top')),
                obstacle_points=int(ob.sum()))


def reflex_events(W, e1):
    """Decode reflex.f64: per tick and limb [Jn, Jh, Jup, jac, code, applied, base, target]."""
    R, E, hz = W['R'], W['E'], W['hz']; r = hz // 480
    th = W['reflexmeta']['threshold_Ns']
    design = W['claim']['design']; plan = STATIC[design]['plan']
    genes = [s for limb in (json.loads((D21 / f'release-v035-dev16/designs/{design}.json').read_text()).get('genome')
                            or json.loads((D21 / f'release-v035-dev16/designs/{design}.json').read_text()))['limbs'] for s in limb['segments']]
    J = E[:, 39:].reshape(-1, 5, 5)
    out = []
    for limb in range(4):
        x = R[:, limb, :]
        code = x[:, 4].astype(int); ev = code % 10; st = code // 10
        applied = x[:, 5]; jac = x[:, 3]; Jup = x[:, 2]
        cand = (x[:, 1] >= th) & (x[:, 1] >= 0.7 * x[:, 0])
        resp = applied != 0
        ticks_resp = np.where(resp)[0]
        loaded = resp & (Jup >= th)
        reacq = int(np.sum(loaded[1:] & ~loaded[:-1] & resp[:-1]))
        signdis = int(np.sum(resp & (np.sign(jac) != np.sign(applied))))
        clipped = int(np.sum(resp & (np.abs(x[:, 7] - (x[:, 6] + applied)) > 1e-15)))
        j = PROX[limb]
        rows = ticks_resp * r
        rows = rows[rows < len(E)]
        trk = np.abs(J[rows, j, 1] - x[rows // r, 7]) if len(rows) else np.zeros(0)
        maxT = genes[j]['maxTorque']
        sat = np.mean(np.abs(J[np.clip(rows + 1, 0, len(E) - 1), j, 3]) >= maxT * (1 - 1e-6)) if len(rows) else None
        trig_t = [float(m * r / hz) for m in np.where(ev == 1)[0]]
        out.append(dict(limb=limb, candidates=int(np.sum(cand & (st * 0 == 0) & (np.arange(len(x)) * r >= 4 * hz))),
                        triggers=int(np.sum(ev == 1)), gated=int(np.sum(ev == 4)), abstained=int(np.sum(ev == 5)),
                        ignored=int(np.sum((ev == 2) | (ev == 3))), applied_ticks=int(resp.sum()), loaded_response_ticks=int(loaded.sum()),
                        reacquisitions=reacq, jacobian_sign_disagreement_ticks=signdis, clipped_ticks=clipped,
                        jac_abs_min=float(np.abs(jac[resp]).min()) if resp.any() else None,
                        jac_abs_max=float(np.abs(jac[resp]).max()) if resp.any() else None,
                        mean_abs_tracking_error_rad=float(trk.mean()) if len(trk) else None,
                        torque_saturation_fraction=float(sat) if sat is not None else None,
                        chassis_angle_range_during_response=[float(e1['P'][rows, 0, 2].min()), float(e1['P'][rows, 0, 2].max())] if len(rows) else None,
                        first_trigger_t=trig_t[0] if trig_t else None))
    return out


def holds(W):
    J = W['E'][:, 39:].reshape(-1, 5, 5)[:, :, 2]; r = W['hz'] // 480
    rows = J[1:]; m = len(rows) // r
    blk = rows[:m * r].reshape(m, r, 5)
    return bool(np.all(blk == blk[:, :1, :]))


rows, per_world = [], {}
raw_hash = {}
import hashlib
with tempfile.TemporaryDirectory() as tmp:
    for s in roster:
        slot, design, xo = s['slot'], s['design'], s['xo']
        W = load(slot)
        assert W['claim']['slot'] == slot and W['claim']['xo'] == xo
        e1 = e1t_world(W, xo)
        ab = ab21m_shifted(W, xo, tmp)
        stored = json.loads((W['d'] / 'result.json').read_text())
        stored_e1 = json.loads((W['d'] / 'e1t.json').read_text())
        ph = phases(W, design)
        anyfl = any_floor_support(W, e1['mass'])
        n = len(W['E']) - 1; hz = W['hz']; r = hz // 480
        last_half = anyfl[n - hz // 2 + 1:n + 1]; win = anyfl[n - 512 * r + 1:n + 1]
        ev = reflex_events(W, e1)
        keys = ('outcome', 'eligibility', 'finish', 'full_support', 'geometric_achieved', 'geometric_retained', 'qualifying_suffix_s', 'rank')
        norm = lambda v: json.loads(json.dumps(v))
        ab_agree = {kk: norm(ab[kk]) == norm(stored[kk]) for kk in keys}
        raw_hash[slot] = {f: hashlib.sha256((W['d'] / f).read_bytes()).hexdigest() for f in ('endpoints.f64', 'counts.u16', 'points.bin', 'sparse.f64')}
        rec = dict(slot=slot, design=design, controller=s['controller'], placement=s['placement'], xo=xo, hz=hz,
                   ab21m=ab['outcome'], ab21m_eligibility=ab['eligibility'], ab21m_finish=ab['finish'], ab21m_full_support=ab['full_support'],
                   ab21m_suffix_s=ab['qualifying_suffix_s'], ab21m_rank=json.dumps(ab['rank']), ab21m_retained=ab['geometric_retained'], ab21m_achieved=ab['geometric_achieved'],
                   ab21m_matches_stored=all(ab_agree.values()), ab21m_mismatch_fields=[kk for kk, v in ab_agree.items() if not v],
                   e1t=e1['outcome'], e1t_eligible=e1['eligible'], e1t_failed=';'.join(e1['failed']), e1t_support_steps=e1['support_steps'],
                   e1t_support_need=e1['support_need'], e1t_min_rear=e1['min_rear_window'], e1t_min_margin=e1['min_margin_m'],
                   e1t_matches_stored=(e1['outcome'] == stored_e1['outcome'] and e1['support_steps'] == stored_e1['support_steps']
                                       and e1['eligible'] == stored_e1['eligible']),
                   upright_fraction=e1['upright_fraction'], depth_mm=e1['depth_mm'], min_floor_mm=e1['min_floor_mm'],
                   min_obstacle_m=e1['min_obstacle_m'], suspicious_steps=e1['suspicious_steps'], joint_sep_max_mm=1000 * e1['joint_sep_max_m'],
                   rear_final=e1['rear_final'], front_final=e1['front_final'], chassis_angle_final=e1['chassis_angle_final'],
                   command_hold_ok=holds(W), obstacle_points=ph['obstacle_points'],
                   first_any_t=ph['any']['t'] if ph['any'] else None, first_any_part=ph['any']['part'] if ph['any'] else None,
                   first_any_face=ph['any']['face'] if ph['any'] else None, first_any_phase=ph['any']['phase'] if ph['any'] else None,
                   first_L2_t=ph['L2']['t'] if ph['L2'] else None, first_L2_face=ph['L2']['face'] if ph['L2'] else None,
                   first_L2_phase=ph['L2']['phase'] if ph['L2'] else None,
                   first_L2_corner_t=ph['L2_corner']['t'] if ph['L2_corner'] else None,
                   first_L2_top_t=ph['L2_top']['t'] if ph['L2_top'] else None,
                   final_half_any_floor_supported=int(last_half.sum()), final_half_any_floor_longest_run=longest(last_half),
                   e1t_window_any_floor_supported=int(win.sum()), e1t_window_any_floor_longest_run=longest(win),
                   triggers=sum(e['triggers'] for e in ev), applied_ticks=sum(e['applied_ticks'] for e in ev),
                   candidates=sum(e['candidates'] for e in ev), commands_modified=W['reflexmeta']['commands_modified'],
                   mode=W['reflexmeta']['mode'], points_seen_equals_emitted=W['reflexmeta']['points_seen'] == W['reflexmeta']['points_emitted'],
                   final_tick_logged=W['reflexmeta']['final_tick_logged'], reflex_ticks=W['reflexmeta']['ticks'])
        rows.append(rec)
        per_world[slot] = dict(rec, reflex_limbs=ev, phases=ph)
        print(slot, rec['ab21m'], rec['e1t'], 'ab-match', rec['ab21m_matches_stored'], 'e1t-match', rec['e1t_matches_stored'], flush=True)

# inertness: R worlds with no applied offset must equal the matched O world byte for byte
inert = []
by = {(r_['design'], r_['placement'], r_['hz'], r_['controller']): r_ for r_ in rows}
for (dsg, pl, hz, c), r_ in by.items():
    if c != 'R':
        continue
    o = by[(dsg, pl, hz, 'O')]
    same = raw_hash[r_['slot']] == raw_hash[o['slot']]
    inert.append(dict(R=r_['slot'], O=o['slot'], applied_ticks=r_['applied_ticks'], commands_modified=r_['commands_modified'],
                      raw_identical=same, integrity_ok=(same if r_['applied_ticks'] == 0 and r_['commands_modified'] == 0 else True)))

import csv
with open(OUT / 'independent_outcomes.csv', 'w', newline='') as fh:
    wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); wr.writeheader(); wr.writerows(rows)
(OUT / 'independent_per_world.json').write_text(json.dumps(per_world, indent=1, default=lambda o: None))
(OUT / 'inertness.json').write_text(json.dumps(inert, indent=1))
summary = dict(worlds=len(rows), ab21m_all_match_stored=all(r_['ab21m_matches_stored'] for r_ in rows),
               e1t_all_match_stored=all(r_['e1t_matches_stored'] for r_ in rows),
               command_holds_all_ok=all(r_['command_hold_ok'] for r_ in rows),
               inertness_ok=all(i['integrity_ok'] for i in inert),
               cpu_s=time.process_time() - t0c, wall_s=time.time() - t0w)
(OUT / 'independent_summary.json').write_text(json.dumps(summary, indent=1))
print(json.dumps(summary, indent=1))
