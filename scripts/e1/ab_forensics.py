"""Portable read-only forensics for the Artifact Breeder dev.21 / dev.22 archives.

Re-implementation prepared on 2026-12-02 for independent review. It reproduces the
analyses of the original assessment notebook with explicit, self-contained helpers and
configurable input paths. It is not a historical execution record: no cell of the original
notebook is reproduced here verbatim unless the function says so.

No physics is simulated. Every function reads archived bytes or does arithmetic on them.

Paths: pass them explicitly, or set AB_DEV21_ROOT and AB_DEV22_ROOT to the extracted
`artifact-breeder` folders of the dev.21 and dev.22 archives.
"""
from __future__ import annotations

import json
import math
import os
from pathlib import Path

import numpy as np
import pandas as pd

TAU = 2 * math.pi
WIDTH = 64          # doubles per endpoint row (see dev.21 MEASUREMENT_AND_LIMITS.md)
G = 9.81
OBSTACLE = (2.0, 2.4, 0.0, 0.1)   # x0, x1, y0, y1 of the dev.21 obstacle (ideal geometry)
POINT_DTYPE = np.dtype([
    ("ep", "<u4"), ("feat", "<i4"), ("part", "u1"), ("sub", "u1"), ("terr", "u1"),
    ("ford", "u1"), ("sidx", "u1"), ("scount", "u1"), ("mcount", "u1"), ("pad", "u1"),
    ("px", "<f8"), ("py", "<f8"), ("nx", "<f8"), ("ny", "<f8"), ("ox", "<f8"),
    ("oy", "<f8"), ("oa", "<f8"), ("In", "<f8"), ("It", "<f8")])
assert POINT_DTYPE.itemsize == 88
DESIGNS = ("g3-05", "g4-02")
# Body order of the compiled G3/G4 plans: 0 chassis, 1 L0S0, 2 L1S0, 3 L2S0, 4 L2S1, 5 L3S0.
DISTAL_PART = {0: 1, 1: 2, 2: 4, 3: 5}        # limb -> distal body
PROXIMAL_JOINT = {0: 0, 1: 1, 2: 2, 3: 4}     # limb -> proximal joint index


# ------------------------------------------------------------------ paths and loading
def roots(d21: str | None = None, d22: str | None = None) -> tuple[Path, Path | None]:
    d21 = Path(d21 or os.environ.get("AB_DEV21_ROOT", ""))
    d22 = d22 or os.environ.get("AB_DEV22_ROOT")
    if not (d21 / "release-v035-dev21" / "worlds").is_dir():
        raise FileNotFoundError(f"dev.21 worlds not found under {d21!s}; set AB_DEV21_ROOT")
    return d21, (Path(d22) if d22 else None)


def world_names(d21: Path) -> list[str]:
    return sorted(p.name for p in (d21 / "release-v035-dev21" / "worlds").iterdir() if p.is_dir())


def design_of(world: str) -> str:
    d = world.split("-")
    return f"{d[1]}-{d[2]}"


def load_design(d21: Path, name: str) -> dict:
    g = json.loads((d21 / "release-v035-dev16" / "designs" / f"{name}.json").read_text())
    return g.get("genome", g)


def parts(g: dict) -> list[tuple[str, float, float, str]]:
    """(name, length, width, kind) in compiled body order; kind 'box' (chassis) or 'cap'."""
    out = [("chassis", g["chassis"]["length"], g["chassis"]["height"], "box")]
    for li, limb in enumerate(g["limbs"]):
        for si, s in enumerate(limb["segments"]):
            out.append((f"L{li}S{si}", s["length"], s["width"], "cap"))
    return out


def extents(x, y, a, L, w, kind):
    """Ideal axis-aligned extents (xmin, xmax, ymin, ymax); same formulas as scripts/obstacle/geometry.extent."""
    c, s = np.abs(np.cos(a)), np.abs(np.sin(a))
    if kind == "box":
        hx, hy = (L * c + w * s) / 2, (L * s + w * c) / 2
    else:
        r = w / 2
        hx, hy = L * c / 2 + r, L * s / 2 + r
    return x - hx, x + hx, y - hy, y + hy


