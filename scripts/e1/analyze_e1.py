"""Research-only E1 analysis.

ab21m(): the dev.21 analyzer (scripts/dev21/analyze.py, retention.py) with every obstacle-referenced x coordinate
shifted by delta = x_o - 2.0. Code is a line-by-line translation; at delta = 0.0 every constant is the original
literal plus 0.0, so the arithmetic is identical (preflight T10 checks equality with the twelve archived results).
The dev.21 two-step command-hold assertion is generalised to r = hz/480 steps per controller tick.

e1t(): the separately identified E1-T outcome (revised E1 protocol, section 7).
diagnostics(): descriptive quantities; none enters a decision except as specified in the protocol.
"""
from pathlib import Path
import json, math, struct, sys
import numpy as np
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts' / 'obstacle'))
from geometry import Shape, Pose, extent, gap, fixture_distance  # noqa: E402

P = struct.Struct('<Ii7Bx9d')
WIDTH = 64
EPS = 1e-10
PLACEMENTS = {'k0': 2.0, 'k1': 2.1, 'k2': 2.2, 'k3': 2.3, 'k4': 2.4, 'k5': 2.5, 'k6': 2.6, 'k7': 2.7, 'far': 30.0}


def read(d, n): return json.loads((d / n).read_bytes())
def raw(d, n): return np.fromfile(d / n, dtype='<f8').reshape(-1, WIDTH)


# ---------------------------------------------------------------- translated retention.py
def loads(points, mass, hz, delta=0.0):
    if points is None: return None
    summed = [0., 0., 0.]
    seen = set()
    for key, terrain, x, y, nx, ny, impulse, proximity in points:
        if key in seen or terrain not in ('floor', 'crest') or not all(map(math.isfinite, (x, y, nx, ny, impulse, proximity))) or abs(math.hypot(nx, ny) - 1) > 1e-8 or impulse < 0 or proximity < 0: return None
        seen.add(key)
        if ny < .9 or proximity > .025: continue
        on_floor = terrain == 'floor' and abs(y) <= .025
        on_top = terrain == 'crest' and 2 + delta <= x <= 2.4 + delta and abs(y - .1) <= .025
        for i, ok in enumerate((on_floor or on_top, on_floor and x >= 2.4 + delta, on_floor and x >= 3. + delta)):
            if ok: summed[i] += ny * impulse
    return [v >= .05 * mass * 9.81 / hz for v in summed]


