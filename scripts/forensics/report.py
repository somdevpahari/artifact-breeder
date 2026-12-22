"""Generate the v0.3.2 report, plot, sweep reductions and conditional row spectra."""
import argparse, csv, gzip, json, math, statistics, subprocess
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

parser=argparse.ArgumentParser()
parser.add_argument('--evidence',type=Path,default=Path('release-v032'))
parser.add_argument('--docs',type=Path,default=Path('docs/development/v0.3.2'))
parser.add_argument('--html',type=Path,default=Path('../artifact-breeder-v0.3.2-report.html'))
args=parser.parse_args()
D=args.evidence; docs=args.docs; docs.mkdir(parents=True,exist_ok=True)
ids=['champion-A','champion-B','evolved-B2','evolved-B3']
short=dict(zip(ids,['A','B','B2','B3']))
def load(name):
 p=D/name
 return json.loads(gzip.decompress(p.read_bytes()) if name.endswith('.gz') else p.read_bytes())
def table(headers,records):
 return '\n'.join(['| '+' | '.join(headers)+' |','|'+'---|'*len(headers)]+['| '+' | '.join(map(str,row))+' |' for row in records])
def maxabs(values):return max((abs(v) for v in values if v is not None),default=0.)
def anchors(r):return max(math.hypot(*v['anchor']) for v in r['joints'])
def summary(r,previous):
 joints=r['joints'];points=[p for c in r['contacts'] for p in c['points']]
 ds={'anchorMax_mps':anchors(r),'motorMax_radps':maxabs(v['motorResidual'] for v in joints),'limitMax_radps':maxabs(v['limitResidual'] for v in joints),'normalMax_mps':maxabs(p['normalResidual'] for p in points),'frictionMax_mps':maxabs(p['tangentResidual'] for p in points),'boundExcess_Ns':maxabs(p['frictionExcess'] for p in points),'velocityPoints':len(points),'motorsAtBound':sum(v['motorState'] in ['upper','lower'] for v in joints)}
 if previous is None:return ds
 pj=previous['joints'];pp=[p for c in previous['contacts'] for p in c['points']]
 assert [v['id'] for v in pj]==[v['id'] for v in joints]
 assert [(c['pair'],[p['id'] for p in c['points']]) for c in r['contacts']]==[(c['pair'],[p['id'] for p in c['points']]) for c in previous['contacts']]
 ds.update(deltaPoint_Ns=max(math.dist(x['pointImpulse'],y['pointImpulse']) for x,y in zip(joints,pj)),deltaMotor_Nms=maxabs(x['motorImpulse']-y['motorImpulse'] for x,y in zip(joints,pj)),deltaLimit_Nms=maxabs(x['limitImpulse']-y['limitImpulse'] for x,y in zip(joints,pj)),deltaNormal_Ns=maxabs(x['normalImpulse']-y['normalImpulse'] for x,y in zip(points,pp)),deltaTangent_Ns=maxabs(x['tangentImpulse']-y['tangentImpulse'] for x,y in zip(points,pp)))
 return ds
