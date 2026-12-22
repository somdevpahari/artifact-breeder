"""Render the self-contained scientific report from the recovered mechanical observations."""
from pathlib import Path
import csv, gzip, html, itertools, json
from html import escape
import sys

root = Path('release-v035-dev22')
docs = Path('docs/development/v0.3.5/dev22')
worlds = json.loads((root/'data/worlds.json').read_text())
eligible = {k: v for k, v in worlds.items() if v['eligible']}
pairs = json.loads((root/'data/pairs.json').read_text())
parts = ['''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Support interruption forensics · Artifact Breeder dev.22</title>
<style>body{font:16px/1.55 system-ui,sans-serif;color:#152f39;max-width:1120px;margin:auto;padding:2rem 4vw}h1{font-size:2.3rem;line-height:1.1}h2{margin-top:2rem;border-top:1px solid #abc;padding-top:.7rem}table{border-collapse:collapse;font-size:.85rem;width:100%;font-variant-numeric:tabular-nums}td,th{padding:.35rem;text-align:right;border-bottom:1px solid #ccd}td:first-child,th:first-child{text-align:left}th{background:#edf3f4}figure{margin:1rem 0}svg{min-width:580px}.scroll{overflow:auto}code{overflow-wrap:anywhere}p{max-width:90ch}</style><main>
<p>Artifact Breeder · v0.3.5-dev.22 · Archived mechanical evidence</p><h1>Why all nine eligible obstacle trials tied</h1>
<p><strong>All nine held upright approach geometry throughout the last half-second. Support was intermittent, and the final rear extent left the geometric refinement at its lower bound in every case.</strong> These two findings explain the common rank (0, 0, 1, 1, 0, 0). All twelve original missions failed. Three coarse observations remain ineligible because of unresolved floor penetration. Dev.21 Decision B stands. Evolution remains deferred.</p>''']

def table(caption,headers,rows):
    parts.append('<h3>'+escape(caption)+'</h3><div class="scroll"><table><thead><tr>'+''.join('<th>'+escape(h)+'</th>' for h in headers)+'</tr></thead><tbody>')
    for row in rows:
        parts.append('<tr>'+''.join('<td>'+escape(f'{x:.5f}' if isinstance(x,float) else str(x))+'</td>' for x in row)+'</tr>')
    parts.append('</tbody></table></div>')

parts.append('''<h2>What interrupted qualifying support?</h2><p>Of 4,080 eligible terminal physics steps, 1,911 qualified, 1,197 recorded zero solved points, 706 failed the contact-location test and 266 supplied insufficient qualifying upward normal impulse. Every location rejection contained only obstacle points. On 618 of those steps a positive impulse had |nₓ| ≥ 0.90, consistent with loading a side face. The archive establishes an empty solved-point set on the other 1,197 steps. Flight would require additional motion and geometric evidence. No step failed posture, approach geometry, normal alone or fixture proximity alone under the stated precedence.</p>''')
table('Last half-second, native physics steps', ['Slot','Hz','Qualified','Empty','Location','Impulse','Longest run','Final suffix','Earlier endpoints with ≥0.10 s suffix'],
      ([k,v['hz'],*[v['terminal_counts'][s] for s in ('qualifying','empty','location','impulse')],v['terminal_longest_steps'],v['terminal_suffix_steps'],v['phase_passing_endpoints']] for k,v in eligible.items()))
colors={'qualifying':'#087461','empty':'#dee2e7','location':'#bc5f12','impulse':'#7753a3'}
parts.append('<h3>Terminal contact history</h3><figure><div class="scroll"><svg role="img" aria-label="Per-step support classification in nine trajectories from 13.50 to 14.00 seconds" viewBox="0 0 900 238">')
for i,(slot,w) in enumerate(eligible.items()):
    with gzip.open(root/'data'/f'{slot}-steps.csv.gz','rt') as f:
        reasons=[r['reason'] for r in csv.DictReader(f)][-int(w['hz']/2):]
    y=5+i*22
    parts.append(f'<text x="0" y="{y+13}" font-size="14">{slot}</text>')
    j=0
    for reason,group in itertools.groupby(reasons):
        count=sum(1 for _ in group)
        parts.append(f'<rect x="{130+750*j/len(reasons):.3f}" y="{y}" width="{750*count/len(reasons):.3f}" height="15" fill="{colors[reason]}"><title>{reason}, {count} steps</title></rect>')
        j+=count
parts.append('<text x="130" y="217">13.50 s</text><text x="815" y="217">14.00 s</text></svg></div><figcaption>Green indicates qualifying support, gray an empty set, orange a rejected location and purple insufficient impulse. Each row has its own native step cadence.</figcaption></figure>')
parts.append('''<p>Six records contain a complete ≥0.10 s qualifying segment inside this window. Allowing the run to start before 13.50 s, all nine have at least one earlier hypothetical deadline in the window that meets the intermediate duration. None meets it at 14.00 s. These overlapping endpoints measure deadline sensitivity, not independent gait cycles. The three penultimate-step cases (d0 G3 B/C and d1 G3 C) each ended a one-step qualifying run with insufficient impulse. Only d1 G3 B had a positive suffix, 47/960 s. The five G4 records ended on a rejected location. None of this changes the final 0.50-second engineering requirement.</p>''')
table('Full ten-second scoring interval', ['Slot','First M1, s¹','Upright M1, s','Runs','Longest, s','Last run, s','Next condition','Qualifying fraction','I↑/mgΔt p50','p95'],
    ([k,v['first_M1_s'],v['M1_step_seconds'],v['run_count'],v['observables']['scored_longest_s'],v['last_run']['seconds'],v['last_run']['interruption'],v['observables']['scored_occupancy'],v['impulse_quantiles_scored'][2],v['impulse_quantiles_scored'][4]] for k,v in eligible.items()))
