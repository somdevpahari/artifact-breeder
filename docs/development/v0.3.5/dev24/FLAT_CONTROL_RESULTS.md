# Flat-control results (slots 03 to 06, obstacle at x_o = 30.00 m)

Provenance: drafted by the dev.24 execution session at 06:41 KST on 2 December 2026, shortly before that session ended without closure; reviewed during recovery against the recovered evidence and the independent re-analysis (`RECOVERY_AND_COST.md`), with which every value below agrees.

| Quantity | G3-05 | G4-02 |
|---|---|---|
| Obstacle points (O, R) | 0, 0 | 0, 0 |
| Minimum ideal gap to the obstacle | 20.46 m | 20.66 m |
| Front extent at the deadline | 9.55 m | 9.33 m |
| Centre-of-mass travel, scoring interval | 7.92 m | 7.81 m |
| Upright fraction; final chassis angle | 1.0; −0.051 rad | 1.0; 0.199 rad |
| Reflex candidates or triggers (R); shadow candidates (O) | 0; 0 | 0; 0 |
| R raw arrays equal to O twin (inertness) | all four identical | all four identical |
| Longest consecutive supported run, final 0.5 s (any floor) | 144 steps (150 ms) | 141 steps (147 ms) |
| Supported steps in final 0.5 s | 206 of 480 | 316 of 480 |
| Supported steps in final 512 ticks (E1-T window, any floor) | 527 of 1,024 | 634 of 1,024 |
| Longest supported run in that window | 223 steps | 379 steps |

No body approached the obstacle. Both designs walked about 7.8 to 7.9 m in the 10 s scoring interval and stayed upright. The reactive controller produced no candidate on flat ground, and with no offset applied its raw arrays equal the open-loop twin's, so the inertness gate passed.

The translated finish line (x ≥ 31.02 m) was deliberately out of reach, so both outcomes are FAIL in these controls by construction. That is not a locomotion defect and is not interpreted.

Terminal support: on flat ground, neither design reached the 480 consecutive supported steps (0.5 s) that the AB21-M terminal hold requires; the longest runs were 144 and 141 steps. Both met the E1-T support fraction (527 and 634 of 1,024, against 256). This is direct evidence that the original terminal requirement can constrain these gaits independently of the obstacle. It does not establish the cause of every obstacle-world failure; `ENCOUNTER_PLACEMENT_RESULTS.md` lists the requirement that actually failed in each world: 21 obstacle worlds failed AB21-M on consecutive support alone, including all 20 E1-T passes.
