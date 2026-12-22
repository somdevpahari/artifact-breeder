# Artifact Breeder v0.3.1 — evidence before further optimization

Released from the existing v0.3 code on 2026-11-18 KST. This is a diagnostic and reliability update, retaining the playable arena, genome editing, archive, offline build, worker evaluation and three evolutionary scoring modes. The v0.2 and v0.3 source archives are preserved under baseline/. The original v0.3 reports and raw experiments remain unchanged.

New capabilities: a bounded trajectory observer, worker-based trajectory JSON export, controlled solver/contact investigation, and rejection of invalid numerical evidence. No physics engine, controller, fitness or evolutionary algorithm change was justified by the new measurements.

| Evidence | Result |
|---|---|
| Baseline tests | 134 passed before edits |
| Final unit/integration tests | 142 passed in 8 files |
| Baseline reproduction | 32 complete metric objects matched exactly |
| Controlled full runs | 52 completed, no disqualification or trace truncation |
| Focused full runs | 10 completed, including the retained and earlier B3 windows |
| Identical-history branches | 12 short interventions completed |
| Evolution cost audit | 6 searches; original champions and run counts reproduced exactly |
| Repeated production builds | Identical SHA-256 |
| Supported-browser checks | Workers, adaptive generation, replay, integrity, trajectory export, editing and archive persistence observed |
| Full automated browser suite | Blocked at browser launch; not a passing suite |

The central finding is that small joint gaps and close final displacement do not establish trajectory convergence. B and B2 remain sensitive to numerical settings. Branching from identical histories produces nearly identical next steps at selected B/B2 states, so the full-history discrepancy is not evidence of a large local iteration error at those particular states. Contact changes, servo saturation and history-dependent amplification deserve further investigation; physical chaos and solver conditioning were not established.

Adaptive validation still has no demonstrated CPU advantage. The new two-seed audit explains some costs but is not an independent efficacy comparison. The original v0.3 eight-seed comparison and independent mechanical holdouts remain included; they were not retuned or presented as new runs.

Open dist/index.html to use the self-contained build. In Integrity, Export trajectory records the selected organism at the current nominal settings in a separate worker. The script harness provides finer focused windows. Read INVESTIGATION_REPORT.md, ADAPTIVE_AUDIT.md and TEST_RESULTS.md for methods, numerical results and limits.
