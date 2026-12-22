# Running the pilot

[PROTOCOL.md](PROTOCOL.md) says what is measured and why. This page says how to run it.

Use Node 24.22.3 or 18.19.1, and run everything from the repository folder. On one computer, a full rehearsal, runs at all nine accuracy settings and six evolved champions came out identical on both versions. Other versions have not been compared. Keep the same version from the rehearsal to the end: the program refuses to continue on another one.

## 1. Rehearse

```sh
npm ci
npm run pilot -- rehearse --out ../pilot-rehearsal
```

This takes a few minutes. It tries the whole program with seeds that are not part of the pilot. Then it finds a number of workers that keeps the real run under its limits, and prints how long that run would take on your computer. It shows no scientific result.

## 2. Run the first stage

Do this only after the go-ahead.

```sh
npm run pilot -- stage1 --out ../pilot-run --rehearsal ../pilot-rehearsal --go
```

Keep the computer awake. You can stop with Ctrl+C whenever you like, and the same command carries on where it stopped. It uses the number of workers that the rehearsal chose. If you need the computer for other work, add `--workers 2` to use fewer.

At the end it writes `stage1-report.md`, `stage1-result.json` and a list of checksums, `SHA256SUMS`, into `../pilot-run`. Keep the whole folder.

## 3. Run the extension, only if the report says "extend"

```sh
npm run pilot -- stage2 --out ../pilot-run --rehearsal ../pilot-rehearsal --go
```

## If it refuses to start

| Message | What to do |
|---|---|
| "differ from the frozen version" | The protocol or the code was changed. Go back to the frozen commit |
| "over the approved limit" | The rehearsal has already tried fewer workers. Close other programs and rehearse again in a new folder. Raising the limit is a change to the protocol and needs a dated note |
| "That rehearsal was made with other code…" or "This folder was started with…" | Rehearse again, in a new folder |
| "limit … was reached" | Nothing has been analysed, and the finished runs are saved. Going on needs a higher limit, which is a dated change to the protocol |
| "failed its check" or "did not repeat exactly" | Stop. Find the cause and write it down before going on |
