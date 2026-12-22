"""Prespecified E1 readings (Q1-Q4) from the independent per-world results; reviewer amendments applied.
Usage: python3 -I readings.py OUT_DIR"""
import itertools, json, sys, csv
from pathlib import Path
OUT = Path(sys.argv[1])
pw = json.loads((OUT / 'independent_per_world.json').read_text())
inert = json.loads((OUT / 'inertness.json').read_text())
rows = list(pw.values())
def cls(r, outcome):
    """S/F for eligible determinate observations, U otherwise."""
    if outcome == 'e1t':
        return {'PASS': 'S', 'FAIL': 'F'}.get(r['e1t'], 'U') if r['e1t_eligible'] else 'U'
    ok = r['ab21m_eligibility'] == ['eligible']
    return ({'PASS_STEP_RESOLVED': 'S', 'FAIL': 'F'}.get(r['ab21m'], 'U')) if ok else 'U'
K = [f'k{i}' for i in range(8)]
def get(d, c, pl, hz=960):
    return next(r for r in rows if r['design'] == d and r['controller'] == c and r['placement'] == pl and r['hz'] == hz)

res = {'Q1': {}, 'Q2': {}, 'Q3': {}, 'Q4': {}, 'requirements': {}, 'reflex': {}}
# Q1 placement effects
for d in ('g3-05', 'g4-02'):
    for c in ('O', 'R'):
        for oc in ('e1t', 'ab21m'):
            obs = {pl: cls(get(d, c, pl), oc) for pl in K}
            det = [pl for pl in K if obs[pl] != 'U']
            S = [pl for pl in det if obs[pl] == 'S']; F = [pl for pl in det if obs[pl] == 'F']
            U = [pl for pl in K if obs[pl] == 'U']
            if len(det) < 6: reading = 'not assessable'
            elif S and F: reading = 'observed mixed'
            elif U: reading = 'indeterminate: unresolved placement could reverse a uniform reading'
            else: reading = 'uniform PASS' if S else 'uniform FAIL'
            ph = [get(d, c, pl)['phases']['L2']['phase'] if get(d, c, pl)['phases']['L2'] else None for pl in K]
            phd = sorted(p for p, pl in zip(ph, K) if p is not None and pl in det)
            gaps = [b - a for a, b in zip(phd, phd[1:])] + ([phd[0] + 1 - phd[-1]] if phd else [])
            largest = max(gaps) if len(phd) > 1 else 1.0
            res['Q1'][f'{d}/{c}/{oc}'] = dict(outcomes=obs, determinate=len(det), passes=len(S), fails=len(F), unresolved=U,
                                               reading=reading, narrow_phase_range=largest > 0.5, largest_circular_gap=largest,
                                               coverage=1 - largest, L2_first_contact_phase=dict(zip(K, ph)),
                                               undefined_L2_phase=[pl for pl, p in zip(K, ph) if p is None],
                                               any_part_first_contact=[(pl, get(d, c, pl)['phases']['any']['part'], get(d, c, pl)['phases']['any']['face'],
                                                                        round(get(d, c, pl)['phases']['any']['phase'], 4)) for pl in K])
# Q2 paired controller effects with joint enumeration over admissible completions
def pilot(g, rgr):
    if g >= 3 and rgr == 0: return 'favourable signal'
    if rgr >= 2 or rgr > g: return 'unfavourable signal'
    return 'no clear signal'
for oc in ('e1t', 'ab21m'):
    for d in ('g3-05', 'g4-02'):
        pairs = [(pl, cls(get(d, 'O', pl), oc), cls(get(d, 'R', pl), oc)) for pl in K]
        unknown = [(i, arm) for i, (_, o, r) in enumerate(pairs) for arm, v in (('O', o), ('R', r)) if v == 'U']
        readings, tallies = set(), []
        for comp in itertools.product('SF', repeat=len(unknown)):
            filled = [list(p) for p in pairs]
            for (i, arm), v in zip(unknown, comp):
                filled[i][1 if arm == 'O' else 2] = v
            g = sum(o == 'F' and r == 'S' for _, o, r in filled); rg = sum(o == 'S' and r == 'F' for _, o, r in filled)
            cs = sum(o == r == 'S' for _, o, r in filled); cf = sum(o == r == 'F' for _, o, r in filled)
            readings.add(pilot(g, rg)); tallies.append((g, rg, cs, cf))
        det_pairs = sum(o != 'U' and r != 'U' for _, o, r in pairs)
        obs_g = sum(o == 'F' and r == 'S' for _, o, r in pairs); obs_r = sum(o == 'S' and r == 'F' for _, o, r in pairs)
        reading = readings.pop() if len(readings) == 1 and det_pairs >= 6 else 'indeterminate'
        res['Q2'][f'{oc}/{d}'] = dict(pairs={pl: f'{o}{r}' for pl, o, r in pairs}, determinate_pairs=det_pairs,
                                      gains=obs_g, regressions=obs_r,
                                      concordant_pass=sum(o == r == 'S' for _, o, r in pairs), concordant_fail=sum(o == r == 'F' for _, o, r in pairs),
                                      admissible_completions=len(tallies), tally_range=[min(tallies), max(tallies)], reading=reading)
    rd = [res['Q2'][f'{oc}/{d}']['reading'] for d in ('g3-05', 'g4-02')]
    res['Q2'][f'{oc}/consistency'] = 'consistently favourable' if all(x == 'favourable signal' for x in rd) else 'not consistently favourable'
