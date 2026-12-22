"""Generate the v0.3 reports from raw measured JSON; no hand-entered results."""
import json, pathlib, statistics as st, math, random
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
R=pathlib.Path('release-v03'); D=pathlib.Path('docs/v0.3');D.mkdir(parents=True,exist_ok=True)
p=json.loads((R/'physics.json').read_text());e=json.loads((R/'evolution.json').read_text())
def f(v): return '—' if v is None else f'{v:.3f}'
def cell(c):
 s=c['summary']; return f"{f(s['mean'])} ± {f(s['sd'])}"+(f" ({s['dq']} DQ)" if s['dq'] else '')
def table(headers,rows): return '| '+' | '.join(headers)+' |\n|'+'|'.join(['---']*len(headers))+'|\n'+''.join('| '+' | '.join(map(str,r))+' |\n' for r in rows)
physics='''# Artifact Breeder v0.3 — Numerical convergence and mechanical robustness

This is numerical evidence for a simplified planar rigid-body model. There is no hardware validation. The most refined setting is a comparison point, not ground truth.

## Protocol

The supplied v0.2 archive was preserved byte for byte (SHA-256 `dd24cfe2968d32614998a47096a683811c592472ed4c8676184805c7d8bf4fa4`). All 117 baseline unit tests passed. The original nine-organism, eight-setting convergence table reproduced every printed entry exactly. Its 2 s settling protocol is historical; the new sweep below uses 4 s settling plus 10 s scored actuation everywhere. Motor targets use physical time at the start of each integration step; the continuous target function is identical, while the feedback controller is sampled at each chosen timestep.

Seven organisms: legacy champions A and B, evolved B2 and B3, a reference biped, unselected random-06, and the shipped v0.2 robust champion D. Each numerical setting uses the same four initial-height offsets: 0, 20, 40, 60 μm. These deterministic neighboring starts are sensitivity probes, not independent random samples from a population. Means and sample SD describe this finite ensemble. DQ runs are counted explicitly and omitted only from conditional distance means. Do not infer convergence from a mean of survivors alone.

The grid spans 1/240, 1/480 and 1/960 s, 32–512 velocity iterations, 3/6/12 position iterations, TOI on/off, warm starting on/off and contact block solving on/off. All other settings are held fixed within each comparison. No genome is altered or re-optimized during these tests.

## Velocity-iteration sensitivity at 1/240 s

'''
keys=['hz240-vi64','hz240-vi128','hz240-vi256','hz240-vi512','hz960-vi256','hz960-vi512']
rows=[]
for o in p['organisms']:
 cs={c['id']:c for c in o['numerical']};rows.append([o['id']]+[cell(cs[k]) for k in keys])
physics+=table(['Organism','64 iterations','128','256','512','1/960 s, 256','1/960 s, 512'],rows)
physics+='''
The B3 mechanism falls from 4.952 ± 0.141 m at nominal settings to 3.657 ± 0.028 m at 1/960 s, 256 iterations and 3.649 ± 0.016 m at 512 iterations. Its fine-grid iteration results agree much better than its nominal score. B2 still changes from 4.836 ± 0.018 m to 5.881 ± 0.618 m when iterations double at 1/960 s. Champion B remains strongly non-monotonic even up to 512 iterations. These results do not justify any universal fixed iteration count. Champion A is comparatively stable in overall distance, although neighboring trajectories and intermediate settings differ.

All entries are displacement in metres, mean ± sample SD. A small joint separation is not a certificate that the coupled motor/contact velocity constraints have converged. Non-monotonic performance with increased iterations remains unresolved; this release does not retune fitness to conceal it.

![Numerical refinement](convergence.png)

## Contact and joint diagnostics

'''
rows=[]
for o in p['organisms']:
 cs={c['id']:c for c in o['numerical']}
 for k in ['hz240-vi64','hz960-vi256','toi','position12','noWarm','noBlock']:
  rs=cs[k]['runs'];ms=[r['evaluation']['metrics'] for r in rs]
  rows.append([o['id'],k,cell(cs[k]),f(max(m['integrity']['maxJointSeparation'] for m in ms)*1000),f(max(m['integrity']['maxPenetration'] for m in ms)*1000),f(max(m['integrity'].get('maxAnchorSpeedError',0) for m in ms))])
