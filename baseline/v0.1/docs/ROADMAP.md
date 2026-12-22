# Artifact Breeder — Development Roadmap

v0.1 is a working 2D laboratory: real rigid-body physics, a seeded genetic algorithm, an inspectable genome, an archive and exports. The items below are ordered by how much they would improve the trustworthiness of results first, and the breadth of the platform second.

## 1. Make results robust (next)

The example champions lose between 10 % and 74 % of their distance when the timestep is halved or quartered (dossier, section 9). Until that is addressed, a high score is weak evidence.

- **Multi-condition fitness.** Score each organism under several perturbed conditions (timestep, solver iterations, ground friction ±20 %, small terrain changes) and use the worst or the mean. Cost scales with the number of conditions; a Web Worker pool pays for it.
- **Longer and passive controls.** Extend the settle phase until the organism is at rest, and subtract the displacement of an unpowered twin, to close the slow-fall exploit.
- **Statistics across seeds.** Run each configuration over many seeds and report medians and intervals against a random-search baseline of equal cost. The headless runner already computes the baseline for single runs.
- **Web Worker evaluation.** Move evaluation off the main thread so the arena stays smooth and populations of hundreds become practical.

## 2. Richer evolution

- **Topology evolution.** Branching limbs, segments joined to segments of other limbs, closed kinematic loops (four-bar and Jansen-style linkages), prismatic joints, passive joints and springs. The build plan is already a generic tree with explicit joints; closed loops need a loop-closure joint list and a validity check for assembly.
- **Speciation and quality-diversity search.** NEAT-style niching for structural innovation; MAP-Elites over descriptors such as limb count, duty factor and body pitch, so the archive fills with different ways of moving, not one winner.
- **Multi-objective optimisation.** NSGA-II with a Pareto front of distance, energy, stability and complexity in place of fixed weights, with the front shown in the dashboard.
- **Evolvable controllers.** Central pattern generators with coupling, per-joint feedback from contact and joint angle, and small neural controllers, so gaits can react to terrain.
- **Self-collision.** Optional collision between parts in the same layer, with the layer assignment evolved.

## 3. New locomotion objectives

- Jumping: peak centre-of-mass height or cleared gap, with elastic energy storage (springs and latches).
- Climbing steps and slopes; crossing gaps.
- Carrying a payload on the chassis while keeping it level.
- Turning on the spot and velocity tracking (reach a target speed, not the maximum).
- Recovering from being placed upside down.

## 4. Terrain and environment

- Parameterised terrain families: steps, slopes, gaps, loose obstacles; a fresh terrain per evaluation drawn from a seeded distribution to prevent memorising one track.
- Variable ground friction patches, compliant ground and granular approximations.
- Disturbances during evaluation: pushes, and motor torque or timing noise.

## 5. Physical fidelity

- Motor models with torque-speed curves, rotor inertia, gear ratios, efficiency and thermal limits, drawn from a catalogue of real actuators.
- Joint friction, backlash and compliance.
- Electrical energy accounting, including holding torque.
- Material and thickness per part, with a stress estimate from joint reaction forces.
- Validation against a physical test article: build one evolved mechanism, record its motion, and compare with the simulation.

## 6. 3D simulation

- Port the evaluation core to a 3D rigid-body engine (Rapier compiled to WebAssembly is the leading candidate) behind the same `Simulation` interface.
- Extend the genome with out-of-plane attachment, joint axes and bilateral symmetry genes.
- Lateral balance, turning and uneven 3D terrain become scorable.
- Keep the 2D engine as the fast screening stage and promote survivors to 3D.

## 7. CAD interoperability

- DXF export of part outlines with joint holes, per layer, for laser cutting.
- STEP export of extruded parts, and URDF or MJCF export so mechanisms can be opened in robotics simulators.
- Parametric joint features: bearing bores, shaft diameters, clearance and fastener patterns from a small parts library.
- Import of a hand-drawn chassis outline as a fixed part to evolve limbs around.

## 8. Physical prototyping

- A bill of materials generated from the geometry and the selected actuators.
- Printable part sets with tolerances for a chosen printer and material.
- Firmware generation for the evolved gait on common servo controllers.
- Closing the loop: upload measured motion from the prototype and re-fit friction and motor parameters, then evolve again in the corrected simulator.

## 9. Laboratory features

- Side-by-side arena for two organisms and a race view for a whole generation.
- Lineage tree view with the mutation that produced each step.
- Pause and resume of experiments across sessions, and comparison of several experiments in one chart.
- Shared archives, so artifacts can be exchanged between users with their full provenance.
- A prior-art workflow for anyone who wants to make a novelty claim: structured description export and a search checklist. The software itself will continue to make no such claim.
