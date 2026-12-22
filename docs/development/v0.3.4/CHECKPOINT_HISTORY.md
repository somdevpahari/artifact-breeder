# Checkpoints

C0 is v0.3.3-investigation at 2b796ac45d84eb1f215e1c1299f4badb5c02ed46. C1 freezes the successful baseline reruns and the prespecified protocol.

C2 contains the stock-engine recorder, the paired comparison implementation, synthetic tests, worker integration, and the five-rate B2 case. The 156 application tests, 11 historical diagnostic tests and compiled worker parity check passed. The initial Node DOM adapter lacked getElementById; after adding it, the actual inline payload reproduced the TypeScript evidence and acknowledged termination. The first adapter failure is preserved.

C3 (v0.3.4-evidence) records the complete panel, duplicate-output audit, B2 and B3 controls, software and browser logs, updated diagnostics, report and offline build. The final release additionally contains a portable checkpoint catalog. Its restore utility checks each historical Git blob and allows C0 through C3 to be recovered outside the extracted tree.

| ID | Git tag | Revision |
| --- | --- | --- |
| C0 | v0.3.3-investigation | 2b796ac |
| C1 | v0.3.4-protocol | 4977ce7 |
| C2 | v0.3.4-framework | 8851dbb |
| C3 | v0.3.4-evidence | 2d04ccc |

From the final extracted project run `python3 docs/development/v0.3.4/checkpoints/restore.py C0 ../recovered-v033` to recover the immutable baseline. C1–C3 use the same command with a different ID and an empty destination outside the project.
