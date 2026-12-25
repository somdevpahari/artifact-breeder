# AB26-R2 • Response to the two-stage methods review

**25 December 2026.** Opus 5.6 returned **REVISE** on AB26-R1. The proposed resolution is in [AB26-R2](AB26-R2.md). Focused confirmation is still required before implementation planning. No implementation or mechanical trial is authorized. The original files and their checker remain in the parent directory at their original paths.

## What changes the conclusion

| Issue | Revision | Examples for focused confirmation |
|---|---|---|
| B1. Two readings of a panel | §09 specifies one global priority order for each walker and floor. Every panel retains six counts out of 18. | All nine loaded failures plus a poor trajectory comparison give CRITERION NOT MET with valid quality and complete custody. An isolated failure at T gives INCONCLUSIVE. |
| B2. Distance from the boundary | §09a compares the minimum margin with twice the largest within-cell change, separately in four quantities. §09b assesses the magnitude of the load effect independently. | At 10, 5 and 12 mm the minimum is 5 mm and twice the spread from B is 10 mm. The margin test fails. With a 3.1 m minimum and 0.30 m spread it passes, even though effect agreement fails. |
| B3. Identical events permit opposite actions | §§04, 06, 10 and 10a distinguish custody, native stops, missing data, record status and collection action. | The exact 20 mm gap is allowed. The next representable larger value stops the world. D005 repeats D004. A mismatch there retains two primary labels and 70 NOT RUN. |

The proposed factor of two is a heuristic, including for iterations. It supplies no bound on actual integration error. The smallest margin and largest discrepancy can come from different cells in the same panel. Failure of this conservative screen does not turn any recorded PASS into FAIL.

## Explicit decisions for a second reader to challenge

1. **Quality first.** Absence of both ON ledgers cannot count as an exact match. Check stream presence, counters and integrity before comparing bytes. A missing OFF contact ledger is expected. A failed quality gate blocks every finding and every resolved effect. Recorded failures remain visible.
2. **Multiple causes.** A cell qualifies for MISSION NOT COMPLETED only when every INVALID has at least one cause and all its causes are among the six specified in §09. A recorder failure can never count as the walker failing to carry cargo. All-FAIL cells take priority across the entire panel.
3. **Time basis.** Keep native support for mission status. Use aligned 960 Hz impulses before thresholding or clipping to measure differences. For the minimum support margin retain the smaller of native and common margins. This last precaution goes beyond the short review wording. Across 512 repeats of native T ratios [2, 0, 0, 0], the native clipped mean is 0.25 while grouping gives 0.50. A claim on the native boundary should not gain clearance solely through regrouping.
4. **Paired precision.** Check the load differences directly as well as both arms. Opposite 40 mm shifts move the contrast by 80 mm. This extra comparison only controls the interpretation of the effect size. Even a numerically small effect can change sign.
5. **Completeness.** A missing or nonfinite margin cannot pass the comparison. The reviewer’s small examples use a subset of metrics. A full finding requires all four. The 2.482 m and 1.747 m example in B2.3 borrows two reported obstacle measurements and supplies the third setting synthetically. It supplies no evidence of a loaded trajectory.

## Worked decision cases

These examples are written obligations for verification. They are not results from a world. Assume complete custody and verified quality unless an event says otherwise.

| Event or panel | What must be recorded | Collection or interpretation |
|---|---|---|
| Missing primary plus a separate cell with three FAIL | NO FINDING | Show all observed failures |
| One cell has three FAIL, another is UNRESOLVED | CRITERION NOT MET | Path disagreement cannot erase the failure |
| One cell has FAIL, drift INVALID, pin INVALID | MISSION NOT COMPLETED | Report both causes without assuming a physical fall |
| Same cell, but one invalid also has a depth fault | INCONCLUSIVE if no other decisive cell | Mixed causes fail the whitelist |
| All 18 pass, one metric missing or exactly at twice its spread | INCONCLUSIVE | Retain all 18 passes |
| All 18 pass, margins and other screens hold, one path misses its effect limit | SUPPORTED | Effect size NOT RESOLVED |
| All three slots stop under the same native guard, same step and fully matching prefixes | Primary INVALID | Triplet qualifies for quality. Continue subject to other checks |
| Same stop time but different cause, differing state byte or missing repeat | Preserve the original primary class | Gate fails, halt |
| Some marked unread rows after D036 | UNRESOLVED unless definite FAIL or INVALID | Continue if no other fault |
| Same partial gap in D001 through D036 | Same class priority | Halt and fail the gate |
| Complete state data but no required ON contact stream | INVALID | Halt. An empty verified solve step is distinct from an absent stream |
| Power loss leaves an unsettled prefix | MISSING | Halt and preserve prefix |
| Verified settlement followed by failed backup | Keep the settlement | Halt, never rerun a claimed slot |

