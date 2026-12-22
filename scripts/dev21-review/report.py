"""Standalone report and numerical tables from the closed observation roster."""
import base64,html,json,math
from collections import Counter
from pathlib import Path
from assessment import R,suite,read,extents
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
def tab(heading,rows):
    wrap=lambda tag,values:'<tr>'+''.join(f'<{tag}>'+html.escape(str(v))+f'</{tag}>' for v in values)+'</tr>'
    return '<div class="scroll"><table><thead>'+wrap('th',heading)+'</thead><tbody>'+''.join(wrap('td',r) for r in rows)+'</tbody></table></div>'
def measure():
    receipts=[read(d,'receipt.json') for d in sorted((R/'worlds').iterdir())]
    settle=[read(d,'settled.json') for d in sorted((R/'worlds').iterdir())]
    return dict(worker_cpu_s=sum(r['cpu_s'] for r in receipts),worker_wall_s=sum(r['wall_s'] for r in receipts),
        worker_max_cpu_s=max(r['cpu_s'] for r in receipts),worker_max_wall_s=max(r['wall_s'] for r in receipts),
        first_analysis_cpu_s=sum(r['analysis_cpu_s'] for r in settle),first_analysis_wall_s=sum(r['analysis_wall_s'] for r in settle),
        worker_raw_and_claim_bytes=sum(r['raw_bytes'] for r in receipts),
        raw_arrays_bytes=sum(p.stat().st_size for d in (R/'worlds').iterdir() for p in d.iterdir() if p.suffix in ('.bin','.f64','.u16')),
        steps=sum(read(d,'metrics.json')['steps'] for d in (R/'worlds').iterdir()),
        sparse_frames=sum((d/'sparse.f64').stat().st_size//512 for d in (R/'worlds').iterdir()),
        CPU_allowance_unmetered_preflight=540,original_claims=12,new_physical_environments=2,searches=0)
def graph():
    fig,axs=plt.subplots(2,2,figsize=(9,6),sharex=True,sharey=True,layout='constrained')
    for i in (0,1):
        for j,g in enumerate(('g3-05','g4-02')):
            ax=axs[i,j]
            for arm,h,c in [('A',480,'#ba4b26'),('B',960,'#1767aa'),('C',960,'#178456')]:
                d=R/'worlds'/f'd{i}-{g}-{arm}';rear,_,_=extents(d)
                ax.plot(np.arange(len(rear[::h//120]))/120,rear[::h//120],color=c,lw=1.3,label=arm)
            ax.axvspan(0,4,color='.94');ax.axhline(2.42,color='.4',ls='--',lw=.9);ax.axhline(3.02,color='.2',ls=':',lw=.9)
            ax.set_title(f'{g.upper()} · draw {i}');ax.grid(alpha=.15)
    axs[0,0].legend(ncol=3,loc='upper left');fig.supxlabel('Time since spawn (s)');fig.supylabel('Whole-body rear extent (m)')
    fig.savefig(R/'rear-extent.png',dpi=140);plt.close(fig)
def main():
    a=suite();w=a['worlds'];p=a['contrasts'];o=a['design_order'];m=measure();graph()
    (R/'assessment.json').write_text(json.dumps(a,indent=2,sort_keys=True,allow_nan=False))
    (R/'cost.json').write_text(json.dumps(m,indent=2));img=base64.b64encode((R/'rear-extent.png').read_bytes()).decode()
    eligible=[v for v in w if v['rank'] is not None]
    arm=lambda x:[v for v in w if v['slot'].endswith(x)]
    g0=[v for v in w if v['slot'].startswith('d0-g4')];ga,gb,gc=g0
    head=f"""<h1>Supported obstacle progress</h1><p>Artifact Breeder v0.3.5-dev.21 · Mechanical feasibility</p><h2>Decision B · Conditional</h2>
    <p>All {len(w)} scheduled worlds completed; {sum(v['valid'] for v in w)} passed the production numerical guards. {len(eligible)} had eligible progress tuples. {sum(v['outcome']=='PASS_STEP_RESOLVED' for v in w)} met the step-resolved mission. The coarse and refined arms disagree on which observations can enter a ranking. Defer evolutionary selection.</p>
    <p>On fresh draw 0, G4 traveled {ga['signed_displacement_m']:.3f} m at 480 Hz. Its minimum ideal floor gap was {ga['min_ground_m']*1000:.3f} mm (unresolved band). It cleared the finish but supplied only {ga['qualifying_suffix_s']:.3f} consecutive qualifying seconds at the deadline, below 0.50 s. The two 960 Hz arms traveled {gb['signed_displacement_m']:.3f} and {gc['signed_displacement_m']:.3f} m. A coarse geometric finish therefore supplies no eligible selection advantage.</p>
    <p>The design comparison at each draw and arm is given below. A tie means the frozen tuple cannot distinguish the two designs. An incomparable pair contains a withheld rank. The small shared panel supplies descriptive sensitivity checks. Differences in signed distance or motor work cannot break a tie in this mission.</p>
    <h2>Observed rear extent</h2><img alt="Recorded whole-body rear extent for all twelve worlds" src="data:image/png;base64,{img}"><p>Shading marks settling. Dashed and dotted lines mark whole-body obstacle clearance (2.420 m) and finish clearance (3.020 m). Curves connect retained 120 Hz samples.</p>"""
    body=head+'<h2>World results</h2><p>A = 480 Hz / 256 iterations, B = 960 / 256 and C = 960 / 512. All used three position iterations and the same 480 Hz controller. Geometric columns report observed states including ineligible records. Distances use metres, gaps use millimetres and durations use seconds.</p>'
    body+=tab(['Slot','Mission','Eligibility','Travel','Rear at deadline','Min floor gap','Min obstacle gap','Geom. achieved / retained','Supported retained','M3 suffix','Motor work (J)'],[
        [v['slot'],v['outcome'],','.join(v['eligibility']),f"{v['signed_displacement_m']:.4f}",f"{v['rear_m']:.4f}",f"{1000*v['min_ground_m']:.3f}",f"{1000*v['min_obstacle_m']:.3f}",f"{v['geometric_achieved']} / {v['geometric_retained']}",v['supported_retained'] if v['rank'] else '—',f"{v['qualifying_suffix_s']:.4f}",f"{v['energy_J']:.1f}"] for v in w])
    body+='<h2>Matched numerical contrasts</h2><p>Differences are right minus left. Body offset is the largest corresponding part-center separation at common sampling times. Contact mismatch counts samples with different sets of terrain, part and subfixture identities across 1,680 common 120 Hz step ends. Data include both settling and scoring.</p>'
    body+=tab(['Left → right','Δ travel (m)','Δ rear (m)','Δ suffix (s)','Max body offset (m)','Contact mismatches','Geometric retained agrees','Eligibility agrees'],[
        [v['left']+' → '+v['right'][-1],*[f"{v['difference_right_minus_left'][k]:.4f}" for k in ('signed_displacement_m','rear_m','qualifying_suffix_s')],f"{v['max_body_center_offset_m']:.4f}",v['mismatched_contact_sets'],v['agreement']['geometric_retained'],v['agreement']['eligibility']] for v in p])
    body+='<h2>Within-environment selection</h2>'+tab(['Draw','Arm','Higher tuple','G3 rank','G4 rank'],[[v['draw'],v['arm'],v['ordering'],v['G3'] or '—',v['G4'] or '—'] for v in o])
    body+='<h2>What the measurement can establish</h2><p>Temporary flight is permitted. Verified retention requires 0.10 s of consecutive qualifying terrain support, while a complete mission requires 0.50 s at the finish. The metric gives no supported tier to an observation with unresolved penetration. Complete posture, extent, eligibility, exact tuple, contact histories, individual terminal tiers and bounded refinements are in the per-world JSON and assessment.json. The full raw arrays support alternate read-only analyses.</p>'
    body+=f"<p>The non-stepping observer tests exercised both fixture orders and discarded-point handling in Planck 1.4.2. There were {w[0]['passive_checks']:,} selected-state comparisons around observer reads in the first scheduled world. These checks do not amount to an observer-disabled twin. Endpoint geometry cannot certify continuous-time clearance, collision skins or static stability. The rank is a development measure; it has no hardware validation.</p>"
    body+=f"<h2>Accounting and custody</h2><p>{m['steps']:,} integration steps, {m['sparse_frames']:,} sparse frames. Worker cost {m['worker_cpu_s']:.2f} CPU s / {m['worker_wall_s']:.2f} wall s; first-pass decoding {m['first_analysis_cpu_s']:.2f} CPU s. Every dispatched slot has its own persistent claim and complete raw-world ZIP. Five early worlds were restored from those files after a workspace interruption. The same draws and remaining roster were then used. External replay receipt records the delivered-copy audit. No second independent custodian copy is confirmed. No genome was changed or evolved.</p>"
    (R/'REPORT.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Artifact Breeder dev.21</title><style>body{max-width:74rem;margin:3rem auto;padding:0 1rem;font:16px/1.55 system-ui;color:#19272e}table{border-collapse:collapse;font-size:.86rem}th,td{padding:.35rem .5rem;text-align:left;border-bottom:1px solid #cbd6d8}th{background:#e7eff1}.scroll{overflow-x:auto}img{max-width:100%}</style>'+body+'</html>')
if __name__=='__main__':main()
