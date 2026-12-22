"""Build the v0.3.4 standalone report and figures directly from released measurements."""
import argparse
import gzip
import json
import statistics
import subprocess
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--evidence', type=Path, default=Path('release-v034'))
parser.add_argument('--html', type=Path, default=Path('../artifact-breeder-v0.3.4-report.html'))
args = parser.parse_args()
root = args.evidence
docs = Path('docs/development/v0.3.4')
docs.mkdir(parents=True, exist_ok=True)
def load(file):
    file = Path(file)
    return json.loads(gzip.decompress(file.read_bytes()) if file.suffix == '.gz' else file.read_bytes())
index = load(root/'study/index.json.gz')
ids = [g['id'] for g in index['genomes']]
short = lambda name: name.split('-')[-1]
def study(name, key):
    return load(root/'study'/(name+'-'+key+'.json.gz'))
reports = {g: study(g,'report') for g in ids}
audit = load(root/'audit.json')
threshold = load(root/'threshold.json')['results']
resolution = load(root/'resolution.json')
costs = load(root/'study/cost.json')
timings = load(root/'recorder-cost.json')['times']
def d(r): return r['evaluation']['metrics']['distance']
def cell(v,places=3):
    return '—' if v is None else f'{v:.{places}f}'
blocks=[]
def add(s): blocks.append(s.strip())
def table(columns,rows):
    add('\n'.join('| '+' | '.join(map(str,line))+' |' for line in [columns,['---']*len(columns),*rows]))
def selected(r):
    return [x for x in r['rows'] if x['right'] in ('iter512','fine','fine512')]

add('# How long do simulated gaits agree?')
add('A return to the same travel distance can hide a different limb path and contact history. For B3, four one-factor numerical comparisons all passed the displacement-and-fitness criterion. All four failed the sampled trajectory criterion. In the fixed-clock 1920 Hz comparison, the endpoints differed by 4.02 cm and at least one body separated by 4.30 cm at a recorded instant. The historical native-feedback experiment reached 10.2 cm on its integration grid. A four-world follow-up measured both protocols on every physics tick and isolated the effect of the feedback clock.')
add('## Study design and reproduction')
add(f"The study ran {audit['counts']['worlds']} worlds and evaluated {audit['counts']['pairs']} pairs on four historical genomes. Every world completed its four-second settle and ten-second scored phase. Recorded quantities include 120 Hz limb and motor states, every solved contact episode, displacement, fitness, work, speed and validity. The comparison uses the same 960 Hz feedback-update schedule at both 960 and 1920 Hz. Wrapped angles, root-relative shape and common-time alignment are defined in the specification. The independent execution reproduced {len(audit['files'])} compressed study files. Timings are separate host measurements.")
add('The v0.3.3 freeze reproduced all 55 primary files and all eight original/instrumented solver pairs. The stock-engine recorder for this release also matched 1,681 sampled stock states per organism, including body velocities and motor speeds, and all four full evaluations. The integrated ground-facing normal vectors on the four flat references satisfy independent vertical momentum budgets to within '+f"{max(abs(x['residualNs']) for x in audit['vertical']):.2g} N·s. This checks measured force direction and impulse accounting on flat ground.")
add('## Results by genome')
rows=[]
for g,r in reports.items():
    m=r['metrics'];primary=selected(r)
    numeric=[d(m[v]) for v in ['reference','iter512','fine','fine512']]
    counts=[]
    for rr in [primary,[x for x in r['rows'] if x['kind']=='mechanical'],[x for x in r['rows'] if x['kind']=='historical holdout']]:
        counts.append(f"{sum(x['endpoint']=='AGREEMENT' for x in rr)}/{len(rr)}")
    rows.append([short(g),cell(d(m['reference'])),f'{min(numeric):.3f}–{max(numeric):.3f}',*counts,
                 f"{sum(x['trajectory']=='AGREEMENT' for x in primary)}/4",sum(not w['evaluation']['metrics']['valid'] for w in m.values())])