def measure(levels, points, mass, hz, within, eligible=True, delta=0.0):
    if len(levels) != hz // 2 + 1 or len(points) != hz // 2: return None
    suffix = [0, 0, 0]
    for a, b, obs in zip(levels, levels[1:], points):
        mask = loads(obs, mass, hz, delta)
        if mask is None: return None
        for i, v in enumerate(mask): suffix[i] = suffix[i] + 1 if v and min(a, b) > i else 0
    success = eligible and suffix[2] == hz // 2
    retained = 4 if success else levels[-1]
    supported = 4 if success else max([0] + [i + 1 for i, v in enumerate(suffix) if v >= hz // 10])
    return dict(success=success, retained=retained, supported=supported, suffix_steps=suffix,
                duration=min(1., 2 * suffix[2] / hz), refinement=min(1., max(0., within)) if supported == retained else 0.)


def rank(m, achieved, eligible):
    if m is None or not eligible: return None
    return (int(m['success']), m['supported'], m['retained'], 4 if m['success'] else achieved, m['duration'], m['refinement'])


# ---------------------------------------------------------------- translated analyze.py
def geometry(parts, poses, delta):
    extrema = [extent(s, p) for s, p in zip(parts, poses, strict=True)]
    return max(e[2] for e in extrema), min(e[0] for e in extrema), min(e[1] for e in extrema), [gap(s, p, (2. + delta, 0., 2.4 + delta, .1)) for s, p in zip(parts, poses)]


def geomlevel(front, rear, cx, up, delta):
    if not up: return 0
    eps = 1e-10
    if rear + eps >= 3.02 + delta: return 3
    if rear + eps >= 2.42 + delta: return 2
    return int(front + eps >= 1.9 + delta and cx + eps >= 1 + delta)


def topology(meta, plan, poses, joints):
    gapmax = over = 0.
    for i, (m, j) in enumerate(zip(meta['joints'], plan['joints'], strict=True)):
        assert (m['parent'], m['child']) == (j['parent'], j['child'])
        ends = []
        for ix, loc in ((j['parent'], m['la']), (j['child'], m['lb'])):
            x, y, a = poses[:, ix, :3].T
            ends.append(np.stack([x + np.cos(a) * loc[0] - np.sin(a) * loc[1], y + np.sin(a) * loc[0] + np.cos(a) * loc[1]], axis=1))
        sep = np.linalg.norm(ends[0] - ends[1], axis=1)
        angle = poses[:, j['child'], 2] - poses[:, j['parent'], 2] - m['ref']
        np.testing.assert_allclose(sep, joints[:, i, 0], atol=1e-10, rtol=0)
        np.testing.assert_allclose(angle, joints[:, i, 1], atol=1e-10, rtol=0)
        gapmax = max(gapmax, float(sep.max())); over = max(over, float((angle - j['upper']).max()), float((j['lower'] - angle).max()))
    return gapmax, over


def check_holds(js, h):
    """Applied motor speed must be constant within each controller tick (r = h/480 physics steps)."""
    r = h // 480
    if r <= 1: return 0
    body = js[1:, :, 2]
    assert len(body) % r == 0
    blocks = body.reshape(-1, r, body.shape[1])
    assert np.array_equal(blocks, np.repeat(blocks[:, :1], r, axis=1)), 'command hold violated'
    return int(len(blocks))


def parse(d, delta):
    """Shared decoding for both outcomes. Mirrors analyze.py up to the point where outcomes are formed."""
    claim = read(d, 'claim.json'); h = claim['hz']; meta = read(d, 'assembly.json'); m = read(d, 'metrics.json')
    p = read(ROOT / 'release-v035-dev18', 'static.json')[claim['design']]['plan']
    shapes = [Shape(s['kind'], s['length'], s['width']) for s in p['parts']]
    mass = p['totalMass']; q = raw(d, 'endpoints.f64'); n = len(q) - 1
    assert np.isfinite(q).all() and n == m['steps']
    assert np.array_equal(q[:, 0], np.arange(n + 1)) and np.array_equal(q[:, 1], q[:, 0] > 4 * h)
    assert np.array_equal(raw(d, 'sparse.f64'), q[::h // 120])
    assert not np.any(q[:-1, 2]) and bool(q[-1, 2]) == bool(m['metrics']['dqReason'])
    counts = np.fromfile(d / 'counts.u16', dtype='<u2'); buf = (d / 'points.bin').read_bytes()
    assert len(counts) == n and max(counts, default=0) <= 44 and len(buf) == int(counts.sum()) * P.size
    poses = q[:, 3:39].reshape(-1, 6, 6); js = q[:, 39:].reshape(-1, 5, 5)
    sep, over = topology(meta, p, poses, js)
    holds = check_holds(js, h)
    masses = np.array([b['mass'] for b in meta['bodies']])
    np.testing.assert_allclose(masses, [a['mass'] for a in p['parts']], atol=1e-11, rtol=0)
    com = poses[:, :, 0] @ masses / masses.sum()
    groups = []; wgroups = []; history = []; offset = 0; normals = {}; transitions = 0; steprows = []
    wstart = n - 512 * (h // 480)
    for k, count in enumerate(counts, 1):
        points = []; signature = []; seen = set()
        for _ in range(count):
            cid, key, j, sub, tr, flip, ix, solved, manifold, x, y, nx, ny, ox, oy, ang, N, T = P.unpack_from(buf, offset); offset += P.size
            assert 0 <= ix < solved <= manifold <= 2 and sub in meta['bodies'][j]['fixtures'] and tr in (0, 1)
            assert (cid, key) not in seen and math.isfinite(T) and math.isfinite(N) and N >= 0 and abs(math.hypot(nx, ny) - 1) < 1e-8
            seen.add((cid, key)); tag = (tr, j, sub); signature.append(tag)
            if tag in normals and nx * normals[tag][0] + ny * normals[tag][1] < .8: transitions += 1
            normals[tag] = (nx, ny)
            prox = fixture_distance(shapes[j], Pose(ox, oy, ang), x, y, ('box', 'proximal', 'distal')[sub])
            points.append(((cid, key), ('floor', 'crest')[tr], x, y, nx, ny, N, prox))
            steprows.append((k, j, tr, x, y, nx, ny, N))
        history.append(sorted(set(signature)))
        if k > int(13.5 * h): groups.append(points)
        if k > wstart: wgroups.append(points)
    geom = []; warn = 0; near = 0
    delta_xy = np.linalg.norm(np.diff(poses[:, :, :2], axis=0), axis=2)
    rot = np.abs(np.diff(poses[:, :, 2], axis=0))
    radii = np.array([(s.length + s.width) / 2 for s in shapes])
    last = None
    for k, row in enumerate(poses):
        front, rear, bottom, gaps = geometry(shapes, [Pose(*v[:3]) for v in row], delta)
        if last is not None:
            close = np.minimum(last, gaps) <= .025
            near += int(np.any(close))
            swept = delta_xy[k - 1] + radii * rot[k - 1]
            leap = (np.minimum(poses[k - 1, :, 0], row[:, 0]) < 2 + delta) & (np.maximum(poses[k - 1, :, 0], row[:, 0]) > 2.4 + delta) & (np.minimum(poses[k - 1, :, 1], row[:, 1]) - radii < .1)
            warn += int(np.any((close & (swept >= .10)) | leap))
        geom.append((front, rear, bottom, min(gaps))); last = gaps
    g = np.array(geom); start = 4 * h; end = 14 * h
    up = np.abs(np.arctan2(np.sin(poses[:, 0, 2]), np.cos(poses[:, 0, 2]))) <= math.pi / 3 + 1e-10
    levels = [geomlevel(v[0], v[1], float(row[0, 0]), u, delta) for v, row, u in zip(g, poses, up)]
    return dict(claim=claim, h=h, meta=meta, m=m, p=p, shapes=shapes, mass=mass, q=q, n=n, counts=counts, poses=poses, js=js,
                sep=sep, over=over, holds=holds, com=com, groups=groups, wgroups=wgroups, history=history, transitions=transitions,
                steprows=np.array(steprows) if steprows else np.zeros((0, 8)), g=g, start=start, end=end, up=up, levels=levels,
                warn=warn, near=near, delta_xy=delta_xy, rot=rot)


def ab21m(d, delta=0.0, X=None):
    X = X or parse(d, delta)
    claim, h, m, n, g, poses, up, levels, start, end = (X[k] for k in ('claim', 'h', 'm', 'n', 'g', 'poses', 'up', 'levels', 'start', 'end'))
    achieved = max(levels[start:], default=0); ret = levels[-1]
    gt = None if n <= start else float(np.mean(up[start + 1:]))
    reason = []
    if not m['metrics']['valid']: reason.append('numerical_dq')
    if n != end: reason.append('incomplete')
    if X['sep'] > .020 + 1e-10: reason.append('joint_separation')
    if max(g[0, 0], g[min(start, n), 0]) > 1.98 + delta + 1e-10: reason.append('origin')
    depth = -g[:, 2:].min()
    if depth > .006 + 1e-10: reason.append('definite_penetration')
    elif depth > .002 + 1e-10: reason.append('unresolved_geometry')
    if X['warn']: reason.append('suspect_sweep')
    if gt is not None and (gt + 1e-10 < .90 or not np.all(up[-h // 2 - 1:])): reason.append('posture')
    within = (min((g[-1, 0] - g[min(start, n), 0]) / 1.9, poses[-1, 0, 0] - poses[min(start, n), 0, 0]) if ret == 0 else
              (g[-1, 1] - (2 + delta)) / .42 if ret == 1 else (g[-1, 1] - (2.42 + delta)) / .60 if ret == 2 else 0)
    hold = measure(levels[-h // 2 - 1:], X['groups'], X['mass'], h, float(within), not reason, delta) if n == end else None
    if hold is None: reason.append('missing_terminal')
    clear = bool(n == end and min(levels[-h // 2 - 1:]) >= 3)
    support = bool(hold and hold['suffix_steps'][2] == h // 2)
    outcome = ('PASS_STEP_RESOLVED' if not reason and hold and hold['success'] else 'FAIL' if
               any(r in reason for r in ('numerical_dq', 'definite_penetration', 'posture', 'origin', 'joint_separation')) or
               (n == end and (not clear or hold is not None and not support)) else 'UNRESOLVED')
    first = [next((k / h for k in range(start, n + 1) if levels[k] >= i), None) for i in (1, 2, 3)]
    delta_xy, rot, history, counts, com = X['delta_xy'], X['rot'], X['history'], X['counts'], X['com']
    return dict(slot=claim['slot'], valid=m['metrics']['valid'], structure=True, coverage=n == end, assembly_max_gap_m=X['sep'],
                max_limit_overshoot_rad=X['over'], initial_front_m=g[0, 0], score_start_front_m=g[min(start, n), 0],
                signed_displacement_m=float(com[-1] - com[min(start, n)]), front_m=g[-1, 0], rear_m=g[-1, 1], min_ground_m=g[:, 2].min(),
                min_obstacle_m=g[:, 3].min(), upright_fraction=gt, geometric_achieved=4 if outcome.startswith('PASS') else achieved,
                geometric_retained=4 if outcome.startswith('PASS') else ret, first_s=first + [14 if outcome.startswith('PASS') else None],
                supported_retained=hold['supported'] if hold and not reason else None, qualifying_suffix_s=hold['suffix_steps'][2] / h if hold else None,
                rank=rank(hold, achieved, not reason), eligibility=reason or ['eligible'], outcome=outcome, finish=clear, full_support=support,
                energy_J=m['metrics']['energy'], max_step_translation_m=float(delta_xy.max()), max_step_rotation_rad=float(rot.max()), near_steps=X['near'],
                suspicious_steps=X['warn'], normal_transitions=X['transitions'], solved_points=int(counts.sum()), passive_checks=m['checks'],
                contact_steps=sum(bool(v) for v in history), sparse_contact_sets=history[h // 120 - 1::h // 120])


# ---------------------------------------------------------------- E1-T (revised E1 protocol, section 7)
TICKS_WINDOW = 512


def e1t(d, delta, X, M):
    """M is the ab21m() result for the same world. Returns separate fields; nothing here alters AB21-M."""
    h, n, end, g, up, start = X['h'], X['n'], X['end'], X['g'], X['up'], X['start']
    r = h // 480; w = TICKS_WINDOW * r; need = -(-w // 4)
    reasons = M['eligibility'] if M['eligibility'] != ['eligible'] else []
    numerical = [x for x in reasons if x in ('numerical_dq', 'joint_separation')]
    geometry_unres = [x for x in reasons if x in ('unresolved_geometry', 'definite_penetration')]
    sweep = 'suspect_sweep' in reasons
    out = dict(window_ticks=TICKS_WINDOW, window_steps=w, window_endpoints=w + 1, support_required_steps=need,
               numerical_disqualification=bool(numerical), numerical_reasons=numerical, unresolved_geometry=geometry_unres,
               suspicious_motion=sweep, origin_failure='origin' in reasons)
    complete = n == end and 'incomplete' not in reasons
    out['observation_complete'] = complete
    if not complete or len(X['wgroups']) != w:
        out.update(outcome='MISSING' if not complete else 'INVALID', eligible=False, reason='incomplete observation'); return out
    rear = g[n - w:, 1]
    clear = bool(np.all(rear + EPS >= 3.02 + delta))
    gt = float(np.mean(up[start + 1:]))
    posture = bool(gt + EPS >= .90 and np.all(up[n - w:]))
    masks = [loads(obs, X['mass'], h, delta) for obs in X['wgroups']]
    if any(mk is None for mk in masks):
        out.update(outcome='INVALID', eligible=False, reason='uninterpretable contact evidence', clearance=clear, posture=posture); return out
    sup = np.array([mk[2] for mk in masks])
    count = int(sup.sum())
    support = count >= need
    run, best = 0, 0
    for v in sup: run = run + 1 if v else 0; best = max(best, run)
    criteria = dict(clearance=clear, posture=posture, upright_fraction=gt, support_steps=count, support=support,
                    longest_supported_run_steps=best, min_rear_window_m=float(rear.min()), clearance_threshold_m=3.02 + delta)
    out.update(criteria)
    invalid = bool(numerical) or 'definite_penetration' in reasons or out['origin_failure']
    eligible = not invalid and not geometry_unres and not sweep
    out['eligible'] = eligible
    met = clear and posture and support
    failed = [k for k in ('clearance', 'posture', 'support') if not criteria[k]]
    out['failed_requirements'] = failed
    if invalid:
        out['outcome'] = 'INVALID'
    elif met:
        out['outcome'] = 'PASS' if eligible else 'UNRESOLVED'
    else:
        # A documented failure may coexist with unresolved geometry or a sweep flag; it is then reported as FAIL
        # but remains ineligible for ordinary comparisons.
        out['outcome'] = 'FAIL'
    return out


# ---------------------------------------------------------------- descriptive diagnostics
def face(nx, ny):
    return 'top' if ny >= .9 else ('side' if abs(nx) >= .9 else 'corner')


def diagnostics(d, delta, X, design_frequency, distal_parts, reflex_threshold=None):
    h, n, steprows, q = X['h'], X['n'], X['steprows'], X['q']
    out = {}
    ob = steprows[(steprows[:, 2] == 1) & (steprows[:, 7] > 0)] if len(steprows) else steprows

    def first(sel):
        if not len(sel): return None
        r = sel[np.argmin(sel[:, 0])]
        t = r[0] / h
        return dict(t=t, part=int(r[1]), face=face(r[5], r[6]), x=r[3], y=r[4], phase=(design_frequency * (t - 4.0)) % 1.0)
    out['first_any'] = first(ob)
    L2 = distal_parts[2]
    out['first_L2_distal'] = first(ob[ob[:, 1] == L2]) if len(ob) else None
    faces = np.array([face(a, b) for a, b in zip(ob[:, 5], ob[:, 6])]) if len(ob) else np.array([])
    for f in ('side', 'corner', 'top'):
        out[f'first_L2_distal_{f}'] = first(ob[(ob[:, 1] == L2) & (faces == f)]) if len(ob) else None
        out[f'first_any_{f}'] = first(ob[faces == f]) if len(ob) else None
    out['obstacle_points'] = int(len(ob))
    out['min_obstacle_gap_m'] = float(X['g'][:, 3].min())
    # parts whose ideal extent lies wholly beyond the far face at the deadline
    poses = X['poses'][-1]
    out['parts_past_far_face'] = int(sum(extent(s, Pose(*v[:3]))[0] >= 2.4 + delta for s, v in zip(X['shapes'], poses)))
    # support continuity on any floor point (flat-control metric) and at M3 tier, final 0.5 s and E1-T window
    def series(groups, tier):
        ms = [loads(o, X['mass'], h, delta) for o in groups]
        return None if any(m is None for m in ms) else np.array([m[tier] for m in ms])
    def longest(b):
        run = best = 0
        for v in b: run = run + 1 if v else 0; best = max(best, run)
        return best
    for name, groups in (('final_half_second', X['groups']), ('e1t_window', X['wgroups'])):
        for tier, label in ((0, 'any_floor_or_crest'), (2, 'far_floor')):
            s = series(groups, tier)
            out[f'{name}_{label}_longest_run_steps'] = None if s is None else longest(s)
            out[f'{name}_{label}_supported_steps'] = None if s is None else int(s.sum())
    out['chassis_angle_final_rad'] = float(q[-1, 3 + 2])
    return out


def reflex_summary(d, X):
    """Event and response accounting from reflex.f64 (8 doubles per limb per 480 Hz tick)."""
    info = read(d, 'reflex.json')
    nl = len(info['limbs']); arr = np.fromfile(d / 'reflex.f64', '<f8').reshape(-1, nl, 8)
    h, q, js = X['h'], X['q'], X['js']; r = h // 480
    assert len(arr) == info['ticks']
    th = info['threshold_Ns']
    code = arr[:, :, 4].astype(int); state = code // 10; event = code % 10
    final_row = len(arr) - 1 if info['final_tick_logged'] else None
    limbs = []
    genes_limits = None
    for i, L in enumerate(info['limbs']):
        ev = event[:, i]; st = state[:, i]; off = arr[:, i, 5]; jac = arr[:, i, 3]; jup = arr[:, i, 2]
        base = arr[:, i, 6]; tgt = arr[:, i, 7]
        cand = np.isin(ev, (1, 2, 3, 4, 5))
        active = st == 1
        effective = active & (off != 0)
        if final_row is not None: effective[final_row] = False
        ticks = np.nonzero(effective)[0]
        rows_n = ticks * r
        jidx = L['proximalJoint']
        angle = js[np.minimum(rows_n, len(js) - 1), jidx, 1] if len(ticks) else np.array([])
        torque = js[np.minimum(rows_n + 1, len(js) - 1), jidx, 3] if len(ticks) else np.array([])
        loaded = effective & (jup >= th)
        reacq = int(np.sum(loaded[1:] & ~loaded[:-1] & effective[:-1])) if len(loaded) > 1 else 0
        # fixed sign at trigger vs instantaneous sign during the response
        trig = np.nonzero(ev == 1)[0]
        sign_changes = 0; jac_min = None; jac_max = None
        for t0 in trig:
            seg = np.arange(t0, min(t0 + 120, len(arr)))
            seg = seg[effective[seg]] if len(seg) else seg
            if not len(seg): continue
            s0 = np.sign(off[t0])
            sign_changes += int(np.sum(np.sign(jac[seg]) != s0))
            jac_min = float(np.min(np.abs(jac[seg]))) if jac_min is None else min(jac_min, float(np.min(np.abs(jac[seg]))))
            jac_max = float(np.max(np.abs(jac[seg]))) if jac_max is None else max(jac_max, float(np.max(np.abs(jac[seg]))))
        clipped = effective & (np.abs((tgt - base) - off) > 1e-12)
        limbs.append(dict(limb=i, distal_part=L['distalPart'], proximal_joint=jidx,
                          candidate_ticks=int(cand.sum()), triggers=int((ev == 1).sum()), gated=int((ev == 4).sum()),
                          abstained=int((ev == 5).sum()), ignored_in_response=int((ev == 2).sum()), ignored_in_refractory=int((ev == 3).sum()),
                          applied_offset_ticks=int(effective.sum()), loaded_response_ticks=int(loaded.sum()), load_reacquisitions=reacq,
                          jacobian_sign_disagreement_ticks=sign_changes, jacobian_abs_min=jac_min, jacobian_abs_max=jac_max,
                          clipped_ticks=int(clipped.sum()),
                          mean_abs_tracking_error_rad=float(np.mean(np.abs(tgt[ticks] - angle))) if len(ticks) else None,
                          first_trigger_t=float(trig[0] * r / h) if len(trig) else None,
                          first_candidate_t=float(np.nonzero(cand)[0][0] * r / h) if cand.any() else None))
    shadow = info['mode'] == 'shadow'
    return dict(mode=info['mode'], threshold_Ns=th, ticks=info['ticks'], final_tick_logged=info['final_tick_logged'],
                commands_modified=info['commands_modified'], points_seen=info['points_seen'],
                any_trigger=any(L['triggers'] for L in limbs), any_applied=(not shadow) and any(L['applied_offset_ticks'] for L in limbs),
                limbs=limbs)


def evaluate(d, delta):
    X = parse(d, delta)
    M = ab21m(d, delta, X)
    T = e1t(d, delta, X, M)
    return X, M, T
