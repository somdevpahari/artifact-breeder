# Decision log

## D01 — observational instrumentation
Keep Simulation physics unchanged while diagnosing. Add a separate bounded recorder using public body/joint/contact APIs. Compare traced and untraced metrics exactly. Do not add residual-based solver control without evidence. Provisional until tests pass.

## D02 — continuity
Use this existing repository and immutable v0.3 tag/archive; keep v0.3 evidence separate from release-v031. Save verified milestones as commits and persistent source checkpoints. User prefers completing successive milestones in this session; defer handoff preparation until ending.

## D03 — do not force a dynamics fix
D01/D02 show sensitivity with very small joint gaps. D03 produces almost identical B/B2 next steps from identical histories at the selected states. These observations do not justify an iteration-only convergence rule, artificial fitness penalties or a new contact model. Preserve existing dynamics and expose evidence. No finest run is declared ground truth.

## D04 — confirmed reporting correction
Non-finite/negative gap or penetration diagnostics could bypass comparisons and receive an agreement verdict. Reject corrupted evidence and regress both fields. This changes diagnostic status, not simulation or fitness.

## D05 — retain adaptive as experimental
The two-seed audit reproduces original champions and shows small, mixed CPU differences and extra batches. Keep all three modes. No CPU advantage or new efficacy claim; no holdout reuse for tuning. Future work needs declared actual CPU budgets and new holdouts.

## D06 — honest release scope
Ship the working v0.3.1 diagnostic update with raw evidence and historical reports. Full automated browser testing and disconnected file:// testing remain unverified due host limitations. Targeted supported-browser checks supplement but do not replace that suite. Preserve failures in the archive.
