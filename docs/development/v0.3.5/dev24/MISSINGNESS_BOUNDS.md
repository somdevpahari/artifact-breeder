# Missingness bounds

Method (frozen in `E1_IMPLEMENTATION_AMENDMENT.md` section 7): each primary world is S (eligible E1-T PASS), F (eligible E1-T FAIL) or free (any other class). All 2^u completions of the u free worlds are enumerated jointly, respecting matched placement pairs, and the frozen gain, regression, concordant-success and concordant-failure criteria are evaluated on each completion. A categorical reading requires the same result in every completion and at least 6 of 8 determinate pairs. The same procedure is applied to AB21-M.

Observed: of 44 scheduled worlds, 44 completed, 44 are scientifically eligible for E1-T and for AB21-M, and 44 are determinate for both outcomes. No world is missing, invalid, unresolved or flagged for suspicious motion. Every series therefore has u = 0 and exactly one admissible completion, so each reading equals its observed value.

| Series | Determinate | Free (unresolved or missing) | Admissible completions | Reading |
|---|---|---|---|---|
| Q1 g3-05/O/e1t | 8 of 8 | 0 | 1 | observed mixed |
| Q1 g3-05/O/ab21m | 8 of 8 | 0 | 1 | uniform FAIL |
| Q1 g3-05/R/e1t | 8 of 8 | 0 | 1 | observed mixed |
| Q1 g3-05/R/ab21m | 8 of 8 | 0 | 1 | uniform FAIL |
| Q1 g4-02/O/e1t | 8 of 8 | 0 | 1 | observed mixed |
| Q1 g4-02/O/ab21m | 8 of 8 | 0 | 1 | uniform FAIL |
| Q1 g4-02/R/e1t | 8 of 8 | 0 | 1 | observed mixed |
| Q1 g4-02/R/ab21m | 8 of 8 | 0 | 1 | uniform FAIL |
| Q2 e1t/g3-05 | 8 of 8 pairs | 0 | 1 | no clear signal |
| Q2 e1t/g4-02 | 8 of 8 pairs | 0 | 1 | favourable signal |
| Q2 ab21m/g3-05 | 8 of 8 pairs | 0 | 1 | no clear signal |
| Q2 ab21m/g4-02 | 8 of 8 pairs | 0 | 1 | no clear signal |

The enumeration code is `scripts/dev24-review/readings.py`; it would have produced indeterminate readings had any free world been able to reverse them. Missingness did not qualify any conclusion in this campaign. The numerical-discordance qualification (`NUMERICAL_CONCORDANCE.md`) does.
