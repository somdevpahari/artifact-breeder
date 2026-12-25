# AB26-R3 response to the focused review

25 December 2026. Opus 5.6 returned **REVISE** on AB26-R2. B2, the support clock, the near-repeat interpretation, mounting planes and the earlier threshold checks were clear. B1 and B3 still admitted four conflicting readings. [R3](AB26-R3.md) proposes the following decisions for focused confirmation. No implementation or trial has been approved. The application remains v0.3.4.

## Decisions for confirmation

| Item | Choice and reason | Worked check |
|---|---|---|
| N1, §§04 and 09 | Count only reasons that independently invalidate a record for row 3. Record failures and uncertainty separately so a missed finish cannot mask a documented settling stop. A second invalidity still matters. | With quality and custody intact, three drift invalidities with attachment contact and missed finish give MISSION NOT COMPLETED, assuming all other cells pass. A concurrent excess depth in even one of those records makes the finding INCONCLUSIVE. A three-setting FAIL elsewhere takes priority. |
| N2, §§04 and 10 | The initial pose must be correct. A settled overrun is an observed outcome of a correctly placed machine. Keep the same front limit, including the 10⁻¹⁰ m allowance. Treat settle_front like settle_drift for row 3. | At equality the front check passes. Immediately above the limit, a verified rejection at k = 0 halts. At S after correct placement it is INVALID and collection may continue. D004 alone with this invalidity, matching repeats and otherwise favorable evidence gives one INCONCLUSIVE panel and three SUPPORTED. |
| N3, §§10 to 10b | Custody takes precedence. A claim without verified settlement is permanently MISSING regardless of the number of bytes written or who stopped the process. This prevents selective recovery of a favorable outcome. | Duplicate detection before a self-abort and loss of power after the last byte both halt. If a verified fault settlement was already committed, preserve INVALID instead. A later failed backup retains the settlement and halts. |
| N4, §§09 and 10a to 10b | A proven contradiction suspends all findings until a written audit of raw evidence demonstrates one affected post-gate slot. This avoids relying on other records that may share a fault. | With otherwise favorable evidence, a settled momentum contradiction at D096 blocks all four findings. After demonstrated isolation the g4-02 panel on friction 0.80 is INCONCLUSIVE and three are SUPPORTED. If D096 never settled its panel remains NO FINDING. |

An ordinary interruption alone does not prove an integrity contradiction. A prefix that proves one triggers the wider restriction even if custody is missing. A defect in the gate cannot be cleared by later localization. If a new defect contradicts a previously verified settlement, keep that settlement immutable and quarantine the affected panel even after isolation. This last case is an additional conservative choice. Check it explicitly. Localization cannot authorize resumption.

## Recheck of the R2 return

The 42 R2 packet entries and 17 return entries matched. Two output files, covering 45 predictions and the counterexamples, reproduced byte for byte on Python 3.12.16 and 3.13.5. Each of the three calculation programs returned success. The review wrapper exited 1 on both default paths because the diagnostic text was truncated before path normalization. The substantive fields matched. A controlled repeat with a 46-character temporary root made the unmodified wrapper return 0 on Python 3.12.16. We retained both the failures and the path control. The third output still has runtime-specific metadata.

| Ambiguity | Constructed cases showing the difference |
|---|---|
| Which reasons count | 441 of 448 mixes with otherwise qualifying invalid causes, drawn from 1,984 combinations |
| Front at S | 71 of 72 possible primary positions could change a panel finding if collection halted |
| Unsettled versus verified invalid | The last primary of each panel, D054, D060, D090 and D096 |
| Local versus shared contradiction | 43 of 60 post-gate positions |

These counts assume the other evidence is favorable, including exact triplets wherever required. They describe sensitivity of the written decision rules. They say nothing about the frequency or physical plausibility of the events.

## What stays open

- **Support spread.** The review’s optional example separates supported fractions, but its native clipped mean is 533 × 0.1 / 2048 = 0.026025390625, below 0.25. The concern survives a stronger synthetic example. Use 123 T bins with two positive steps, 287 with one, each at q = 2048/533, and zero elsewhere. In B and I give the corresponding 410 bins q = 1024/410. Both native T metrics are 0.26025390625. Both common metrics and both B and I metrics are 0.400390625. All four individual threshold checks pass. For either metric the minimum margin is 0.01025390625, the common spread is zero and the native spread is 0.14013671875. Using the larger spread would fail the margin screen. These are synthetic ratios only. R3 retains the common-clock test and adds native spread as a diagnostic. A separate reviewer must assess that choice.
- **Depth.** The specified bodies include their origins. A below_floor guard necessarily implies excessive depth for these shapes. Keep the native stop and log both reasons. The depth cause excludes that cell from row 3. Remove below_floor from the list of qualifying causes.
- **Small positive margins.** With zero spread the strict test accepts any positive margin if all other screens hold. No extra threshold has a demonstrated basis. Report the margin, spread and limiting slots. Report the minimum signed angle margin to 60° and name the assembly and tilt of each decisive cell.
- **Scientific independence.** A different reviewer must judge 250 mm under load, chassis-inclusive support, the priority of outcomes including settling falls, the factor of two and native spread. The present review concerns consistency. No loaded performance is known.

## Exact scope of automated checks

R2 refused eight changed copies, but refreshing its pins allowed three deliberate changes in meaning. R3 checks the wording of the margin rule, the ordered table rows and the exclusion of mixed invalidities, plus selected clauses for N1 to N4. Its synthetic examples use assigned classes and numbers only. Tests cover specific regressions. They cannot prove completeness, interpret arbitrary rewrites, establish mechanical feasibility or authenticate a reviewer.

Confirm the exact files below, together with the review ZIP digest supplied separately. The [design](design.json) binds the R2 input, the return and their parent identities. The unchanged schedule is in the parent directory.

| File | SHA-256 |
|---|---|
| AB26-R3.md | `1609c88261c339f214bce0b5d9f0075dff9f85585ce275fcfe404691e76bb875` |
| design.json | `8c7a2d6833ec7138e460c68985f414cc88098538700b61412005c1a03a210728` |
| ../slots.csv | `29c11c47ad3a5049cee103c7da06750c2d17b103467d816ea03fc92a981ed343` |
| verify_revision.py | `a36da059acd7fd80f9cb42939073501d5892100d3f2dc5b8955a80dcee63f11c` |
| test_revision.py | `814a9f0c1dd83260ef3c89105c1c83ce8d4eb9e9b634b0de2fa300f089e9945d` |
