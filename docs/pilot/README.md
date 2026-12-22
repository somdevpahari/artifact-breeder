# Running the pilot

[PROTOCOL.md](PROTOCOL.md) says what is measured and why. This page says how to run it.

Use Node 24.22.3, and run everything from the repository folder.

## 1. Rehearse

```sh
npm ci
npm run pilot -- rehearse --out ../pilot-rehearsal
```

This takes a few minutes. It tries the whole program with seeds that are not part of the pilot, then prints how long the real run would take on your computer. It shows no scientific result.

## 2. Run the first stage

Do this only after the go-ahead.

```sh
npm run pilot -- stage1 --out ../pilot-run --rehearsal ../pilot-rehearsal --go
```

Keep the computer awake. You can stop with Ctrl+C whenever you like, and the same command carries on where it stopped. If the computer is busy with other work, add `--workers 2` to use fewer cores.

At the end it writes `stage1-report.md`, `stage1-result.json` and a list of checksums, `SHA256SUMS`, into `../pilot-run`. Keep the whole folder.

## 3. Run the extension, only if the report says "extend"

```sh
npm run pilot -- stage2 --out ../pilot-run --rehearsal ../pilot-rehearsal --go
```

## If it refuses to start

| Message | What to do |
|---|---|
| "differ from the frozen version" | The protocol or the code was changed. Go back to the frozen commit |
| "over the approved limit" | Try the rehearsal again in a new folder with fewer workers. Raising the limit is a change to the protocol and needs a dated note |
| "That rehearsal was made with other code…" | Rehearse again, in a new folder |
| "failed its check" or "did not repeat exactly" | Stop. Find the cause and write it down before going on |
