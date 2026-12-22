"""Standalone offline report of the prospectively frozen comparison."""
from html import escape
import json
from pathlib import Path
R=Path('release-v035-dev23')
def get(name):return json.loads((R/name).read_bytes())
data=get('assessment.json');worlds=data['worlds'];decision=data['decision']
def fmt(x):
    if x is None:return '—'
    if isinstance(x,float):return f'{x:.6g}'
    return escape(str(x))
pieces=['''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Final obstacle feasibility gate · Artifact Breeder dev.23</title><style>body{max-width:1160px;margin:auto;padding:2rem 4vw;color:#203447;font:16px/1.56 system-ui,sans-serif}h1{font-size:2.5rem;line-height:1.1}h2{border-top:1px solid #acbac2;padding-top:1rem}p{max-width:90ch}table{font-size:.86rem;border-collapse:collapse;white-space:nowrap;width:100%;font-variant-numeric:tabular-nums}td,th{text-align:right;border-bottom:1px solid #d5dbdd;padding:.35rem}td:first-child,th:first-child{text-align:left}th{background:#eef3f4}section{overflow:auto}code{overflow-wrap:anywhere}</style><main><p>Artifact Breeder · v0.3.5-dev.23 · Prospective fixed-design validation</p><h1>Can retained obstacle progress distinguish two designs across timesteps?</h1>''']
def p(s):pieces.append('<p>'+escape(s)+'</p>')
def h(s):pieces.append('<h2>'+escape(s)+'</h2>')
def table(headers,rows):
    pieces.append('<section><table><thead><tr>'+''.join('<th>'+escape(i)+'</th>' for i in headers)+'</tr></thead><tbody>')
    for row in rows:pieces.append('<tr>'+''.join('<td>'+fmt(v)+'</td>' for v in row)+'</tr>')
    pieces.append('</tbody></table></section>')
eligible=sum(w['rank'] is not None for w in worlds);successes=sum(w['mission']['outcome']=='PASS_STEP_RESOLVED' for w in worlds)
p(f'Decision {decision}. {eligible} of eight observations were eligible and {successes} completed the supported obstacle mission. '+
  ('The prospective acquisition measure passed both development gates.' if decision=='A' else 'The two-draw requirement for obstacle-oriented evolution was not met.'))
p('The same G3 and G4 genomes ran on two fresh common physical draws. Arm A used 480 Hz physics, arm B 960 Hz. Both used 256 velocity iterations, three position iterations and a held 480 Hz controller. A draw is the comparison unit. The eight worlds are paired observations, and the two draws cannot establish a population success rate or a numerical error bound.')
draws=get('activation.json')['draws']
table(['Common draw','Added lift, m','Initial angle, rad','Horizontal velocity, m/s','Ground and obstacle friction'],
    ([i,x['lift'],x['angle'],x['vx'],x['friction']] for i,x in enumerate(draws)))
h('The prespecified discrimination test')
p('For each draw, D is the G4 minus G3 score in each arm. L is the smaller absolute design difference. E is the larger absolute timestep change within either design. Both D values must be nonzero with matching sign and L must strictly exceed E. An excluded trajectory has no ordinary rank and cannot supply a missing contrast. Full mission success takes precedence.')
def drawrows():
    for x in data['draws']:
        b=worlds[4*x['draw']:4*x['draw']+4]
        contrasts=[b[right]['S']-b[left]['S'] if b[right]['S'] is not None and b[left]['S'] is not None else None for left,right in [(0,2),(1,3),(0,1),(2,3)]]
        g=x['gate'] or {}
        leaders=['—' if v is None else 'G4' if v>0 else 'G3' if v<0 else 'tie' for v in contrasts[:2]]
        yield [x['draw'],*contrasts,*leaders,*[g.get(k) for k in ('L','E','margin')],x['matched_status'],g.get('passed','unestablished')]
table(['Draw','D A','D B','B−A G3','B−A G4','Lead A','Lead B','L','E','L−E','Missions match','Gate'],drawrows())
for x in data['draws']:
    if x['excluded']:p('Draw '+str(x['draw'])+' excluded '+', '.join(x['excluded'])+'.')
    if x['gate']:p(f"Draw {x['draw']} favored {x['gate']['winner_A']} in A and {x['gate']['winner_B']} in B.")
