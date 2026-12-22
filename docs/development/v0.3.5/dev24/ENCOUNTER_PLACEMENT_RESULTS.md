# Encounter-placement results (Q1)

All values were recomputed from the recovered recordings by `scripts/dev24-review/independent_e1.py`, which does not use the E1 analyzer, and agree with the per-world settlements of the interrupted attempt in all 44 worlds. Primary readings use the 960 Hz sweep (36 worlds; 32 obstacle worlds plus 4 flat controls). Every one of the 44 worlds is scientifically eligible and determinate for both outcomes: no numerical disqualification, no suspicious motion (0 flagged steps in every world), no unresolved or definite penetration (the smallest ideal gap to floor or obstacle was 1.96 mm), joint separation at most 0.061 mm, and every scored endpoint upright. The missingness enumeration is therefore trivial (`MISSINGNESS_BOUNDS.md`).

## E1-T by placement

| Design, controller | 2.0 | 2.1 | 2.2 | 2.3 | 2.4 | 2.5 | 2.6 | 2.7 | Reading (E1-T) |
|---|---|---|---|---|---|---|---|---|---|
| G3 open loop | FAIL | FAIL | FAIL | FAIL | FAIL | PASS | PASS | FAIL | observed mixed, 2 of 8 |
| G3 reflex | FAIL | FAIL | FAIL | FAIL | FAIL | PASS | PASS | FAIL | observed mixed, 2 of 8 |
| G4 open loop | FAIL | PASS | PASS | PASS | PASS | FAIL | FAIL | FAIL | observed mixed, 4 of 8 |
| G4 reflex | FAIL | PASS | PASS | PASS | PASS | PASS | PASS | PASS | observed mixed, 7 of 8 |

AB21-M failed at every placement for both designs and both controllers (uniform FAIL, 8 of 8 determinate in each of the four series). E1-T outcomes changed with placement in all four series: G3 passed at x_o = 2.5 and 2.6 m under either controller; G4 passed at 2.1 to 2.4 m open loop and at 2.1 to 2.7 m with the reflex. Both designs failed E1-T at the dev.21 position (x_o = 2.0 m) under both controllers at 960 Hz.

These are effects of the placement intervention under one fixed nuisance vector and one numerical setting. They are counts within a deterministic sweep, not success probabilities for any distribution of environments. Placement changes approach time, the first part to meet the obstacle and the gait phase at contact together; the sweep cannot attribute the outcome to phase alone. Under the frozen discordance rule all Q1 readings are provisional, because 3 of 8 refinement pairs disagree for E1-T (`NUMERICAL_CONCORDANCE.md`).

## Measured encounter conditions (open loop, 960 Hz)

Phase is the base oscillator's cycles since scoring start, modulo 1, at the first positive-impulse obstacle point. Face classes: top if n_y ≥ 0.90, side if |n_x| ≥ 0.90, corner otherwise.

| Placement | x_o (m) | G3 first any-part contact | G3 first limb-2 contact (face, phase) | G3 E1-T | G4 first any-part contact | G4 first limb-2 contact (face, phase) | G4 E1-T |
|---|---|---|---|---|---|---|---|
| k0 | 2.0 | part 5 top, 5.976 s | 6.602 s, side, 0.442 | FAIL | part 5 top, 5.969 s | 6.674 s, side, 0.509 | FAIL |
| k1 | 2.1 | part 5 corner, 5.699 s | 6.646 s, side, 0.483 | FAIL | part 5 corner, 5.734 s | 6.630 s, corner, 0.468 | PASS |
| k2 | 2.2 | part 5 corner, 5.691 s | 6.665 s, side, 0.501 | FAIL | part 5 corner, 5.728 s | 6.806 s, top, 0.633 | PASS |
| k3 | 2.3 | part 5 top, 5.689 s | 6.731 s, side, 0.563 | FAIL | part 5 top, 5.726 s | 6.896 s, top, 0.718 | PASS |
| k4 | 2.4 | part 5 top, 5.689 s | 6.744 s, side, 0.575 | FAIL | part 5 top, 5.726 s | 6.896 s, top, 0.718 | PASS |
| k5 | 2.5 | part 5 top, 5.689 s | 6.990 s, top, 0.806 | PASS | part 5 top, 5.726 s | 6.901 s, corner, 0.722 | FAIL |
| k6 | 2.6 | part 5 top, 5.689 s | 6.990 s, top, 0.806 | PASS | part 5 top, 5.726 s | 7.330 s, side, 0.125 | FAIL |
| k7 | 2.7 | part 5 corner, 5.691 s | 8.713 s, side, 0.422 | FAIL | part 5 corner, 5.727 s | 7.676 s, side, 0.450 | FAIL |

Measured phase coverage at first limb-2 contact (1 minus the largest circular gap among determinate placements): G3 0.383 cycles (largest gap 0.617), G4 0.597 (largest gap 0.403). The G3 sample is narrow by the frozen criterion (largest gap above 0.5 cycles); because its outcome is mixed, the narrow-range clause, which applies to uniform readings, does not change the reading. No placement has an undefined limb-2 phase. The first obstacle contact of any part was always the front limb (part 5), on the obstacle's top or corner, 5.69 to 5.98 s after spawn.

