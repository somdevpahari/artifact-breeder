---
title: "Correction note: independent assessment of Artifact Breeder (2 December 2026)"
subtitle: "Applies to artifact-breeder-independent-assessment (.html and .md) and its analysis notebook"
---

The original assessment is not re-issued; this note qualifies it. Section numbers refer to the original report. Nothing below changes any dev.19, dev.21 or dev.22 scientific decision. Values marked [verified] were recomputed with the portable notebook against the dev.21 and dev.22 archives.

# 1. Frequency-mutation correlation (executive assessment; section 9.2, "Frequency scrambling"; Figure 2b)

The synthetic calculation perturbed the frequency gene of every offspring with Gaussian noise of standard deviation 0.27 Hz and clipped at the bounds. Production `mutateGenome` (`src/core/evolution.ts`) changes the frequency gene only with probability `mutationRate` (default 0.12) and reflects values at the bounds (`reflect`). Recomputed on the same 4,000 synthetic parents and seed [verified, `frequency_mutation_correlations.csv`]:

| Mutation model | Parent-offspring correlation of synthetic O |
|---|---|
| Every offspring perturbed, clipped (original calculation) | 0.030 |
| Every offspring perturbed, reflected | 0.0286 |
| Perturbed with probability 0.12, reflected, all offspring | 0.877 here (0.8931 in the reviewer's sample; the value depends on which 12 % are drawn) |
| Same, offspring whose frequency was mutated (12.8 % here) | 0.035 |

The 0.03 figure is a conditional finding: among offspring whose frequency gene is mutated, the synthetic occupancy term is almost unrelated to the parent's. It is not the overall parent-offspring correlation under the production GA. Neither calculation models other genome mutations (including per-segment phase genes, which also move gait timing), crossover, selection or mechanics. The executive-summary sentence should read: "when the production GA mutates the frequency gene (12 % of offspring at default settings), the parent-offspring correlation of O among those offspring is about 0.03 in a synthetic model; across all offspring it is about 0.88 to 0.89 because most frequencies are inherited unchanged."

# 2. Causal language (sections 1, 7, 8.2, 13)

The archive establishes that side-face obstacle load in the eleven non-crossing worlds sits on limb 2's distal segment, and that each design's limb-2 first-contact phase falls in a narrow range. It does not establish that encounter phase alone causes traversal failure: placement, approach history and the first-contacting part covary with phase, and no experiment has varied phase. The following readings replace stronger wording.

- Section 1, "What decides the outcome is where in its fixed, time-indexed cycle the foot meets the face": read as "the observed outcomes are consistent with a strong dependence on encounter conditions, including gait phase at contact; this is a hypothesis".
- Sections 1 and 8.1, foot clearance of 0.22 to 0.26 m: this is unloaded kinematic clearance on the approach. It does not show that the limb can lift itself, or the body, over the step while loaded. "The step is within reach" should read "the step is within the foot's unloaded swing height".
- Section 7, "Outcome sensitivity appears only at a bifurcation": read as "in this twelve-world panel the only outcome difference between numerical arms occurred at a grazing contact; refined arms agreed on the stuck state in every pair". Numerical sensitivity elsewhere has not been tested.
- Section 8.2, "My assessment is F with a definite structure": read as "the evidence is most consistent with an interaction of B, C and the fixed-placement evaluation; this ordering is a hypothesis for E1 to test".

# 3. Contact timing (section 8.1; Figure 1a)

Three distinct first-contact times exist per world [verified, `contact_timing_three_definitions.csv`; face classes: top n_y ≥ 0.90, side |n_x| ≥ 0.90, corner otherwise; points with positive normal impulse]:

- First obstacle contact of any part: 5.68 to 5.98 s, almost always the front limb (part 5; the chassis once), classified top or corner. This is 0.6 to 0.95 s before limb 2 arrives.
- First contact of limb 2's distal segment: 6.60 to 6.73 s. Its normal is side-classified in all twelve worlds, although the contact point lies near the top edge (y = 0.100 to 0.120 m in 11 of 12 worlds, 0.079 m in one). The original phrase "at the top corner" describes the point's location, not its normal class.
- First corner-classified contact (any part): varies widely (5.68 s to 11.10 s, absent in four worlds), and moves by up to 0.18 s if zero-impulse points are included.

Corrected sequence for the crossing world `d0-g4-02-A`: limb 2's distal segment first touched the face at 6.6562 s (side-classified), then made its first corner-classified contact at 6.6604 s and its first top contact at 6.9396 s (2 side, 74 corner and 246 top contact steps). In its 960 Hz twin `d0-g4-02-B` the first contact of that segment was side-classified at 6.6740 s. The 6.9188 s time quoted in the original report is its first corner-classified contact, not its first contact; it never touched the top (2,336 side and 138 corner steps).

Figure 1a's caption and annotation should read "first corner-classified limb-2 contact (6.66 s), 4 ms after its first side-classified contact, and first crest-top contact (6.94 s)". The encounter phases in Figure 1c were measured at the first contact of limb 2's distal segment, as the caption states, not at first obstacle contact of any part. Any-part first-contact phases are less concentrated: 0.57 to 0.86 cycles for G3 and 0.83 to 0.86 for G4.

# 4. Original E1 proposal (section 14)

Section 14 is superseded by the revised protocol. In particular, its total CPU ceiling (≤ 600 s including analysis) contradicted its own per-world ceiling (44 × 60 s); its 0.05 m block was a lower-difficulty condition, not a positive control; its decision D1 wrongly equated zero successes with mechanical impossibility; and its per-world preservation was not optional under the project's own standard.

# 5. A new observation, flagged for the reviewer

On the archived flat approach (4.5 s to the first obstacle contact, 1.1 to 1.5 s), steps carrying qualifying floor support (the dev.21 support predicate without its proximity check, an upper bound) are only 48 to 71 % of steps. The longest consecutive supported run is 0.22 to 0.37 s, shorter than the 0.50 s consecutive supported hold the dev.21 mission requires [verified, `approach_support_and_stride.csv`]. If this persists in steady gait, these designs could fail the dev.21 terminal hold after a clean crossing. This is a question about the mission definition. It does not reinterpret any dev.21 outcome, and the revised E1 flat control tests it directly.

# 6. Unaffected findings

The reviewer's re-execution reproduced the contact-load attribution, foot-clearance, encounter-phase, synthetic-occupancy and static-posture calculations. The portable notebook reproduces the dev.21 travel values and dev.22 rear extents exactly, as before.
