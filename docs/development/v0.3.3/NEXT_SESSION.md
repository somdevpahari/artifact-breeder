# Reproduce and continue

From the extracted project root, use the pinned package lock and Node 24.22.3. The offline game opens directly from dist/index.html. Source rebuilds require installed dependencies. Run each new evidence workflow in its own empty directory.

    npm ci
    npm test
    npm run test:forensics
    npm run test:events
    npm run build
    node --import tsx scripts/events/check-build.mjs
    AB_EVIDENCE_DIR=../v032-verification bash scripts/events/baseline.sh
    AB_EVENT_DIR=../v033-new bash scripts/events/run.sh
    python3 scripts/events/report.py --evidence ../v033-new --html ../v033-report.html
    npm run test:e2e
    sha256sum -c release-v033/SHA256SUMS

The research runner first checks B2's adaptive height brackets and high-iteration first solve, then the first-loaded-step pulse, causal contact deletion and cache/friction/dwell interventions. It evaluates all four panel genomes, writes 60 Hz poses plus every-step event episodes and full-common-tick comparison maxima, and checks tolerance sensitivity. report.py reads existing outputs and requires NumPy, matplotlib and Pandoc. Baseline reproduction reads three archived inputs, each named in baseline.sh. The report labels data reused from v0.3.2. Application and diagnostic tests are separate. For a workstation with Chrome and loopback sockets available, npm run test:e2e starts the preview server automatically. The system-browser config needs a separately running npm run preview -- --host 127.0.0.1 on port 4173.

## Prioritized v0.3.4 experiments

1. At 1920 Hz, B2 cap deletion reverses the sign of the nominal first-step pulse contrast. Branch at the *next* loaded contact after the deletion and replay the same versus native speed commands. Retain the 960 Hz case as a comparator. Measure applied impulses and body states over the first several milliseconds and the endpoint, with an absent-contact sham.
2. At B2's 60 µm lift, the iteration pulse on the first loaded step has a millimetre-scale endpoint effect while deleting the following contact shifts displacement by more than a metre. Repeat with small positive and negative orientation perturbations and two fixed terrain phases. Predefine the target from the unaltered history and record negative cases.
3. B3 is a control for stable displacement with different event timing and poses. Prospectively compare support-foot impulse distribution, stance timing and failure rates on a larger unselected genome panel. Hold back seeds and terrain phases. Measure false rejection of useful movers, worker CPU, validation cost, total evaluated tasks and overshoot before changing selection.
4. Run the full Playwright suite and a disconnected file-URL launch on a workstation that supports Chromium sockets. Preserve exact launch logs, browser version and the hash of the tested artifact.

For portable checkpoint restoration see checkpoints/README.md. Restore C0 before using the older v0.3.2 checkpoint utility. Final full-run settings, data and results for this study are contained in release-v033. The source ZIP includes dist/index.html as a ready-to-open local application. The standalone HTML download contains the same bytes.

After a fresh run, use AB_EVENT_DIR=../v033-new node --import tsx scripts/events/verify.mjs for cross-experiment checks. This checks the free-flight prediction, commanded-speed controls, score identities, aligned-event calculations and momentum balance. Compiled-header checks use a DOM adapter and do not replace a full browser run.
