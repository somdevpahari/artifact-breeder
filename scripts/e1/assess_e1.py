"""dev.24 E1 assessment. Applies the frozen decision rules of the revised E1 protocol (section 8) and the dev.24
amendment (sections 6 to 8) to the settled worlds. Written after the roster completed; it reads only frozen settlement
products and raw recordings and introduces no new criterion. Usage: python -I scripts/e1/assess_e1.py [output_dir]
"""
from pathlib import Path
import csv, itertools, json, math, sys
import numpy as np
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts' / 'e1'))
from reflex_meta import design_info  # noqa: E402
R = ROOT / 'release-v035-dev24'; W = R / 'worlds'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else R
roster = json.loads((R / 'roster.json').read_bytes())['slots']
K = [f'k{i}' for i in range(8)]


def load(s):
    d = W / s['slot']
    j = lambda n: json.loads((d / n).read_bytes()) if (d / n).exists() else {}
    return dict(slot=s, d=d, M=j('result.json'), T=j('e1t.json'), D=j('diagnostics.json'), RS=j('reflex-summary.json'),
                receipt=j('receipt.json'), info=j('reflex.json'))


worlds = {s['slot']: load(s) for s in roster}
def find(design, ctrl, placement, hz):
    for x in worlds.values():
        s = x['slot']
        if (s['design'], s['controller'], s['placement'], s['hz']) == (design, ctrl, placement, hz): return x


def cls(x):
    """S eligible E1-T PASS, F eligible E1-T FAIL, U otherwise (free in completions)."""
    T = x['T']
    if T.get('eligible') and T.get('outcome') == 'PASS': return 'S'
    if T.get('eligible') and T.get('outcome') == 'FAIL': return 'F'
    return 'U'


def m_cls(x):
    M = x['M']
    if M.get('eligibility') == ['eligible'] and M.get('outcome') == 'PASS_STEP_RESOLVED': return 'S'
    if M.get('eligibility') == ['eligible'] and M.get('outcome') == 'FAIL': return 'F'
    return 'U'


def reading(g, r):
    if g >= 3 and r == 0: return 'favourable'
    if r >= 2 or r > g: return 'unfavourable'
    return 'no clear signal'


A = dict(per_design={}, concordance={}, flat={}, applied_events={}, notes=[])

# ---------------- Q1 placement effects and Q2 paired controller effects (B960 primary sweep)
for design in ('g3-05', 'g4-02'):
    out = {}
    for ctrl in ('O', 'R'):
        seq = [cls(find(design, ctrl, k, 960)) for k in K]
        det = [c for c in seq if c != 'U']; free = seq.count('U')
        if len(det) < 6: q1 = 'not assessable'
        elif 'S' in det and 'F' in det: q1 = 'observed mixed'
        elif free == 0: q1 = 'uniform PASS' if det[0] == 'S' else 'uniform FAIL'
        else: q1 = 'uniform among determinate placements; not established'
        phases = []
        for k in K:
            D = find(design, ctrl, k, 960)['D']
            phases.append(dict(placement=k, L2_distal=(D.get('first_L2_distal') or {}).get('phase'), any_part=(D.get('first_any') or {}).get('phase'),
                               any_part_id=(D.get('first_any') or {}).get('part')))
        ph = sorted(p['L2_distal'] for p in phases if p['L2_distal'] is not None)
        gap = max(np.diff(ph + [ph[0] + 1])) if ph else None
        out[ctrl] = dict(outcomes=dict(zip(K, seq)), q1=q1, free=free, determinate=len(det), passes=det.count('S'),
                         ab21m=dict(zip(K, [m_cls(find(design, ctrl, k, 960)) for k in K])),
                         phases=phases, largest_circular_gap_L2=gap, coverage_L2=None if gap is None else 1 - gap,
                         undefined_L2_phase=[p['placement'] for p in phases if p['L2_distal'] is None])
    # paired enumeration
    pairs = [(cls(find(design, 'O', k, 960)), cls(find(design, 'R', k, 960))) for k in K]
    free_idx = [(i, j) for i, p in enumerate(pairs) for j in range(2) if p[j] == 'U']
    readings = set(); tallies = []
    for comp in itertools.product('SF', repeat=len(free_idx)):
        pp = [list(p) for p in pairs]
        for (i, j), v in zip(free_idx, comp): pp[i][j] = v
        g = sum(o == 'F' and r == 'S' for o, r in pp); rg = sum(o == 'S' and r == 'F' for o, r in pp)
        cs = sum(o == r == 'S' for o, r in pp); cf = sum(o == r == 'F' for o, r in pp)
        readings.add(reading(g, rg)); tallies.append((g, rg, cs, cf))
    det_pairs = sum('U' not in p for p in pairs)
    q2 = readings.pop() if len(readings) == 1 and det_pairs >= 6 else 'indeterminate'
    inactive = []
    for k in K:
        x = find(design, 'R', k, 960); inc = json.loads((x['d'] / 'inertness.json').read_bytes())
        if inc.get('compared'): inactive.append(k)
        elif inc.get('applied') is False and 'identical' in inc: inactive.append(k)
    out['pairs'] = dict(by_placement={k: dict(O=o, R=r, effect='gain' if (o, r) == ('F', 'S') else 'regression' if (o, r) == ('S', 'F') else
                                              'concordant pass' if o == r == 'S' else 'concordant fail' if o == r == 'F' else 'indeterminate')
                                      for k, (o, r) in zip(K, pairs)},
                        completions=len(tallies), observed=dict(zip(('gains', 'regressions', 'concordant_pass', 'concordant_fail'), tallies[0])) if len(tallies) == 1 else None,
                        determinate_pairs=det_pairs, reading=q2, reflex_inactive_pairs=inactive)
    A['per_design'][design] = out