def load_world(d21: Path, world: str, with_points: bool = True) -> dict:
    wd = d21 / "release-v035-dev21" / "worlds" / world
    meta = json.loads((wd / "assembly.json").read_text())
    claim = json.loads((wd / "claim.json").read_text())
    hz = int(round(1 / meta["cfg"]["dt"]))
    E = np.fromfile(wd / "endpoints.f64", "<f8").reshape(-1, WIDTH)
    assert np.array_equal(E[:, 0], np.arange(len(E))), "endpoint row k must be step k"
    g = load_design(d21, design_of(world))
    P = parts(g)
    B = E[:, 3:39].reshape(-1, 6, 6)          # x, y, angle, vx, vy, w per body
    J = E[:, 39:64].reshape(-1, 5, 5)         # separation, angle, motor speed, torque, joint speed
    ext = np.zeros((len(E), len(P), 4))
    for i, (_, L, w, k) in enumerate(P):
        ext[:, i, :] = np.stack(extents(B[:, i, 0], B[:, i, 1], B[:, i, 2], L, w, k), 1)
    masses = np.array([b["mass"] for b in meta["bodies"]])
    out = dict(world=world, design=design_of(world), hz=hz, E=E, B=B, J=J, ext=ext, P=P, g=g,
               meta=meta, claim=claim, masses=masses, M=masses.sum(), t=E[:, 0] / hz)
    if with_points:
        pts = np.fromfile(wd / "points.bin", POINT_DTYPE)
        cnt = np.fromfile(wd / "counts.u16", "<u2")
        k = np.repeat(np.arange(1, len(cnt) + 1), cnt)   # points of step k are solved during step k
        assert len(k) == len(pts) and len(cnt) == len(E) - 1
        df = pd.DataFrame(pts)
        df["k"] = k
        df["t"] = k / hz
        out["pts"] = df
        out["counts"] = cnt
    return out


def load_all(d21: Path, with_points: bool = True) -> dict[str, dict]:
    return {w: load_world(d21, w, with_points) for w in world_names(d21)}


def load_dev22_worlds(d22: Path) -> dict:
    return json.loads((d22 / "release-v035-dev22" / "data" / "worlds.json").read_text())


# ------------------------------------------------------------------ controller reference
def target_angle(seg: dict, f: float, tau, ramp: float = 0.5):
    """Python mirror of src/core/physics.ts targetAngle (vectorised over tau)."""
    tau = np.asarray(tau, dtype=float)
    r = np.clip(tau / ramp, 0, 1)
    raw = r * (seg["bias"] + seg["direction"] * seg["amplitude"] * np.sin(TAU * seg["harmonic"] * f * tau + seg["phase"]))
    return np.where(tau <= 0, 0.0, np.clip(raw, seg["limitLo"], seg["limitHi"]))


def segments(g: dict) -> list[dict]:
    return [s for limb in g["limbs"] for s in limb["segments"]]


def oscillator_phase(g: dict, t: float, settle: float = 4.0) -> float:
    """Base-oscillator cycles since scoring start, modulo 1."""
    return (g["frequency"] * (t - settle)) % 1.0


# ------------------------------------------------------------------ original analyses (re-implemented)
def rear_extent_part(W: dict) -> pd.DataFrame:
    rows = []
    for w, T in W.items():
        sc = T["t"] > 4
        rp = np.argmin(T["ext"][:, :, 0], 1)[sc]
        bc = np.bincount(rp, minlength=len(T["P"]))
        rows.append(dict(world=w, part=T["P"][bc.argmax()][0], fraction=bc.max() / sc.sum()))
    return pd.DataFrame(rows)


def obstacle_loads(W: dict, w22: dict | None = None) -> pd.DataFrame:
    rows = []
    for w, T in W.items():
        df = T["pts"]
        ob = df[(df.t > 4) & (df.terr == 1)]
        side, top = ob[np.abs(ob.nx) >= 0.9], ob[ob.ny >= 0.9]
        ext = T["ext"]
        rear = ext[:, :, 0].min(1)
        i4 = int(round(4 * T["hz"]))
        r = dict(world=w, rear_start=rear[i4], rear_end=rear[-1], obst_pts=len(ob),
                 side_I_by_part={int(p): round(v, 2) for p, v in side.groupby("part").In.sum().items()},
                 top_I_by_part={int(p): round(v, 2) for p, v in top.groupby("part").In.sum().items()},
                 side_x_med=round(side.px.median(), 3) if len(side) else None, side_steps=side.k.nunique())
        if w22 is not None:
            o = w22[w]["observables"]
            r.update(rear_start22=o["rear_start_m"], rear_end22=o["rear_end_m"])
        rows.append(r)
    return pd.DataFrame(rows)


