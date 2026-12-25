# Evidence and records

## Recordings kept outside this repository

The raw recordings are too large for a source repository. They will be published as a separate data archive with its own DOI, and the link will be added here. Until then, ask by opening an issue.

| Folder named in the reports | Contents | Size |
|---|---|---|
| `release-v03/` | v0.3 physics and evolution data | 5 MB |
| `release-v031/` | v0.3.1 trajectory diagnosis | 75 MB |
| `release-v032/` | v0.3.2 solver study | 16 MB |
| `release-v033/` | v0.3.3 contact-boundary study | 14 MB |
| `release-v034/` | v0.3.4 reliability panel | 72 MB |
| `release-v035-dev20/` | progress-score checks on recorded motion | 3 MB |
| `release-v035-dev21/` | 12 obstacle simulations, complete recordings | 93 MB |
| `release-v035-dev22/` | support analysis of the dev.21 recordings | 6 MB |
| `release-v035-dev23/` | 8 obstacle simulations, complete recordings | 57 MB |
| `release-v035-dev24/` | 44 simulations: obstacle placement and reflex | 527 MB |

Also moved out are the source archives of v0.1 to v0.3 (`baseline/*.zip`), the two `checkpoints/` folders under `docs/development/`, and `recovery_audit.py` from dev.24, which only works on the machine it was written for. One private hosting settings file was removed.

Some older reports link to these folders. Those links do not work here. Scripts that read the recordings also need the data archive.

## Loaded travel

[Dev.25 acceptance](development/v0.3.5/dev25/ACCEPTANCE.md) records exactly which R3 archive passed synthetic review. The owner retains the original research archive (15,374,253 bytes) and the confirmation package (65,398 bytes) separately. Request access by opening an issue. Their SHA-256 values are in the decision record. The accepted scope covers synthetic scoring and permits protocol drafting only.

[Dev.26 R4](development/v0.3.5/dev26/r4/AB26-R4.md) awaits **focused confirmation** of the remaining N4 correction. See [decision examples and file identities](development/v0.3.5/dev26/r4/REVIEW_RESPONSE.md) and the [draft design](development/v0.3.5/dev26/r4/design.json). The R3 packet (16,719,058 bytes, SHA-256 `70613fdbbc4b964f3af7ea9c5f65b42d3fd74ed9563479b82f586df25e27c997`) and the focused confirmation (34,019 bytes, SHA-256 `5ee770450ed9a69bb1d237ca4a5cabab3f2c6b5885ad31c454ad1fab194e7157`) are preserved by the owner. Request access via an issue. No implementation or trials are authorized.

[Dev.26 R3](development/v0.3.5/dev26/r3/AB26-R3.md) received **REVISE** on N4. N1 to N3 were confirmed. See the [decisions, recheck and file identities](development/v0.3.5/dev26/r3/REVIEW_RESPONSE.md) and [draft design](development/v0.3.5/dev26/r3/design.json). The project owner retains the R2 input ZIP (16,275,708 bytes, SHA-256 `e8a7616739b4ed92e1ab876461755efe2c1e83afb0d7c811c5bd3123fbc80700`) and focused review return (37,952 bytes, SHA-256 `a56fe239b0eca390d0bfbe2d9fbf3117fb754cefec948bbd6f84f9e47b594503`). Request access via an issue. Zero trials are authorized.

[Dev.26 R2](development/v0.3.5/dev26/r2/AB26-R2.md) received **REVISE**. No implementation or trials are approved. See the [review disposition and identities](development/v0.3.5/dev26/r2/REVIEW_RESPONSE.md), [updated rules](development/v0.3.5/dev26/r2/design.json) and [input verifier](development/v0.3.5/dev26/r2/verify_revision.py). The schedule, designs, budget and production engine are unchanged.

[Dev.26 R1](development/v0.3.5/dev26/AB26-R1.md) received **REVISE**. It is retained as the original reviewed draft. The [design](development/v0.3.5/dev26/design.json) and [slot table](development/v0.3.5/dev26/slots.csv) specify a proposed schedule only. The [source inventory](development/v0.3.5/dev26/source.json) refers to the historical baseline commit, including its original workflow and evidence index. Use the [static checker](development/v0.3.5/dev26/verify_draft.py) to check the grid without running physics.

The project owner holds `Artifact_Breeder_dev26_R1_Review.zip` (15,713,170 bytes, SHA-256 `ffce28410bc16a5ac4531162ed58de1ef7e50e642f871f49077215dbdc767a1f`). Request it via an issue. It includes the parent packages and the dated tracker snapshot. This repository contains only the reviewable text and checker.

See [Research checkpoints](RESEARCH_WORKFLOW.md) for branch, review, evidence and tag conventions.

## What is missing for good

The raw recordings of dev.19 were lost. Summaries taken from the session transcript survive, but they are not independently verified measurements. The dev.21 campaign was run separately, with complete recordings. The two must not be combined into one dataset.

## Why old reports are not updated

Reports and experiment programs are kept as they were written, including conclusions that later work corrected. Many are bound by checksum to the experiment they describe. Corrections are separate files:

- [Correction note on the independent assessment](development/v0.3.5/dev24/correction_note_original_assessment.md)
- [Correction of the stride calculation](development/v0.3.5/dev24/STRIDE_CALCULATION_CORRECTION.md)
- The v0.3 reports replace the stronger reliability claims in the v0.2 reports.

## Checking the app itself

With Node 24.22.3, `npm ci && npm run build` produces this file:

```text
77683aac05ab8e994ecb8488df9e871e3420ad5420ffb42fa76ccfd36d4c6218  dist/index.html
```

It is identical to the build delivered with the original v0.3.4 release.
