# Phase 2 result

All rates are in points (per 100). Settings are written as rate/iterations. The main comparison is 240/64 against 1920/512, and the smallest effect that matters is 5.0 points.

| Verdict | Label | Caused by settings | 95% interval | Disagree between settings | Disagree within a setting |
|---|---|---|---|---|---|
| Keeps at least 90% of its claim | **undecided** | 5.9 | 3.5 to 8.7 | 15.7 | 9.8 |
| Crosses the 0.14 m step | **undecided** | 4.3 | 3.2 to 5.5 | 18.4 | 14.1 |

The step height passed 53.1% of calibration runs.
Disqualified runs: 0. Crashed runs: 0.

## More on the two verdicts

- **Keeps at least 90% of its claim.** The interval is above zero, so an effect exists.
  - Share explained by repeats: 62.3% (51.4 to 74.0)
  - Survival: 89.4% pass at 240/64 and 84.5% at 1920/512, a change of -4.9 points (-8.5 to -1.6)
  - Concentration: 46 of 200 machines have an estimate above zero. The ten largest make up 67.6% of the total. Leaving out one machine gives 5.4 to 6.0
- **Crosses the 0.14 m step.** The interval is above zero, so an effect exists.
  - Share explained by repeats: 76.6% (71.3 to 81.8)
  - Survival: 56.4% pass at 240/64 and 56.4% at 1920/512, a change of 0.0 points (-1.6 to 1.6)
  - Concentration: 90 of 200 machines have an estimate above zero. The ten largest make up 37.2% of the total. Leaving out one machine gives 4.1 to 4.4

Average change in distance from 240/64 to 1920/512: -0.23 m (median -0.15 m).

Own score, out of 20 repeats at 240/64: 142 machines pass all, 43 pass half or more but not all, and 15 pass fewer than half.

## Do verdicts settle?

| Comparison | Caused by settings | 95% interval | Disagree between | Disagree within | Pass at first | Pass at second | Machines |
|---|---|---|---|---|---|---|---|
| Keeps 90%, 240/64 against 1920/512 | 5.9 | 3.5 to 8.7 | 15.7 | 9.8 | 89.4 | 84.5 | 200 |
| Keeps 90%, 480/128 against 1920/512 | 3.3 | 1.7 to 5.3 | 13.1 | 9.8 | 86.4 | 84.5 | 200 |
| Keeps 90%, 960/256 against 1920/512 | 1.0 | 0.3 to 1.8 | 10.2 | 9.3 | 85.1 | 84.5 | 200 |
| Keeps 90%, 960/64 against 1920/512 | 1.8 | 0.9 to 3.0 | 10.7 | 8.9 | 84.7 | 84.5 | 200 |
| Keeps 90%, 1920/512 against 3840/1024 | 0.4 | -0.1 to 1.2 | 7.4 | 7.1 | 92.8 | 92.4 | 40 |
| Crosses the step, 240/64 against 1920/512 | 4.3 | 3.2 to 5.5 | 18.4 | 14.1 | 56.4 | 56.4 | 200 |
| Crosses the step, 480/128 against 1920/512 | 2.9 | 2.0 to 3.8 | 15.9 | 13.0 | 56.2 | 56.4 | 200 |
| Crosses the step, 960/256 against 1920/512 | 0.7 | 0.2 to 1.3 | 13.5 | 12.8 | 56.6 | 56.4 | 200 |
| Crosses the step, 960/64 against 1920/512 | 2.3 | 1.5 to 3.2 | 14.7 | 12.4 | 55.2 | 56.4 | 200 |
| Crosses the step, 1920/512 against 3840/1024 | 1.4 | 0.1 to 3.0 | 10.6 | 9.2 | 66.6 | 66.8 | 40 |

## Other limits, 240/64 against 1920/512

| Comparison | Caused by settings | 95% interval | Disagree between | Disagree within | Pass at first | Pass at second | Machines |
|---|---|---|---|---|---|---|---|
| Keeps at least 80% | 2.4 | 1.0 to 4.1 | 8.9 | 6.5 | 93.6 | 92.0 | 200 |
| Keeps at least 95% | 14.7 | 10.9 to 18.9 | 28.9 | 14.1 | 83.6 | 68.4 | 200 |
| Travels at least 5 m | 0.7 | 0.1 to 1.4 | 2.8 | 2.1 | 98.0 | 97.7 | 200 |
| Travels at least 10 m | 1.9 | 0.7 to 3.4 | 5.7 | 3.9 | 85.9 | 85.3 | 200 |
| Travels at least 15 m | 4.0 | 2.0 to 6.3 | 10.2 | 6.2 | 53.0 | 54.0 | 200 |