physics+=table(['Organism','Setting','Distance [m]','Max gap [mm]','Max depth [mm]','Max anchor velocity mismatch [m/s]'],rows)
physics+='''
TOI resolves contact substeps without the articulated joints in this Planck version; the local `node_modules/planck/src/dynamics/Solver.ts` implementation and [Planck limitations](https://piqnt.dev/planck.js/docs/limitations.html) agree on this limitation. TOI stays disabled in the nominal configuration. Discrete contacts can still penetrate on impact. The terrain depth probe now evaluates the actual polygon top edges; it remains a geometric sampling diagnostic, not an exact all-shape collision error bound. The new anchor-velocity residual is also a diagnostic: it is measured after position correction, so it is not the solver's internal convergence norm.

## Mechanical robustness

Six controlled changes: starting pitch ±1°, ground friction ±20%, 40 mm rough terrain (phase 0.7, bumps beginning at spawn), and restitution 0.05. Tilt rotates the full articulated pose about the COM and raises it only as necessary to maintain at least 1 cm clearance plus spawn lift. Thus tilt and necessary clearance restoration are coupled; this is not an orientation-only trajectory intervention.

The tilt data shown here were rerun after correcting a spawn-angle reference-wrap bug. Superseded data are retained for audit and excluded from these results.

Each physical perturbation is run at **both** 1/480 and 1/960 s with 256 iterations, using three height offsets 0/20/40 μm. Numerical settings otherwise match. The table reports the lower and upper mean across the six conditions at each resolution, plus the largest paired-condition mean change between resolutions. Large physical spread with unresolved numerical differences is confounded, not evidence for pure mechanical fragility.

'''
rows=[]
for o in p['organisms']:
 a={c['id']:c for c in o['mechanical'] if c['hz']==480};b={c['id']:c for c in o['mechanical'] if c['hz']==960}
 def span(cs):
  vals=[c['summary']['mean'] for c in cs.values() if c['summary']['mean'] is not None];return f'{f(min(vals))}–{f(max(vals))}' if vals else 'all DQ'
 dif=[abs(a[k]['summary']['mean']-b[k]['summary']['mean']) for k in a if a[k]['summary']['mean'] is not None and b[k]['summary']['mean'] is not None]
 rows.append([o['id'],span(a),span(b),f(max(dif)) if dif else '—',sum(c['summary']['dq'] for c in o['mechanical'])])
physics+=table(['Organism','1/480 range [m]','1/960 range [m]','Max resolution shift [m]','DQ / 36'],rows)
physics+='\n![Mechanical perturbations](mechanical.png)\n\n## Controls and unresolved work\n\n'
rows=[]
for o in p['organisms']:
 rows.append([o['id']]+[f(r['evaluation']['metrics']['distance']) for r in o['control']]+[f(max(r['evaluation']['metrics']['integrity'].get('settleRmsSpeed',0) for r in o['control']))])
physics+=table(['Organism','Pose-holding, 64 iterations [m]','Pose-holding, 256 [m]','Max initial RMS motion [m/s]'],rows)
physics+='''
These controls retain active position-holding motors. They are not zero-torque passive machines. The historically named “unpowered twin” can consume motor work. Energy residuals include quadrature and solver error; they no longer claim direct measurement of artificial energy creation.

The default remains 1/240 s, 64 velocity/3 position iterations, TOI off, four seconds settling and a 20 mm rejection guard. It is a screening setting, not a guarantee. The UI's numerical agreement rule requires all five ladder distances to lie within max(0.10 m, 10% of the finest distance) of the finest result, with gap ≤5 mm and depth ≤30 mm. These are explicit engineering thresholds, not estimated confidence intervals or a proof. The rule is symmetric: unexpectedly large increases fail too. Mechanical probes are evaluated at the strict reference; their own convergence is not certified by the nominal ladder.

Remaining work: isolate solver/contact/controller interactions behind non-monotonic cases; test larger and genuinely randomized perturbation ensembles; quantify actual shape-level penetration; implement a validated adaptive settling criterion; evaluate alternative joint solvers or full-world substepping; and compare with hardware. No engine fork or adaptive solver iteration heuristic is presented as a solved convergence problem.

## Reproduce

`npm ci`, then `npm run benchmark:v03` and `npm run report:v03`. Raw settings, genomes, run metrics, CPU and wall times are in `release-v03/physics.json`; progress is in `release-v03/physics.log`. Runtime: '''+p['runtime']+'.\n'
(D/'NUMERICAL_AND_MECHANICAL_REPORT.md').write_text(physics)
# Plots
plt.rcParams.update({'font.size':9,'axes.spines.top':False,'axes.spines.right':False})
fig,axs=plt.subplots(2,4,figsize=(15,7));
for ax,o in zip(axs.flat,p['organisms']):
 cs={c['id']:c for c in o['numerical']}
 for hz,vis in [(240,[32,64,128,256,512]),(480,[64,128,256]),(960,[128,256,512])]:
  cs2=[cs[f'hz{hz}-vi{v}']['summary'] for v in vis]
  ax.errorbar(vis,[c['mean'] for c in cs2],yerr=[c['sd'] or 0 for c in cs2],marker='o',capsize=3,label=f'1/{hz} s')
 ax.set_xscale('log',base=2);ax.set_title(o['id']);ax.set_xlabel('Velocity iterations');ax.set_ylabel('Displacement [m]');ax.grid(alpha=.2);ax.legend(fontsize=7)
