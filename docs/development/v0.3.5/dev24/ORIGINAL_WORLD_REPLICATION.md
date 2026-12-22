# Original-world replication (gate G0)

Provenance: drafted by the dev.24 execution session at 06:41 KST on 2 December 2026, shortly before that session ended without closure; reviewed during recovery against the recovered evidence and the independent re-analysis (`RECOVERY_AND_COST.md`), with which every value below agrees.

Slots 01 (`01-e1-g3-05-O-k0-B960`) and 02 (`02-e1-g4-02-O-k0-B960`) used the unmodified dev.21 constructor, the dev.21 draw-0 doubles, 960 Hz, 256 velocity iterations and the open-loop controller with the reflex wrapper installed in shadow mode. Slot 01 also ran the observer in passive-comparison mode, as dev.21's first world did. Their raw arrays reproduce the archived dev.21 `d0-g3-05-B` and `d0-g4-02-B` arrays byte for byte (complete SHA-256, bound in `activation.json` before dispatch):

| Design | endpoints.f64 | counts.u16 | points.bin | sparse.f64 |
|---|---|---|---|---|
| G3-05 | bd4b8fbf8e73ae0d62dbaa254d31c98c705fca70986dbb29225287d7daa55ae4 | fa0ad2aafb8c7f137cb76aa93697e4eed8bb4cee034d3ce613f4fb4ad81c9126 | 7ef6f21c888af4d3388ef7d1bc63024ad5cd6a70a7934bd0e7e78af40061d198 | c22195b7d2bbd5f898ee8b85bdf77f8af39292d1e3340b92ec632432f36a87e1 |
| G4-02 | bf5479acbabf78ba16b93573ec68648c2d5c8ba8ca375e2aee949f51461b734c | 5b31d6d22c9a7f204706093da7645bf091cf060926d5b6d02d6421c487d1a80a | f83019cad4ad00ab487544bb91ea9b504525f82c63f99a86b9e6d66d34c7c310 | 7012470e33b34dfcd87a865f7fc2f848eb230c00a2e57d5f839e9546b8a97cd3 |

This establishes that the restored runtime, the research worker, the passive observer reads and the inert shadow wrapper together reproduce the original mechanics exactly for these two worlds. The two worlds have new E1 identities; they do not replace dev.21 observation slots and are not independent environmental samples.
