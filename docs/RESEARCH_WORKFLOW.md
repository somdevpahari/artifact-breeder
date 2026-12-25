# Research checkpoints

Keep one protected main branch and use a short-lived branch per decision. A checkpoint is a reviewed record of one question. It does not change the version of the playable app.

## Start work

1. Start at an exact main commit. Record it and the SHA-256 of each external input. Use a branch such as `research/loaded-travel/dev26-protocol`, `research/solver/contact-audit` or `research/obstacles/rear-clearance`.
2. Commit coherent changes regularly. Before publishing, check the diff for private material, large arrays, credentials, unintended source edits and line-ending changes. Keep personal workbooks and private reviews out of Git.
3. Open a draft pull request for work under review. Include the research question, scope, baseline, checks performed, failures and limitations. Name any AI tools in line with [AI_USE.md](../AI_USE.md). State how many trials were authorized and how many actually ran.
4. Prefer independent pull requests. For dependent work, target the preceding branch until its review finishes. After merging the first change, retarget the dependent request to main, check its diff and resolve any conflicts before deleting the base branch.

## Record decisions

| Stage | Required record |
|---|---|
| Draft | Proposed protocol and admission limits. No trial authorization. |
| Accepted method | Review disposition, exact version, known limitations and evidence digest. |
| Executable freeze | Reviewed implementation, source and dependency identities, tests, immutable roster, stop rules, resource ceilings and verified restore. |
| Activation | Separate written approval naming the freeze and allowed work. Never infer activation from CI, a merge or a tag. |
| Results | Account for every slot, including failures and missing evidence. Include independent verification and a link to the preserved archive. |

After review, verify the merged tree against the accepted record. Create an annotated tag on that exact merge commit. Include the archive digest and scope in its message. Use a distinct name for each decision, for example `research/loaded-travel/dev25-r3-accepted`, `research/loaded-travel/dev26-protocol-approved` or `research/loaded-travel/dev26-freeze-01`. These are examples, not a list of approved releases. Reserve `vX.Y.Z` for verified playable releases.

Push only the intended tag. Never move a published checkpoint. Add a correction and a new tag if needed. Record the tag, merged commit, actual decision date and evidence location in the project tracker. Retire merged branches when no open request depends on them.

## Preserve the record

Keep the original bytes, a checksum manifest and two verified independent copies of research evidence. Test a clean restore before collecting new observations. Use [the evidence index](EVIDENCE.md) to point to external records, with size, SHA-256, access instructions and verification limits. Describe any unavailable files explicitly. Keep superseded findings together with their corrections. A Git tag cannot restore external data.

## Check the right things

The static check inspects the research records without loading the engine. Changes to the app, physics, dependencies, tests or unrecognized files retain the full verification jobs, including existing replay and browser checks. A research tag records a decision. No workflow starts a new research campaign.

For local review, run these commands at the repository root when the corresponding files are present.

```sh
python3 -I -B scripts/research/test_ci_scope.py
python3 -I -B docs/development/v0.3.5/dev26/r2/verify_revision.py
python3 -I -B docs/development/v0.3.5/dev26/r2/test_revision.py
python3 -I -B docs/development/v0.3.5/dev26/r3/verify_revision.py
python3 -I -B docs/development/v0.3.5/dev26/r3/test_revision.py
python3 -I -B docs/development/v0.3.5/dev26/r4/verify_revision.py
python3 -I -B docs/development/v0.3.5/dev26/r4/test_revision.py
```

The grid checker verifies the proposed design. It cannot establish mechanical feasibility. Follow [the contribution guide](../CONTRIBUTING.md) for application changes.
