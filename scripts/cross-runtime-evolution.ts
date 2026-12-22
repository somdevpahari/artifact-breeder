// Cross-runtime check of whole experiments: does Chrome reproduce the evolutionary history
// that Node computed for the shipped examples?   npm run build && npx tsx scripts/cross-runtime-evolution.ts
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', args: ['--no-sandbox'] });
for (const id of ['A-go-far', 'D-robust-go-far', 'E-legacy-solver']) {
  const node = JSON.parse(fs.readFileSync(`experiments/${id}.result.json`, 'utf8'));
  for (const hash of ['', '#main-thread']) {
    const page = await browser.newPage();
    await page.goto('file://' + path.resolve('dist/index.html') + hash);
    const idle = () => page.waitForFunction(() => document.documentElement.dataset.running === 'false', null, { timeout: 300000 });
    await idle();
    await page.click('#tab-lab');
    await page.click(`#btn-example-${id}`);
    await idle();
    await page.click('#btn-run');
    await idle();
    const hist: any[] = await page.evaluate(() => (window as any).artifactBreeder.evo.history);
    let first = -1;
    let maxGap = 0;
    for (let g = 0; g < Math.min(hist.length, node.history.length); g++) {
      const gap = Math.abs((hist[g].best ?? 0) - (node.history[g].best ?? 0)) + Math.abs((hist[g].mean ?? 0) - (node.history[g].mean ?? 0));
      if (gap > 1e-6 && first < 0) first = g;
      maxGap = Math.max(maxGap, gap);
    }
    const last = hist[hist.length - 1];
    const nodeLast = node.history[node.history.length - 1];
    console.log(`${id} ${hash || '(workers)'}: generations ${hist.length - 1}; final best-so-far Chrome ${last.championFitness.toFixed(4)} vs Node ${nodeLast.championFitness.toFixed(4)}; ${first < 0 ? `histories agree to within 1e-6 in every generation (largest gap ${maxGap.toExponential(1)})` : `histories first differ in generation ${first}`}`);
    await page.close();
  }
}
await browser.close();
