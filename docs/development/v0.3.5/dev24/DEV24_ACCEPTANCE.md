# Verification disposition (dev.24)

| Item | Result |
|---|---|
| Activation dependency | dev.23 accepted with Decision B by the independent reviewer; activation authorized subject to preflight, storage and runtime. The authorization is cited in `activation.json`. |
| Runtime | Node.js v24.22.3, V8 13.6.233.17-node.63, Linux x64, planck 1.4.2 with lockfile integrity; dev.21 non-stepping preflight byte-identical. |
| Preflight | T1 to T12 and reference conformance in the matched runtime: 78 JavaScript and 31 Python checks passed; zero world steps. Includes zero-offset command identity (`Object.is`), both fixture-order normal conventions, compiled G3/G4 Jacobians and parent-side anchors, rate-invariant aggregation, trigger-only gate witnesses, response and refractory durations, scoring-start reset, final-tick inertness, invalid-evidence rejection, observer provenance, two- and four-step command holds, translated geometry and analyzer equivalence at zero translation. |
| Preflight limitations | Hosted capacity was checked only against the mount's nominal free space. The cross-world assessment script was not frozen; it is superseded by the independent re-analysis. |
| Roster | 44 of 44 slots claimed once, in frozen order; zero new physical draws; zero replacements, extensions, smoke worlds or twins; 698,880 integration steps. |
| G0 replication | Slots 01 and 02 reproduce dev.21 `d0-g3-05-B` and `d0-g4-02-B` byte for byte (four arrays, complete SHA-256). |
| Inertness | Both flat R worlds and `24-e1-g4-02-R-k4-B960` applied no offset and equal their O twins byte for byte; no suspension was needed. |
| Eligibility and missingness | 44 of 44 worlds complete, eligible and determinate for both outcomes. No numerical disqualification, no suspicious motion, no penetration (smallest ideal gap 1.96 mm). |
| Flat controls | No body met the obstacle; zero reflex candidates; O and R arrays identical. Longest consecutive supported run in the final 0.5 s: 144 (G3) and 141 (G4) steps against 480 required by AB21-M. E1-T support fraction met (527 and 634 of 1,024 against 256). |
| AB21-M | 0 of 44 passed. 19 obstacle worlds failed on finish clearance and 21 on consecutive support alone. |
| E1-T | 20 of 44 passed (15 of 32 primary obstacle worlds, 5 of 8 refinement worlds, 0 of 4 flat controls by construction). |
| Q1 placement | E1-T observed mixed in all four design and controller series at 960 Hz (G3: PASS at 2 of 8 placements under either controller; G4: 4 of 8 open loop, 7 of 8 with the reflex). AB21-M uniform FAIL. |
| Q2 reflex | G4: 3 gains, 0 regressions, favourable signal. G3: 0 gains, 0 regressions, no clear signal. Not consistently favourable. |
| Q3 numerics | E1-T: 3 discordant of 8 determinate of 8 scheduled pairs, so all Q1 and Q2 readings are provisional. AB21-M: 0 of 8 (uninformative, uniform FAIL). |
| Recovery | The execution session ended before closure. Recovery re-read all hosted evidence, passed 19 audit checks and independently reproduced every outcome. No slot was repeated. See `RECOVERY_AND_COST.md`. |
| Preservation | Freeze, preflight, activation, 44 claims and 44 world archives published and read back before each next stage; final supplement published and read back; delivered-copy replay in the external receipt. An independently held offline copy is not confirmed. |
| Cost | Worker 87.35 CPU s; first-pass analysis 342.33 CPU s; administration charged at 540 CPU s; replay in the external receipt; all within the approved ceilings. |
| Production | Research-only branch. No change to production mechanics, controller, genomes, morphology, fitness or the playable v0.3.4 application. No evolutionary search. No reflex tuning or gate change after observation. 22-P1 was not used. |

## Scientific decision

Outcomes A and B, both provisional under D. AB21-M produced no traversal.

A (placement variation): established for this panel at 960 Hz. Moving only the obstacle changed the E1-T outcome for both designs under both controllers, and both designs passed at some placements while failing at the dev.21 position. This shows that a single fixed placement is not a sufficient evaluation of these designs. It does not show that encounter phase alone causes the difference: placement changed the approach time, the part that met the obstacle and the contact face together.

B (reflex): a favourable paired signal for G4 only (3 gains at x_o = 2.5 to 2.7 m, no regressions), none for G3, and not consistent across designs. The event logs fit a mechanism in which a single response at the first jam frees limb 2 in G4, while in G3 the commanded lift saturates and fails, but this is a description, not a tested mechanism.

D (numerics): 3 of 8 refinement pairs changed E1-T class between 960 and 1920 Hz, all from FAIL to PASS. Every Q1 and Q2 reading carries that qualification; no convergence or robustness claim is made.

Neither outcome amounts to C. AB21-M's consecutive-support hold was unattainable for these gaits even on flat ground, so its 44 failures say little about traversal. E1-T, its separately identified alternative, recorded 20 passes. There was no preflight, implementation or preservation failure (E). The interruption was recovered from delivered evidence without repeating a slot, and the remaining preservation limitation is the unconfirmed offline copy.

What is established, for the tested designs, placements, reflex parameters, draw-0 nuisance doubles and numerical settings only: exact replication of two dev.21 worlds; an inert reactive wrapper when no offset is applied; placement-dependent E1-T outcomes at 960 Hz; three paired gains and no regressions for G4 at 960 Hz; and an AB21-M terminal hold that both gaits fail on flat ground. What remains hypothesis: that encounter phase drives the placement effect; that the reflex causes G4's gains through the logged mechanism; that the outcomes hold under refinement, other nuisance values or other designs; and that E1-T measures a useful engineering capability. Negative results are not proofs of mechanical impossibility, and deterministic panel fractions are not success probabilities.

## Recommendation

Do not adopt the reflex, tune it, or extend this roster. Before any task-conditioned search, decide the numerical policy: three of eight pairs changed class between 960 and 1920 Hz. The bounded proposal in `NEXT_DISCOVERY_PROPOSAL.md` compares diversity-preserving search against a baseline on a step-height curriculum, with every genome evaluated over several placements and finalists verified at 1920 Hz. dev.23's recommended flat-floor load-transport specification review remains an alternative the reviewer may prefer. The playable application remains v0.3.4.
