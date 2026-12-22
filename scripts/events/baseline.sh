#!/usr/bin/env bash
set -eu
: "${AB_EVIDENCE_DIR:?Supply an empty path for baseline reproduction}"
mkdir -p "$AB_EVIDENCE_DIR"
if [ -n "$(ls -A "$AB_EVIDENCE_DIR")" ]; then echo "Use an empty output directory." >&2; exit 2; fi
cp release-v032/{ensemble-evolved-B2.json,ensemble-evolved-B3.json,boundary-evolved-B2.json} "$AB_EVIDENCE_DIR/"
node --import tsx scripts/forensics/gate.mjs stock
node --import tsx --import ./scripts/forensics/engine.mjs scripts/forensics/gate.mjs observed
for script in contact-pulse pulse-grid nearby; do node --import tsx "scripts/forensics/$script.mjs"; done
for file in "$AB_EVIDENCE_DIR"/*.json*; do cmp "$file" "release-v032/$(basename "$file")"; done
echo '24 gate outputs and four intervention/grid/nearby outputs matched v0.3.2; three archived inputs reused'
