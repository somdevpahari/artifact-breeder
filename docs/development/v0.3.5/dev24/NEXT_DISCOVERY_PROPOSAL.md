# Next discovery proposal (not implemented, not authorized)

## Basis

dev.24 gives a modest basis for task-conditioned search. Both frozen designs traversed under E1-T at some obstacle placements, and the outcome depended strongly on placement. A fixed single placement would therefore have selected for encounter timing rather than capability. The minimal reflex helped one of two designs. Three of eight refinement pairs changed E1-T class between 960 and 1920 Hz, so any search must treat numerical policy as a design decision, not an afterthought. A successful reflex is not a prerequisite: the comparison below runs with the production open-loop controller, and the reflex is not part of the genome.

## Question

On a step-height curriculum, does diversity-preserving search find designs that traverse at more encounter placements, and at greater heights, than the production generational GA on an equal evaluation budget?

## Design

- Arms: (1) MAP-Elites over two cheap behaviour descriptors fixed before any run: limb count, and the median distal-foot swing clearance on flat ground binned in 0.05 m steps; (2) the production generational GA (`src/core/evolution.ts` defaults, population 16) with the same evaluation budget.
- Task: the existing E1-T criterion, unchanged, at leading-face placements x_o = 2.00 + 0.10k m for k = 0 to 7, with the 0.40 m wide obstacle. Each genome evaluation runs four placements (k = 1, 3, 5, 7) under the dev.21 draw-0 nuisance doubles. Quality is the number of the four placements passed; ties are broken by flat-ground distance from the existing fitness. AB21-M and 22-P1 are reported only descriptively.
- Curriculum: obstacle heights 0.04, 0.07, 0.10 and 0.13 m. A run advances to the next height when some elite passes at least 3 of 4 placements at the current height; heights never decrease.
- Numerics: search at 960 Hz with 256 iterations. The best 10 elites of each run are re-evaluated at all eight placements at 960 Hz and at 1920 Hz, and only outcomes concordant at both rates count as verified traversal.
- Budget: 2 arms × 3 seeds × 300 genome evaluations × 4 worlds = 7,200 search worlds, plus 6 × 10 × 16 = 960 verification worlds. At the dev.24 cost of about 2 CPU s per 960 Hz world and 3 CPU s per 1920 Hz world, that is roughly 14,400 + 2,400 = 16,800 CPU s, under 5 CPU hours. This is far beyond the dev.24 envelope, so it needs its own approval.
- Evidence regime: per-world custody at dev.24's level for the 960 verification worlds; lighter manifests (hash-chained batch archives) for the exploratory search worlds. The reviewer should decide the regime before activation.

## Prespecified readings

The primary outcome is the number of distinct descriptor cells containing an elite with verified traversal at 0.10 m (at least 6 of 8 placements, concordant at both rates); the secondary outcome is the greatest curriculum height with any verified elite. Diversity-preserving search is preferred only if it exceeds the baseline in at least 2 of 3 seed pairs on the primary outcome with no seed pair favouring the baseline. Zero verified elites in both arms means no advantage was demonstrated. It does not mean the task is impossible.

## Abandonment conditions

Stop and report if more than a third of verification pairs are discordant between 960 and 1920 Hz, if guard disqualifications or unresolved penetration exceed 10 % of search worlds, or if both arms produce no verified elite at 0.04 m.

## Not part of this proposal

Reflex calibration, a new progress score, changes to E1-T, morphology-representation changes and engine changes. dev.23's flat-floor load-transport specification remains a separate candidate; the reviewer may prefer it to this proposal.
