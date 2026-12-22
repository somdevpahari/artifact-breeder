# v0.3.1 project state

C03, 2026-11-18 KST: implementation and bounded investigation complete; release packaging/publication is the final delivery step. v0.3-baseline remains ac10a8002b263d7508029e968c5b8980830cb3a7. Original v0.2 and v0.3 archives are included unchanged under baseline/; release-v03 is unchanged.

Current software: SimulationTrace observer, independent worker trajectory export, invalid-evidence rejection and narrower scientific wording. Physics, motor controller, optimizer and save formats are unchanged. 142 unit tests passed. TypeScript/build passed; two final HTML hashes match. Supported-browser checks covered worker evaluation, adaptive generation, replay, all 21 integrity runs, trajectory export, editing and archive persistence. The full 28-test browser suite is blocked before application assertions by host Chromium launch restrictions.

Completed evidence: 32 baseline metric-object reproductions; 52 controlled full-run traces; 10 focused full runs; 12 identical-prefix short branches; six original-policy cost searches with exactly reproduced champions. Raw evidence is in release-v031, reports in this directory. The report distinguishes current measurements from the retained v0.3 mechanical/evolution results.

Unresolved research: B/B2 sensitivity, internal solver residuals/conditioning, physical versus model-induced sensitivity, sensitive-organism cross-runtime comparison, independent mechanical model validation and a statistically informative CPU-matched optimization comparison. Adaptive remains experimental. No physical validation or general convergence is claimed.

Start with RELEASE_SUMMARY.md and NEXT_SESSION.md only if further development is requested. The current release is usable; future research does not require discarding or rebuilding it.