def com_travel(W: dict) -> pd.DataFrame:
    rows = []
    for w, T in W.items():
        com = (T["B"][:, :, 0] * T["masses"]).sum(1) / T["M"]
        i4 = int(round(4 * T["hz"]))
        rows.append(dict(world=w, travel_m=com[-1] - com[i4]))
    return pd.DataFrame(rows)


def limb2_forensics(W: dict) -> pd.DataFrame:
    """Original definitions: first limb-2 distal side point (|nx|>=0.9, any impulse, t>4),
    approach window 4.5 s to 0.05 s before it, stall window from 1 s after it."""
    res = []
    for w, T in W.items():
        g, E, t, ext, B, J = T["g"], T["E"], T["t"], T["ext"], T["B"], T["J"]
        df = T["pts"]
        ob4 = df[(df.terr == 1) & (df.part == 4) & (np.abs(df.nx) >= 0.9) & (df.t > 4)]
        tf = ob4.t.min() if len(ob4) else np.nan
        sc = t > 4
        i_fc = np.searchsorted(t, tf) if np.isfinite(tf) else None
        ks = set(ob4.k.values)
        after = (t >= tf) & sc
        frac = np.mean([k in ks for k in E[after, 0].astype(int)]) if np.isfinite(tf) else 0.0
        low4 = ext[:, 4, 2]
        appr = (t > 4.5) & (t < tf - 0.05)
        stall = (t > tf + 1.0) & (t <= 14)
        segs = segments(g)
        tgt = np.stack([target_angle(s, g["frequency"], t - 4) for s in segs], 1)
        err = np.abs(tgt - J[:, :, 1])
        sat = np.abs(J[:, :, 3]) >= np.array([s["maxTorque"] for s in segs]) * (1 - 1e-6)
        res.append(dict(world=w, t_firstL2side=round(tf, 3), chx_at_contact=round(B[i_fc, 0, 0], 3),
                        chx_end=round(B[-1, 0, 0], 3), frac_after_with_L2side=round(frac, 3),
                        L2foot_max_h_approach=round(low4[appr].max(), 3),
                        L2foot_p95_h_approach=round(np.percentile(low4[appr], 95), 3),
                        L2foot_max_h_stall=round(low4[stall].max(), 3),
                        err_j2_appr=round(err[appr, 2].mean(), 3), err_j2_stall=round(err[stall, 2].mean(), 3),
                        sat_j2_stall=round(sat[stall, 2].mean(), 3)))
    return pd.DataFrame(res)


