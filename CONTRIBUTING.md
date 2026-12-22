# Contributing

Bug reports, questions and small fixes are welcome. For anything larger, please open an issue first.

## Report a problem

Say what you did, what you expected and what happened. For a simulation result, attach the file from **Export evidence** and name your browser or Node version, because results can differ between runtimes.

## Change the code

1. Use the Node version in `.nvmrc`.
2. Run `npm ci`, then `npm test`, `npm run test:replication` and `npm run build`.
3. If you touched the interface, also run `npm run test:e2e`.
4. Add a test for anything you fix or add.

A change to `src/core/` that makes the replication test fail has changed the physics. That can be right, but it needs its own explanation in the pull request, and old scores must not be compared with new ones.

## Leave the records alone

Files under `docs/development/`, `scripts/dev21` to `scripts/dev24-review`, `scripts/e1`, `release-v035-dev16/` and `release-v035-dev18/` are the record of finished experiments. Many are bound by checksum. If one is wrong, add a correction next to it and keep the original.

## Report results honestly

State the number of runs, the settings and what was not tested. Include runs that failed. Do not describe a result as new, optimal or physically valid without evidence for that claim.