table(['Genome','Nominal m','Numerical distance range, m','Numerical endpoints','Mechanical endpoints','Holdout endpoints','Numerical trajectories','DQ worlds'],rows)
add('Numerical ranges span only the four primary configurations. The five mechanical probes use paired height, orientation, velocity, friction and terrain changes. Positive roughness is compared with a flat mesh of the same topology. The three pre-existing compound holdouts were never used for selection or threshold tuning here. They have been tested historically. Endpoint bands are symmetric in the two values being compared. All counts describe deterministic cases.')
add('## Predictability horizons')
add('The table uses the 256 versus 512 velocity-sweep pair at 960 Hz. Times are seconds from spawn. Scoring begins at 4 s. A persistent departure starts at the first sampled point of an uninterrupted 50 ms above-band span. An em dash denotes no observed crossing before phase end. The contact time is the retrospective landmark of a material local event difference under the specified matcher.')
rows=[]
for g,r in reports.items():
    row=selected(r)[0];p=row['pose'];s=p['scored']
    rows.append([short(g),cell(p['settling']['body']['persistent']),cell(s['body']['first']),cell(s['body']['persistent']),cell(s['root']['persistent']),cell(s['com']['persistent']),cell(s['shape']['persistent']),cell(row['contact']['firstLocalDifference']),cell(s['body']['rms'])])
table(['Genome','Settling body persistent','Scored body first','Scored body persistent','Scored root persistent','Scored COM persistent','Scored shape persistent','Contact difference','Scored body RMS, m'],rows)
add("The first persistent B2 departure occurs at different times for limb shape, absolute body position and COM. B3 already exceeds the body band at the beginning of scoring in this comparison. B first exceeds the body persistence band before the first qualifying contact-history difference. A departs during settling, returns inside the body band by 4 s, then departs again during scoring. A horizon therefore identifies a threshold crossing with a specified duration; it does not guarantee permanent loss of agreement.")
fig,axes=plt.subplots(2,1,figsize=(8.2,5.6),sharex=True,constrained_layout=True)
for ax,g in zip(axes,['evolved-B2','evolved-B3']):
    a,b=(study(g,id)['frames'] for id in ['reference','iter512'])
    pos=lambda f: np.array([k['bodies'] for k in f])[:,:,:2]
    com=lambda f: np.array([k['com'] for k in f])
    diff=np.linalg.norm(pos(a)-pos(b),axis=2);cd=np.linalg.norm(com(a)-com(b),axis=1)
    ts=np.arange(len(a))/120
    for line,color,label in [(diff.max(axis=1),'#3664a4','Largest body error'),(cd,'#c45320','COM error')]:
        ax.plot(ts,np.where(line>1e-8,line,np.nan),color=color,lw=1,label=label)
    ax.axhline(.001,color='#444',ls=':',label='1 mm');ax.axvline(4,color='#777',ls='--')
    ax.set_yscale('log');ax.set_ylabel('Separation (m)');ax.set_title(short(g),loc='left')
