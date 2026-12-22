# Reproduce or extend v0.3.2

Start with INVESTIGATION_REPORT.md, SOLVER_DEFINITIONS.md and TEST_RESULTS.md. Each machine-readable observation is in release-v032. The original 100-file manifest and raw results are in release-v031. Historical browser/application outputs retain their original versions. The previous research release is v0.3.1 commit 73603f61e63fbf3fde31b106631c4824ada6de65.

## Reproduction commands

Run the following from the extracted project root. Node 24.22.3, the lockfile and Planck 1.4.2 were used. npm ci requires package access or a populated npm cache. The distributed game is self-contained.

    npm ci
    npm test
    npm run test:forensics
    npm run build
    npm run forensics -- ../repeat-v032
    python3 scripts/forensics/report.py --evidence ../repeat-v032 --docs docs/development/v0.3.2 --html ../repeat-v032-report.html
    npm run test:e2e

The orchestrator creates new raw output and rejects an occupied destination. It invokes the stock gate before the instrumented gate, then the DQ guard, every-step onsets, counterfactual activation, history-matched branches, fixed-state extensions, limit-mode and coupling probes, matched ensemble, nearby trajectories, manifold queries, contact suppression, pulse grid, identical-command replay and reliability assessment. These commands use the repository root as their working directory. Report generation requires Python 3 with NumPy and matplotlib, plus Pandoc. Archive checksums can be verified from the project root using sha256sum -c release-v032/SHA256SUMS. Restore historical source checkpoints with the utility in checkpoints/; its README describes the independent tree verification.

## Next discriminating experiments

1. Begin B2 twenty micrometres above the nominal start and branch immediately before the first actually loaded cap, using a repeated stock prefix and including contact caches. Repeat at 960 and 1920 Hz. Apply additional iterations for that step only and suppress only the implicated cap in a separate arm. This distinguishes a recurring loaded-contact mechanism from the special zero-lift spawn geometry.
2. On B, investigate the earlier manifold-feature change at step 4008 and repeat the local pulse at the first subsequent impulse-bearing change. On A and B3, select equal-magnitude local errors with different downstream responses. Record both the settling and actuation histories and retain null outcomes.
3. A has one endpoint edge outside the declared tolerance; B has sixteen. First collect complete common-time fine trajectories for A and B. Add another integration rate only at a crossing where that rate would distinguish hypotheses. A compliant-contact model requires separately specified contact parameters and is a separate mechanics experiment.
4. Complete Playwright in a host that supports Chrome and local process sockets. TEST_RESULTS.md includes the commands and omissions. Track offline file-URL and persistence checks separately.
5. Consider training a screening rule only after a prospective labeled panel measures false rejections and false acceptances on independent genomes and perturbations. Account for sequential and worker CPU time, wall time, all validation and holdout evaluations, and overshoot at task boundaries. Current evidence gives no basis for changing the optimizer.
