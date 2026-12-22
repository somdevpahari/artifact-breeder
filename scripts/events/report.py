"""Compile the v0.3.3 contact-event study from the raw records."""
import argparse
import gzip
import json
import math
import subprocess
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

parser = argparse.ArgumentParser()
parser.add_argument("--evidence", type=Path, default=Path("release-v033"))
parser.add_argument("--docs", type=Path, default=Path("docs/development/v0.3.3"))
parser.add_argument("--html", type=Path, default=Path("../artifact-breeder-v0.3.3-report.html"))
args = parser.parse_args()
docs = args.docs
docs.mkdir(parents=True, exist_ok=True)

def load(name):
    with gzip.open(args.evidence / (name + ".json.gz")) as stream:
        return json.load(stream)

ids = {"champion-A": "A", "champion-B": "B", "evolved-B2": "B2", "evolved-B3": "B3"}
gr = load("grazing")
pulses = load("landing")
refine = load("first-solve-refinement")
controls = load("b2-controls")
comparisons = {k: load(k + "-comparison")["rows"] for k in ids}
sensitivity = load("alignment-sensitivity")
causes = {k: load(k + "-causal") for k in ids}
variants = ["reference", "iter512", "fine", "fine512", "height", "angle", "vx", "friction", "mesh0", "bump"]
physical = ["height", "angle", "vx", "friction", "bump"]
runs = {k: {v: load(k+"-"+v)["evaluation"] for v in variants} for k in ids}
assert all(r["metrics"]["valid"] for by_variant in runs.values() for r in by_variant.values())
def dist(ev):
    return ev["metrics"]["distance"]
def f(x, digits=4):
    return f"{x:.{digits}f}"
def signed(x, digits=4):
    return f"{x:+.{digits}f}"
def pair_delta(k, r, field):
    a, b = (runs[k][r[side]] for side in ("a", "b"))
    return (dist(b)-dist(a)) if field == "distance" else b["fitness"]-a["fitness"]

sections = []
def prose(words):
    sections.append(words.strip())
def table(headers, rows):
    lines = [headers, ["---"]*len(headers), *rows]
    sections.append("\n".join("| "+" | ".join(map(str,row))+" |" for row in lines))

prose("""# Contact-event robustness in evolved locomotion

At nominal height, B2 is poised at the creation threshold for a cap–ground contact. An extra 256 solver sweeps on its first loaded step at 960 Hz changed final displacement by 1.655 m. Raising B2 by 20 or 60 µm made it land later. With the usual closed-loop controller, applying the same extra sweeps **when the cap actually landed** changed displacement by at most 1.11 mm across those two heights and two integration rates. Yet deleting the next cap contact at 60 µm lift changed displacement by more than a metre at both rates.

These interventions distinguish reliance on a contact for locomotion from sensitivity to the solver iteration count. B2 exhibits both at the nominal 960 Hz start. The coincidence does not extend across the tested heights, timesteps and other genomes. The release preserves the existing production physics and optimizer.

## Experimental frame

Four historical genomes were recovered from the original saved populations. Every panel run used the same selected genome, four seconds of unscored settling and ten seconds of scored movement. Runs were deterministic. The raw archive contains each genome, settings, validity, fitness, SI metrics and timed ground and joint episodes. The baseline verification checked the v0.3.2 raw measurements before this comparison. Tests, provenance and exact reproduction commands are in the appendices.

## Two contact boundaries

The probe examined B2's b7f0 circular end cap against the flat ground. The first two digits below indicate whether that fixture entered pre-solve on steps one and two. The nominal position has about 10 mm of geometric clearance to the ground's polygon face. Planck's polygon collision radius is also 10 mm. Their difference yields the signed contact-creation margin. A picometre-scale margin in the following tables is a numerical distance to that discrete threshold.

All short probes received the same 960 Hz donor motor speeds over 1/240 s, held constant on finer substeps. Signed heights from −3 to +60 µm were sampled and observed transitions bisected to ≤1e−14 m. Brackets establish local changes in the computed predicate; stable-ended unsampled subintervals could contain other transitions.""")
rows = []
for item in gr["configs"]:
    name, hz, vi, extra = item["cfg"]
    zero = next(x for x in item["details"] if x["height"] == 0)
    inner = next((b for b in item["brackets"] if b["right"]=="10"),None)
    outer = next(b for b in item["brackets"] if b["right"]=="00")
    rows.append([name,hz,vi,zero["signature"], f(zero["rows"][1]["before"]["margin"]*1e9,6),
                 "—" if inner is None else f((inner["lo"]+inner["hi"])*.5e9,6),
                 f((outer["lo"]+outer["hi"])*.5e6,6)])
