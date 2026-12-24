# Artifact Breeder

An evolutionary laboratory for 2D walking machines that runs in your browser. You set a goal, such as distance or efficiency. The program breeds jointed mechanisms, simulates each one with a rigid-body physics engine ([Planck.js](https://github.com/piqnt/planck.js) 1.4.2), scores what it measurably did, and breeds the next generation from the best.

Nothing is animated by hand. Motors apply torque at joints, the solver works out contact and friction, and whatever happens is what gets scored. Some organisms fall over and some go backwards.

![The arena after ten generations, with the population below and the evolution charts on the right](docs/figures/app.png)

## Is the winner real?

Evolution is good at finding mistakes in a simulator. In version 0.1 a champion walked 12.7 m. The same machine, simulated finely enough, managed 2.5 m: it had been bred to exploit an unfinished calculation. Much of this project is about catching that.

The app therefore measures numerical trouble on every run, and its **Integrity** tab re-tests an organism under settings that evolution never saw.

## Try it

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm ci
npm run build
```

Then open `dist/index.html`. It is one self-contained file and works without a network connection.

For development, `npm run dev:source` serves the source with live reload.

## Check the results yourself

```sh
npm test                    # unit and integration tests
npm run test:replication    # replays two recorded simulations
npm run test:e2e            # browser tests, needs Chrome
```

The replication test re-runs two research simulations recorded in December 2026 and requires all twelve output files to match, byte for byte. They were recorded on Node 24.22.3, and they also match on Node 22.23.5.

## What has been found so far

| Finding | Limits | Record |
|---|---|---|
| Too few solver iterations make machines move that should stand still. With motors only holding a pose, 54 of 300 random organisms drifted more than 10 cm under v0.1 settings, and none did under v0.2 settings. | One engine, random organisms, flat ground | [Physics investigation](docs/PHYSICS_INVESTIGATION.md) |
| Scoring each leader under several conditions gives honest scores, but did not find better machines for the same computing cost. | 16 seeds, one goal, one budget | [Robust evolution](docs/ROBUST_EVOLUTION.md) |
| Whether a machine crosses a 10 cm step depends strongly on where the step stands. Two designs crossed at 2 and 4 of 8 positions. A simple contact reflex raised the second to 7 of 8 and left the first at 2. | Two designs, one starting condition. Halving the timestep changed the verdict in 3 of 8 repeated cases, so all of these readings are provisional. | [Placement results](docs/development/v0.3.5/dev24/ENCOUNTER_PLACEMENT_RESULTS.md), [reflex results](docs/development/v0.3.5/dev24/PAIRED_REFLEX_EFFECTS.md) |

The stricter obstacle mission also asks for half a second of unbroken support on the far side. It failed in all 64 recorded attempts.

## What it cannot tell you

- No mechanism has been built. Every result is a simulation result.
- Motors are ideal, and an organism's own parts pass through each other.
- A limb segment has the right mass, but its resistance to turning is 0.5% to 24% too low, depending on its shape. The effect on results has not been measured.
- Passing a finite set of checks is not proof that a simulation has converged.
- A seed gives the same history only with the same app version and the same JavaScript runtime. Node and Chrome can drift apart after a few generations.
- Nothing here is claimed to be a new invention. No patent or prior-art search has been done on any evolved design.

## Where things are

| Path | Contents |
|---|---|
| `src/` | The app: `core/` is the physics, genome and evolution, `ui/` is the interface |
| `tests/`, `e2e/` | Unit tests and browser tests |
| `scripts/` | Benchmarks and the research code. `scripts/dev21` to `scripts/e1` are frozen experiment programs |
| `experiments/`, `investigation/` | Example experiments and search results |
| `docs/` | Reports. `docs/development/` holds the dated records, failures included |
| `docs/pilot/` | A finished pilot study with 40 machines: do verdicts about evolved machines survive a more accurate simulation? |
| `docs/phase2/` | The main study with 200 new machines, finished in December 2026. See its [results](docs/phase2/results/README.md) |
| `release-v035-dev16/`, `release-v035-dev18/` | The two frozen designs and the checks that the research code reads |

[docs/EVIDENCE.md](docs/EVIDENCE.md) explains which recordings are kept outside this repository, and why the older reports are left as they were written. The detailed notes that came with version 0.3.4 are in [docs/README-v0.3.4.md](docs/README-v0.3.4.md).

## Use of AI

AI assistants wrote most of the code and documents, under the author's direction. [AI_USE.md](AI_USE.md) says which parts and how they are checked.

## Citing and licence

[CITATION.cff](CITATION.cff) has the citation details. The project is under the [MIT licence](LICENSE). The bundled engine and fonts keep their own licences, listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
