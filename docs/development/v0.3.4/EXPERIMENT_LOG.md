# Experiment log

A · Ran the unchanged scripts/events/run.sh with AB_EVENT_DIR pointing to an empty directory, then scripts/events/verify.mjs. All 55 outputs match. Ran scripts/events/baseline.sh in a separate empty AB_EVIDENCE_DIR. The eight paired stock/observed digests and historical files matched. Both application builds match the archived HTML.

B/C · Frozen protocol in SPECIFICATION.md. Synthetic trajectories cover identical paths, frame offsets, drift, transient and sustained crossings, wrapped angles, substitutions, simultaneous and time-shifted contacts, false endpoint agreement, unequal sample rates, incomplete evidence and disqualification. Software tests use a deterministic biped. No seed was drawn during the panel.

D/E · scripts/reliability/study.mjs ran 58 deterministic worlds and 58 pair comparisons. All have four seconds of settling and ten seconds of scored motion. For the four primary iteration/timestep contrasts, the controller is held on the 960 Hz clock on both sides. The five physical probes and three historical compound holdouts are recorded separately. B2/B3 each add three numerical controls. Raw trajectories and all per-genome inputs are stored with the study. The confirmatory study uses a separate empty directory.

E · scripts/reliability/threshold.mjs bracketed B2's named cap across five rates from 960 to 15360 Hz with the motors at zero speed for the first two steps. Both the free-flight and initially loaded cases were measured. Each sampled height, impulse and bracket is saved in threshold.json. The v0.3.3 donor-command replay was reproduced during the baseline stage.

G/H · scripts/reliability/overhead.mjs timed two counterbalanced stock/recorded runs per genome. Independent stock replays compared all 1,681 stored frames per genome. scripts/reliability/resolution.mjs thinned states to 60 and 30 Hz after the primary analysis and aggregated load by anatomical fixture. These are sensitivity checks. No thresholds were fitted and no evolution was run.

I/J · TypeScript production build, UI header/export checks and Node worker-payload tests ran on the standalone bundle. Playwright's default Chrome was absent. System Chromium failed to create a socket before the first assertion. Exact launch output is in release-v034/browser-final-*.log. No full browser or file-URL pass is claimed.

E follow-up · Four additional B3 worlds used 1920 Hz physics and 256 or 512 velocity sweeps at each of two feedback clocks. scripts/reliability/b3-clock.mjs independently held the coarse commands and checked endpoints against the stored native and held-clock histories. Every-tick peak separation measured 0.10195738 m (1920 Hz feedback) and 0.04305012 m (960 Hz feedback). Two executions produced the same compressed bytes. All 26,881 per-tick errors from each comparison are preserved in b3-clock.json.gz.

J repeat · On resuming the session, both Playwright configurations and the disconnected file-URL launcher were attempted again. The same launch boundaries persisted. Raw output is in browser-resume-*.log.