reductions=[];spectra=[];results={};fixed=[];sequence=[];controls=[];pulse=[];assessment=[];near=[];mechanics=[];branches=[];grids=[];limits=[]
for org in ids:
 name=short[org]
 for it in (256,512):
  data=load(f'sweeps-{org}-{it}.json.gz');previous=None
  for r in data['rows']:
   row=summary(r,previous if r['sweep'] else None)
   reductions.append(dict(organism=org,iterations=it,step=r['step'],sweep=r['sweep'],**row));previous=r
 ext=load(f'extension-{org}.json.gz'); spawn=[r for r in ext if r['step']==1];results[org]=spawn
 fixed.append([name,*[f'{1000*anchors(next(r for r in spawn if r["sweep"]==n)):.6g}' for n in (256,512,2048,4096)]])
 for block in load(f'coupling-{org}.json.gz'):
  for omit in ('none','motor','contact'):
   M=np.array([r['row'] for r in block['rows'] if r['group']!=omit])
   M/=np.linalg.norm(M,axis=1)[:,None];v=np.linalg.svd(M,compute_uv=False)
   rank=int(np.sum(v>v[0]*max(M.shape)*np.finfo(float).eps))
   spectra.append(dict(organism=org,sweep=block['sweep'],omit=omit,rows=M.shape[0],cols=M.shape[1],rank=rank,condition=float(v[0]/v[-1]) if rank==len(M) else None,singularValues=v.tolist()))
 onset=load(f'onset-{org}.json.gz');fst=onset['first']
 sequence.append([name,*[str(fst[k]['step']) if k in fst else 'none' for k in ['bodyBits','contactPairs','manifoldFeatures','motorSaturation','limitState','positionMm','angle10mrad']],f'{onset["peaks"]["position"]:.4f}'])
 ac=load(f'activation-{org}.json.gz');controls.append([name,*[f'{1000*r["delta"]["velocity"]:.4g}' for r in ac]])
 b=load(f'branches-{org}.json.gz');s=b[0]; base=s['endpoints']['control']['metrics']['distance'];treated=s['endpoints']['pulse512']['metrics']['distance']
 pulse.append([name,f'{1e6*s["groups"][1]["records"][0]["position"]:.4f}',f'{1e3*s["groups"][1]["records"][-1]["position"]:.5f}',f'{base:.6f}',f'{treated:.6f}',f'{treated-base:+.6f}'])
 for r in b:
  if 'sustainedSaturation' in r['labels']:
   branches.append([name,r['step'],*[f'{1e3*g["records"][-1]["position"]:.5g}' for g in r['groups'][1:]]])
 mode=load(f'modes-{org}.json.gz');target=mode['labels']['firstActiveLimit256']
 if target:
  rr=next(t['rows'] for t in mode['trials'] if t['target']==target)
  vals=[maxabs(j['limitResidual'] for j in r['joints']) for r in rr if r['sweep'] in (0,256,512)]
  limits.append([name,target,*[f'{v:.3g}' for v in vals]])
 else:limits.append([name,'none','—','—','—'])
 grid=load(f'ensemble-{org}.json')
 for hz in (960,1920):
  for it in (256,512):
   group=[r['evaluation'] for r in grid if (r['hz'],r['iterations'],r['change'])==(hz,it,'base')]
   dist=[r['metrics']['distance'] for r in group];fit=[r['fitness'] for r in group]
   grids.append([name,hz,it,*[f'{v:.4f}' for v in dist],f'{statistics.mean(dist):.4f}',f'{statistics.stdev(dist):.4f}',f'{min(fit):.3f}–{max(fit):.3f}'])
 if name in ['B2','B3']:
  for r in load('nearby-'+org+'.json.gz'):
   near.append([name,r['change'],f'{r["peaks"]["position"]:.4f}',f'{r["peaks"]["angle"]:.4f}',f'{r["first"]["positionMm"]/1920:.4f}',f'{r["pairSteps"]/r["steps"]:.2%}'])
  for c in ['friction95','gain105']:
   def distances(k):return [r['evaluation']['metrics']['distance'] for r in grid if (r['hz'],r['iterations'],r['change'])==(1920,512,k)]
   mechanics.append([name,c,*[f'{x-y:+.4f}' for x,y in zip(distances(c),distances('base'))]])
for v in load('assessment.json'):
 assessment.append([short[v['organism']],v['iterationPair']['status'].replace('_',' ').lower(),v['fineIterationPair']['status'].replace('_',' ').lower(),str(v['edgeFailures'])+'/16',f'{v["contactMismatchFraction"]:.2%}',f'{v["motorStateMismatchFraction"]:.2%}'])
fields=list(dict.fromkeys(k for r in reductions for k in r))
with gzip.GzipFile(filename=str(D/'sweep-summary.csv.gz'),mode='wb',mtime=0) as stream:
 import io
 text=io.TextIOWrapper(stream,encoding='utf8',newline='');writer=csv.DictWriter(text,fieldnames=fields);writer.writeheader();writer.writerows(reductions);text.flush();text.detach()
(D/'spectra.json').write_text(json.dumps(spectra,indent=1,allow_nan=False)+'\n')
# Plot matched fixed-state curves and paired endpoints with separate physical units.
fig,ax=plt.subplots(1,2,figsize=(11.5,4.4),layout='constrained')
for org in ids:
 rr=[r for r in results[org] if r['sweep']>0];ax[0].loglog([r['sweep'] for r in rr],[max(1e-15,anchors(r)) for r in rr],label=short[org])
ax[0].set(xlabel='Completed velocity sweeps',ylabel='Maximum anchor velocity residual (m/s)',title='Same first-step geometry');ax[0].legend(ncol=2);ax[0].grid(alpha=.25)
grid=load('ensemble-evolved-B2.json')
for height in [0,2e-5,4e-5,6e-5]:
 group=[next(r['evaluation']['metrics']['distance'] for r in grid if (r['hz'],r['iterations'],r['height'],r['change'])==(h,i,height,'base')) for h,i in [(960,256),(960,512),(1920,256),(1920,512)]]
 ax[1].plot(range(4),group,'o-',label=f'{1e6*height:.0f} µm')