table(["Setting","Hz","Velocity sweeps","Zero-lift touch","Step-two margin (nm)","11→10 lift (nm)","01→00 lift (µm)"],rows)
prose("""The positive 01→00 boundary falls from 10.644531 to 2.661133 to 0.665283 µm when the timestep halves. Each value matches the gravity-only first semi-implicit free-flight drop $g h^2$ at that timestep ($g=9.81$ m/s²). The velocity update gives $v_1=-gh$ and the position update then uses this new velocity, giving a drop $gh^2$. Exact continuous free fall from rest would cover $gh^2/2$ during that interval. The observed boundary predicts which **numbered update** first sees contact. It is one part of a time-discretization effect.

The second boundary lies on the loaded side of nominal height. At 960 Hz, 512 sweeps produced a narrow sampled 10 interval extending to approximately −0.3811 nm, while 1024 sweeps moved its lower boundary to approximately −0.1634 nm. The 256-sweep history retained the contact at zero. Position sweeps (3→12), cold starting, scalar contact solving and enabling TOI gave the same two-digit boundaries as the base setting in these samples. Cold starting still changes later motion. In particular, a cold first solve has no pre-existing cached impulse to remove.

At 960 Hz immediately before the second update, the 256-sweep cap had angle −1.01393205 rad, upward speed 2.61e−9 m/s and tangential speed 1.42e−5 m/s at its low point. The 512-sweep values were −1.01393160 rad, 3.55e−9 m/s and 6.82e−6 m/s. grazing.json.gz preserves the initial centres, radii, pre/post-step body velocities, begin/end updates, normals and applied impulses, motor and joint states and internal residuals. The world-space floor normal is upward. The sweep trace uses the solver's directed A/B normal.

## Refining only the first solve

All later updates used 256 velocity sweeps. Each row reports the fixed-solve equality residual, the cap margin before the next update, the next actual normal impulse and the final scored displacement. These branches include subsequent closed-loop feedback. They test the consequences of one local calculation.""")
table(["Hz","First sweeps","Max anchor residual (mm/s)","Next margin (nm)","Next impulse (N·s)","Displacement (m)"],
      [[r["hz"],r["iterations"],f'{1000*max(math.hypot(*j["anchor"]) for j in r["finalSweep"]["joints"]):.5g}',f(r["margin"]*1e9,6),
        f(sum(x[0] for x in r["impulses"]),6),f(dist(r["evaluation"]),7)] for r in refine])
prose("""The 4096- and 8192-sweep first solves yield very similar endpoints at each rate. The limiting-looking results at the two rates differ by about 1.40 m. Since later steps are fixed at 256 sweeps and the contact margin is extremely small, this local plateau cannot certify whole-trajectory or continuous-time convergence.""")
fig, ax = plt.subplots(1,2,figsize=(11,4.1),layout="constrained")
for hz in (960,1920):
    rr=[r for r in refine if r["hz"]==hz]
    ax[0].semilogx([r["iterations"] for r in rr],[dist(r["evaluation"]) for r in rr],"o-",base=2,label=f"{hz} Hz")
    pp=[r for r in pulses if r["hz"]==hz]
    ax[1].plot([1e6*r["lift"] for r in pp],[abs(dist(r["arms"][1]["evaluation"])-dist(r["arms"][0]["evaluation"])) for r in pp],"o-",label=f"{hz} Hz")
ax[0].set(xlabel="Velocity sweeps on first step",ylabel="Scored displacement (m)",title="Nominal B2 start")
ax[1].set(xlabel="Added initial height (µm)",ylabel="Absolute displacement change (m)",title="Extra sweeps at first loaded contact",yscale="log")
for a in ax:a.grid(alpha=.22);a.legend()
fig.savefig(docs/"b2-refinement.png",dpi=150);plt.close(fig)
prose("![B2 displacement with first-solve refinement and the size of the loaded-step pulse effect. Lines connect discrete experiments.](b2-refinement.png)")
prose("""## Landing from a raised start

The first loaded step is the first update with a b7f0 post-solve normal impulse above 1e−9 N·s. Each of five arms regenerated and checked the same prefix at that height and rate. The pulse doubles iterations on the loaded step only. The next-step intervention switches off only that cap on the following update in both histories. Last column is a distinct intervention that deletes the first loaded contact. Values in the three difference columns are signed metres. The raw record includes both impulses and configurations before and after the interventions.""")
rows=[]
for r in pulses:
    a,b,c,d,e=[dist(x["evaluation"]) for x in r["arms"]]
    rows.append([r["hz"],round(r["lift"]*1e6),r["loaded"],f(a),signed(b-a,6),signed(c-a,6),signed(d-c,6),signed(e-a,6)])
