from pathlib import Path
import json,gzip,math
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
D=Path('docs/development/v0.3.1');data=json.load(open('release-v031/diagnosis/summary.json'));cost=json.load(open('release-v031/cost-audit.json'))
rows=['| Organism | 128 iterations | 256 | 512 | 1920 Hz / 256 | No warm start |','|---|---|---|---|---|---|']
for o in data['organisms']:
 r={r['id']:r for r in o['runs']};rows.append('|'+o['id']+'|'+'|'.join(f"{r[k]['metrics']['distance']:.6f}" for k in ['vi128','vi256','vi512','hz1920','no-warm'])+'|')
fig,axs=plt.subplots(2,2,figsize=(11,7),layout='constrained')
for ax,o in zip(axs.flat,data['organisms']):
 p=o['pairs'][0];r=p['rows'];ax.semilogy([x['time'] for x in r],[max(1e-15,x['maxPosition']) for x in r],label='256 vs 512 iterations');ax.axhline(.001,color='red',ls='--',label='1 mm threshold');ax.axvline(4,color='gray',ls=':',label='actuation begins');ax.set(title=o['id'],xlabel='Time from spawn [s]',ylabel='Max body position difference [m]');ax.grid(alpha=.2)
axs[0,0].legend(fontsize=8);fig.savefig(D/'divergence.png',dpi=160);plt.close(fig)
branches=json.load(open('release-v031/branches.json'))['rows'];bt=['| Organism | First-step Δx, 256 vs 512 [m] | Δx after 80 ms [m] |','|---|---|---|']
for oid in ['champion-B','evolved-B2','evolved-B3']:
 rr=[r for r in branches if r['id']==oid];a=rr[1]['trace']['samples'];b=rr[2]['trace']['samples']
 def delta(k):return max(math.hypot(p['x']-q['x'],p['y']-q['y']) for p,q in zip(a[k]['bodies'],b[k]['bodies']))
 bt.append(f'|{oid}|{delta(1):.3g}|{delta(-1):.3g}|')