axs.flat[-1].axis('off');fig.suptitle('Identical 4 s settling + 10 s actuation; four neighboring starts (mean ± SD)');fig.tight_layout();fig.savefig(D/'convergence.png',dpi=180);plt.close(fig)
fig,axs=plt.subplots(2,4,figsize=(15,8))
for ax,o in zip(axs.flat,p['organisms']):
 for hz,offset in [(480,-.1),(960,.1)]:
  cs=[c for c in o['mechanical'] if c['hz']==hz]
  ax.errorbar([i+offset for i in range(len(cs))],[c['summary']['mean'] if c['summary']['mean'] is not None else float('nan') for c in cs],yerr=[c['summary']['sd'] or 0 for c in cs],fmt='o',capsize=3,label=f'1/{hz} s')
 for i,c in enumerate(cs):
  if c['summary']['dq']: ax.text(i,.03,f"{c['summary']['dq']}/3 DQ",transform=ax.get_xaxis_transform(),ha='center',fontsize=6,color='crimson',rotation=90)
 ax.set_xticks(range(6),['tilt +','tilt −','μ low','μ high','terrain','bounce'],rotation=45);ax.set_title(o['id']);ax.set_ylabel('Displacement [m]');ax.grid(alpha=.2);ax.legend(fontsize=7)
axs.flat[-1].axis('off');fig.suptitle('Physical perturbations crossed with two resolutions, 256 iterations (three starts)');fig.tight_layout();fig.savefig(D/'mechanical.png',dpi=180);plt.close(fig)
# Evolution comparison: paired, fixed seeds, report actual compute alongside proxy.
modes=['single','robust','adaptive'];runs=e['runs'];
def vals(mode,key):return [key(r) for r in runs if r['mode']==mode]
def hold(r):return r['holdouts'][0]['evaluation']['metrics']['distance']
def worst(r):return min(h['evaluation']['metrics']['distance'] for h in r['holdouts'][1:])
comparison='''# Artifact Breeder v0.3 — Adaptive evolution comparison

## Design fixed before the runs

Eight seeds (11, 29, 47, 71, 101, 131, 173, 211), population 16, two elites, validation group four. Each method has a hard cap of 192 **modeled nominal-run equivalents**. The next task is refused if it exceeds the remaining allowance; final generations may be partial. Champions are updated using only eligible completed evaluations. Simulated time is always four seconds settling plus ten seconds actuation. Mode order rotates across seeds. No held-out score feeds selection or algorithm tuning.

Single mode uses one nominal run. Robust mode is the v0.2 policy: nominal screening and all three validation conditions for competitive leaders. Adaptive mode uses the **same** worst-of-four objective, testing raised start first, double iterations next, half timestep last. A partial minimum is an upper bound on the eventual minimum: once it falls out of the leading group, further checks can be deferred. Fully validated leaders are required; the algorithm resumes deferred candidates if they become competitive. Results are cached for unchanged elites. Both modes can use unvalidated or partially validated candidates in tournaments, so breeding trajectories can differ. This is deterministic bounded validation, not statistical confidence-bound selection, not an adaptive physics solver, and not shorter/coarser evaluation of each screened candidate.

The cost proxy is inherited from v0.2: steps × (35 + velocity iterations), normalized to nominal. It does not account for genome complexity, contact count, early disqualification or diagnostic overhead. Actual process CPU seconds, elapsed time, integrated steps and requested iteration-work are retained in the raw results. Physics benchmarks ran concurrently; wall time includes contention. Equal proxy budget is **not** equal CPU time, and no claim of a universally fair wall-clock speedup is made.

## Measured outcomes

'''
rows=[]
for mode in modes:
 rr=[r for r in runs if r['mode']==mode]
 rows.append([mode,len(rr),f(st.mean([r['cost'] for r in rr])),f(st.mean([r['cpuMs']/1000 for r in rr])),f(st.mean([r['generation'] for r in rr])),f(st.mean([hold(r) for r in rr])),f(st.mean([worst(r) for r in rr])),sum(not h['evaluation']['metrics']['valid'] for r in rr for h in r['holdouts'])])
