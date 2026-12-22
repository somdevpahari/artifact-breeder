# Paired reflex effects (Q2)

Pairs match design and placement at 960 Hz under the one fixed nuisance vector. The pilot reading rules are the frozen ones: favourable if gains ≥ 3 and regressions = 0; unfavourable if regressions ≥ 2 or regressions > gains; otherwise no clear signal; consistently favourable only if both designs are favourable and the flat controls showed no reflex activity.

| Placement | x_o (m) | G3 O / R (E1-T) | G3 pair | G4 O / R (E1-T) | G4 pair |
|---|---|---|---|---|---|
| k0 | 2.0 | FAIL / FAIL | concordant fail | FAIL / FAIL | concordant fail |
| k1 | 2.1 | FAIL / FAIL | concordant fail | PASS / PASS | concordant pass |
| k2 | 2.2 | FAIL / FAIL | concordant fail | PASS / PASS | concordant pass |
| k3 | 2.3 | FAIL / FAIL | concordant fail | PASS / PASS | concordant pass |
| k4 | 2.4 | FAIL / FAIL | concordant fail | PASS / PASS | concordant pass |
| k5 | 2.5 | PASS / PASS | concordant pass | FAIL / PASS | gain |
| k6 | 2.6 | PASS / PASS | concordant pass | FAIL / PASS | gain |
| k7 | 2.7 | FAIL / FAIL | concordant fail | FAIL / PASS | gain |

| Design | Determinate pairs | Gains | Regressions | Concordant pass | Concordant fail | Reading (E1-T) |
|---|---|---|---|---|---|---|
| G3-05 | 8 of 8 | 0 | 0 | 2 | 6 | no clear signal |
| G4-02 | 8 of 8 | 3 | 0 | 4 | 1 | favourable signal |

Overall: not consistently favourable. For AB21-M every pair is a concordant failure in both designs (no clear signal). Under the frozen discordance rule (`NUMERICAL_CONCORDANCE.md`) both readings are provisional. The G4 signal holds for this design, these placements, the frozen reflex parameters, draw-0 nuisance doubles and 960 Hz numerics only; it is not evidence that the reflex helps in general, and the G3 result does not exclude other feedback architectures. Adoption of the reflex is not authorized by any reading.

## Applied reflex events

Shadow rows are the O arm's would-be events; they never changed a command. Active rows count only what the R arm applied. Loaded-response ticks are applied-response ticks whose interval carried qualifying upward load (J_up ≥ θ) on the same distal segment, which the trigger-only gate permits. A sign disagreement is an applied tick whose instantaneous lift Jacobian sign differs from the fixed response sign.