table(["Hz","Lift (µm)","Loaded step","Control (m)","Pulse − control","Delete next − control","Pulse contrast after deletion","Delete landing − control"],rows)
prose("""At 960 Hz and zero lift, deleting the second contact reduces the pulse contrast from +1.654955 to +0.038607 m. At 1920 Hz, deletion changes it from +0.253908 to **−1.098919 m**. The same intervention can amplify the contrast and reverse its sign. The lifted runs demonstrate that a contact with a large deletion effect may have a small first-solve refinement effect.

For zero-lift B2 at 960 Hz, the next controls kept the same state before step two. Clearing only the target's warm-start cache preserves its active row; setting the friction coefficient to zero preserves its normal response and the usual coefficient is restored immediately after that step. Deletion removes the whole contact response for that step, including position projection.""")
table(["Step-two arm","Cached normal (N·s)","Applied normal (N·s)","Applied tangent (N·s)","Distance (m)"],
      [[r["arm"],f(r["cached"][0][0],6),f(sum(x[0] for x in r["applied"]),6),f(sum(x[1] for x in r["applied"]),6),f(dist(r["evaluation"]),8)] for r in controls["contact"]])
prose("### Replaying exactly the same motor commands")
replays = load("landing-command-replay")
rows = []
for r in replays:
    original = next(x for x in pulses if (x["hz"],x["lift"])==(r["hz"],r["lift"]))
    control = dist(r["donor"])
    rows.append([r["hz"],round(r["lift"]*1e6),r["loaded"],f(r["first"]["position"]*1e6,4),
                 signed(dist(original["arms"][1]["evaluation"])-control,6),
                 signed(dist(r["pulse"])-control,6),f(r["peak"],4)])
table(["Hz","Lift (µm)","Loaded step","First difference (µm)","Closed-loop Δ (m)","Donor-command Δ (m)","Replay peak separation (m)"],rows)
prose("""In each preparation a stock 256-sweep donor supplied the same motor-speed requests at every step to two replicas. The 256-sweep self-replay matched every recorded donor state. A 512-sweep pulse at the first loaded step reproduced exactly the immediate state difference of its closed-loop counterpart. Its later trajectory often changed substantially when it had to follow the donor's speed history. At 960 Hz and 20 µm lift, closed-loop displacement changed by −0.000842 m while the same perturbation with identical commands changed it by −0.735937 m. At zero lift and 960 Hz the sign reverses between feedback conditions. Thus the millimetre-scale raised-start result depends on allowing normal feedback. The replay is a diagnostic control policy, not a candidate replacement.""")
prose("""The zero-cache and zero-friction endpoints remain close to control, despite a substantial impulse change in the latter. In a separate preparation test, dwell times of 3.5, 4.0 and 4.5 s preceded the same ten-second donor-command stream. The nominal replay matched the unmodified evaluation exactly. All three displacements agreed within 2e−9 m. Shorter preparation truncates the donor's holding commands, while longer preparation repeats the last holding command. This is evidence about an already settled nominal trajectory.

**Interpretation.** The tested branch combines a geometric inequality, finite-step sampling and dependence on coupled-solver history. Geometry accounts for the local contact decision at a known pose. Discretization moves the first free-flight landing boundary. On the loaded side, solver differences can determine which constraint exists on the next step. The data do not establish physical chaos, a universally resolved grazing boundary, or a correction to the production contact law.

## Does the B2 explanation generalize?

For each genome we located the earliest step where an entire fixture pair was present and carried >1e−5 N·s normal impulse in one full 256/512 trajectory and was absent in the other. Each arm was replayed from its own cached history, with and without suppressing that single fixture on that step. An absent-side sham reproduced the control evaluation exactly. The 512 comparison here uses 512 on **all** steps. The B2 first-step-only pulse experiment is distinct.""")
rows=[]
for k,n in ids.items():
    found=causes[k]["found"]; active=next(x for x in causes[k]["arms"] if x["impulses"][0])
    rows.append([n,found["step"],found["id"],active["iterations"],f(max(x for x in found["normal"] if x is not None),6),
                 signed(dist(active["suppressed"])-dist(active["original"]),6),f(active["peak"],4)])
