# Artifact Breeder v0.3 — Release summary

The application continues v0.2 directly. The original archive is preserved unchanged. v0.3 adds adaptive validation, separates numerical agreement from physical sensitivity, corrects settling and terrain diagnostics, fixes DQ ranking, and exports complete diagnostic evidence. The nominal physics settings remain unchanged; fixed iteration counts are not advertised as convergence guarantees.

**Measured verification:** 117 baseline tests reproduced; 134 v0.3 tests pass; 714 controlled physics/mechanics evaluations; 24 evolutionary searches plus 96 independent holdout evaluations. The full browser suite is blocked by host launch restrictions. A supported-browser smoke check completed adaptive evolution, exact replay, all 21 diagnostic runs and evidence export.

**Main scientific finding:** evolved B3 decreases from 4.952 ± 0.141 m at nominal settings to 3.657 ± 0.028 m at 1/960 s and 256 iterations, and 3.649 ± 0.016 m at 512 iterations. Its refined iteration results agree much more closely than its nominal performance. Other cases, especially legacy champion B and evolved B2, remain unresolved and non-monotonic under refinement.

**Optimization result:** adaptive and robust validation perform similarly at the tested budget. Adaptive's mean numerical holdout is 9.712 m versus robust's 9.619 m, while mean CPU cost is 20.308 s versus 20.039 s. Single-run search reaches more generations and averages 16.670 m on the numerical holdout at a mean 22.086 CPU seconds. This supports neither a general adaptive speedup nor a universal claim that robust optimization wins. The methods share a modeled cost cap, not an exact CPU cap; the full report retains paired seeds and uncertainty.

**Status:** a working research release with more informative evidence and an experimental adaptive policy. It is not a claim that all physics problems have been solved. A deeper solver/contact investigation, larger-budget comparisons and unrestricted browser testing are the next priorities.
