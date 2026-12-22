# Verification

| Check | Result | Evidence |
|---|---|---|
| Recovered application, before research edits | 142 of 142 unit tests passed | baseline-unit.log |
| Final application | 142 of 142 unit tests passed, TypeScript and Vite production build succeeded | unit-final.log, build.log |
| New projected-residual and scoped reliability tests | 5 of 5 passed | research-tests.log |
| Stock and observed engines | All 8 full trajectory pairs matched on the per-step SHA-256, final evaluation, prior 60 Hz trajectories and prior contact-event sequence | stock-*, observed-*, gate-*.log |
| Guarded invalid evaluation | Stock and observer matched on the first-step B2 disqualification | guard-stock.json, guard-observed.json |
| Historical v0.3.1 evidence | All 100 entries in the original manifest passed verification | release-v031/SHA256SUMS |
| Initial investigation build | SHA-256 a69787d663c44980c58546ceb4916d63616d2007fef3de43ee36c5fc0ce1de7e, byte-identical to the delivered v0.3.1 HTML | build.sha256 |
| Playwright, configured Chrome | Failed at browser launch before the first assertion. 27 further tests did not run | browser-standard.log |
| Playwright, system Chromium | Failed at process-singleton socket creation before the first assertion. 27 further tests did not run | browser-system.log |

Paths without a directory refer to release-v032. The browser suite was attempted against the recovered production build. The initial investigation bundle was byte-identical to v0.3.1. The configured Chrome installation was absent at /opt/google/chrome/chrome. System Chromium emitted `FATAL:chrome/browser/process_singleton_posix.cc:297] Check failed: . socket() failed: Operation not permitted (1)`. Both original launch logs are included.

A second execution reproduced all 67 primary experiment data files byte for byte, including compressed records, in this runtime. independent-repeat.json contains both sets of hashes.

## Offline version-label correction

The corrected offline build reports v0.3.2 in the header, Method heading and export metadata. Two production builds yielded SHA-256 4be1cbcf6ff3bf8ddb1378982c4bfe9f3a4943d3d2cf0432451ef38715daa2a3. A focused DOM harness executed the compiled header method from the delivered HTML and read the rendered label. An export check read appVersion 0.3.2 from an actual genome export. All 142 application tests and five forensics tests passed. A direct file-URL Chromium attempt remained blocked at process-singleton socket creation before page load. The full browser suite remains outstanding.

## Checks in an available interactive browser

On the hosted production application, four evaluation workers populated 16 organisms and completed a generation. The generation-one leader g1-08 displayed 6.32 m. Trajectory export produced 841 samples and zero dropped samples. The first cancellation attempt completed before the target changed. Repeating the request and promptly switching to g1-06 restored the export control with no stale dialog. All 21 Integrity entries completed. After downloading the experiment, advancing to generation two and reloading the downloaded file, the application restored generation one, 16 organisms, the same leader and distance, and four workers. These observations cover specific interaction paths. Genome editing, persistent archive across a browser restart and disconnected file-URL execution were not independently exercised in this milestone. The full automated browser suite remains outstanding.

## Reproduce

From the extracted project root on a supported Linux host with Node 24, npm, Chrome and local loopback sockets available:

    npm ci
    npm test
    npm run test:forensics
    npm run build
    npm run test:e2e

For a Playwright-installed Chromium, use PW_CHANNEL=chromium npm run test:e2e after installing the matching browser. The default config starts its preview server. The system-executable diagnostic config requires a separately running preview on port 4173.
