# Artifact Breeder v0.1

An evolutionary laboratory for 2D articulated mechanisms. You state an objective; the program generates mechanical organisms, simulates them with a rigid-body physics engine, scores what they measurably do, and evolves the next generation.

Locomotion is never animated. Motors apply torque at joints, the solver computes contact and friction, and whatever happens is what gets scored. Some organisms fall over, some go backwards, and a run can stall.

## Run it

**Offline build:** open `dist/index.html` in a browser. It is one self-contained file and needs no network.

**From source:**

```
npm ci
npm run dev          # development server
npm run build        # type-check and build dist/index.html
npm run preview      # serve the built file at http://localhost:4173
```

Requires Node 20 or newer.

## Use it

1. The app opens with a random population of 16 organisms, already simulated and scored.
2. Select a card to watch that organism in the arena. The arena runs the same simulation that produced its score; when the replay finishes it reports whether it reproduced the score exactly.
3. Press **Evolve 1 generation** or **Run to generation 10**. The dashboard charts best, mean and median fitness and population diversity as measured.
4. **Genome** tab: change any gene and evaluate the result as a new candidate.
5. **Experiment** tab: seed, population, mutation and crossover settings, objective weights, simulation settings, and three example experiments.
6. **Dashboard** tab: measurements, fitness breakdown and ancestry of the selected organism, a robustness check, saving to the archive, and exports (genome JSON, SVG diagram, geometry JSON).
7. **Archive** tab: saved mechanisms with their genome, settings, seed, performance and ancestry.
8. **Method** tab: what is simulated and what the results do not show.

## Test it

```
npm test             # 70 unit and integration tests (Vitest)
npm run test:e2e     # 18 browser tests against the built app (Playwright + Google Chrome)
npm run test:report  # run both and regenerate docs/TESTING_REPORT.md from the logs
npm run experiments  # run the three example experiments and write experiments/RESULTS.md
npm run characterize # measurements quoted in the dossier
```

## Documents

| File | Content |
|---|---|
| `docs/ENGINEERING_DOSSIER.md` | Genome, physics equations and assumptions, metrics, evolutionary algorithm, limitations, reproducibility |
| `docs/TESTING_REPORT.md` | Test results generated from the real logs, defects found, unresolved limitations |
| `docs/ROADMAP.md` | Recommended extensions |
| `experiments/RESULTS.md` | Measured results of the three example experiments, with configurations, exported champions and state hashes alongside |
| `docs/test-logs/` | Raw runner output |

## Layout

```
src/core/        physics, genome, morphology, fitness, evolution, exports, persistence (no DOM; runs in Node)
src/ui/          arena renderer, gallery, dashboard, inspector, lab, archive, export dialog
tests/           unit and integration tests
e2e/             browser tests
scripts/         headless experiment runner, characterisation, report and packaging scripts
experiments/     example configurations and their results
docs/            dossier, testing report, roadmap, logs
dist/            the offline build (after `npm run build`)
```

## Limits to keep in mind

The model is planar, with ideal motors and simple Coulomb friction. Evolved gaits can depend on solver settings; check any result with the robustness check before trusting it. Exports are geometry references, not fabrication drawings. A mechanism that looks new is not thereby new to the world: no prior-art search is done and nothing here is a novelty or patentability claim.

## Third-party components

Planck.js 1.4.2 (MIT). Barlow Semi Condensed and IBM Plex Mono (SIL OFL 1.1). Both are bundled into the build.
