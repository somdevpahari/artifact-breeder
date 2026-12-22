"""Reference semantics of the proposed E1 research-only contact reflex (Python, non-stepping).

This file defines the sensor aggregation, trigger rule, state machine and command composition
exactly as written in the revised E1 protocol, so that a JavaScript research implementation can be
tested against it with synthetic vectors. It does not touch Planck, the production controller or
any mechanical world. Parameters are frozen protocol values; nothing here was tuned.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

CTRL_HZ = 480


@dataclass(frozen=True)
class ReflexParams:
    c: float = 0.05          # threshold as a fraction of organism weight (mean force over one control interval)
    horiz: float = 0.7       # minimum backward-horizontal share of the interval's normal impulse
    jmin: float = 0.05       # m; |d y_tip / d q_proximal| below this -> abstain
    delta: float = 0.5       # rad; offset added to the proximal joint target
    resp_ticks: int = 120    # 0.25 s at 480 Hz
    refr_ticks: int = 120    # 0.25 s at 480 Hz
    load_gate: bool = True   # suppress while the same distal segment bears upward load >= theta


def theta(total_mass: float, p: ReflexParams = ReflexParams(), g: float = 9.81) -> float:
    """Impulse threshold per control interval [N s]; independent of the physics rate."""
    return p.c * total_mass * g / CTRL_HZ


def tick_of_step(k: int, hz: int) -> int:
    """Completed physics step k (1-based, as recorded) is read at control tick ceil(k / r)."""
    r = hz // CTRL_HZ
    return -(-k // r)


def aggregate(points, part: int, hz: int) -> dict[int, tuple[float, float, float]]:
    """points: iterable of (k, part, N, nx, ny) with the observer's terrain-to-organism normal.
    Returns {tick: (Jn, Jh, Jup)} for one distal part, any terrain."""
    out: dict[int, list[float]] = {}
    for k, prt, N, nx, ny in points:
        if prt != part:
            continue
        a = out.setdefault(tick_of_step(k, hz), [0.0, 0.0, 0.0])
        a[0] += N
        a[1] += N * max(0.0, -nx)
        a[2] += N * ny if ny >= 0.9 else 0.0
    return {t: tuple(v) for t, v in out.items()}


@dataclass
class LimbReflex:
    p: ReflexParams = field(default_factory=ReflexParams)
    state: str = "idle"      # idle | response | refractory
    left: int = 0            # ticks remaining in the current state
    sign: int = 0            # lift sign fixed at trigger
    log: list = field(default_factory=list)

    def reset(self):
        self.state, self.left, self.sign = "idle", 0, 0

    def tick(self, m: int, Jn: float, Jh: float, Jup: float, jac: float, th: float, scoring: bool = True) -> float:
        """Advance one control tick and return the target offset [rad] for the proximal joint.
        Order: (1) decide on a trigger from the interval just completed, (2) emit the offset for this tick,
        (3) count the tick against the current state."""
        if not scoring:
            self.reset()
            return 0.0
        candidate = Jh >= th and Jh >= self.p.horiz * Jn
        if candidate:
            if self.state != "idle":
                self.log.append((m, "ignored_" + self.state))
            elif self.p.load_gate and Jup >= th:
                self.log.append((m, "gated"))
            elif abs(jac) < self.p.jmin:
                self.log.append((m, "abstain_singular"))
            else:
                self.state, self.left, self.sign = "response", self.p.resp_ticks, (1 if jac > 0 else -1)
                self.log.append((m, "trigger"))
        offset = self.sign * self.p.delta if self.state == "response" else 0.0
        if self.state != "idle":
            self.left -= 1
            if self.left == 0:
                if self.state == "response":
                    self.state, self.left = "refractory", self.p.refr_ticks
                else:
                    self.reset()
        return offset


def command(base_target: float, offset: float, lo: float, hi: float, angle: float, kp: float, max_speed: float) -> float:
    """Motor speed for one joint: production arithmetic with the offset added to the clipped production target."""
    target = min(hi, max(lo, base_target + offset)) if offset != 0.0 else base_target
    return min(max_speed, max(-max_speed, kp * (target - angle)))


def lift_jacobian(tip_x: float, anchor_x: float) -> float:
    """d y_tip / d q for a CCW-positive revolute joint with the parent held fixed: x_tip - x_anchor."""
    return tip_x - anchor_x
