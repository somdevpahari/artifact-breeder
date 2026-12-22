# Automated tests and verification limits

## Executed successfully

Baseline: npm ci, 134 existing tests, TypeScript and production build. Environment: Node v24.22.3, Planck 1.4.2. Final: 142 tests in 8 files passed; logs are release-v031/unit-final.log. A targeted 39-test subset also passed in release-v031/regression.log. The eight added tests cover observer noninterference, time/command alignment, copied contact events and impulses, bounded storage, focused windows, disqualification, matched-time comparisons, invalid recorder options and invalid numerical evidence (some cases share a test).

The 32 baseline metric objects matched the stored v0.3 results exactly. Eight traced full-run metric objects also exactly matched the corresponding original untraced metrics. Observer overhead is not included in claims of evolutionary efficiency. Six cost-audit searches reproduced their original champion records and simulation counts.

Two final production builds have identical SHA-256:

```
a69787d663c44980c58546ceb4916d63616d2007fef3de43ee36c5fc0ce1de7e  dist/index.html
```

Logs: build-release.log, build-repeat.log and their .sha256 files. No runtime dependency was added. The HTML embeds styles, fonts and workers. The release archive includes the lockfile, tests, scripts, raw evidence and original baselines; node_modules and transient Playwright output are excluded.

## Browser suite: blocked, not passed

The standard Playwright launch could not find /opt/google/chrome/chrome. The existing host-specific configuration using /usr/bin/chromium also failed: process_singleton_posix.cc reported socket() failed: Operation not permitted, followed by SIGABRT. Final attempt discovered 28 tests, failed the first at launch and left 27 unrun. This is an environment failure before application assertions, not 28 successful tests. Logs are retained in release-v031/baseline/ and release-v031/browser-final.log. No sandbox bypass was used.

A trajectory-worker browser regression was added but could not execute under that runner. The other tests are retained for a host that can launch Chromium. A complete disconnected file:// regression, browser save/load round trip, and broader multi-browser comparison remain unverified in this session.

## Supported-browser observations

Targeted checks on the built HTML served through the managed preview succeeded: the random population evaluated with four workers; adaptive mode reached generation 1 with four validated leaders; selected g1-08 replay showed the same rounded 6.32 m; all 21 integrity conditions completed; trajectory export returned 841 samples, 121 events and zero dropped records for seed 1 g0-07. These are workflow observations, not a substitute for the automated suite.

A typed chassis-length change from the seed-1 g0-07 editor to 1.60 m produced a new g0-16 candidate, fitness 1.35 and 1.22 m. Saving it as v031 editor smoke, reloading, and selecting View in arena confirmed local archive persistence and restoration with the saved simulation settings. Programmatic number-field fill did not commit the change in this browser adapter; ordinary typing plus Tab did. No application change was made for that automation limitation.

One nominal Node/browser comparison used the same genome (JSON fingerprint FNV-1a32 b5b3fb1d). Browser distance was 4.489009005398284 m; Node distance was 4.489009004614192 m, a difference of 7.84e-10 m. Motor-work difference was -3.89e-8 J. Both had 3360 steps, 14 s and 57 contact-begin events. The browser observations are transcribed in cross-runtime-browser-observation.json; Node metrics and genome are in cross-runtime-node.json. Browser engine/version was not recorded. This single insensitive pairing is not a bitwise or cross-browser guarantee; sensitive B/B2 comparisons remain outstanding.

## Failures corrected during development

An initial filename collision replaced the legacy diagnostics module during development; TypeScript caught missing exports. It was restored before introducing the separate trace.ts module. A focus-script array needed an explicit SimulationTrace[] type; the failed build log is preserved as build-script-type-error.log and subsequent builds pass. Neither failure changed collected physics results.

Historical test descriptions sometimes retain stronger wording about convergence. Their assertions are regression checks at specific settings; interpret them within the narrower claims of the current investigation report.