table(["Genome","Step","Fixture","Loaded solver","Normal (N·s)","Deletion effect (m)","Peak body separation (m)"],rows)
prose("""A's cap at step 23 has a material deletion effect even though its unmodified 960 Hz endpoints are close. B's first differing touching pair at step 4170, documented in v0.3.2, was unloaded. The present impulse criterion selects the segment polygon at step 4267 and its deletion changes displacement by +0.314 m. B2 supplies the strongest documented early branch on this panel. B3's loaded cap has a much smaller endpoint deletion effect (−0.0053 m). Saturation and angular-limit histories diverge later or elsewhere, depending on the genome. Timeline order and endpoint shifts establish local effects but cannot identify a single dominant gait-wide cause for A, B or B3. Integration accumulation and feedback remain possible contributors.

## Numerical reliability at zero lift

Each genome received four one-factor numerical comparisons: iteration refinement at each rate and timestep refinement at each iteration count. All use equal physical durations and the same feedback law. Endpoint agreement tests both scored displacement and fitness; pose agreement additionally tests world positions, wrapped body angles and wrapped joint angles at every common integration tick. Joint modes and load-bearing event histories are checked separately. The appendix specifies tolerances and INCONCLUSIVE handling.""")
numrows=[];profiles=[]
for k,n in ids.items():
    for r in comparisons[k][:4]:
        c=r["contact"];po=r["pose"];v=r["verdict"]
        numrows.append([n,r["a"]+" → "+r["b"],signed(pair_delta(k,r,"distance")),signed(pair_delta(k,r,"fitness")),
                        f(po["position"]),f(po["rms"]),f(po["angle"]),f(po["joint"]),str(c["unmatched"]),v["status"].lower()])
    rs=comparisons[k][:4]; mech=[r for r in comparisons[k] if r["b"] in physical]
    profiles.append([n,sum(r["verdict"]["distance"] and r["verdict"]["fitness"] for r in rs),
                     sum(r["verdict"]["trajectory"] for r in rs),sum(r["verdict"]["events"] for r in rs),
                     sum(r["verdict"]["modes"] for r in rs),sum(r["verdict"]["distance"] and r["verdict"]["fitness"] for r in mech)])
table(["Genome","Endpoint /4","Trajectory /4","Loaded events /4","Joint modes /4","Mechanical endpoints /5"],profiles)
table(["Genome","Settings","Δ distance (m)","Δ fitness","Peak position (m)","RMS position (m)","Peak angle (rad)","Peak joint (rad)","Unmatched loaded episodes","Pair rating"],numrows)
prose("""reference = 960 Hz/256, iter512 = 960 Hz/512, fine = 1920 Hz/256, fine512 = 1920 Hz/512. Both A and B3 pass all four zero-lift endpoint comparisons. In the fine iteration pair, the largest corresponding-body separations are about 1.083 m for A and 0.102 m for B3. B fails every numerical endpoint pair. B2 passes two and fails two. Each existing history is reproducible, and every genome has measured trajectory disagreement in this envelope. Convergence outside the tested comparisons remains **INCONCLUSIVE**.

### Timing tolerance and sustained support

The table uses the 960 Hz iteration pair. Counts include unmatched episodes on both sides. The impulse floor is 1% of one common step's body-weight impulse. The last column ignores event order and compares total normal load by anatomical fixture over the run, normalized by body weight × 14 s. Whole-run load redistribution and time agreement measure different aspects of a gait.""")
rows=[]
for k,n in ids.items():
    r=next(z for z in sensitivity if z["genome"]==k and z["a"]=="reference" and z["b"]=="iter512")
    settings=[s for s in r["settings"] if s["floor"]==.01]
    rows.append([n,*[s["unmatched"] for s in settings],f(r["normalRedistribution"],4),f(r["frictionRedistribution"],4)])
