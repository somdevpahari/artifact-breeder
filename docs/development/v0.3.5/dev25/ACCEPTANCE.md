# AB25-R3 accepted for synthetic scoring

**25 December 2026.** Close dev.25 C. Independent confirmation by Claude Opus 5.6 accepts the revised settling rule and D1 through D6 on the identified archive. Dev.26 protocol drafting may proceed. The decision authorizes no mechanical trial, engineering claim, production change or evolutionary search. The playable version remains v0.3.4.

| Preserved file | SHA-256 |
|---|---|
| Artifact_Breeder_dev25_R3_Research.zip | `cc5a0222190bbd3a4dadfd17e4f2c0b4752fcd1b0b193cef496fa54dcabd29fb` |
| AB25_R3_confirmation.zip | `a27b34376a5ecd220c71312791be499fed518dea7cec8b606d50db60d3bdc831` |
| AB25_R3_CONFIRMATION.md | `ceea064af03d856b189994543185caea18798d6373353f86d03fdad799fb10d5` |

The archive retains its original pending-review wording and its original workbook. This subsequent decision supersedes that status only. Filenames of the two returned copies have been normalized without changing their bytes. Evidence is held separately by the project owner in the AB26-R1 review packet.

## Basis for the decision

The original 20 mm settling rule would have excluded both bare dev.24 controls. Their maximum absolute horizontal center-of-mass positions during the first four seconds were 165.62 and 156.43 mm. The new 250 mm bound covers those records. Both also passed the two support checks. Neither carried a plate or payload. The largest static loaded rolling estimate, 186.13 mm, is conditional. Even the reviewer's extreme sliding calculation reaches 256 mm for G3. No safe upper limit follows from these cases.

| Review item | Disposition |
|---|---|
| C1 | Apply 250 mm over all of settling, including the final endpoint. Keep the fixed finish and 20 mm joint guard. Report speed and tilt separately. |
| D1 | Ignore step impulse fields at spawn after checking structure. Continue testing spawn geometry. |
| D2 | Accept the synthetic near-duplicate filter in R3. Preserve distinct coincident real solver points in the future recorder. |
| D3 | Treat an impossible airborne load as invalid evidence. Keep credible attachment contact as a mission failure. |
| D4 | The reviewer confirmed protection against planted cache folders and edited files in both verification modes. |
| D5 | The reviewer reported detection of all 67 deliberate mistakes including the five previously missed cases. |
| D6 | Keep single-step, window and whole-record impulse bounds. Independently check actual momentum in a future recorder. |

## Verification scope

Local recheck on Python 3.12.16 verified the 69 original and 35 review manifest entries, external R3 checksums, companion files and the separate confirmation text. All 61 supplied tests passed. The 122 synthetic examples comprised 36 PASS, 48 FAIL, 26 INVALID and 12 UNRESOLVED. All ten regenerated JSON files matched byte for byte. Reanalysis of slots 03 and 05 from the original dev.24 part 0 and part 1 archives reproduced the exact supplied audit.

The local recheck also reproduced three reviewer outputs byte for byte covering flat controls, settling geometry and the challenge scorer. All 135 focused cases and all 142 reclassified earlier cases agreed with the reviewer. Of the 142, twelve had changed from R2. Six settling cases moved from INVALID to PASS, four attachment contradictions from FAIL to INVALID and two impulse contradictions from PASS to INVALID. The 5,000 random and 5,000 damaged synthetic inputs produced no disagreements. The earlier contact-prediction tally is 18 of 19. The original three-version run, full mutation suite and tamper checks are attributed to Opus.

The confirming reviewer proposed the 250 mm value, contributed to earlier methods and read R3 before freezing the 135 cases. Obtain a second methodological opinion before trials. The acceptance remains limited to synthetic scoring. There were no new mechanical worlds, draws or searches in this review.