| World | Mode | Candidates | Triggers (limb) | Applied ticks | Loaded-response ticks | Reacquisitions | Sign disagreements | Clipped ticks | min abs J (m) | Mean tracking error (rad) | Torque-saturated fraction |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 01-e1-g3-05-O-k0-B960 | shadow | 537 | 7 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 02-e1-g4-02-O-k0-B960 | shadow | 985 | 13 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 07-e1-g3-05-R-k0-B960 | active | 748 | 8 (2) | 850 | 128 | 17 | 0 | 0 | 0.157 | 0.757 | 0.716 |
| 08-e1-g4-02-R-k0-B960 | active | 254 | 5 (2) | 600 | 0 | 0 | 0 | 0 | 0.225 | 0.467 | 0.325 |
| 09-e1-g3-05-O-k1-B960 | shadow | 554 | 8 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 10-e1-g3-05-R-k1-B960 | active | 734 | 8 (2) | 850 | 107 | 14 | 0 | 0 | 0.155 | 0.734 | 0.694 |
| 11-e1-g4-02-O-k1-B960 | shadow | 108 | 1 (0), 2 (1) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 12-e1-g4-02-R-k1-B960 | active | 1 | 1 (1) | 120 | 43 | 6 | 0 | 0 | 0.225 | 0.250 | 0.075 |
| 13-e1-g3-05-O-k2-B960 | shadow | 546 | 7 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 14-e1-g3-05-R-k2-B960 | active | 694 | 7 (2) | 840 | 53 | 10 | 0 | 0 | 0.158 | 0.719 | 0.669 |
| 15-e1-g4-02-O-k2-B960 | shadow | 68 | 1 (1) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 16-e1-g4-02-R-k2-B960 | active | 10 | 1 (1) | 120 | 20 | 4 | 0 | 0 | 0.250 | 0.184 | 0.217 |
| 17-e1-g3-05-O-k3-B960 | shadow | 510 | 8 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 18-e1-g3-05-R-k3-B960 | active | 630 | 7 (2) | 840 | 82 | 12 | 0 | 0 | 0.166 | 0.686 | 0.624 |
| 19-e1-g4-02-O-k3-B960 | shadow | 2 | 1 (1) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 20-e1-g4-02-R-k3-B960 | active | 1 | 1 (1) | 120 | 51 | 3 | 0 | 0 | 0.296 | 0.798 | 0.033 |
| 21-e1-g3-05-O-k4-B960 | shadow | 549 | 7 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 22-e1-g3-05-R-k4-B960 | active | 581 | 6 (2) | 720 | 42 | 7 | 0 | 0 | 0.052 | 0.722 | 0.669 |
| 24-e1-g4-02-R-k4-B960 | active | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a |
| 25-e1-g3-05-O-k5-B960 | shadow | 30 | 1 (0) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 26-e1-g3-05-R-k5-B960 | active | 26 | 1 (0) | 120 | 0 | 0 | 0 | 36 | 0.293 | 0.225 | 0.233 |
| 27-e1-g4-02-O-k5-B960 | shadow | 1181 | 13 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 28-e1-g4-02-R-k5-B960 | active | 58 | 1 (0), 1 (1), 1 (2) | 360 | 72 | 2 | 0 | 79 | 0.153 | 0.475; 0.097; 0.213 | 0.042; 0.700; 0.417 |
| 29-e1-g3-05-O-k6-B960 | shadow | 23 | 1 (0) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 30-e1-g3-05-R-k6-B960 | active | 1 | 1 (0) | 120 | 0 | 0 | 0 | 54 | 0.204 | 0.262 | 0.033 |
| 31-e1-g4-02-O-k6-B960 | shadow | 989 | 12 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 32-e1-g4-02-R-k6-B960 | active | 151 | 1 (1), 2 (2) | 360 | 39 | 2 | 0 | 0 | 0.303 | 0.471; 0.353 | 0.158; 0.442 |
| 33-e1-g3-05-O-k7-B960 | shadow | 454 | 5 (2), 1 (3) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 34-e1-g3-05-R-k7-B960 | active | 516 | 5 (2), 1 (3) | 720 | 71 | 10 | 0 | 93 | 0.158 | 0.739; 0.772 | 0.693; 0.225 |
| 35-e1-g4-02-O-k7-B960 | shadow | 1033 | 12 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 36-e1-g4-02-R-k7-B960 | active | 172 | 1 (0), 1 (1), 2 (2) | 480 | 46 | 2 | 0 | 50 | 0.219 | 0.286; 0.063; 0.446 | 0.008; 0.383; 0.567 |
| 37-e1-g3-05-O-k0-H1920 | shadow | 586 | 7 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 38-e1-g3-05-R-k0-H1920 | active | 745 | 8 (2) | 862 | 211 | 23 | 0 | 0 | 0.122 | 0.779 | 0.705 |
| 39-e1-g4-02-O-k0-H1920 | shadow | 1084 | 13 (2) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 40-e1-g4-02-R-k0-H1920 | active | 82 | 1 (1), 1 (2) | 240 | 0 | 0 | 0 | 0 | 0.330 | 0.170; 0.597 | 0.467; 0.342 |
| 41-e1-g3-05-O-k4-H1920 | shadow | 41 | 2 (1) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 42-e1-g3-05-R-k4-H1920 | active | 38 | 1 (0), 1 (1) | 240 | 42 | 1 | 0 | 19 | 0.206 | 0.264; 0.603 | 0.508; 0.058 |
| 43-e1-g4-02-O-k4-H1920 | shadow | 53 | 1 (0) (would-be) | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| 44-e1-g4-02-R-k4-H1920 | active | 43 | 1 (0) | 120 | 0 | 0 | 0 | 0 | 0.338 | 0.271 | 0.633 |

