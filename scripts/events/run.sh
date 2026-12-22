#!/usr/bin/env bash
set -eu
: "${AB_EVENT_DIR:?Set AB_EVENT_DIR to a new empty output directory}"
mkdir -p "$AB_EVENT_DIR"
if [ -n "$(ls -A "$AB_EVENT_DIR")" ]; then echo 'Choose an empty directory.' >&2; exit 2; fi
for probe in grazing refine; do
 node --import tsx --import ./scripts/forensics/engine.mjs "scripts/events/$probe.mjs"
done
for probe in landing landing-replay b2-controls causes panel sensitivity balance; do
 node --import tsx "scripts/events/$probe.mjs"
done