table(["Genome","1 tick","2 ticks","8 ticks","32 ticks","Normal redistribution","Friction redistribution"],rows)
prose("""At two ticks B3 has 57 unmatched loaded episodes, although its integrated normal load redistribution is below 1% of body-weight impulse over the run. At 32 ticks, 19 remain unmatched. A, B and B3 each redistribute less than 1% on this coarse normal-load measure. B2 redistributes about 13.7%. A tightly timed event string is therefore a poor sole criterion for useful support. The raw sensitivity analysis also varies the impulse floor tenfold in either direction. Timing tolerance, selected observables and scientific purpose should accompany any reliability claim.""")
balance=load("vertical-balance")
error=max(abs(r["residualNs"]) for r in balance)
prose(f"An independent stock-engine momentum check summed each archived flat-ground run's normal impulses and subtracted body weight × 14 s. The result agreed with the change in total vertical linear momentum to within {error:.2g} N·s across the four reference runs. This checks the impulse accounting on flat terrain; it does not test event equivalence.")
prose("""## Mechanical robustness

The following differences are perturbed minus matched control at 960 Hz/256. Height is +20 µm, angle is +0.1 mrad, uniform initial horizontal speed is +1 mm/s, and floor friction is 5% lower. The terrain change raises the amplitude of a segmented ground profile from zero to 0.5 mm. Both terrain arms share topology, phase and construction; the simulator applies its usual geometry-dependent spawn clearance. Rotation uses the application’s rigid-pose rotation and clearance adjustment. The extra mesh-only condition isolates changes due to substituting flat polygon columns for the single flat ground box. It is excluded from the five mechanical perturbation counts. Each deterministic comparison uses the same genome.""")
rows=[];matrix=[]
for k,n in ids.items():
    changes=[]
    for v in physical+["mesh0"]:
        r=next(r for r in comparisons[k] if r["b"]==v)
        delta=pair_delta(k,r,"distance");changes.append(delta)
        rows.append([n,v,signed(delta),signed(pair_delta(k,r,"fitness")),f(r["pose"]["position"]),f(r["pose"]["joint"]),r["verdict"]["status"].lower()])
    matrix.append(changes[:5])
table(["Genome","Change","Δ distance (m)","Δ fitness","Peak position (m)","Peak joint (rad)","Pair rating"],rows)
fig,ax=plt.subplots(figsize=(8,3.4),layout="constrained")
scale=max(abs(x) for row in matrix for x in row)
im=ax.imshow(matrix,cmap="RdBu_r",vmin=-scale,vmax=scale,aspect="auto")
ax.set_xticks(range(5),["Height","Orientation","Initial speed","Friction","Terrain"]);ax.set_yticks(range(4),ids.values())
for i,rr in enumerate(matrix):
    for j,x in enumerate(rr):ax.text(j,i,f"{x:+.2f}",ha="center",va="center",color="white" if abs(x)>.6*scale else "black")
fig.colorbar(im,ax=ax,label="Change in scored displacement (m)")
fig.savefig(docs/"mechanical-response.png",dpi=150);plt.close(fig)
prose("![Matched changes in scored distance under five mechanical perturbations. Each cell is one deterministic comparison.](mechanical-response.png)")
prose("""All 40 panel evaluations finished valid. B3's five mechanical endpoints met the descriptive band. B's five failed it, including a +3.451 m response to the starting rotation. B2 was relatively insensitive in endpoint to the tested height and rotation, and sensitive to initial velocity, friction and roughness. A's 1 mm/s velocity perturbation changed displacement by −1.373 m. These are conditional responses of four selected genomes. A failure rate of zero in these particular runs supplies no population-level probability.

## Release decision and limits

The experiments provide actionable diagnostics for a *given organism*. They do not supply a validated cheap predictor for new genomes. High causal influence from deleting a real contact can coexist with low sensitivity to a small solver change. B3 can be a useful mover with reproducible displacement across this panel even when event timings and individual trajectories differ. An optimizer that penalizes every contact mismatch could reject such mechanisms. The release retains single-run, robust and adaptive policies and does not claim an efficiency improvement. A prospective screening test with held-out seeds and conditions is proposed in the roadmap.

Time-of-impact and scalar contacts were tested on the short B2 boundary probe. Their full-gait effects under the new panel are open. Every-step maxima are exact on the compared integration grids; downloadable pose samples are stored at 60 Hz. Contact deletion affects both velocity and position resolution. Classification thresholds are study conventions, and no independent contact law or hardware data establish which trajectory is physically correct.

## Evidence and traceability

release-v033 contains the raw first-step scans, first-solve refinements, loaded-step branches, motor commands, per-genome contact interventions, forty full-run records, per-pair comparisons, tolerance analysis, historical checks and test logs. Paired deltas in the tables are computed directly from those files. Four superseded preliminary comparison summaries are identified in preliminary/. Use the top-level files for the final analysis. The source archive includes reproducible checkpoints and instructions to recover them.""")
md="\n\n".join(sections)+"\n"
(docs/"INVESTIGATION_REPORT.md").write_text(md)
for appendix in ["PROTOCOL.md","TEST_RESULTS.md","CHANGELOG.md","NEXT_SESSION.md"]:
    md+="\n\n"+(docs/appendix).read_text()
subprocess.run(["pandoc","--standalone","--embed-resources","--mathml","--toc","--metadata","title=Artifact Breeder v0.3.3 — Contact-event robustness","--resource-path",str(docs),"-V","maxwidth=78em","-o",str(args.html),"-f","markdown"],input=md,text=True,check=True)