What the events show, descriptively. In G3, the reflex fired on limb 2 at its first face contact at every failing placement (5 to 8 limb-2 triggers, 720 to 850 applied ticks per world at 960 Hz), with large tracking errors (0.69 to 0.76 rad) and 62 to 72 % of response ticks torque-saturated: the commanded lift was mostly not achieved and the outcome did not change. Upward load returned during these responses (42 to 128 loaded-response ticks and 7 to 17 reacquisitions per world at 960 Hz; 211 and 23 in the 1920 Hz k0 world), as the trigger-only gate allows. In G4 at x_o = 2.5 to 2.7 m, the open-loop shadow sensor recorded 12 or 13 would-be triggers on limb 2 (a persistent jam), while the reflex arm triggered limb 2 once or twice at first contact, the limb cleared, and later single responses on limbs 0 and 1 followed as they met the face. At x_o = 2.1 to 2.3 m, where G4 also passed open loop, the reflex applied a single response on limb 1 when that limb reached the face (7.53 to 7.67 s); at 2.4 m it never triggered. The instantaneous Jacobian never disagreed in sign with the fixed response sign on any applied tick, an observation for these worlds rather than a guarantee. Joint-limit clipping reduced the offset on limb 0 or limb 3 in six worlds.

## Inertness and contact timing

| R world | O twin | Applied ticks | Commands modified | Four raw arrays identical |
|---|---|---|---|---|
| 04-e1-g3-05-R-far-B960 | 03-e1-g3-05-O-far-B960 | 0 | 0 | yes |
| 06-e1-g4-02-R-far-B960 | 05-e1-g4-02-O-far-B960 | 0 | 0 | yes |
| 07-e1-g3-05-R-k0-B960 | 01-e1-g3-05-O-k0-B960 | 850 | 850 | no (offset applied) |
| 08-e1-g4-02-R-k0-B960 | 02-e1-g4-02-O-k0-B960 | 600 | 600 | no (offset applied) |
| 10-e1-g3-05-R-k1-B960 | 09-e1-g3-05-O-k1-B960 | 850 | 850 | no (offset applied) |
| 12-e1-g4-02-R-k1-B960 | 11-e1-g4-02-O-k1-B960 | 120 | 120 | no (offset applied) |
| 14-e1-g3-05-R-k2-B960 | 13-e1-g3-05-O-k2-B960 | 840 | 840 | no (offset applied) |
| 16-e1-g4-02-R-k2-B960 | 15-e1-g4-02-O-k2-B960 | 120 | 120 | no (offset applied) |
| 18-e1-g3-05-R-k3-B960 | 17-e1-g3-05-O-k3-B960 | 840 | 840 | no (offset applied) |
| 20-e1-g4-02-R-k3-B960 | 19-e1-g4-02-O-k3-B960 | 120 | 120 | no (offset applied) |
| 22-e1-g3-05-R-k4-B960 | 21-e1-g3-05-O-k4-B960 | 720 | 720 | no (offset applied) |
| 24-e1-g4-02-R-k4-B960 | 23-e1-g4-02-O-k4-B960 | 0 | 0 | yes |
| 26-e1-g3-05-R-k5-B960 | 25-e1-g3-05-O-k5-B960 | 120 | 120 | no (offset applied) |
| 28-e1-g4-02-R-k5-B960 | 27-e1-g4-02-O-k5-B960 | 360 | 360 | no (offset applied) |
| 30-e1-g3-05-R-k6-B960 | 29-e1-g3-05-O-k6-B960 | 120 | 120 | no (offset applied) |
| 32-e1-g4-02-R-k6-B960 | 31-e1-g4-02-O-k6-B960 | 360 | 360 | no (offset applied) |
| 34-e1-g3-05-R-k7-B960 | 33-e1-g3-05-O-k7-B960 | 720 | 720 | no (offset applied) |
| 36-e1-g4-02-R-k7-B960 | 35-e1-g4-02-O-k7-B960 | 480 | 480 | no (offset applied) |
| 38-e1-g3-05-R-k0-H1920 | 37-e1-g3-05-O-k0-H1920 | 862 | 862 | no (offset applied) |
| 40-e1-g4-02-R-k0-H1920 | 39-e1-g4-02-O-k0-H1920 | 240 | 240 | no (offset applied) |
| 42-e1-g3-05-R-k4-H1920 | 41-e1-g3-05-O-k4-H1920 | 240 | 240 | no (offset applied) |
| 44-e1-g4-02-R-k4-H1920 | 43-e1-g4-02-O-k4-H1920 | 120 | 120 | no (offset applied) |

Every R world that applied no offset (both flat controls and `24-e1-g4-02-R-k4-B960`) is byte-identical to its O twin in all four raw arrays; the gate never needed to suspend. In every pair, contact timing is identical between arms up to the first applied offset, because the shadow and active arms run the same mechanics until then.