# Q3 numerical concordance with denominators
for oc in ('e1t', 'ab21m'):
    out = dict(scheduled=8, complete=0, eligible=0, determinate=0, concordant=0, discordant=0, nonassessable=0, pairs=[])
    for d in ('g3-05', 'g4-02'):
        for c in ('O', 'R'):
            for pl in ('k0', 'k4'):
                a, b = get(d, c, pl, 960), get(d, c, pl, 1920)
                ca, cb = cls(a, oc), cls(b, oc)
                comp = True; out['complete'] += comp
                elig = ca != 'U' and cb != 'U'
                out['eligible'] += elig; out['determinate'] += elig
                if elig:
                    out['concordant'] += ca == cb; out['discordant'] += ca != cb
                else:
                    out['nonassessable'] += 1
                out['pairs'].append(dict(design=d, controller=c, placement=pl, b960=ca, h1920=cb,
                                         b960_raw=a['e1t'] if oc == 'e1t' else a['ab21m'], h1920_raw=b['e1t'] if oc == 'e1t' else b['ab21m'],
                                         first_L2_t_shift_s=(b['phases']['L2']['t'] - a['phases']['L2']['t']) if a['phases']['L2'] and b['phases']['L2'] else None))
    D = out['discordant']
    out['rule'] = ('no discordance in %d determinate pairs of 8 scheduled' % out['determinate'] if D == 0 else
                   'affected design/controller statements at k0,k4 numerically unresolved' if D == 1 else
                   'all Q1 and Q2 readings provisional pending refinement')
    out['possible_discordance_in_nonassessable'] = out['nonassessable']
    res['Q3'][oc] = out
# Q4 flat controls
for d in ('g3-05', 'g4-02'):
    o, r = get(d, 'O', 'far'), get(d, 'R', 'far')
    ir = next(i for i in inert if i['R'] == r['slot'])
    res['Q4'][d] = dict(obstacle_points=[o['obstacle_points'], r['obstacle_points']], min_obstacle_gap_m=[o['min_obstacle_m'], r['min_obstacle_m']],
                        shadow_candidates_O=o['candidates'], candidates_R=r['candidates'], triggers_R=r['triggers'], applied_ticks_R=r['applied_ticks'],
                        raw_arrays_identical=ir['raw_identical'], upright_fraction=o['upright_fraction'], chassis_angle_final=o['chassis_angle_final'],
                        front_final=o['front_final'], rear_final=o['rear_final'],
                        final_half_second_supported=o['final_half_any_floor_supported'], final_half_second_longest_run=o['final_half_any_floor_longest_run'],
                        ab21m_hold_needs=480, ab21m_hold_attainable=o['final_half_any_floor_longest_run'] >= 480,
                        e1t_window_supported=o['e1t_window_any_floor_supported'], e1t_window_longest_run=o['e1t_window_any_floor_longest_run'],
                        e1t_support_need=256, e1t_support_attainable=o['e1t_window_any_floor_supported'] >= 256,
                        translated_finish_out_of_reach=True)
# requirements failed per obstacle world, and applied reflex events
for r in rows:
    if r['placement'] == 'far':
        continue
    ab = []
    if not r['ab21m_finish']: ab.append('finish clearance (rear >= x_o + 1.02 over final 0.5 s)')
    elif not r['ab21m_full_support']: ab.append('consecutive far-floor support over final 0.5 s')
    res['requirements'][r['slot']] = dict(ab21m=r['ab21m'], ab21m_failed=ab, ab21m_suffix_s=r['ab21m_suffix_s'], ab21m_retained=r['ab21m_retained'],
                                          e1t=r['e1t'], e1t_failed=r['e1t_failed'], e1t_support=f"{r['e1t_support_steps']}/{r['e1t_support_need']}",
                                          e1t_min_rear_margin_m=r['e1t_min_margin'], depth_mm=r['depth_mm'])
    if r['controller'] == 'R' or r['candidates']:
        res['reflex'][r['slot']] = dict(mode=r['mode'], candidates=r['candidates'], triggers=r['triggers'], applied_ticks=r['applied_ticks'],
                                        commands_modified=r['commands_modified'],
                                        limbs=[l for l in r['reflex_limbs'] if l['candidates'] or l['triggers'] or l['applied_ticks']])
(OUT / 'readings.json').write_text(json.dumps(res, indent=1))
for k, v in res['Q1'].items():
    print('Q1', k, v['reading'], ''.join(v['outcomes'][pl] for pl in K), 'narrow' if v['narrow_phase_range'] else '', round(v['coverage'], 3))
for k, v in res['Q2'].items():
    print('Q2', k, v if isinstance(v, str) else {kk: v[kk] for kk in ('pairs', 'gains', 'regressions', 'concordant_pass', 'concordant_fail', 'reading')})
for k, v in res['Q3'].items():
    print('Q3', k, {kk: v[kk] for kk in ('scheduled', 'complete', 'eligible', 'determinate', 'concordant', 'discordant', 'nonassessable', 'rule')})
for k, v in res['Q4'].items():
    print('Q4', k, v)
