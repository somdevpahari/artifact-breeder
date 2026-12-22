# Experiment log

## A01 — baseline reproduction (2026-11-18 KST)
Question: does current runtime reproduce v0.3? Source: v0.3-baseline. Commands: `npm ci`, `npm test`, `npm run build`, `npm run test:e2e -- --max-failures=1`, selected deterministic benchmarks. Status pending; logs in release-v031/baseline.

A01 result: 134/134 tests passed; build passed; 32/32 full metrics exactly reproduced (`node --import tsx scripts/verify-v031.ts`). Standard browser channel missing; `npm run test:e2e -- --config playwright.host.config.ts --max-failures=1` failed at process-singleton socket creation. No browser assertions executed.

## D01 — paired controlled traces
Question: when do iteration/timestep/contact variants diverge? Four legacy panel organisms; settings and interventions serialized by scripts/diagnose-v031.ts; 4+10 seconds, no RNG, 60Hz sampling. Command `node --import tsx scripts/diagnose-v031.ts`. Running, raw gzip JSON in release-v031/diagnosis.

Instrumentation check: seven new tests pass. Initial typecheck detected accidental collision with existing diagnostics module; legacy file restored byte-for-byte, new module renamed trace.ts, then typecheck passed. The initial failure log is retained. No physics data were affected.

D01 completed: 52 full runs, no DQ or trace truncation. D02: `node --import tsx scripts/focus-v031.ts` (8 runs), then `node --import tsx scripts/focus-v031.ts --early-b3` (2 runs). B3 initial focus [4,6] s did not include first divergence; retained, supplemented by [0.2,0.5] s. All original traces kept.

D03: `node --import tsx scripts/branch-v031.ts`, 12 branches. Identical observed prefix states asserted before switching iterations; short branches isolate local iteration response without resetting warm-start history. B/B2 256/512 next-step position differences 0 and 5.6e-17 m; after 80 ms ~4.2e-8 and 4.5e-6 m. Full-history separation cannot be attributed to a large local failure at those selected branch steps.

C01: `node --import tsx scripts/cost-audit-v031.ts`, six 192-proxy-budget searches (seeds 11,101; single,robust,adaptive). All six champion records and evaluation counts match original v0.3 exactly. CPU and per-condition counts saved in cost-audit.json. Seed 101 chosen because it was the prior adaptive exception; this is an explanatory audit, not fresh unbiased efficacy validation.


R01 — release verification: two final production builds have identical SHA-256 a69787d663c44980c58546ceb4916d63616d2007fef3de43ee36c5fc0ce1de7e. Full unit suite: 142 passed. Final browser runner: 1 launch failure, 27 tests unrun. Supported-browser observations and the single nominal Node/browser pair are detailed in TEST_RESULTS.md. Later number-field typing, new-candidate evaluation, archive save/reload and archive view succeeded. These are observations, not newly counted automated tests.
