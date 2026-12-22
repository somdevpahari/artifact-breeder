# Artifact Breeder — Development Roadmap (after v0.2)

v0.2 made the physics credible enough that a score means something: the solver is converged to within the benchmark's tolerance, numerical trouble is measured on every run, and winners can be checked against settings evolution never saw. It also showed where credibility still ends. The items below are ordered by what the v0.2 evidence says matters most.

## Done in v0.2 (from the v0.1 roadmap)

- Multi-condition fitness: robust scoring with validation conditions and a held-out test.
- Longer settling and a passive control: 4 s settle; unpowered-twin control in the integrity check.
- Statistics across seeds against a budget-matched random baseline: 16-seed comparison.
- Web Worker evaluation.

## 1. Make robust evolution worth its cost

The comparison found that robust scoring gives trustworthy scores but, at equal budget, weaker champions (about 5 generations against 12).

- **Cheaper validation.** Validate fewer leaders, validate only when a new organism would become an elite, or use successive halving: one cheap perturbed run for many candidates, the full set only for survivors.
- **Budget studies.** Repeat the comparison at 2×, 4× and 8× the budget and on rough ground, to find where (or whether) robust evolution overtakes single-run evolution on the independent test.
- **Noise-aware selection.** Re-evaluate elites each generation and rank by a running mean, a standard remedy for optimism under chaotic evaluation that costs less than three extra conditions.
- **More seeds.** Sixteen seeds give wide intervals. Run 50 or more in the background with workers.

## 2. Close the remaining numerical gaps

- **Solver convergence.** 64 iterations left one benchmark organism overstated by about 30 %. Options: an adaptive iteration count driven by the measured joint gap and constraint residual; a direct or block solver for the articulated chain (for example a reduced-coordinate formulation, where joints cannot separate by construction); or a move to a solver with soft constraints and sub-stepping (Box2D v3 style).
- **Contact.** Speculative contacts or sub-stepping to remove single-step penetration without the joint stretching that TOI caused.
- **Cross-runtime reproducibility.** Node and Chrome differ in the last digits and experiments diverge within a few generations. Ship deterministic implementations of the maths functions the engine uses (sine, cosine, arctangent), so a seed means the same thing everywhere.
- **Settling.** Settle until measured rest, up to a cap, in place of a fixed 4 s; 1.7 % of random organisms are still moving at 4 s.
- **Physical-parameter robustness.** Add friction, payload and terrain variations to validation, separately from numerical variations, and report them separately.

## 3. Richer evolution

- Topology evolution: branching limbs, closed kinematic loops (four-bar and Jansen-style linkages), prismatic and passive joints, springs.
- Quality-diversity search (MAP-Elites) so the archive fills with different ways of moving; novelty measured on validated behaviour only.
- Multi-objective optimisation (NSGA-II) over distance, energy, stability, complexity and robustness, with the front shown in the dashboard.
- Evolvable controllers: coupled oscillators, contact and joint feedback.
- Optional self-collision with evolved layer assignment.

## 4. New objectives and terrain

- Jumping, climbing steps and slopes, crossing gaps, carrying a level payload, turning, velocity tracking, self-righting.
- Terrain families drawn from a seeded distribution per evaluation, to prevent memorising one track. Example C shows a single rough track produces a fragile champion.
- Disturbances during evaluation: pushes, motor torque and timing noise.

## 5. Physical fidelity

- Motor models with torque-speed curves, rotor inertia, gearing, efficiency and thermal limits from a catalogue of real actuators.
- Joint friction, backlash and compliance; electrical energy including holding torque.
- Material and thickness per part with a stress estimate from joint reaction forces.
- **Validation against hardware.** Build one mechanism that passes the integrity check, record its motion, and compare. Until this is done, every result is a numerical one.

## 6. 3D simulation

- Port the evaluation core to a 3D engine behind the same `Simulation` interface, with the same integrity measurements and the same convergence benchmark run before any result is trusted.
- Out-of-plane attachment, joint axes and symmetry genes; lateral balance and turning.
- Keep 2D as the fast screening stage and promote validated survivors.

## 7. CAD interoperability and prototyping

- DXF export of part outlines with joint holes per layer; STEP export of extruded parts; URDF or MJCF export for robotics simulators.
- Parametric joint features and a bill of materials from selected actuators.
- Firmware generation for the evolved gait; measured motion fed back to re-fit friction and motor parameters.

## 8. Laboratory features

- Integrity verdict shown on gallery cards and stored with archived artifacts, with a filter for "validated only".
- Batch integrity check of a whole population or archive in the background.
- Side-by-side arena for two organisms or two numerical settings of the same organism.
- Lineage tree view; comparison of several experiments in one chart.
- A prior-art workflow for anyone who wants to make a novelty claim. The software itself will continue to make none.