both = all(A['per_design'][d]['pairs']['reading'] == 'favourable' for d in A['per_design'])
A['q2_consistent'] = 'consistently favourable' if both else 'not consistently favourable'

# ---------------- Q3 numerical concordance (H1920 vs B960 twins)
for outcome, f in (('E1-T', cls), ('AB21-M', m_cls)):
    rows = []
    for k in ('k0', 'k4'):
        for design in ('g3-05', 'g4-02'):
            for ctrl in ('O', 'R'):
                a, b = find(design, ctrl, k, 960), find(design, ctrl, k, 1920)
                ca, cb = f(a), f(b)
                complete = a['T'].get('observation_complete') and b['T'].get('observation_complete')
                elig = (a['T'].get('eligible') and b['T'].get('eligible')) if outcome == 'E1-T' else (a['M'].get('eligibility') == ['eligible'] == b['M'].get('eligibility'))
                det = ca != 'U' and cb != 'U'
                rows.append(dict(placement=k, design=design, controller=ctrl, b960=ca, h1920=cb, complete=bool(complete), eligible=bool(elig),
                                 determinate=det, concordant=det and ca == cb, discordant=det and ca != cb))
    D = sum(r['discordant'] for r in rows); na = sum(not r['determinate'] for r in rows)
    A['concordance'][outcome] = dict(scheduled=8, complete=sum(r['complete'] for r in rows), eligible=sum(r['eligible'] for r in rows),
                                     determinate=sum(r['determinate'] for r in rows), concordant=sum(r['concordant'] for r in rows), discordant=D,
                                     nonassessable=na, discordance_range=[D, D + na], pairs=rows,
                                     consequence=('all Q1 and Q2 readings provisional' if D + na >= 2 else
                                                  'affected statements numerically unresolved' if D + na >= 1 else 'no discordance observed in 8 determinate pairs'))

# ---------------- Q4 flat controls
for design in ('g3-05', 'g4-02'):
    o, r = find(design, 'O', 'far', 960), find(design, 'R', 'far', 960)
    inc = json.loads((r['d'] / 'inertness.json').read_bytes())
    A['flat'][design] = dict(
        obstacle_points=[o['D']['obstacle_points'], r['D']['obstacle_points']], min_obstacle_gap_m=[o['D']['min_obstacle_gap_m'], r['D']['min_obstacle_gap_m']],
        front_final_m=o['M']['front_m'], rear_final_m=o['M']['rear_m'], signed_displacement_m=o['M']['signed_displacement_m'], upright_fraction=o['M']['upright_fraction'],
        chassis_angle_final_rad=o['D']['chassis_angle_final_rad'],
        reflex_triggers_R=sum(L['triggers'] for L in r['RS']['limbs']), reflex_candidates_R=sum(L['candidate_ticks'] for L in r['RS']['limbs']),
        shadow_candidates_O=sum(L['candidate_ticks'] for L in o['RS']['limbs']), raw_arrays_identical=inc.get('identical'),
        final_half_second_longest_supported_run_steps=o['D']['final_half_second_any_floor_or_crest_longest_run_steps'],
        final_half_second_supported_steps=o['D']['final_half_second_any_floor_or_crest_supported_steps'],
        ab21m_hold_needs_steps=480, e1t_window_supported_steps=o['D']['e1t_window_any_floor_or_crest_supported_steps'], e1t_window_steps=1024,
        e1t_window_longest_run_steps=o['D']['e1t_window_any_floor_or_crest_longest_run_steps'])
    f = A['flat'][design]
    f['ab21m_hold_attainable_on_flat'] = f['final_half_second_longest_supported_run_steps'] >= 480
    f['e1t_support_attainable_on_flat'] = f['e1t_window_supported_steps'] >= 256

