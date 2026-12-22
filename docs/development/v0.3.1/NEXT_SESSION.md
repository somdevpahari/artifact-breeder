# Further development, if requested

The working v0.3.1 release and declared diagnostic study are complete. This file records unresolved research and the verification blocker; it is not a request to restart or redo completed milestones.

Read PROJECT_STATE.md, INVESTIGATION_REPORT.md, ADAPTIVE_AUDIT.md, TEST_RESULTS.md and the decision/experiment logs first. Preserve baseline/ archives and release-v03. Source scripts and raw traces are included; no data need to be reconstructed from prose. Keep the current release available while experimenting in a separate branch.

## Priority 1: finish reproducible browser regression

Use a host where Chromium can launch, then run npm ci, npm test, npm run build and npm run test:e2e. The existing playwright.host.config.ts is only for a compatible system Chromium. Do not work around sandbox restrictions. Verify the disconnected file:// build, worker trajectory export/cancellation, experiment save/load and archive import/export. The previous runner failed at launch, not an application assertion.

## Priority 2: identify the source of trajectory sensitivity

Predeclare targeted branch states earlier in settling and around contact changes for B/B2/B3. Add a separate instrumented Planck fork to log fixed-state velocity constraint residuals before position projection, with an exact observational-noninterference test against the pinned production engine. Avoid interpreting post-step anchor velocity as the iterative solver residual. Preserve body/contact ordering, warm-start impulses and all prefixes when changing one setting.

Distinguish discretization bias from initial-condition spread using nested refinement and small ensembles with common perturbations. Do not label a trajectory chaotic from visible divergence. Compare a compliant contact model or independent engine only with explicit model matching; changed contact physics is a model experiment, not a numerical convergence proof. Include sensitive B/B2 cross-runtime trials; the current single nominal pair is insufficient.

This solver-instrumentation and causality work would benefit from Extra High reasoning effort, as recommended during this session, because tiny accumulated differences, cached impulses, motor saturation and contact switches interact. No extra compute setting by itself resolves model uncertainty.

## Priority 3: stronger computational-efficiency comparison

After the mechanics study, predeclare CPU budgets and task-boundary overshoot accounting, more seeds, randomized/rotated method order and separate calibration/evaluation sets. Freeze independent new mechanical and numerical holdouts until after selection. Include both CPU and elapsed time, worker concurrency, candidate throughput and validation rejection counts. The current cost proxy is not elapsed CPU equality, and the two audited seeds were deliberately explanatory.

Do not promise adaptive superiority or silently change the fitness scale. A negative result is useful. Only implement a new screening rule when it has a concrete measured bottleneck and a prospective comparison.

## Reproduction commands

```
npm ci
npm test
npm run build
npm run verify:v031
npm run diagnose:v031
npm run focus:v031
node --import tsx scripts/focus-v031.ts --early-b3
npm run branch:v031
npm run cost:v031
npm run report:v031
npm run report:html:v031
npm run package
```

The experiment scripts write their existing release-v031 paths. For new protocols, make new output directories first and keep historical data immutable. No network is needed to play the supplied dist/index.html; rebuilding requires the pinned npm dependencies.