text='''# Artifact Breeder v0.3.1 — independent verification and diagnosis

## Outcome and scope

The baseline was reproduced and new time-resolved evidence collected. No change to the physics engine, nominal solver settings, motor controller, scoring or optimizer was justified by these experiments. The release adds bounded observation, an inline-worker trajectory export, and stricter validity reporting. It removes unsupported assertions of chaos and universal numerical reliability. Unresolved behavior remains explicit.

## Baseline and audit

Source commit ac10a8002b263d7508029e968c5b8980830cb3a7 is tagged v0.3-baseline. The original source archive hash is recorded in release-v031/baseline/archive.sha256; release-v03 was not overwritten. `npm ci`, `npm test` (134 tests), and `npm run build` succeeded before edits. Under Node 24.22.3, 32 complete metric objects exactly reproduced v0.3's A/B/B2/B3 results at 960 Hz, 256/512 iterations, across height shifts 0/20/40/60 µm. This independently repeats execution, not an independent implementation of mechanics. Planck remains pinned at 1.4.2.

The dependency path remains genome → morphology → Simulation → fitness → evolutionary scheduling. Arena replay and worker evaluation share Simulation. Integrity reports read measurements and must not feed holdouts back to selection. The new trace observer and trace worker are separate from the evaluation pool. Existing legacy diagnose() API remains supported. Genome and experiment save formats are unchanged. Capsule compound fixtures and disabled self-contact remain explicit model approximations; this work does not validate them against hardware.

## D01 — controlled full-run probes

Four fixed historical organisms, zero initial velocities, 4 s settling and 10 s actuation. Baseline: 1/960 s, 256 velocity and 3 position iterations, warm start and block solve on, TOI off. Thirteen variants per organism: 128/256/512 iterations; 1920 Hz; no warm start; no block solve; 12 position iterations; TOI; +20 µm lift; rest-holding and genuinely motor-disabled controls at 256/512. One factor changes relative to baseline except the explicitly labeled controls. All 52 full runs completed without DQ or recorder truncation. These are individual deterministic starts, not ensemble means; v0.3's four-start means must not be confused with this table.

Distances in metres:

'''+ '\n'.join(rows)+'''

B2's result at this start changes from 4.847 m to 6.223 m when iterations double, while B3 changes only about 0.0105 m. Doubling time resolution at 256 iterations gives B2 4.798 m. This does not establish a unique converged value; different refinement paths remain inconsistent. Disabling warm starting changes results substantially for B/B2. Position iterations 3→12 and TOI off→on produce identical measured distance here; block solve has negligible effect for B2/B3 and a smaller effect for B. These null findings apply only to these selected high-resolution starts, not all genomes or TOI safety.

All rest-holding and motor-disabled controls have negligible scored displacement at these settings. Rest-holding retains powered servo torques and is not physically unpowered. This distinguishes the actuation-dependent result from a passive drift artifact; it does not prove the powered gait is accurate.

![Full-run trajectory separation](divergence.png)

Figure: maximum corresponding-body position difference at common 60 Hz timestamps. Exact zeros are displayed at 1e-15 m only to permit a logarithmic axis; raw data retain zero. The dashed 1 mm line is a diagnostic threshold, not a physical tolerance certificate.

## D02 — first meaningful divergence

Coarse full-run traces sample at 60 Hz. Focused windows sample every 1/960 s. Thresholds were declared as 1 mm maximum corresponding-body position difference and 0.01 rad wrapped orientation difference. Contact equality compares stable fixture-pair sets, not only counts. Event timestamps identify the end of the integration step, not exact collision time.

- B: first focused position threshold crossing 4.23125 s; contact-set mismatch within that window at 4.34375 s. The first 1 mm difference therefore precedes the observed contact switch. Several motors are saturated, but joint gaps are only about 0.18 µm at the threshold.
- B2: first focused 1 mm crossing 4.936458 s; contact mismatch at 4.939583 s. The 256-iteration run adds a box fixture contact (b3f0) alongside the cap contact; the 512 run has not yet added it. Motor torques and saturation patterns differ. Joint gaps near onset are about 0.9 µm, so the 20 mm guard cannot detect this trajectory sensitivity.
- B3: the additional early window finds the 1 mm crossing at 0.359375 s during settling, despite close final displacement. A contact mismatch is visible earlier in that focused window (0.209375 s). The initially chosen [4,6] s focus is retained and supplemented, not discarded. Close final scalar fitness does not imply close trajectories.
- A: 1 mm crossing at 1.420833 s during settling, with the same contact pair at that point. It remains comparatively similar in final displacement but is not a pointwise trajectory reference.

Contact-event changes and motor saturation are associated with divergence. They are not, by themselves, proof of causal direction, poor conditioning, physical chaos, or numerical instability. The sampled anchor velocities are post-step kinematic discrepancies, not the solver's internal constraint residual at a fixed linearization.

## D03 — identical-history branch intervention

To distinguish accumulated trajectory history from a local iteration shortfall, simulations ran identical 256-iteration prefixes from spawn (including warm-start caches), then switched to 128/256/512/1024 iterations for 80 ms. Observed prefix samples were asserted identical. Branches begin near 4.23 s for B, 4.935 s for B2, and 0.35 s for B3, rounded to the integration grid. These 12 short runs are interventions, not locomotion fitness evaluations. Their recorded settings describe the post-branch configuration; prefixIterations and branchTime give the schedule.

'''+ '\n'.join(bt)+'''

At these selected B/B2 states, 256 and 512 iterations produce essentially identical next-step positions and torques. The much larger full-history differences therefore cannot be explained by a large single-step iteration error at those branch points. B3 shows a small local difference that grows to ~1.14 mm within 80 ms, yet its final full-run displacement remains similar. The evidence supports history-dependent amplification in the coupled servo/contact system. It does not determine whether a physical mechanism with a compliant contact model would show the same sensitivity.

## What is corrected, and what remains unresolved

A confirmed reporting defect allowed non-finite or negative joint/penetration diagnostics to pass the numerical-agreement gate when displacement was finite. The gate now rejects such evidence; regression tests cover NaN, infinity and negative values. Unsupported UI assertions that legged contact is chaotic and that a passing ladder guarantees reliability have been removed. Energy residual wording now acknowledges work quadrature errors.

No dynamics correction was forced. The remaining discriminating experiments are: local iteration residual logging before position projection; identical-prefix branches earlier in settling and around each new contact; repeated compliant-contact or independent-engine comparisons with matched model parameters; larger initial-condition ensembles; and cross-engine browser runs of the sensitive B/B2 cases. No Lyapunov analysis or reliable conditioning estimate was obtained. There is no basis here for calling the motion chaotic or designating the finest run ground truth.

## Instrumentation contract

`SimulationTrace` records SI body poses/velocities, joint angle/speed/target/command/torque/impulse/saturation/gap/anchor velocity/limit overshoot, contact manifolds, begin/end events, per-step aggregate post-solve normal and absolute tangential impulses, approximate penetration and DQ causes. Commands belong to the preceding step; commandTime is explicit. Manifolds are retained engine contact data queried after the step, not a fresh geometric collision solve. Impulses are per observed integration step, not sums over a sample interval. TOI may issue multiple callbacks; totals are descriptive, not independent physical impacts.

Options include start/end time, physical sampling period, event-triggered snapshots and hard sample/event caps with omission counts. Data are gzip JSON per run; observers never alter solver state. Runtime/CPU measurements for traced runs include observation and compression costs and must not be compared directly to uninstrumented evolutionary CPU timings. The UI's Export trajectory button runs nominal settings in a separate inline worker at 60 Hz, capped at 2000 samples / 4000 events. Script options support finer focused windows. No recorder results feed fitness.

## Engine documentation consulted

Local Planck 1.4.2 source is authoritative for this release: src/dynamics/Solver.ts and joint/RevoluteJoint.ts in the installed package. It iterates joint/contact velocity constraints, warm-starts stored impulses and separately projects positions. Public motor torque is motor impulse divided by timestep. Supporting official documentation: [Planck limitations](https://piqnt.dev/planck.js/docs/limitations.html), [Planck contacts](https://piqnt.dev/planck.js/docs/contacts.html), and [Box2D Solver2D](https://box2d.org/posts/2024/02/solver2d/). Modern Box2D solver discussions are conceptual references, not claims that Planck implements its newer solver. No engine upgrade was made.
'''
(D/'INVESTIGATION_REPORT.md').write_text(text)
rows=['| Seed | Method | Generation | Runs | Batches | Nominal / height / double iterations / half step | CPU [s] |','|---|---|---|---|---|---|---|']
for r in cost['rows']:
 counts='/'.join(str(r['byCondition'].get(k,{}).get('runs',0)) for k in ['nominal','raised-start','double-iterations','half-timestep'])
 rows.append(f"|{r['seed']}|{r['mode']}|{r['generation']}|{r['simRuns']}|{r['batches']}|{counts}|{r['cpuMs']/1000:.3f}|")
