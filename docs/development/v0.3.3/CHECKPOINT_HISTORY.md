# Checkpoints
C0 is the corrected v0.3.2 tag v0.3.2-corrected. C1 preserves the baseline rerun and B2 boundary map on the separate research/v0.3.3 branch.

C2 preserves the six loaded-start branch sets, four organism-specific contact interventions, B2 warm-cache/friction/dwell controls, the raw forty-run panel and executable event metrics. First-pass comparisons are retained under preliminary/ in the final release. The final comparison includes nonadjacent event-order reversals and missing-field validation.

C3 adds fixed-first-solve refinement through 8192 sweeps, open-loop donor replay at every tested height/rate, final event-order matching, report, test results and rebuilt v0.3.3 release. C0 through C3 are reproducible using checkpoints/restore.py and catalog.json.gz. The final archive adds independent rerun hashes and source checkpoint verification.
