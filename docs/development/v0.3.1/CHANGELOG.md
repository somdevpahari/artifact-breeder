# v0.3.1 changelog

- Added bounded SimulationTrace observation with SI body/joint/contact records, explicit command timestamps, event caps, omission counts and focused sampling. Added matched-time trace comparisons without interpolation.
- Added nominal trajectory JSON export in an isolated inline worker. Selection changes cancel obsolete trace work. Existing population workers remain separate.
- Corrected numerical-agreement validity checks to reject non-finite or negative gap/penetration evidence. Added regression coverage.
- Replaced unsupported chaos, universal reliability and solver-created-energy assertions with narrower descriptions of the measured evidence.
- Added controlled solver, timestep, warm-start, block-solve, position-iteration, TOI, lift and motor-control probes; focused divergence windows; identical-history branch interventions; and a measured adaptive cost audit.
- Preserved simulator dynamics, motor commands, fitness, optimizer, save formats, Planck version and v0.3 raw evidence.
- Added eight unit/regression tests and one browser regression; 142 tests pass, full browser launch remains host-blocked.
- Fixed source packaging to derive the release filename from package.json and avoid overwriting the original v0.3 archive. Archive paths are passed as process arguments.
- Added reproducible reports, plots, evidence checksums and milestone records. The offline bundle remains self-contained.
