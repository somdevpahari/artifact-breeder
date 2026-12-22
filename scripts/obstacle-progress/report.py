"""Offline HTML rendering from committed observations; no scientific evaluation."""
from html import escape
from pathlib import Path
import json
r=Path('release-v035-dev20')
d=Path('docs/development/v0.3.5/dev20')
rows=json.loads((r/'final/progress-results.json').read_bytes())
times=[json.loads((r/n).read_bytes()) for n in ('original-tests.json','primary-run.json','amendment-boundaries.json','amended-run.json')]
cpu=sum(t['process_tree_cpu_s'] for t in times)
wall=sum(t['wall_s'] for t in times)
def blank(n):return '—' if n is None else str(n)
table=[]
for name,grids in rows.items():
    v=grids['4']
    table.append('<tr>'+''.join('<td>'+escape(str(x))+'</td>' for x in
       (name,v['mission']['outcome'],v['eligibility'],blank(v['achieved']),blank(v['retained']),blank(v['terminal_steps'])))+'</tr>')
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Artifact Breeder dev.20 · Obstacle progress</title><style>body{max-width:58rem;margin:2rem auto;padding:0 1rem;color:#18232a;background:#fff;font:17px/1.55 system-ui}h1,h2{line-height:1.2}h2{margin-top:2rem}table{width:100%;border-collapse:collapse;font-size:.91rem}td,th{text-align:left;border-bottom:1px solid #cfd8dc;padding:.33rem}th{background:#eef4f4}header{border-bottom:3px solid #27645c}.scroll{overflow-x:auto}code{overflow-wrap:anywhere}</style>
<header><p>Artifact Breeder · v0.3.5-dev.20</p><h1>Constraint-first obstacle progress</h1><p>Analytical verification · Independent review checkpoint</p></header>
<h2>Decision B · Conditional</h2><p>Retained obstacle clearance ranks above an earlier finish followed by rollback. A complete airborne finish can still earn geometric milestone 3 with zero qualifying support. Before a mechanical study, specify whether the engineering task permits this behavior and what evidence can certify articulated attachments and support. Binary mission success retains priority.</p>
<h2>What the ranking measures</h2><p>Only eligible records receive a tuple. Compare final mission success, retained milestone, highest achieved milestone, normalized consecutive terminal duration, then bounded forward progress. The approach threshold requires the leading extent at 1.90 m and the chassis center at 1.00 m. The entire mechanism must pass 2.420 m to clear the obstacle and 3.020 m to clear the finish. Milestone 4 requires the original mission PASS.</p>
<p>Face, ground and obstacle geometry use the original ideal box/capsule functions. Definite penetration, unresolved geometry, unknown support, false attachment evidence and missing interval certificates cannot earn a performance rank. First achievement times are reported at pose endpoints. Event-time quantization depends on the grid.</p>
<h2>Verification</h2><p>The five original test groups passed. All 36 original result objects reproduced byte-for-byte. Sixteen fixture families supplied 29 variants and 87 analytical records at 2, 4 and 8 Hz with separately prescribed 480 Hz support. All frozen expectations and cross-rate tuple checks passed. The comparator checks covered 841 pairs and 4,913 eligible triples, including ties. These are software checks on shared analytic paths.</p>
<p>After an interruption, 192 qualifying support steps in the last half-second left a consecutive suffix of only 96 steps (0.20 s). An unknown interruption left the same verified suffix but withheld the rank. In a separate scalar boundary probe, whole-interval clearance gave 0, 120 and 180 steps at the three pose rates. Evaluating each certified analytical support step gave 180 at all three rates. Fourteen support boundary cases matched the original predicate. All original mission outputs are preserved.</p>
<h2>Fixture outcomes at the 4 Hz pose grid</h2><p>The last three columns give the highest achieved milestone, the retained milestone and the verified consecutive terminal support steps. A dash denotes unavailable or ineligible evidence. Full JSON includes the other grids, first times, endpoint geometry, component statuses and rank.</p>
<div class="scroll"><table><thead><tr><th>Fixture</th><th>Mission</th><th>Eligibility</th><th>Achieved</th><th>Retained</th><th>Steps</th></tr></thead><tbody>"""+''.join(table)+"""</tbody></table></div>
<h2>Scope and cost</h2><p>"""+f'{cpu:.3f} process CPU seconds and {wall:.3f} elapsed seconds across the original, primary, supplemental and amended scientific runs.'+""" Timings exclude administrative restoration, writing and packaging. Delivered-copy replay is measured separately. No mechanical worlds, environments or evolutionary searches ran. Prescribed trajectories and forces provide no physical validation.</p>
<h2>Next decision</h2><p>A fresh eight-world proposal compares 256 and 512 velocity iterations at 960 Hz with a common 480 Hz controller, two frozen designs and two fresh shared draws. Those eight would leave timestep sensitivity open. A prospective twelve-world alternative adds the matched 480 Hz physics arm. Either needs independent approval and verified per-world durable copies. The twelve dev.19 slots remain closed.</p></html>"""
(d/'REPORT.html').write_text(html)