axes[0].legend(ncol=3,fontsize=8);axes[-1].set_xlabel('Time since spawn (s) · scoring starts at 4 s')
fig.savefig(docs/'horizons.png',dpi=160);plt.close(fig)
add('![B2 and B3 on the same refinement comparison. Values below 10 nm are omitted from the logarithmic plot and retained in the evidence.](horizons.png)')
diffs=[abs(x['scales'][0][k]['persistent']-x['scales'][-1][k]['persistent']) for x in resolution if x['scales'] for k in ['settle','scored'] if all(x['scales'][i][k]['persistent'] is not None for i in [0,-1])]
flips=sum((x['scales'][0][k]['persistent'] is None)!=(x['scales'][-1][k]['persistent'] is None) for x in resolution if x['scales'] for k in ['settle','scored'])
add(f"Thinning the same 16 numerical pairs from 120 to 30 Hz changed finite persistent body horizons by up to {max(diffs)*1000:.1f} ms. The censoring status changed in {flips} of 32 phase comparisons. The result concerns these saved histories; short excursions can fall entirely between samples. The horizon table and figure have different purposes: RMS and the plotted paths show recurrence after the first crossing.")
add('## B2 contact onset and loaded-contact persistence')
table(['Physics rate, Hz','Measured threshold, µm','Prediction g/f², µm','Step-two load at zero lift (N·s), 256 / 512 sweeps'],[[r['hz'],cell((r['lo']+r['hi'])*5e5,6),cell(r['predicted']*1e6,6),' / '.join(cell(x['rows'][1]['impulse'],7) for x in r['loaded'][:2])] for r in threshold])
add('At positive lift, the two-step narrow-phase decision tracks the first semi-implicit gravity displacement from rest, gΔt². The 7,680 and 15,360 Hz results extend the fourfold decrease by two halvings. The predicted threshold tends to zero for this discrete decision. At the finest tested rate it is still positive, about 42 nm. The experiment resolves no positive limiting offset at the bracket resolution. Contact skin, floating-point representation and machine precision eventually limit extrapolation. The analytic free-fall distance over a physical interval from rest is gΔt²/2.')
add('At zero lift the cap is initially loaded. Across all five rates it was present in step two with 256 sweeps and absent with 512 and 1,024. The protocols distinguish new contact onset from solver-dependent contact persistence. An episode-based matcher can tolerate a one-step shift or merge consecutive solves under one identity. For B2 its first local difference in the nominal iteration comparison was at 0.205 s, although the reproduced v0.3.3 intervention resolved a step-two discrepancy much earlier. The previous full feedback and identical-donor replay at +20 µm reproduced changes of −0.000842 and −0.735937 m. Those command replays were baseline reproductions; this release’s refinement study uses state-dependent feedback on a common clock.')
add('## B3 and the role of the controller clock')
clock=load(root/'b3-clock.json.gz')['rows']
add('Four additional B3 worlds isolate the feedback clock. Both iteration counts were replayed at 1920 Hz physics with either 1920 Hz or 960 Hz feedback. Every physics tick supplied a corresponding-body position error. The table thins the same histories to the two coarser observation grids. Both reference endpoints and both refined endpoints reproduced their respective archived values. The four-world control reproduced byte for byte in a second execution.')
table(['Feedback, Hz','Peak at 60 Hz, cm','Peak at 120 Hz, cm','Peak at every physics tick, cm'],[[r['controllerHz'],*[cell(100*v['all']['peak'],4) for v in r['observations']]] for r in clock])
delta=100*(clock[0]['observations'][-1]['all']['peak']-clock[1]['observations'][-1]['all']['peak'])
add(f'Changing the feedback clock reduced the all-tick peak by {delta:.3f} cm in this one iteration contrast. At 120 Hz the largest missed peak was less than 0.01 mm. The historical 10.2 cm and the held-feedback 4.3 cm peak therefore chiefly reflect different feedback protocols here. Both retain endpoint agreement and both exceed the sampled trajectory band. This case does not establish that less frequent feedback generally improves agreement.')
add('The 12-position-sweep control and the scalar-contact control produced identical sampled states, solved-contact episodes and evaluations to the references for both B2 and B3. These particular controls did not discriminate trajectories. Disabling warm starting did. No iteration count, warm-start setting or contact solver is established as universally preferable.')
add('## Mechanical envelopes and time-averaged observables')
rows=[]
for g,r in reports.items():
    m=r['metrics'];v=m['reference'];mref=v['evaluation']['metrics']
    shifts=[d(m[x['right']])-d(m[x['left']]) for x in r['rows'] if x['kind']=='mechanical']
    rows.append([short(g),f'{min(shifts):+.3f} to {max(shifts):+.3f}',cell(mref['meanSpeed']),cell(v['meanPower'],1),cell(v['loadedStartsPerSecond'],1),cell(v['medianClippedDuration']),cell(v['saturation'])])
