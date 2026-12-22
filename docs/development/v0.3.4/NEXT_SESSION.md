# Reproduce and continue

Use Node 24.22.3, Planck.js 1.4.2 and the included package lock. The source ZIP contains dist/index.html and the complete evidence. From the repository root run the following commands. Choose new paths for research outputs. Source installation requires access to the locked packages or a populated cache.

    npm ci
    npm test
    npm run test:forensics
    npm run test:events
    npm run build
    node --import tsx scripts/events/check-build.mjs
    node --import tsx scripts/reliability/bundle-check.mjs
    node --import tsx scripts/reliability/study.mjs ../study-v034-a
    node --import tsx scripts/reliability/study.mjs ../study-v034-b
    node --import tsx scripts/reliability/threshold.mjs ../threshold-v034.json
    node --import tsx scripts/reliability/verify.mjs ../study-v034-a ../threshold-v034.json ../audit-v034.json ../study-v034-b
    node --import tsx scripts/reliability/resolution.mjs ../study-v034-a ../resolution-v034.json
    node --import tsx scripts/reliability/b3-clock.mjs ../study-v034-a ../b3-clock-v034.json.gz
    node --import tsx scripts/reliability/overhead.mjs ../recorder-cost-v034.json
    python3 scripts/reliability/report.py
    sha256sum -c release-v034/SHA256SUMS

report.py reads the archived outputs by default. Use --evidence for another evidence root with the same file layout, including the costs, resolution analysis and audit. It requires Python 3, NumPy, matplotlib and Pandoc. CPU and wall measurements vary. The deterministic .json.gz files can be compared directly. The threshold and analysis scripts refuse to overwrite prior evidence.

## Historical reference

Restore C0 using checkpoints/restore.py from the extracted source. From the restored project run the v0.3.3 commands in its NEXT_SESSION.md. The baseline primary and instrumentation drivers require separate empty directories. Verification logs, release hashes and the B2/B3 inputs are in release-v034/baseline and release-v033.

## Browser verification

From a host with Chrome installed and local sockets available, run npm run build and npm run test:e2e. With a system Chromium executable, set PW_SYSTEM_CHROMIUM to its absolute path and run npm run test:e2e -- --config scripts/reliability/playwright.system.ts. To check the offline file separately, run node scripts/reliability/offline-smoke.mjs using the same environment variable. The local automated suite has 30 cases, including two reliability UI regressions.

## Next experiments

1. For B3, the two-rate feedback control now isolates the 10.196 cm versus 4.305 cm all-tick peaks at fixed 1920 Hz physics. Locate the first disagreement between commanded speeds and replay a common command donor across that short interval. Test whether the later change in limb error persists.
2. For B2's nominal start, track the loaded-cap identity and per-step impulses through its next activation at 960 and 1920 Hz. Test whether a one-step discrepancy is merged into the same matched episode. Keep B as the case where body separation precedes the material event landmark.
3. Run the full browser suite and disconnected file-URL test on a supported host. Record OS, browser version and the hash of dist/index.html.
4. Evaluate transfer on a prospectively sampled population with unseen seeds and holdouts. Predeclare a minimum useful locomotion requirement, a screening rule and equal worker CPU budgets. Count rejected useful movers, promotions, validation overhead and overshoot before considering an optimizer change.