# ---------------- applied reflex events, loaded responses, posture and saturation during responses (R arms)
for x in worlds.values():
    s = x['slot']
    if s['controller'] != 'R' or s['placement'] == 'far': continue
    info = design_info(s['design']); d = x['d']; h = s['hz']; r = h // 480
    q = np.fromfile(d / 'endpoints.f64', '<f8').reshape(-1, 64); js = q[:, 39:].reshape(-1, 5, 5)
    log = np.fromfile(d / 'reflex.f64', '<f8').reshape(-1, 4, 8)
    limbs = []
    for i, L in enumerate(x['RS']['limbs']):
        eff = (log[:, i, 4].astype(int) // 10 == 1) & (log[:, i, 5] != 0)
        eff[-1] = False
        ticks = np.nonzero(eff)[0]
        if not len(ticks): continue
        steps = np.concatenate([np.arange(m * r + 1, m * r + r + 1) for m in ticks])
        steps = steps[steps < len(q)]
        jt = L['proximal_joint']; tau_max = info['max_torque'][jt]
        sat = float(np.mean(np.abs(js[steps, jt, 3]) >= tau_max * (1 - 1e-6)))
        ang = q[steps, 3 + 2]
        limbs.append(dict(limb=i, triggers=L['triggers'], applied_ticks=L['applied_offset_ticks'], loaded_ticks=L['loaded_response_ticks'],
                          reacquisitions=L['load_reacquisitions'], sign_disagreement_ticks=L['jacobian_sign_disagreement_ticks'],
                          jac_abs_min=L['jacobian_abs_min'], jac_abs_max=L['jacobian_abs_max'], clipped_ticks=L['clipped_ticks'],
                          mean_abs_tracking_error_rad=L['mean_abs_tracking_error_rad'], torque_saturation_fraction=sat,
                          chassis_angle_min_rad=float(ang.min()), chassis_angle_max_rad=float(ang.max()), first_trigger_t=L['first_trigger_t']))
    A['applied_events'][s['slot']] = dict(limbs=limbs, commands_modified=x['info'].get('commands_modified'))

# ---------------- per-world table
table = []
for x in worlds.values():
    s, M, T, D, RS = x['slot'], x['M'], x['T'], x['D'], x['RS']
    shadow = RS.get('mode') == 'shadow'
    trig = sum(L['triggers'] for L in RS.get('limbs', [])); cand = sum(L['candidate_ticks'] for L in RS.get('limbs', []))
    table.append(dict(slot=s['slot'], design=s['design'], controller=s['controller'], placement=s['placement'], xo=s['xo'], hz=s['hz'],
                      ab21m=M.get('outcome'), ab21m_eligibility=';'.join(M.get('eligibility', [])), ab21m_finish=M.get('finish'), ab21m_full_support=M.get('full_support'),
                      ab21m_suffix_s=M.get('qualifying_suffix_s'), geometric_retained=M.get('geometric_retained'),
                      e1t=T.get('outcome'), e1t_eligible=T.get('eligible'), e1t_failed=';'.join(T.get('failed_requirements', [])),
                      e1t_support_steps=T.get('support_steps'), e1t_min_rear_m=T.get('min_rear_window_m'), upright_fraction=T.get('upright_fraction'),
                      min_ground_mm=1000 * M.get('min_ground_m', float('nan')), suspicious_steps=M.get('suspicious_steps'),
                      first_any_t=(D.get('first_any') or {}).get('t'), first_any_part=(D.get('first_any') or {}).get('part'),
                      first_any_phase=(D.get('first_any') or {}).get('phase'), first_L2_t=(D.get('first_L2_distal') or {}).get('t'),
                      first_L2_face=(D.get('first_L2_distal') or {}).get('face'), first_L2_phase=(D.get('first_L2_distal') or {}).get('phase'),
                      parts_past_far_face=D.get('parts_past_far_face'), shadow_triggers=trig if shadow else 0, applied_triggers=0 if shadow else trig,
                      candidates=cand, commands_modified=x['info'].get('commands_modified'), worker_cpu_s=x['receipt'].get('cpu_s')))
with (OUT / 'e1-outcomes.csv').open('w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(table[0])); w.writeheader(); w.writerows(table)
A['ab21m_summary'] = dict(passes=sum(t['ab21m'] == 'PASS_STEP_RESOLVED' for t in table), eligible=sum(t['ab21m_eligibility'] == 'eligible' for t in table),
                          obstacle_worlds_failed_on_support_only=[t['slot'] for t in table if t['placement'] != 'far' and t['ab21m_finish'] and not t['ab21m_full_support']],
                          obstacle_worlds_failed_on_clearance=[t['slot'] for t in table if t['placement'] != 'far' and not t['ab21m_finish']])
A['e1t_summary'] = {k: sum(t['e1t'] == k for t in table) for k in ('PASS', 'FAIL', 'UNRESOLVED', 'INVALID', 'MISSING')}
(OUT / 'assessment.json').write_text(json.dumps(A, indent=1, sort_keys=True, default=lambda o: float(o) if isinstance(o, np.floating) else o))
print(json.dumps({d: {c: (A['per_design'][d][c]['q1'], A['per_design'][d][c]['outcomes']) for c in 'OR'} for d in A['per_design']}, indent=0))
print({d: A['per_design'][d]['pairs']['reading'] for d in A['per_design']}, A['q2_consistent'])
print({k: (v['determinate'], v['concordant'], v['discordant'], v['consequence']) for k, v in A['concordance'].items()})
print(json.dumps(A['flat'], indent=0, default=float)[:1500])
print(A['ab21m_summary'], A['e1t_summary'])