def approach_cycle_peaks(W: dict, R: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for w, T in W.items():
        Tp = 1 / T["g"]["frequency"]
        t, low = T["t"], T["ext"][:, 4, 2]
        tf = R.set_index("world").loc[w, "t_firstL2side"]
        peaks, k = [], 0
        while 4.5 + (k + 1) * Tp <= tf - 0.02:
            sel = (t >= 4.5 + k * Tp) & (t < 4.5 + (k + 1) * Tp)
            peaks.append(round(low[sel].max(), 3))
            k += 1
        rows.append(dict(world=w, approach_cycle_peaks=peaks))
    return pd.DataFrame(rows)


def face_class(nx, ny, side=0.9, top=0.9):
    """Normal convention: terrain-to-organism unit normal as recorded by observer.mjs."""
    nx, ny = np.asarray(nx), np.asarray(ny)
    return np.where(ny >= top, "top", np.where(np.abs(nx) >= side, "side", "corner"))


def first_contact_table(W: dict, positive_only: bool = True) -> pd.DataFrame:
    """Three distinct first-contact times per world (reviewer item 1, contact timing).
    any_part: first solved obstacle point of any organism part;
    L2_distal: first solved obstacle point of body 4 (limb-2 distal segment), any face class;
    corner: first obstacle point of any part classified 'corner' (ny<0.9 and |nx|<0.9).
    Also the L2-distal first side and first corner points. positive_only keeps points with In>0."""
    rows = []
    for w, T in W.items():
        df = T["pts"]
        ob = df[(df.terr == 1)]
        if positive_only:
            ob = ob[ob.In > 0]
        ob = ob.assign(face=face_class(ob.nx, ob.ny))
        g = T["g"]

        def first(sel, tag):
            if not len(sel):
                return {f"{tag}_t": np.nan}
            r = sel.sort_values(["k"]).iloc[0]
            return {f"{tag}_t": r.t, f"{tag}_part": int(r.part), f"{tag}_face": r.face,
                    f"{tag}_py": round(r.py, 4), f"{tag}_phase": round(oscillator_phase(g, r.t), 4)}

        row = dict(world=w)
        row.update(first(ob, "any"))
        row.update(first(ob[ob.part == 4], "L2d"))
        row.update(first(ob[(ob.part == 4) & (ob.face == "side")], "L2d_side"))
        row.update(first(ob[(ob.part == 4) & (ob.face == "corner")], "L2d_corner"))
        row.update(first(ob[ob.face == "corner"], "corner_any"))
        row.update(first(ob[(ob.part == 4) & (ob.face == "top")], "L2d_top"))
        rows.append(row)
    return pd.DataFrame(rows)


def score_components(W: dict, w22: dict) -> pd.DataFrame:
    rows = []
    for w, T in W.items():
        if not w22[w]["eligible"]:
            continue
        t, ext, B, o = T["t"], T["ext"], T["B"], w22[w]["observables"]
        win = (t >= 13.5 - 1e-12) & (t <= 14 + 1e-12)
        rear = ext[:, :, 0].min(1)
        i_min = np.where(win)[0][np.argmin(rear[win])]
        A = min(max(o["rear_min_gain_m"] / 3.020, 0), 1)
        O = o["terminal_occupancy"]
        rows.append(dict(world=w, design=T["design"], A=A, O=O, S=A * O,
                         L2front_at_Rmin=ext[i_min, 4, 1], offset_L2front_to_rear=ext[i_min, 4, 1] - rear[i_min]))
    return pd.DataFrame(rows)


# ------------------------------------------------------------------ synthetic counterexamples
def occ_single(D, phi, T, W=0.5, n=4001):
    tt = phi * T + np.linspace(0, W, n)
    return np.mean(((tt / T) % 1) < D)


def occ_double(D, phi, T, W=0.5, n=4001):
    tt = phi * T + np.linspace(0, W, n)
    return np.mean(((2 * tt / T) % 1) < D)


def reflect(v, lo, hi):
    """Python mirror of evolution.ts reflect(): up to four reflections, then clamp."""
    x = np.array(v, dtype=float)
    for _ in range(4):
        x = np.where(x < lo, lo + (lo - x), x)
        x = np.where(x > hi, hi - (x - hi), x)
    return np.clip(x, lo, hi)


def frequency_mutation_correlations(seed=20261202, n=4000, fr=(0.25, 2.5), sigma_frac=0.12,
                                    rate=0.12, tau_end=10.0, W=0.5, D=0.5):
    """Parent-offspring correlation of the synthetic occupancy O under several frequency-mutation models.
    Synthetic only: no other genome mutation, crossover, selection or mechanics."""
    sig = sigma_frac * (fr[1] - fr[0])

    def O_of_f(ff):
        return occ_single(D, (ff * (tau_end - W)) % 1, T=1 / ff, W=W)

    rng = np.random.default_rng(seed)
    fs = rng.uniform(0.6, 1.4, n)
    d = rng.normal(0, sig, n)
    small = rng.normal(0, 0.01, n)
    mask = np.random.default_rng(seed + 1).random(n) < rate
    Op = np.array([O_of_f(a) for a in fs])
    out = {}
    variants = {
        "forced_clip": np.clip(fs + d, *fr),
        "forced_reflect": reflect(fs + d, *fr),
        "rate12_reflect": np.where(mask, reflect(fs + d, *fr), fs),
        "forced_0.01Hz_clip": np.clip(fs + small, *fr),
    }
    for k, f2 in variants.items():
        Oc = np.array([O_of_f(b) for b in f2])
        out[k] = float(np.corrcoef(Op, Oc)[0, 1])
        if k == "rate12_reflect":
            m = mask
            out["rate12_reflect_mutated_only"] = float(np.corrcoef(Op[m], Oc[m])[0, 1])
            out["rate12_fraction_mutated"] = float(m.mean())
    out["sigma_Hz"] = sig
    return out


# ------------------------------------------------------------------ static posture bounds
def chain_parts(g, q):
    ch = g["chassis"]
    out = [("box", 0.0, 0.0, 0.0, ch["length"], ch["height"])]
    for li, limb in enumerate(g["limbs"]):
        ax, ay, ang = limb["attachX"] * ch["length"] / 2, limb["attachY"] * ch["height"] / 2, -np.pi / 2
        for si, s in enumerate(limb["segments"]):
            ang = ang + s["restAngle"] + q.get((li, si), 0.0)
            cx, cy = ax + np.cos(ang) * s["length"] / 2, ay + np.sin(ang) * s["length"] / 2
            out.append(("cap", cx, cy, ang, s["length"], s["width"]))
            ax, ay = ax + np.cos(ang) * s["length"], ay + np.sin(ang) * s["length"]
    return out


def posture_bounds(g, n_rear=61, n_off=(17, 17, 17, 9)):
    """Static kinematics, chassis level, no physics: (a) largest forward shift of the whole-body rear
    extent from rotating limbs 0 and 1 within their limits; (b) smallest distance from limb 2's distal
    front extent to the rear extent over a grid of limb 0, limb 1 and both limb-2 joints."""
    def ext(q):
        return np.array([extents(cx, cy, a, L, w, k) for k, cx, cy, a, L, w in chain_parts(g, q)])
    segs = {(li, si): s for li, l in enumerate(g["limbs"]) for si, s in enumerate(l["segments"])}
    grid = lambda key, m: np.linspace(segs[key]["limitLo"], segs[key]["limitHi"], m)
    e0 = ext({})
    r0 = e0[:, 0].min()
    best = max(ext({(0, 0): a, (1, 0): b})[:, 0].min() for a in grid((0, 0), n_rear) for b in grid((1, 0), n_rear))
    mo = min((lambda e: e[4, 1] - e[:, 0].min())(ext({(0, 0): a, (1, 0): b, (2, 0): c, (2, 1): d}))
             for a in grid((0, 0), n_off[0]) for b in grid((1, 0), n_off[1])
             for c in grid((2, 0), n_off[2]) for d in grid((2, 1), n_off[3]))
    return dict(rest_rear=r0, max_rear_by_rear_limbs=best, dR_posture=best - r0, dA_posture=(best - r0) / 3.02,
                offset_L2front_rear_rest=e0[4, 1] - r0, offset_min_posture=mo)


def occupancy_ranges(T, duties=(0.3, 0.4, 0.5, 0.6, 0.7), W=0.5, nphi=721):
    phis = np.linspace(0, 1, nphi)
    rows = []
    for D in duties:
        o1 = np.array([occ_single(D, p, T, W) for p in phis])
        o2 = np.array([occ_double(D, p, T, W) for p in phis])
        rows.append(dict(duty=D, single_min=o1.min(), single_max=o1.max(), double_min=o2.min(), double_max=o2.max()))
    return pd.DataFrame(rows)


# ------------------------------------------------------------------ floor support on the flat approach
def support_steps(T: dict, xmin: float | None = None, c: float = 0.05) -> np.ndarray:
    """Boolean per endpoint row k (step k): upward floor support by the dev.21 predicate WITHOUT its
    proximity check (an upper bound): floor points with ny>=0.9, |y|<=0.025, optional x>=xmin,
    sum(ny*N) >= c*M*g/hz."""
    df = T["pts"]
    thr = c * T["M"] * G / T["hz"]
    s = df[(df.terr == 0) & (df.ny >= 0.9) & (np.abs(df.py) <= 0.025)]
    if xmin is not None:
        s = s[s.px >= xmin]
    up = (s.In * s.ny).groupby(s.k).sum()
    m = np.zeros(len(T["E"]), bool)
    m[up[up >= thr].index.values] = True
    return m


def longest_run(b) -> int:
    best = cur = 0
    for v in b:
        cur = cur + 1 if v else 0
        best = max(best, cur)
    return best


def approach_support(W: dict, FC: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for w, T in W.items():
        t, f = T["t"], T["g"]["frequency"]
        ta = FC.set_index("world").loc[w, "any_t"]
        sel = (t > 4.5) & (t < ta)
        m = support_steps(T)
        com = (T["B"][:, :, 0] * T["masses"]).sum(1) / T["M"]
        b, c0 = np.searchsorted(t, ta), np.searchsorted(t, ta - 1 / f)
        rows.append(dict(world=w, hz=T["hz"], approach_steps=int(sel.sum()),
                         supported_fraction_upper_bound=m[sel].mean(),
                         longest_supported_run_s=longest_run(m[sel]) / T["hz"],
                         stride_last_cycle_m=(com[b] - com[c0]) * f))
    return pd.DataFrame(rows)


# ------------------------------------------------------------------ E1 sensor replay (open-loop shadow)
def tip_and_anchor(T: dict, limb: int, row: int):
    """Distal centre-line tip of the limb's distal segment (local +L/2) and the proximal joint anchor (on the parent)."""
    B, P, meta = T["B"], T["P"], T["meta"]
    d = DISTAL_PART[limb]
    x, y, a = B[row, d, 0], B[row, d, 1], B[row, d, 2]
    L = P[d][1]
    tip = np.array([x + np.cos(a) * L / 2, y + np.sin(a) * L / 2])
    jm = meta["joints"][PROXIMAL_JOINT[limb]]
    px, py, pa = B[row, jm["parent"], 0], B[row, jm["parent"], 1], B[row, jm["parent"], 2]
    la = jm["la"]
    anchor = np.array([px + np.cos(pa) * la[0] - np.sin(pa) * la[1], py + np.sin(pa) * la[0] + np.cos(pa) * la[1]])
    return tip, anchor


def sensor_replay(T: dict, c=0.05, horiz=0.7, load_gate=True, jmin=0.05, resp=120, refr=120, ctrl_hz=480):
    """Replay the proposed E1 distal-contact sensor and state machine on an archived open-loop world.
    Valid only up to the first would-be trigger: after it the reflex arm's mechanics would differ.
    Returns one row per limb with the first would-be trigger tick and its geometry."""
    hz = T["hz"]
    r = hz // ctrl_hz
    theta = c * T["M"] * G / ctrl_hz                    # N*s per control interval
    df = T["pts"]
    df = df.assign(tick=np.ceil(df.k / r).astype(int))  # step k belongs to interval ending at tick ceil(k/r)
    settle_tick = 4 * ctrl_hz
    rows = []
    for limb, part in DISTAL_PART.items():
        d = df[df.part == part]
        Jn = d.groupby("tick").In.sum()
        Jh = (d.In * np.maximum(0.0, -d.nx)).groupby(d.tick).sum()
        Jup = (d.In * d.ny * (d.ny >= 0.9)).groupby(d.tick).sum()
        agg = pd.DataFrame(dict(Jn=Jn, Jh=Jh, Jup=Jup)).fillna(0.0)
        cand = agg[(agg.Jh >= theta) & (agg.Jh >= horiz * agg.Jn) & (agg.index > settle_tick)]
        gated = cand[cand.Jup >= theta] if load_gate else cand.iloc[0:0]
        ok = cand.drop(gated.index)
        # first would-be trigger: first candidate tick that is not gated and not singular
        first = None
        n_singular = 0
        for tick in ok.index:
            row = tick * r
            tip, anc = tip_and_anchor(T, limb, row)
            jac = tip[0] - anc[0]
            if abs(jac) < jmin:
                n_singular += 1
                continue
            first = dict(tick=int(tick), t=row / hz, jac=jac, lift_sign=int(np.sign(jac)),
                         tip_y=tip[1], terr=int(d[d.tick == tick].terr.mode().iat[0]))
            break
        before_ob = df[(df.terr == 1)].k.min()
        floor_only = cand[cand.index * r < before_ob]
        rows.append(dict(world=T["world"], limb=limb, part=part, theta_Ns=theta,
                         n_candidate_ticks=len(cand), n_gated=len(gated), n_singular_before_first=n_singular,
                         candidates_before_any_obstacle_contact=len(floor_only),
                         first_t=None if first is None else round(first["t"], 4),
                         first_phase=None if first is None else round(oscillator_phase(T["g"], first["t"]), 4),
                         first_jac=None if first is None else round(first["jac"], 4),
                         first_lift_sign=None if first is None else first["lift_sign"],
                         first_terrain=None if first is None else first["terr"]))
    return pd.DataFrame(rows)