table(['Genome','Range of paired physical Δ distance, m','Nominal mean speed, m/s','Mean motor power, W','Loaded starts/s','Median duration, s','Motor saturation fraction'],rows)
add('Contact durations are clipped to the ten-second scoring window, and ongoing episodes can end at the observation boundary. The median is over loaded solved episodes overlapping that window. Power is the simulator’s absolute mechanical work per scored second. Saturation is the fraction of joint-updates at their torque bound during scoring. The raw reports contain these quantities and DQ reasons in every condition. All 58 runs completed validly; the experiment does not estimate a population failure probability.')
add('A retained its endpoint agreement on three compound holdouts. B failed the endpoint band on all numerical, mechanical and holdout pairs. B2 passed two of five physical probes and one of three holdouts. B3 passed all five small physical probes, then failed the low-friction/tilt/lift holdout. This illustrates the limit of transferring apparent robustness to a wider mechanical envelope.')
add('## Feasibility for evolutionary selection')
worldcpu=sum(x.get('cpuMs',0) for x in costs)/1000
analysis=sum(x.get('analysisCpuMs',0) for x in costs)/1000
add(f"The sequential panel used {worldcpu:.2f} measured process CPU seconds for {len([x for x in costs if 'cpuMs' in x])} captures and {analysis:.2f} CPU seconds to compare the stored pairs in memory. Compression, disk output, verification and replication are excluded from those timers. These were single-process Node runs. The application uses one diagnostic worker, separate from population workers. Its elapsed time is shown in the UI. A browser CPU cost was unavailable.")
table(['Genome','Stock CPU, s (two runs)','Recorded CPU, s (two runs)','Normal-load redistribution at 960 Hz'],[[short(g),', '.join(cell(v['stock']/1000,2) for v in timings if v['id']==g),', '.join(cell(v['recorder']/1000,2) for v in timings if v['id']==g),f"{100*next(x['anatomicalNormalL1'] for x in resolution if x['id']==g and x['right']=='iter512'):.2f}%"] for g in ids])
add('Recorder overhead changed sign across counterbalanced measurements. Two measurements per order pair cannot establish a speed advantage. The additional simulated world dominates pair assessment cost. Coarse load redistribution sums the absolute per-anatomical-fixture change in total normal impulse and divides by mgT. B3 redistributes less than 1% on this measure despite differing event timelines; B2 redistributes about 14%. Endpoint screening would flag B but miss the wider B3 holdout. A strict trajectory screen would flag all four historical genomes on the primary ladder, including useful movers. This selected panel provides no prospective ranking accuracy, worker-budget improvement or reason to change fitness. A prospective selection study with fresh seeds, independent validation and task-boundary accounting remains open.')
add('## All paired assessments')
add('Numbers are comparisons of saved evidence. Times are absolute seconds. The geometry control and flat-to-rough holdout use noncorresponding terrain fixtures and receive INCONCLUSIVE on event identity. Coarse anatomical load differences remain in resolution.json.')
for g,r in reports.items():
    add('### '+g)
    rows=[]
    for x in r['rows']:
        p=x['pose'];c=x['contact']; m=r['metrics']
        rows.append([x['left']+' → '+x['right'],x['kind'],cell(d(m[x['right']])-d(m[x['left']])),x['endpoint'],x['trajectory'],p['finalStateStatus'] if p else 'INCONCLUSIVE',x['contactStatus'],cell(p['scored']['body']['persistent'] if p else None),cell(c['firstLocalDifference'] if c else None)])
    table(['Pair','Domain','Δ m','Endpoint','Path','Final state','Contacts','Body horizon','Contact landmark'],rows)
add('## Limits of inference')
add('This framework characterizes finite simulations on selected settings. Body paths are sampled, thresholds are engineering conventions, and contact identity is only meaningful where the compared geometry supports it. Event-level summaries can tolerate differences that might prove causally important in a branch intervention. Neither contact timing nor a persistent separation proves chaos. An independent model or physical experiment would be needed to establish which motion better represents a built mechanism. Longer-time convergence is unresolved.')
md='\n\n'.join(blocks)+'\n'
(docs/'INVESTIGATION_REPORT.md').write_text(md)
for appendix in ['SPECIFICATION.md','TEST_RESULTS.md','CHANGELOG.md','NEXT_SESSION.md']:
    md+='\n\n'+(docs/appendix).read_text()
subprocess.run(['pandoc','--standalone','--embed-resources','--toc','--mathml','-V','maxwidth=84em','--resource-path',str(docs),'--metadata','title=Artifact Breeder v0.3.4 · Numerical reliability and predictability horizons','-f','markdown','-o',str(args.html)],input=md,text=True,check=True)
