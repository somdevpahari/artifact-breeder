# Recovery and cost accounting (dev.24)

## What happened

The dev.24 execution session started at about 06:11 KST on 2 December 2026, under the independent reviewer's activation authorization of that time (cited in `release-v035-dev24/activation.json`). It restored Node.js 24.22.3 from nodejs.org, installed the locked dependencies offline, froze the source at 06:31:16, ran the preflight (78 JavaScript and 31 Python checks), published the activation record, and then claimed, executed, settled and published all 44 slots in roster order between 06:33 and 06:36:58. Each world archive was read back before the next claim was admitted. A first-pass cross-world assessment and a summary figure followed at 06:39 to 06:40. The session then ended before closure: no report, handoff, final release or delivered-copy replay was produced, and nothing records why it ended.

The working tree, the restored runtime and the hosted evidence persisted. A new session received the same authorization at 13:40 KST, found the hosted evidence folder `artifact-breeder-dev24-evidence` (91 archives, 550,013,066 bytes) and treated the run as a recovery, following the dev.21 precedent: read the delivered manifests, never repeat a slot. No slot was claimed or dispatched in the recovery session, and no mechanical world was integrated.

## Recovery checks

`scripts/dev24-review/recovery_audit.py` (record: `release-v035-dev24/recovery/recovery-audit.json`) re-read every hosted archive about seven hours after publication and passed all 19 checks:

- 3 control archives, 44 claim archives and 44 world archives present; their bytes equal every recorded publication and readback hash, and the interrupted session's local delivery copies.
- Every per-world manifest verifies; every hosted world packet equals the working-tree world folder.
- Claim chain: roster order, cumulative claim archive, dispatch record and worker receipt agree for all 44 slots; all 44 workers returned 0; the cost ledger records exactly 44 worker dispatches.
- Order: freeze, preflight, activation, then for every slot claim publication, worker, world publication and only then the next claim (no violations).
- G0: slots 01 and 02 reproduce dev.21 `d0-g3-05-B` and `d0-g4-02-B` (endpoints, counts, points, sparse) by complete SHA-256; `activation.json` bound all eight complete hashes before dispatch.
- Freeze: the frozen archive matches its `freeze.sha256`, and no frozen file changed afterwards. Production `src/core`, `package.json` and `package-lock.json` in the execution tree are identical to the v0.3.4 source.
- No unallocated stepping: the scratch "synthetic world" reuses the archived dev.21 arrays byte for byte, and the two worker dry runs recorded only the initial endpoint with zero steps.
- Runtime: the restored tarball matches its SHASUMS256 entry, and the preflight-recorded binary hash (a7ec1b37…ac01) equals the binary on disk.

Independent re-analysis (`scripts/dev24-review/independent_e1.py`, outputs in `release-v035-dev24/analysis/`) recomputed every outcome without the E1 analyzer. The unmodified dev.21 analyzer, run on copies translated by −(x_o − 2.00) m, reproduced all 44 stored AB21-M results. An independent E1-T implementation reproduced all 44 stored E1-T classes and support counts. Recorded command holds are exact at two steps per tick (960 Hz) and four (1920 Hz) in every world. Every R world without an applied offset is byte-identical to its O twin.

## Findings

- `scripts/e1/assess_e1.py`, the interrupted session's cross-world assessment, was written after the freeze. Its readings agree with the independent re-analysis, which replaces it as the analysis of record.
- The hosted-capacity check read the filestore mount's reported free space (a nominal 1 PiB), not an authoritative quota.
- Readback during execution went through an rclone mount that may serve recently written files from a local cache. The recovery re-read all 91 hosted files hours later, which is stronger evidence, but still through the mount.
- The recovery session restored a second Node.js 24.22.3 build (conda-forge, binary 019a9e27…96ea), installed the locked dependencies from the supplied cache, and re-ran the dev.21 non-stepping preflight, whose output was byte-identical to the archived `nonstepping.json`. This runtime executed no world and no E1 code. An attempt to fetch the npm-registry Node binary was refused by a permission check, and no JavaScript was needed for recovery.
- No independently held offline copy is confirmed.
- The evidence host refuses files of 499 MiB or more. A first attempt to publish the supplement as one 549,572,930-byte archive stopped at 523,239,424 bytes and left a truncated file under the name `artifact-breeder-v0.3.5-dev.24-reactive-encounter.zip`; it was left untouched, is recorded in the delivery ledger, and is not part of the release, which is published as seven archives.

## Cost ledger

| Account | Interrupted session (measured) | Recovery (measured) | Ceiling |
|---|---|---|---|
| Worker CPU (44 worlds) | 87.35 s; largest 2.98 s CPU, 2.38 s wall | 0 | 3,120 s; per world 60 s (960 Hz), 120 s (1920 Hz) |
| First-pass analysis CPU | 118.09 s | 224.24 s (independent re-analysis 111.11 s, repeated once after a comparison-type fix 111.81 s; readings and figure 1.32 s) | 600 s (342.33 s used) |
| Preflight and administration CPU | 112.95 s (freeze, preflight 111.36 s, 91 publications) | 71.13 s (first audit attempt charged at its 68.10 s wall, CPU unmeasured; audit 3.03 s) | 540 s conservative charge (184.08 s measured) |
| Delivered-copy replay CPU | not run | pre-delivery replay test 118.58 s (child processes 117.4 s, parent 1.2 s); delivered-copy replay in the external receipt | 600 s |
| Measured wall in ledgers | 300.17 s | about 301 s (audit 75.7 s, re-analysis 224.3 s, readings and figure) | 10,000 s active |

Charged CPU before the delivered-copy replay is 87.35 + 342.33 + 540 (conservative administration charge) + 118.58 (pre-delivery replay test) = 1,088.26 s of the 5,000 s ceiling. The replay and final publication costs are recorded in the external delivered-copy receipt, which follows this document. Development time before the freeze, the npm installation and the recovery session's runtime checks were not individually metered; the conservative administration charge covers them. Zero new physical draws, 698,880 integration steps (as reserved), concurrency one, zero evolutionary searches.

Worst-case observation size, as reserved: 62,053,888 bytes per 960 Hz world and 121,001,728 bytes per 1920 Hz world. Observed raw arrays per world (including the reflex log): 10,656,888 to 11,095,744 bytes at 960 Hz and 18,639,176 to 19,405,304 bytes at 1920 Hz; the whole supplement tree is 548,888,907 bytes before its manifest and documents were finalized. Local staging free at recovery: 26.7 GB (at least 16 GiB required).