A descriptive association, not a tested mechanism: in every open-loop world whose first limb-2 contact was side-classified the design failed E1-T (G3 at 2.0 to 2.4 and 2.7 m; G4 at 2.0, 2.6 and 2.7 m), and in every open-loop world whose first limb-2 contact was top-classified it passed (G3 at 2.5 and 2.6 m; G4 at 2.2 to 2.4 m). Corner-classified first contacts went both ways (G4 passed at 2.1 m and failed at 2.5 m).

## Requirements that failed in each obstacle world

| World | AB21-M | AB21-M requirement that failed | Qualifying suffix (s) | E1-T | E1-T requirements that failed | Far-floor support (window) | Min rear margin (m) |
|---|---|---|---|---|---|---|---|
| 01-e1-g3-05-O-k0-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 87/256 | -2.685 |
| 02-e1-g4-02-O-k0-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 91/256 | -2.660 |
| 07-e1-g3-05-R-k0-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 119/256 | -2.691 |
| 08-e1-g4-02-R-k0-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.055 | FAIL | clearance | 640/256 | -0.194 |
| 09-e1-g3-05-O-k1-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 89/256 | -2.687 |
| 10-e1-g3-05-R-k1-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 120/256 | -2.691 |
| 11-e1-g4-02-O-k1-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.070 | PASS | none | 614/256 | 1.792 |
| 12-e1-g4-02-R-k1-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.149 | PASS | none | 650/256 | 2.613 |
| 13-e1-g3-05-O-k2-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 83/256 | -2.686 |
| 14-e1-g3-05-R-k2-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 113/256 | -2.711 |
| 15-e1-g4-02-O-k2-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.070 | PASS | none | 616/256 | 2.617 |
| 16-e1-g4-02-R-k2-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.132 | PASS | none | 645/256 | 2.825 |
| 17-e1-g3-05-O-k3-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 90/256 | -2.673 |
| 18-e1-g3-05-R-k3-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 126/256 | -2.690 |
| 19-e1-g4-02-O-k3-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.134 | PASS | none | 652/256 | 2.561 |
| 20-e1-g4-02-R-k3-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.147 | PASS | none | 648/256 | 2.737 |
| 21-e1-g3-05-O-k4-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 106/256 | -2.670 |
| 22-e1-g3-05-R-k4-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 113/256 | -2.706 |
| 23-e1-g4-02-O-k4-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.068 | PASS | none | 614/256 | 2.482 |
| 24-e1-g4-02-R-k4-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.068 | PASS | none | 614/256 | 2.482 |
| 25-e1-g3-05-O-k5-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.050 | PASS | none | 509/256 | 1.396 |
| 26-e1-g3-05-R-k5-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.076 | PASS | none | 514/256 | 1.367 |
| 27-e1-g4-02-O-k5-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 95/256 | -2.647 |
| 28-e1-g4-02-R-k5-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.149 | PASS | none | 649/256 | 1.883 |
| 29-e1-g3-05-O-k6-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.062 | PASS | none | 524/256 | 1.871 |
| 30-e1-g3-05-R-k6-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.066 | PASS | none | 526/256 | 1.701 |
| 31-e1-g4-02-O-k6-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 95/256 | -2.647 |
| 32-e1-g4-02-R-k6-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.055 | PASS | none | 613/256 | 0.927 |
| 33-e1-g3-05-O-k7-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 110/256 | -2.669 |
| 34-e1-g3-05-R-k7-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 132/256 | -2.696 |
| 35-e1-g4-02-O-k7-B960 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 90/256 | -2.660 |
| 36-e1-g4-02-R-k7-B960 | FAIL | consecutive far-floor support over final 0.5 s | 0.120 | PASS | none | 642/256 | 1.109 |
| 37-e1-g3-05-O-k0-H1920 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 262/512 | -2.678 |
| 38-e1-g3-05-R-k0-H1920 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 258/512 | -2.692 |
| 39-e1-g4-02-O-k0-H1920 | FAIL | finish clearance (rear >= x_o + 1.02 over final 0.5 s) | 0.000 | FAIL | clearance;support | 189/512 | -2.647 |
| 40-e1-g4-02-R-k0-H1920 | FAIL | consecutive far-floor support over final 0.5 s | 0.027 | PASS | none | 1235/512 | 1.891 |
| 41-e1-g3-05-O-k4-H1920 | FAIL | consecutive far-floor support over final 0.5 s | 0.065 | PASS | none | 1039/512 | 1.241 |
| 42-e1-g3-05-R-k4-H1920 | FAIL | consecutive far-floor support over final 0.5 s | 0.050 | PASS | none | 1019/512 | 1.611 |
| 43-e1-g4-02-O-k4-H1920 | FAIL | consecutive far-floor support over final 0.5 s | 0.054 | PASS | none | 1276/512 | 1.747 |
| 44-e1-g4-02-R-k4-H1920 | FAIL | consecutive far-floor support over final 0.5 s | 0.025 | PASS | none | 1175/512 | 1.872 |

AB21-M failed on finish clearance in 19 obstacle worlds (the rear of the body never stayed past x_o + 1.02 m) and on consecutive far-floor support alone in 21 (the body was past the obstacle at the deadline, but the qualifying support suffix was 0.025 to 0.149 s against the required 0.50 s). All 20 E1-T passes are among those 21. The remaining support-only AB21-M failure, `08-e1-g4-02-R-k0-B960`, crossed late and failed E1-T on clearance alone (its rear dipped 0.194 m below the threshold inside the window); its 1920 Hz twin passed E1-T.
