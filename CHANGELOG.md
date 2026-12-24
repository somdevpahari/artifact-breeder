# Changelog

Earlier versions: [v0.1 to v0.2](docs/CHANGELOG.md), [v0.3](docs/v0.3/CHANGELOG.md), [v0.3.1](docs/development/v0.3.1/CHANGELOG.md), [v0.3.2](docs/development/v0.3.2/CHANGELOG.md), [v0.3.3](docs/development/v0.3.3/CHANGELOG.md), [v0.3.4](docs/development/v0.3.4/CHANGELOG.md).

## Unreleased

Added: the protocol, runner and analysis program of the pilot study, frozen before any run. See [docs/pilot](docs/pilot/README.md). The app is unchanged.

Added: the [result of the pilot](docs/pilot/results/README.md), and the protocol, runner and analysis program of the main study, frozen before any run. See [docs/phase2](docs/phase2/README.md).

Added: the [results of the main study](docs/phase2/results/README.md). Both verdicts are undecided.

## v0.3.4, first public release

The app is unchanged. Building this repository gives the same `dist/index.html` as the original v0.3.4 release, byte for byte.

Added:

- MIT licence, third-party notices, citation file, contribution guide and a statement on the use of AI.
- `npm run test:replication`, which replays two recorded research simulations.
- Automatic tests on every push.
- The code and written records of research increments dev.20 to dev.24.

Fixed:

- One browser test expected two sentences that the app had since reworded. The v0.3.4 release could not start Chrome where it was built, so this had gone unnoticed. All 30 browser tests now pass.

Moved out: raw recordings and nested archives. See [docs/EVIDENCE.md](docs/EVIDENCE.md).
