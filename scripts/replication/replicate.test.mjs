// Tests for the replication check itself: it has to fail when an output differs.
//   npm run test:replication
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { compare, replicate } from './replicate.mjs';

const plan = JSON.parse(fs.readFileSync(new URL('./worlds.json', import.meta.url), 'utf8'));
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-breeder-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('compare accepts identical files and reports a flipped bit, a short file and a missing file', (t) => {
  const dir = temp(t);
  const bytes = Buffer.from(Float64Array.from([1, 2, 3]).buffer);
  const want = { 'a.f64': { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } };
  const file = path.join(dir, 'a.f64');

  fs.writeFileSync(file, bytes);
  assert.deepEqual(compare(dir, want), []);

  const flipped = Buffer.from(bytes);
  flipped[0] ^= 1;
  fs.writeFileSync(file, flipped);
  assert.match(compare(dir, want)[0], /^a\.f64: sha256/);

  fs.writeFileSync(file, bytes.subarray(1));
  assert.match(compare(dir, want)[0], /23 bytes, expected 24/);

  fs.rmSync(file);
  assert.deepEqual(compare(dir, want), ['a.f64: missing']);
});

test('the world list covers every raw recording of each world', () => {
  assert.equal(plan.worlds.length, 2);
  for (const world of plan.worlds) {
    assert.deepEqual(Object.keys(world.files).sort(), ['assembly.json', 'counts.u16', 'endpoints.f64', 'metrics.json', 'points.bin', 'sparse.f64']);
    for (const f of Object.values(world.files)) assert.match(f.sha256, /^[0-9a-f]{64}$/);
  }
});

for (const world of plan.worlds) {
  test(`${world.name} replays byte for byte`, (t) => {
    assert.deepEqual(replicate(world, path.join(temp(t), world.name)), []);
  });
}