## Other review findings

- **R1 and C6.** §05a adds common intervals. The mission still uses native steps over 512 ticks. Intermittent chassis and link support qualifies. Report the chassis share and link-only diagnostic separately. The 250 mm drift bound stays provisional for loaded motion.
- **R2.** §§01 and 08 treat the angles as near repeats when every corresponding pair of settled chassis and joint angles is within 0.001 rad. They cannot establish independent starting-condition effects. Keep the original panel because it retains the comparison across settings for all prescribed starts. Retain the 0.020 m/s stillness screen and report 0.001 m/s separately. The two bare records cannot calibrate a new loaded cutoff.
- **R3 and C3.** Use the existing parallel-plane abstraction. Both attachments are confined to layer 0. Projected crossings with links are descriptive only. Floor sweeps and full-machine rear tests remain mandatory. This gives no assurance of clearance for finite-width hardware.
- **C1, C2 and C7.** §08 limits invalid or unresolved geometry to trusted diagnostic intervals. Suppress comparisons for non-determinate pairs. Positive tilt is counterclockwise. Retain the existing raise-only spawn rule. Cross-references use sections. The initial objections to the starting height and page numbering were withdrawn.
- **C4 and C5.** D036 uses only integrity, repeatability and resource criteria. Use physically separate local devices for both backups and test restoration. Local redundancy does not address a site-wide loss during collection.
- **Before any real implementation.** Verify central inertia and the engine API for an offset chassis. Re-center after mounting. Test reduced manifolds, reversed fixture order, inclined normals, coincident distinct features, native stops, custody, and copy failures. The pinned energy expression needs review for an off-center compound chassis. No production change has been made.

## What was checked

Local verification under Python 3.12.16 with NumPy 2.3.5 reproduced all four Stage A and five Stage B analysis JSON files byte for byte. The returned ZIPs passed 19 and 36 manifest checks. All 31 cases in the reviewer's proposed reference logic passed. Two interpretations of R1 disagreed on 8 of 16 shared examples. Those tests do not certify R2 or a future implementation.

An additional archived-data calculation used 26,880 prior steps and 28,931 contact points from two bare dev.24 controls. The maximum absolute momentum residual component was below 4 × 10⁻¹⁴ N·s. Chassis contact occurred on 57 scored steps for g4-02 and none for g3-05. Neither chassis contributed in the final window. Neither walker had a mounted plate or cargo.

The old schedule checker missed all four reviewer changes. The new [static checker](verify_revision.py) pins the exact R2 text and JSON independently, then verifies the original grid and parent files. [Regression checks](test_revision.py) exercise the input changes and worked arithmetic. These are static document checks, without a simulator or executable study decision system. A trusted copy of the verifier or an externally verified package digest is required. Editing a verifier and its pins together defeats a purely local consistency check.

## Evidence and next decision

The project owner retains the private review files. The following identifiers permit comparison without publishing correspondence.

| File | SHA-256 |
|---|---|
| AB26_R1_StageA_record.zip | `4ac75419179bacc5f48a8e926fb1cf867749483ce52477b92c5a217234a1a8df` |
| AB26_R1_StageB_review.zip | `67d805ff6131c52191950afeb92b3a279987071a3f8ed4daa3eff9de73ecf832` |
| AB26-R2.md | `0fc049622e5bf0dcae359c2d1504e4199d8c7c7acdfb464ff42b59271484ac2a` |
| R2 design.json | `4b7987e7300ff86ab05f29e6374b960122aa472faad412d920a50b8a56def419` |

Ask for focused confirmation of the revised methods first. The reviewer proposed the settling threshold and contributed to prior studies. A different reviewer must assess the 250 mm bound, support definition, outcome order and margin rule before trials. Planning, implementation approval and activation are distinct. A green repository check does not approve any of them.