parts.append('''<p>¹ First verified geometric endpoint, measured from simulation start. Scoring starts at 4 s. Duration uses both endpoints of each step. Upward impulse is summed across admissible points. Dividing by body weight × timestep gives a step-averaged support-force proxy. The archive includes every run, step, contact episode, feature, part and subfixture reference, plus zero-inclusive impulse quantiles. Floor and crest counts refer to solved-point records.</p><h2>Where the rank saturates</h2><p>The 0.10 s support suffix rule leaves every eligible observation at supported M0 while geometric retention is M1. The frozen scorer suppresses refinement on that mismatch. Even granting M1, every deadline rear extent is below 2.00 m. The raw refinement (rear − 2.00 m)/0.42 m is negative, so clipping independently yields zero. The finish-support duration component is also zero. The comparator implements its stated rule, but the rule supplies no selection gradient on this panel.</p>''')
fields=['rear_start_m','rear_min_m','rear_mean_m','rear_max_m','rear_end_m','rear_min_gain_m','rear_end_gain_m','front_end_m','chassis_end_m','span_end_m']
table('Whole-body geometry, metres',['Slot','Start rear','Window min','Mean','Max','End rear','Min gain','End gain','End front','End chassis','End span'],
([k,*[v['observables'][s] for s in fields]] for k,v in eligible.items()))
parts.append('''<h2>Matched comparisons</h2><p>Differences are right minus left. A/B varies the physics timestep and B/C varies iterations. Every comparison uses a common physical draw. G4 has a greater minimum and mean rear extent than G3 in all four refined comparisons and lower qualifying occupancy each time. Deadline rear extent favors G3 in three of four. Subtracting each design’s scoring-start rear leaves all four minimum-advancement differences positive. G4 starts about a centimetre farther back. Rear geometry also depends on span and posture. Neither design has demonstrated general superiority.</p>''')
metrics=['rear_min_m','rear_mean_m','rear_end_m','rear_min_gain_m','terminal_occupancy','terminal_longest_s','terminal_suffix_s','chassis_end_m','span_end_m']
table('Eligible paired differences', ['Left','Right','Min, m','Mean, m','End, m','Min gain, m','Occupancy','Longest, s','Suffix, s','Chassis, m','Span, m'],
([p['left'],p['right'],*[p['right_minus_left'][s] for s in metrics]] for p in pairs if p['eligible']))
table('Pairs withheld for unresolved geometry',['Left','Right','Excluded slots'],([p['left'],p['right'],', '.join(p['excluded'])] for p in pairs if not p['eligible']))
parts.append('''<p>Only the draw-1 G4 timestep contrast is eligible. The four iteration contrasts cannot establish timestep robustness. In draw-1 G3 the endpoint rear changes by about 0.187 m from B to C while the window minimum changes by about −0.004 m. A terminal sample can give a materially different interpretation of progress.</p><h2>The coarse crossing</h2><p>Draw-0 G4 has archived signed displacements of 6.953114769586672, 1.9350052448411166 and 1.9346448575394524 m in A, B and C. Each is approximately 0.000000219 m above the supplied approximate travel value. The archived B−A contrast is −5.018109524745555 m. A cleared the finish geometrically, sustained finish support for 0.175 s, and penetrated the ideal floor by 2.5613 mm. Its geometry remains unresolved and its rank absent. Although B and C have similar displacements, their maximum corresponding body-centre offset was 0.21477 m.</p>''')
for name in ('PROPOSED_CONTRACT','NEXT_SESSION','METHOD'):
    for block in (docs/(name+'.md')).read_text().strip().split('\n\n'):
        for i,line in enumerate(block.split('\n') if block.startswith('#') else [block]):
            tag='h2' if line.startswith('# ') else 'p'
            parts.append(f'<{tag}>'+escape(line.removeprefix('# '))+f'</{tag}>')
parts.append('''<h2>Evidence and verification</h2><p>Dev.21 parent ZIP · 71,988,534 bytes · SHA-256 <code>958510654cd1b549313f75871bc34ad2e279fd355739ebed8519756aa4abe33b</code>. The original 275-entry manifest is checked before and after decoding. New evidence covers 12 archived worlds, 9 independent reference rows, 8 numerical and 6 design comparisons, and 7 analytical aggregation fixture families. Native-step output is in data/*-steps.csv.gz, contact-feature spans in *-episodes.csv.gz, and counterfactual deadlines in *-phase.csv.gz. Exact decimal summaries and all scientific exclusions are in worlds.json, pairs.json and coarse.json. Replay instructions and measured cost accompany the supplement. Production remains v0.3.4.</p></main></html>''')
(Path(sys.argv[1]) if len(sys.argv) > 1 else root/'REPORT.html').write_text('\n'.join(parts))