p('All decisions used unrounded values. A dash marks an unavailable or inapplicable quantity. Individual eligible contrasts remain visible even where the complete gate cannot be evaluated.')
h('Original mission and proposed acquisition measure')
p('R₀ is the whole-body rear extent at scoring start. Rmin is the smallest rear extent among every endpoint in [13.5,14] s. A = clip((Rmin − R₀)/3.020 m, 0, 1). O is the fraction of terminal steps with upright approach geometry at both boundaries and an admissible floor or crest load of at least 0.05 mgΔt. The score for an eligible incomplete mission is A × O. Ineligible records retain descriptive components. The original mission still requires a full half-second of supported finish clearance.')
table(['World','Original outcome','Eligibility','Original tuple','Qualifying / steps','A','O','S','New rank'],
 ([w['mission']['slot'],w['mission']['outcome'],', '.join(w['mission']['eligibility']),w['mission']['rank'],f"{w.get('qualifying')}/{w.get('terminal_steps')}",w['A'],w['O'],w['S'],w['rank']] for w in worlds))
h('Whole-body geometry and integrity')
table(['World','Start rear, m','Min rear, m','Mean rear, m','End rear, m','Min gain, m','Chassis Δx, m','COM Δx, m','Start span, m','End span, m'],
 ([w['slot'],*[w[k] for k in ('rear_start_m','rear_min_m','rear_mean_m','rear_end_m','retained_gain_m','chassis_translation_m')],w['mission']['signed_displacement_m'],w['span_start_m'],w['span_end_m']] for w in worlds))
table(['World','Minimum floor, mm','Obstacle, mm','Max anchor gap, mm','Upright fraction','Suspicious steps','Achieved / retained / supported','Finish suffix, s','Work, J'],
 ([w['slot'],*[1000*w['mission'][k] for k in ('min_ground_m','min_obstacle_m','assembly_max_gap_m')],w['mission']['upright_fraction'],w['mission']['suspicious_steps'],' / '.join(str(w['mission'][k]) for k in ('geometric_achieved','geometric_retained','supported_retained')),w['mission']['qualifying_suffix_s'],w['mission']['energy_J']] for w in worlds))
h('Contact evidence and timestep dependence')
cats=['posture','geometry','empty','location','normal','proximity','impulse','qualifying']
table(['World',*cats],([w['slot'],*[w['categories'].get(k,0) for k in cats]] for w in worlds))
p('Interruption categories are mutually exclusive in the displayed order. Empty means the original step had zero retained solved points. The counts alone cannot establish flight. Resolved normal impulse is a discrete solver observation.')
table(['A world','B world','Largest body-centre offset, m','Deadline offset, m','Mismatched / aligned contact sets'],
 ([x['left'],x['right'],x['max_body_offset_m'],x['deadline_max_offset_m'],f"{x['different_contact_sets']}/{x['aligned_contact_samples']}"] for x in data['trajectories']))
p('Offsets compare corresponding body centres at 120 Hz. A similar score can coexist with different contact histories. The finer timestep is a comparator; iteration sensitivity, continuous-time penetration and hardware performance remain untested.')
h('Review recommendation')
for para in Path('docs/development/v0.3.5/dev23/NEXT_SESSION.md').read_text().split('\n\n')[1:]:p(para.strip())
h('Execution and offline reproduction')
p('The frozen source and resolved draw table were each published and read back before first dispatch. Every slot has an exclusive claim and dispatch, worker receipt, original and prospective assessments, settlement and per-world manifest. All eight external world archives were read back before the next admission or closure. No second independent custodian was confirmed. Zero evolutionary searches were run. The playable application remains v0.3.4.')
p('Non-stepping preflight matched the parent runtime. Fourteen new boundary and gate tests, two original policy tests, the original codec and damaged-joint checks, and seven parent analytical fixture families passed. The entire dev.22 offline replay also reproduced its 39 files. Cost details accompany the report in the archive and the external delivered-copy receipt. The original browser and production test suites were outside this research-only run.')
resources=get('resource-summary.json')
p(f"The eight workers used {resources['worker_cpu_s']:.3f} process CPU seconds and {resources['worker_wall_s']:.3f} wall seconds in total. The largest per-world receipt covered {resources['max_worker_receipt_bytes']:,} bytes. Archive readback and scientific replay are charged separately in the delivery receipt. New world count was eight, scored step count 57,600 and sparse frame count 13,448.")
pieces.append('</main></html>')
(R/'REPORT.html').write_text('\n'.join(pieces))
