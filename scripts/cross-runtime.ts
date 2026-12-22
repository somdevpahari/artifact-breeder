// Cross-runtime check: are evaluations bit-identical between Node and Chrome?
// Evaluates the same organisms under the same settings in both and compares.
//   npm run build && npx tsx scripts/cross-runtime.ts
import path from 'node:path';
import { chromium } from '@playwright/test';
import { evaluateGenome, DEFAULT_WEIGHTS } from '../src/core/fitness';
import { DEFAULT_SIM, LEGACY_SIM_EXPLICIT } from '../src/core/physics';
import { buildPanel } from './lib/panel';

const panel = buildPanel();
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.goto('file://' + path.resolve('dist/index.html'));
await page.waitForFunction(() => document.documentElement.dataset.running === 'false', null, { timeout: 120000 });
const version = await page.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]);
console.log(`Node ${process.version} (V8 ${process.versions.v8}) against ${version}`);
for (const [name, sim] of [['v0.1 numerics', LEGACY_SIM_EXPLICIT], ['v0.2 numerics', DEFAULT_SIM]] as const) {
  let identical = 0;
  let tiny = 0;
  let worst = 0;
  let worstId = '';
  const diffs: number[] = [];
  for (const p of panel) {
    const world = { ...sim, terrain: p.world.terrain };
    const here = evaluateGenome(p.genome, world, DEFAULT_WEIGHTS).metrics.distance;
    const there = await page.evaluate(async ({ genome, world, weights }) => (await (window as any).artifactBreeder.pool.run({ genome, sim: world, weights })).metrics.distance as number, { genome: p.genome, world, weights: DEFAULT_WEIGHTS });
    const d = Math.abs(here - there);
    diffs.push(d);
    if (d === 0) identical++;
    else if (d < 1e-6) tiny++;
    if (d > worst) {
      worst = d;
      worstId = p.id;
    }
  }
  diffs.sort((a, b) => a - b);
  console.log(`${name}: ${panel.length} organisms; bit-identical ${identical}; differ by less than 1 µm ${tiny}; differ by more ${panel.length - identical - tiny}; median |Δ| ${diffs[Math.floor(diffs.length / 2)].toExponential(1)} m; largest |Δ| ${worst.toExponential(2)} m (${worstId})`);
}
await browser.close();
