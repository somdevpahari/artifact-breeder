# Verification results

| Check | Result |
| --- | --- |
| Application and diagnostic unit suite | 157/157 in 9 files, including 15 v0.3.4 regression cases |
| Pinned-engine forensics tests | 5/5 |
| Historical event tests | 6/6 |
| Recovered v0.3.3 | All 55 primary compressed outputs and eight stock/observed solver run pairs reproduced. The historical HTML matched two independent baseline builds. |
| v0.3.4 panel | 58 valid worlds, 58 paired reports, all 63 deterministic panel files byte-identical in an independent execution. Process timings are excluded from equality checks. |
| Additional controls | B2 onset brackets, downsampling analysis and four additional B3 clock-control runs reproduced byte for byte. |
| Recorder noninterference | Exact agreement against four separate stock replays at 1,681 sampled states per organism and in all four final evaluations. |
| Compiled offline worker | Compiled payload and TypeScript runner produced equal evidence in the Node message-port adapter. Invalid requests and termination passed. The compiled header and export reported v0.3.4. |
| Production rebuild | Two builds produced the same SHA-256, 77683aac05ab8e994ecb8488df9e871e3420ad5420ffb42fa76ccfd36d4c6218. |
| Full browser suite | Blocked at browser launch. One launch failure and 29 unrun cases in each configuration. Zero browser assertions were reached. |
| Disconnected file-URL browser | System Chromium failed at launch. Offline interaction in a browser remains unverified. |

Configured Chrome was absent at /opt/google/chrome/chrome. System Chromium reported “socket() failed: Operation not permitted (1)”. Reattempting both configurations on resumption yielded the same errors. The suite used --max-failures=1. See release-v034/browser-final-*.log and browser-resume-*.log for full output. NEXT_SESSION.md gives workstation commands. The first Node adapter run failed because its document stub lacked getElementById. Correcting the stub exercised the actual compiled worker successfully. The failed adapter log is included. No browser assertion was substituted with an adapter check.

A clean extraction of the v0.3.4-evidence Git tree passed all 168 software tests and the compiled worker check, and produced the identical offline HTML. Installing the dependencies from the host's offline npm cache failed because it lacked a package. For the clean-tree rebuild the test used the already-installed dependencies from the working repository with the same package lock. This verifies a build with those dependencies. A fresh offline dependency installation remains unverified. The full output is in release-v034/clean-rebuild.log.