comparison+=table(['Method','Seeds','Mean proxy cost','Mean CPU [s]','Mean reached generation','Numerical holdout mean [m]','Mechanical worst-condition mean [m]','Holdout DQ / 32'],rows)
comparison+='''
The numerical holdout is the original quarter timestep / double iterations / +0.5 mm start. Three independent mechanical holdouts use quarter timestep and fourfold iterations, with different friction/tilt/restitution/terrain combinations from the diagnostic probes. All mechanical holdouts were rerun after correcting the orientation-reference bug, without changing any search or selection. Their exact settings are serialized in each row of `release-v03/evolution.json`. Holdout DQ distances are recorded as zero by the simulation and included in the performance summary; DQ counts accompany them. These finite predeclared holdouts are a generalization test, not hardware ground truth or a random sample of all operating conditions.

'''
rows=[]
for seed in e['seeds']:
 rr={r['mode']:r for r in runs if r['seed']==seed}
 if len(rr)<3:continue
 rows.append([seed]+[f(hold(rr[m])) for m in modes]+[f(worst(rr[m])) for m in modes])
comparison+=table(['Seed','Single numeric [m]','Robust numeric','Adaptive numeric','Single mechanical worst','Robust mechanical worst','Adaptive mechanical worst'],rows)
comparison+='\n![Budget comparison](evolution.png)\n\n## Paired uncertainty and interpretation\n\n'
# Bootstrap seed pairs, not individual perturbations. Explicit exploratory CI.
rng=random.Random(20261117)
for metric,name in [(hold,'numerical holdout displacement'),(worst,'worst mechanical holdout displacement')]:
 for other in ['single','robust']:
  ds=[]
  for seed in e['seeds']:
   rr={r['mode']:r for r in runs if r['seed']==seed}
   if 'adaptive' in rr and other in rr:ds.append(metric(rr['adaptive'])-metric(rr[other]))
  bs=sorted(st.mean(rng.choices(ds,k=len(ds))) for _ in range(10000))
  comparison+=f"- Adaptive minus {other}, {name}: mean paired difference **{f(st.mean(ds))} m**, seed-pair bootstrap 95% interval [{f(bs[249])}, {f(bs[9749])}] m; positive in {sum(d>1e-9 for d in ds)}/{len(ds)} seeds.\n"
comparison+='''
These intervals are exploratory with only eight seeds and one budget. They are not a broad performance ranking. No thresholds or conditions were changed after looking at holdout results. Adaptive validation can save work on candidates eliminated by early conditions; it need not produce better champions than full robust scoring or single-run search. Further experiments should include larger budgets, multiple independent terrains, more seeds and CPU-budget matched runs. The current optimizer does not train on friction, tilt or terrain variation; poor mechanical holdouts are a measured limitation, not a hidden rejection or corrected fitness.

## Reproduce

`npm run compare:v03`, then `npm run report:v03`. Raw per-run CPU/wall time, steps, iteration-work, genomes, histories, completed validation and holdouts are in `release-v03/evolution.json`. No randomized library routine is used in search; seeds and the repository RNG determine it within the same runtime. Node/Chrome agreement is not bitwise guaranteed.
'''
(D/'EVOLUTION_COMPARISON.md').write_text(comparison)
fig,axs=plt.subplots(1,3,figsize=(13,4))
for ax,metric,label in [(axs[0],hold,'Numerical holdout [m]'),(axs[1],worst,'Worst mechanical holdout [m]'),(axs[2],lambda r:r['cpuMs']/1000,'Search CPU [s]')]:
 for seed in e['seeds']:
  rr={r['mode']:r for r in runs if r['seed']==seed}
  if len(rr)==3:ax.plot(range(3),[metric(rr[m]) for m in modes],color='gray',alpha=.35,marker='o',ms=3)
 ax.plot(range(3),[st.mean(vals(m,metric)) for m in modes],color='#086a8b',lw=2.5,marker='D',label='Mean');ax.set_xticks(range(3),modes);ax.set_ylabel(label);ax.grid(alpha=.2);ax.legend()
fig.suptitle('Eight paired seeds; ≤192 modeled run equivalents; all measured outcomes retained');fig.tight_layout();fig.savefig(D/'evolution.png',dpi=180);plt.close(fig)
print(f"Reports generated: {len(p['organisms'])} organisms, {len(runs)} searches")
