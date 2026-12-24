# Phase 2 results

The study ran on the author's computer on 23 December 2026 and is complete: 200 machines, 54,080 runs, none crashed or disqualified. Both verdicts are **undecided**. The simulator settings do change verdicts, but the study cannot say whether by less or more than 5 points.

| Verdict | Caused by settings | 95% interval | Label |
|---|---|---|---|
| Keeps at least 90% of its claim | 5.9 points | 3.5 to 8.7 | undecided |
| Crosses the 0.14 m step | 4.3 points | 3.2 to 5.5 | undecided |

![Extra disagreement caused by the settings, and the pass rates of every machine at the coarse and the fine setting](phase2-result.png)

*(a) Extra disagreement caused by the settings, with 95% intervals over machines. 200 machines unless noted. (b, c) Pass rates of the same 200 machines at 240/64 and at 1920/512, from 20 runs each in b and 32 in c. Larger marks stand for more machines. Marks off the diagonal are machines whose pass rate changed.*

- [phase2-report.md](phase2-report.md) and [phase2-result.json](phase2-result.json) are the program's own output, unchanged. The figure was drawn afterwards from the result file.
- **Repeated elsewhere, as planned.** A second computer with another Node version evolved 73 of the machines again and repeated 100 runs drawn in advance. All of them matched exactly.
- **Checked again after the analysis.** Every estimate and interval was recomputed with separate code, and both labels stayed the same. The pass counts of 19 machines were replayed from their seeds (1,200 runs), including the ten with the largest estimates for the first verdict. All of them matched.

## How to read it

- **Undecided does not mean small.** The step result misses "small" narrowly, at 5.5 against the limit of 5. No machines are added to change that, because the [protocol](../PROTOCOL.md) rules it out.
- **Most disagreement is repeat noise.** Repeats at one setting explain 62% of the disagreement for the first verdict and 77% for the second.
- **1920/512 is a reference, not the truth.** Its comparison with 3840/1024 used only the first 40 machines.

These points were noticed in the results and were not planned in the protocol:

- Four machines passed the first verdict in all 20 runs at 240/64 and in none at 1920/512.
- On the step, the average pass rate is 56.4% at both settings, yet 67 machines did better at 1920/512, 67 did worse and 66 did the same.
- The first 40 machines had a smaller effect on the first verdict than the other 160 (1.3 against 7.1 points). So the comparison of 1920/512 with 3840/1024 may look calmer than it would for all 200.

The raw runs are not in this repository. They are kept by the author for the data archive.
