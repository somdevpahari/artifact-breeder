# Stride calculation correction (versioned; dev.24)

This corrects a derived quantity in the reviewed supporting material. The original evidence is preserved unchanged: `ab_forensics.py` (SHA-256 fd4f56a7…175585) and `approach_support_and_stride.csv` remain as delivered.

## The error

`ab_forensics.approach_support()` reports `stride_last_cycle_m = (com[b] − com[c0]) · f`, where c0 and b are the endpoint rows one base period apart, ending at the first obstacle contact of any part. The two endpoints already span one period (1.0646 s of a 1.0656 s period in every archived world), so the centre-of-mass displacement between them is the stride. Multiplying by the frequency gives approximately the mean forward velocity in m/s, not a distance per cycle.

## Corrected values (dev.21 archive, unchanged recordings)

| World | Span (s) | Corrected stride (m) | Original quantity |
|---|---|---|---|
| d0-g3-05-A | 1.0646 | 0.8648 | 0.8115 |
| d0-g3-05-B | 1.0646 | 0.8363 | 0.7849 |
| d0-g3-05-C | 1.0646 | 0.8382 | 0.7866 |
| d0-g4-02-A | 1.0646 | 0.7810 | 0.7329 |
| d0-g4-02-B | 1.0646 | 0.7716 | 0.7240 |
| d0-g4-02-C | 1.0646 | 0.7325 | 0.6874 |
| d1-g3-05-A | 1.0646 | 0.8322 | 0.7810 |
| d1-g3-05-B | 1.0646 | 0.8430 | 0.7911 |
| d1-g3-05-C | 1.0646 | 0.8391 | 0.7874 |
| d1-g4-02-A | 1.0646 | 0.7893 | 0.7407 |
| d1-g4-02-B | 1.0646 | 0.7861 | 0.7377 |
| d1-g4-02-C | 1.0646 | 0.7531 | 0.7067 |

G3: 0.832 to 0.865 m. G4: 0.733 to 0.789 m. These agree with the reviewer's independent recomputation.

## Consequence for the placement-coverage statement

Under the stated planning model (arrival is a pure time shift, phase shift δ/s cycles), eight placements 0.10 m apart leave a largest circular phase gap between 0.125 and 0.19 cycles over strides 0.733 to 0.865 m, not 0.125 to 0.145 as written in the revised protocol (which used 0.69 to 0.81 m). The model remains a planning aid only. The eight placements are unchanged; actual encounter phases are measured in every world; placement is not claimed to set oscillator phase.
