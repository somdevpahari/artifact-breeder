# Artifact Breeder v0.3.4: original release notes

This is the README that came with the v0.3.4 release, kept for reference. Its `dist/`, `release-v0*/` and `baseline/*.zip` paths are not in this repository. See [EVIDENCE.md](EVIDENCE.md).

Open `dist/index.html` directly to use the standalone application. Select an organism, open **Integrity → Trajectory reliability**, choose a numerical or mechanical change, and select **Compare two runs**. Export the JSON for complete configurations, time-resolved evidence and individual agreement criteria.

The [v0.3.4 investigation](development/v0.3.4/INVESTIGATION_REPORT.md) covers the 58-world panel, predictability horizons, B2 and B3 controlled experiments and the browser verification limit. [Reproduction instructions](development/v0.3.4/NEXT_SESSION.md) and [metric definitions](development/v0.3.4/SPECIFICATION.md) accompany the raw data in `release-v034/`.

## Play

Open `dist/index.html` in a modern browser, or use the hosted release. The HTML bundles code, fonts and evaluation workers; it has no required network resources.

1. Let the initial population finish evaluating, then evolve one generation or run to a target.
2. In **Experiment**, select **Adaptive: staged validation**. Candidates are screened once and tested further while competitive. A partial score is an upper bound; a champion needs all validation runs.
3. In **Integrity**, run the 21-condition suite. Read **Numerical refinement** separately from **Mechanical perturbations** and **Independent mechanical holdouts**. The original combined screening verdict remains for continuity, but is not a convergence certificate.
4. Use **Export evidence** to save the exact genomes, settings and results. Missing rows are explicitly unevaluated.
5. Use **Export trajectory** in Integrity for bounded body/joint/contact JSON recorded by a separate worker.
6. Genome editing, arena replay, archive, geometry export and older experiment loading remain available.

The default 64 iterations, 1/240 s timestep, four-second settling time and 20 mm joint-separation rejection guard are screening settings. Some organisms remain numerically sensitive. Agreement on a finite test set is not proof of convergence, and no mechanism has been validated against hardware.

## Build and reproduce

Node 20+:

```sh
npm ci
npm run build            # type-check + self-contained dist/index.html
npm run dev              # serve the built deliverable on port 4173
npm run dev:source       # Vite source development with hot reload
npm test                 # unit/integration/regression tests
npm run test:e2e          # Playwright, Chrome installed; see test report
npm run benchmark:v03    # 714 controlled physics/mechanical evaluations
npm run compare:v03      # 8 seeds × 3 policies, ≤192 modeled run equivalents each
npm run report:v03       # Python 3 + matplotlib; regenerate reports and plots
npm run verify:v031      # 32 baseline metric-object comparisons
npm run diagnose:v031    # 52 controlled full runs with bounded traces
npm run focus:v031       # 8 focused full runs
node --import tsx scripts/focus-v031.ts --early-b3  # 2 additional early windows
npm run branch:v031      # 12 identical-history short branches
npm run cost:v031        # 6 original-policy searches with measured CPU
npm run report:v031      # Python 3 + matplotlib; current report and plot
npm run report:html:v031 # self-contained HTML investigation report
npm run package          # versioned source zip; dependencies/Git excluded
```

Benchmarks can take several minutes. Raw data are checkpointed after each organism/search. They are included, so inspecting the report does not require rerunning.

## Release evidence

- `docs/development/v0.3.3/INVESTIGATION_REPORT.md` gives the contact-boundary, controller and matched panel results.
- `release-v033/` holds raw data, independent rerun checksums and test logs. Use `npm run test:events` for the event reliability regression tests.

- `docs/development/v0.3.1/RELEASE_SUMMARY.md`: v0.3.1 release, 142 passing unit tests and browser verification limits.
- `docs/development/v0.3.1/INVESTIGATION_REPORT.md`: controlled time-resolved diagnosis and unresolved questions.
- `docs/development/v0.3.1/ADAPTIVE_AUDIT.md`: six-search cost audit, without a speedup claim.
- `docs/development/v0.3.1/TEST_RESULTS.md`, `CHANGELOG.md`, `PROJECT_STATE.md`, `TASK_LEDGER.md`, `EXPERIMENT_LOG.md`, `DECISION_LOG.md`, `CHECKPOINT_HISTORY.md` and `NEXT_SESSION.md`: verification and continuation records.
- `release-v031/`: new raw evidence and logs, with SHA256SUMS.
- `baseline/v0.3-source.zip`: immutable preceding release archive.

The following v0.3 evidence remains included and was not overwritten:

- `docs/v0.3/AUDIT_AND_DESIGN.md`: baseline, implementation decisions, compatibility and scientific limits.
- `docs/v0.3/NUMERICAL_AND_MECHANICAL_REPORT.md`: controlled convergence and physical perturbations.
- `docs/v0.3/EVOLUTION_COMPARISON.md`: equal modeled-budget comparison, actual CPU cost and held-out results.
- `docs/v0.3/TEST_RESULTS.md`: actual automated results and browser verification limits.
- `docs/v0.3/CHANGELOG.md`: release changes.
- `release-v03/`: raw run data and logs.
- `baseline/v0.2-source.zip`: immutable supplied v0.2 archive and its original documentation; `baseline/v0.1/` is also retained.

Historical v0.2 reports under `docs/` remain for provenance; their stronger reliability claims are superseded by the v0.3 reports.

## Compatibility and limitations

Genomes and archives remain version 1; new experiments use format version 3. v0.1/v0.2 experiment files load with stored results intact. The corrected DQ ordering can change subsequent selection in an extreme negative-fitness case. New diagnostics can differ from older saved diagnostics without changing trajectories. Reproducibility requires the same application version, evaluation budget and JavaScript runtime; Node/Chrome bitwise equality is not guaranteed.

Adaptive mode optimizes the same three validation conditions as robust mode. Friction, orientation and terrain holdouts are evaluated independently, not trained on. Fixed settling remains; RMS motion warns when the mechanism is not at rest. Pose-holding controls are not passive zero-torque controls. Discrete collision penetration, unresolved contact/servo sensitivity, ideal motors and the absence of self-collision remain model limitations.

Planck.js 1.4.2 (MIT), Barlow Semi Condensed and IBM Plex Mono (SIL OFL 1.1) remain bundled. No new runtime dependencies.