ax[1].set(xticks=range(4),xticklabels=['960 / 256','960 / 512','1920 / 256','1920 / 512'],xlabel='Integration rate (Hz) / velocity sweeps',ylabel='Scored displacement (m)',title='B2 at four matched start heights');ax[1].legend(ncol=2);ax[1].grid(alpha=.25)
fig.savefig(docs/'fixed-state-and-grid.png',dpi=160);plt.close(fig)
def tbl(headers,rows):return '\n\n'+table(headers,rows)+'\n\n'
sections=[]
def prose(s):sections.append(s.strip())
def tab(h,r):sections.append(tbl(h,r))
prose("""# Why two B2 trajectories diverged

Giving B2 an extra 256 velocity sweeps on the first settling step at 960 Hz changed scored displacement from **4.847111 to 6.502066 m**. All subsequent steps used 256 sweeps. The first differing fixture contact appeared one step later. Suppressing only that cap–ground contact for that step moved the control endpoint to **6.463459 m**. Raising the initial pose by just 20 µm removed the first-step load and the effect of the extra first-step sweeps.

This establishes a causal pathway in the pinned discrete model at one starting pose. B2 under continuous 512-sweep integration follows a different intervention and reaches 6.223 m. The study cannot identify a physically correct endpoint. B3 illustrates why a slowly converging solve alone is insufficient to diagnose unreliable displacement.

## Baseline and observation

The four fixed genomes used the original body geometry, torque limits, four seconds of settling and ten seconds of scored motion. Runs used three position sweeps, warm starting and block solving, with TOI off. Ordinary comparisons share target angle histories and the control law. The identical-command experiment below additionally fixes the actual motor speeds requested after the states diverge.

Eight complete stock–observer pairs covered all four genomes at both 256 and 512 sweeps. Binary digests of every integration step matched, including ordered body transforms and velocities, joint commands, torque and impulse caches, contact ordering, touching states, manifold feature IDs and impulses. Each run also matched every archived 60 Hz sample, contact event and final evaluation metric. A forced B2 disqualification matched across both engines. The equations, units, solver ordering and scope of noninterference are given in the appendix.

## Earliest differences

One-based step numbers below can be divided by 960 for elapsed seconds at the end of that step. Position and angle refer to the worst corresponding body. A feature can change within a persistent touching fixture pair.""")
tab(['Genome','First body bit','Touch pair','Contact feature','Saturation','Limit','Position >1 mm','Angle >0.01 rad','Peak position (m)'],sequence)
prose("""B2's touching set differs during settling several seconds before its first millimetre-scale difference. B's feature disagreement precedes its millimetre crossing. Its first differing fixture pair at step 4170 carries zero normal impulse. B3's first differing cap carries 0.03012 N·s. Touching alone cannot establish a dynamical cause.

## Identical-history interventions

Each treatment regenerated its full prefix in a fresh world, including solver caches. Eight distinct states per genome cover spawn, initial contact activation, actuation, sustained saturation and the first full-history differences. The 32 states each received five treatments. The control, one-step 512 pulse and sustained 512 arms agreed exactly at the retained sweeps through iteration 256 on the branch solve. Other arms reversed joint velocity traversal or disabled warm starting for one step. Measured horizons were 1, 8, 77 and 480 steps. The following table follows the spawn pulse through the original endpoint.""")
tab(['Genome','First step (µm)','After 0.5 s (mm)','Control (m)','Pulse (m)','Difference (m)'],pulse)
prose("""B2's initial position difference was 1.78 µm. It reached about 0.136 mm at half a second and changed the final displacement by 1.655 m. In B3, a comparable initial difference led to an endpoint change below 0.1 mm. Branching at the first millimetre crossing from the 256-sweep history gave negligible half-second differences. A full-history threshold crossing can identify a late consequence. For comparison, the following half-second separations in mm arose from branching at the sustained-saturation observation.""")
tab(['Genome','Step','512 pulse','Sustained 512','Reverse order','Cold start'],branches)
prose("## What the velocity solver resolves\n\nLargest anchor velocity residual in mm/s at the same first-step geometry as the number of completed sweeps increases.")
tab(['Genome','256','512','2048','4096'],fixed)
prose('![Fixed-state residual decay and matched B2 endpoints. The log plot floors values below 1e−15 m/s for display. Each line in the right panel tracks one start height.](fixed-state-and-grid.png)')
prose("""The following values are maximum body linear-velocity differences in mm/s immediately after the first step, comparing the two iteration counts. The difference disappears to roundoff when either the ground contact or the motors are disabled. Removing friction alone leaves a measurable discrepancy. All motor rows were inside their torque bounds at spawn. Holding-motor constraints can participate before the first saturation difference.""")
tab(['Genome','Original','Ground disabled','Friction zero','Motors disabled'],controls)
prose('The dimensionless singular-value ratios below describe the coupled, row-normalized, mass-weighted Jacobian at sweep 256. Omitting selected rows is an algebraic intervention at frozen geometry. Local anchor-block ratios were approximately three, while including motors and contacts gave much larger coupled ratios. These ratios and the residual decay characterize the solve at spawn. They do not diagnose the entire gait.')
tab(['Genome','All included rows','Omit motors','Omit contacts'],[[short[o],*[f'{next(r["condition"] for r in spectra if r["organism"]==o and r["sweep"]==256 and r["omit"]==v):.2f}' for v in ('none','motor','contact')]] for o in ids])
prose('Maximum projected angular-limit residual in rad/s at the first active limit of the 256 history. B2 reached its upper limit at joint 6 and the local angular residual fell to roundoff by sweep 256. A had no active limit during this history.')
tab(['Genome','Step','Warm start','256','512'],limits)
prose('B2 first-step maxima after complete sweeps. Impulse increments compare adjacent sweeps. A small normal residual just after the contact pass can coexist with remaining joint error. Derived summaries encode absent row maxima as zero. The primary records retain active-row masks, contact point counts and sweep-zero impulse caches.')
tab(['Sweep','Anchor (m/s)','Motor (rad/s)','Normal (m/s)','Tangent (m/s)','Anchor Δp (N·s)','Normal Δp (N·s)'],[[r['sweep'],*[f'{r[k]:.4g}' for k in ('anchorMax_mps','motorMax_radps','normalMax_mps','frictionMax_mps','deltaPoint_Ns','deltaNormal_Ns')]] for r in reductions if r['organism']=='evolved-B2' and r['iterations']==256 and r['step']==1 and r['sweep'] in (1,16,64,256)])
prose("""## B2 and the second-step contact

Querying Planck's narrow phase on the actual pre-update poses located circular end cap b7f0 0.030718 nm inside the contact-creation threshold after 256 sweeps and 0.381093 nm outside after 512. These signed margins refer to the skin/radius criterion. Swapping only the orientation between the two synthetic poses switched the decision each way. The hybrid poses have no dynamical history.

Under the 256 control the contact applied +0.036436 N·s normal and −0.024954 N·s tangential impulse on step two. Disabling that one contact for one step removed its velocity and position response together. Subsequent history evolved freely.""")
tab(['First-step sweeps','Step-two contact','Post-solve callbacks','Endpoint (m)','Fitness'],[[r['firstIterations'],'suppress' if r['suppress'] else 'allow',len(r['postSolve']),f'{r["evaluation"]["metrics"]["distance"]:.6f}',f'{r["evaluation"]["fitness"]:.6f}'] for r in load('b2-contact-applied.json')['rows']])
prose("""The endpoint contrast shrank from 1.654955 m to 0.038607 m under suppression. The 512 arm already lacked this contact and produced the same endpoint with either switch. Nonlinear downstream interactions preclude assigning a universal percentage of divergence to the cap.

The preliminary intervention recorded a nonzero cached impulse for the disabled contact. It had no post-solve callback. The repeated experiment reproduced the endpoints and captured actual applied impulses. Use b2-contact-applied.json for this interpretation. The preliminary file is retained. An earlier v0.3.1 report also misidentified two shapes. b3f0 is a circular cap and b3f2 is the polygon. The original files are preserved.

At 1920 Hz the zero-lift spawn pulse changed the endpoint by 0.254 m. At heights of 20, 40 and 60 µm, the first step was contact-free and the pulse had exactly zero endpoint effect at both integration rates. The result bounds the mechanism to this loaded start. Later loaded contacts in the lifted cases remain open.

## Identical commanded motor speeds

At 960 Hz the 256-sweep donor supplied its actual requested motor speeds to two stock-engine worlds on every step. A 256 self-replay reproduced all 13,440 body, joint and contact snapshots and the full evaluation. The other replica used 512 sweeps and the same donor speeds and torque limits. Holding commands fixed removes state-dependent feedback as an explanation for residual differences between those two worlds. Open-loop outcomes describe that specific command sequence.""")
commandrows=[]
for o in ids:
 q=load('command-replay-'+o+'.json.gz')
 commandrows.append([short[o],*[f'{q[k]["metrics"]["distance"]:.5f}' for k in ('donor','nominal512','refined')],f'{q["maxPosition"]:.5f}',q['firstPairs']])
