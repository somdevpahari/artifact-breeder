# Artifact Breeder 0.3.0

- Added adaptive staged validation alongside single-run and existing robust modes. Fully validated champions; explicit partial-score upper bounds; deterministic result-order handling and partial save/resume.
- Added a numerical refinement ladder with symmetric disagreement detection, separate from mechanical probes and holdouts.
- Added rigid spawn orientation, rough-terrain phase/flat-radius and ground restitution configuration, with compatibility defaults.
- Fixed the new orientation probe across Planck angle wraps by constructing joints after rotating the initial pose; regression-tested and affected measurements rerun.
- Added mechanical checks for ±1° tilt, ±20% ground friction, alternate terrain and slight restitution; three independent mechanical holdouts.
- Added export of the exact diagnostic suite, settings, genomes and completed results.
- Fixed settling-speed measurement (full 2D COM plus whole-body RMS motion), polygon-ground diagnostic geometry, and DQ ranking when valid fitness falls below the −100 sentinel.
- Added anchor-velocity mismatch diagnostics; narrowed energy and convergence claims to what is actually measured.
- Added controlled 714-run physics/mechanics study, eight-seed three-policy compute-capped comparison, raw JSON, reproducible report generator and scientific plots.
- Preserved Planck 1.4.2, inline Web Workers, single-file offline build, version-1 genomes and v0.1/v0.2 experiment loading. New experiment files use format 3.
- Default physics remain a nominal screening configuration. No claim that 64 or 256 iterations guarantees convergence. No physical hardware validation.

See `TEST_RESULTS.md` for what actually ran, including the browser-suite environment blocker. See `EVOLUTION_COMPARISON.md` for measured performance rather than an assumed adaptive speedup.