(D/'ADAPTIVE_AUDIT.md').write_text('''# Adaptive validation cost audit

Six repeated searches: seeds 11 and 101, three original policies, hard cap 192 modeled nominal-run equivalents, same population 16 / elites 2 / validateTop 4. All six champion records and run counts reproduced v0.3 exactly. No alternative optimizer, holdout tuning or fresh holdout evaluation was introduced. Seed 101 was selected because it was the sole prior adaptive improvement; these two seeds are an explanatory audit, not an unbiased efficacy sample.

'''+ '\n'.join(rows)+'''

Adaptive saves only one half-step and one double-iteration validation on seed 11, and two half-step validations on seed 101, compared with the robust runs under the same proxy cap. Search trajectories differ, so these are run-count comparisons, not counterfactual per-candidate savings. Extra screening consumes the freed budget. Batch counts roughly double because checks are sequential; browser worker scheduling can incur additional overhead that this synchronous Node audit does not measure. Robust already validates only competitive leaders, leaving limited redundant validation for adaptive to avoid. The validation conditions also tend not to eliminate many of these leaders early.

Measured CPU changes have opposite signs across these two seeds. Process CPU includes JS/runtime overhead; per-condition CPU excludes coordinator work. Other processes ran concurrently during part of the audit, and CPU cache/JIT effects remain. These searches match modeled cost, not exact CPU time. They do not establish an efficiency advantage or an algorithm ranking at equal CPU budget. Original eight-seed holdout results remain the applicable broader evidence, with all their limitations.

Decision: retain existing strategies and label adaptive experimental. A future comparison should predeclare several actual CPU budgets, stop at task boundaries with recorded overshoot, rotate method order, use more seeds, and evaluate untouched new holdouts only after selection. This release does not add that new optimization study because unresolved mechanics remain higher priority.
''')
print('v0.3.1 investigation and adaptive reports generated')
