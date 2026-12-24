# Running Phase 2

[PROTOCOL.md](PROTOCOL.md) says what is measured and why. This page says how to run it. The study is finished, and its results are in [results](results/README.md).

Use Node 24.22.3 or 18.19.1, and run everything from the repository folder. Install with `npm ci`, not `npm install`, because `npm install` can change `package-lock.json`, which is frozen. Keep the same computer and Node version from the rehearsal to the end.

## 1. Rehearse

```sh
npm ci
npm run phase2 -- rehearse --out ../phase2-rehearsal
```

This tries the whole program with seeds that are not part of the study, and finds a number of workers that keeps the study under its limit. It takes a few minutes and shows no scientific result.

## 2. Run the study

Do this only after the go-ahead.

```sh
npm run phase2 -- run --out ../phase2-run --rehearsal ../phase2-rehearsal --go
```

Keep the computer awake. You can stop with Ctrl+C whenever you like, and the same command carries on where it stopped. Please don't open the result files before the analysis.

At the end it writes `second-computer.json`. That file holds no results.

## 3. Repeat 100 runs on a second computer

On the other computer, with the same version of this repository:

```sh
npm run phase2 -- second --out ../phase2-second --list second-computer.json
```

It evolves the machines again from their seeds, repeats the runs, and writes `second-computer-done.json`. That file holds only fingerprints, so nobody sees a result yet. Send it back to the first computer.

## 4. Analyse

```sh
npm run phase2 -- analyse --out ../phase2-run --second second-computer-done.json
```

This checks every fingerprint first. Then it writes `phase2-report.md`, `phase2-result.json` and a list of checksums, `SHA256SUMS`, into `../phase2-run`. Keep the whole folder.

## If it refuses

| Message | What to do |
|---|---|
| "differ from the frozen version" | The protocol or the code was changed. For `package-lock.json`, run `git restore package-lock.json` and `npm ci` |
| "The rehearsal predicts … CPU hours" | The rehearsal has already tried fewer workers. Close other programs and rehearse again in a new folder |
| "That rehearsal was made with other code…" or "This folder was started with…" | Rehearse again, in a new folder |
| "limit … was reached" | Nothing has been analysed, and the finished runs are saved. Going on needs a higher limit, which is a dated change to the protocol |
| "failed its check", "did not repeat exactly" or "came out differently" | Stop. Find the cause and write it down before going on |