tab(['Genome','Donor 256 (m)','Feedback 512 (m)','Replayed speeds 512 (m)','Peak body separation (m)','First pair change'],commandrows)
prose("""B2 traveled 0.617 m under the refined donor-command replay, compared with 4.847 m for the donor and 6.223 m for the refined closed-loop run. Numerical divergence survived identical motor commands. Feedback strongly influenced its subsequent expression. This does not rank the replayed gait by physical accuracy.

## Matched numerical and mechanical perturbations

Four deterministic heights, two rates and two sweep counts give 64 nominal endpoints. The 32 historical 960 Hz endpoints were matched by full settings. The 32 endpoints at 1920 Hz and 16 additional model/controller perturbations were computed here. All 80 were valid. Means and sample standard deviations describe the four selected heights. They cannot quantify population uncertainty.""")
tab(['Genome','Hz','Sweeps','0 µm (m)','20 µm','40 µm','60 µm','Mean (m)','SD (m)','Fitness range'],grids)
prose('Paired displacement changes in m at 1920 Hz and 512 sweeps. Each case has its own same-height control. friction95 lowers ground friction from 0.9 to 0.855. gain105 raises proportional gain from 12 to 12.6.')
tab(['Genome','Change','0 µm','20 µm','40 µm','60 µm'],mechanics)
prose('Fine-step trajectories either changed initial height from 0 to 20 µm or changed the sweep count at zero lift. Height comparisons align the known initial vertical translation. The last column is the fraction of steps with differing touching fixture sets.')
tab(['Genome','Changed input','Peak position (m)','Peak angle (rad)','First 1 mm (s)','Touching differs'],near)
prose("""## Reliability and release decision

The endpoint agreement band is the larger of 0.10 m and 10% of the designated comparison endpoint. The trajectory envelope is 1 mm position and 0.01 rad orientation across all bodies at every common step. These are study-specific engineering tolerances without hardware calibration. Missing data, insufficient coverage, invalid or nonfinite outcomes give INCONCLUSIVE. A complete pair may show trajectory agreement, endpoint agreement only, or unresolved displacement. Residuals, contacts, limits, saturation and mechanical response remain separate evidence. The last two columns below refer to zero lift at 960 Hz.""")
tab(['Genome','960 Hz pair','1920 Hz pair','Endpoint edges outside band','Touching differs','Saturation differs'],assessment)
prose("""B3 met the endpoint tolerance on all 16 single-factor grid edges while its tested trajectories disagreed. B failed the endpoint criterion on every edge. B2 varied with start height and refinement. A passed the zero-height 960 Hz endpoint comparison and failed one edge elsewhere. Broad trajectory convergence remains **INCONCLUSIVE for all four**. The evidence identifies neither physical chaos nor a unique reference trajectory.

B2 and B3 both have slowly converging spawn constraints and very different pulse responses. There is no demonstrated screening benefit from a first-step residual threshold. The release preserves the original solver, controller, fitness and single-run, adaptive and robust selection policies. No new optimizer speedup is claimed. A future prospective test would require independent holdouts, measured worker CPU, validation overhead and budget overshoot.

## Raw evidence

release-v032 includes stock and observed hashes, internal sweeps, fixed-state extensions, active limits, coupling matrices, onset histories, branch results, activation controls, narrow-phase queries, contact suppression, command replays, matched ensembles and nearby trajectories. sweep-summary.csv.gz and spectra.json are derived from raw observations. The failed signed-zero comparison and superseded cached measurement remain available. The appendices document the solver measurements, test coverage, changelog and exact reproduction commands.""")
report='\n\n'.join(sections)
(docs/'INVESTIGATION_REPORT.md').write_text(report+'\n')
full=report+'\n\n'+'\n\n'.join((docs/p).read_text() for p in ['SOLVER_DEFINITIONS.md','TEST_RESULTS.md','CHANGELOG.md','NEXT_SESSION.md'])
subprocess.run(['pandoc','-f','markdown','-t','html5','--standalone','--embed-resources','--mathml','--toc','--resource-path',str(docs),'-M','title=Artifact Breeder v0.3.2 | Solver forensics','-M','date=19 November 2026','-o',str(args.html)],input=full,text=True,check=True)
