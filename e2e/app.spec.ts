import { expect, test, type Page } from '@playwright/test';
import manifest from '../package.json' with { type: 'json' };
import fs from 'node:fs';
import path from 'node:path';

/**
 * Browser tests against the built application (vite preview of dist/index.html).
 * `window.artifactBreeder` is the live App instance; tests drive the real UI and read
 * the real experiment state to check what the UI did.
 */

interface Snapshot {
  generation: number;
  seed: number;
  ids: string[];
  fitness: (number | null)[];
  history: { best: number | null; mean: number | null; championFitness: number | null; diversity: number }[];
  genomes: string[];
}

async function idle(page: Page): Promise<void> {
  await page.waitForFunction(() => document.documentElement.dataset.running === 'false', null, { timeout: 110_000 });
}

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const app = (window as any).artifactBreeder;
    return {
      generation: app.evo.generation,
      seed: app.evo.config.seed,
      ids: app.evo.population.map((p: any) => p.id),
      fitness: app.evo.population.map((p: any) => (p.evaluation ? p.evaluation.fitness : null)),
      history: app.evo.history.map((h: any) => ({ best: h.best, mean: h.mean, championFitness: h.championFitness, diversity: h.diversity })),
      genomes: app.evo.population.map((p: any) => JSON.stringify(p.genome)),
    };
  });
}

async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await idle(page);
  return errors;
}

async function startExperiment(page: Page, seed: number, population = 8): Promise<void> {
  await page.click('#tab-lab');
  await page.fill('#lab-seed', String(seed));
  await page.locator('#lab-seed').dispatchEvent('change');
  await page.fill('#lab-population', String(population));
  await page.locator('#lab-population').dispatchEvent('change');
  await page.click('#btn-start-experiment');
  await idle(page);
}

test.describe('laboratory start-up', () => {
  test('loads with an evaluated random population and no script errors', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('h1')).toHaveText('Artifact Breeder');
    await expect(page.locator('.brand .ver')).toHaveText(`v${manifest.version} · 2D evolutionary mechanics lab`);
    await expect(page.locator('#population-cards .card')).toHaveCount(16);
    const s = await snapshot(page);
    expect(s.generation).toBe(0);
    expect(s.fitness.every((f) => typeof f === 'number')).toBe(true);
    expect(s.history.length).toBe(1);
    await expect(page.locator('#gen-now')).toHaveText('0');
    await expect(page.locator('#population-cards .card[aria-pressed="true"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

  test('page does not scroll sideways on a phone and shows the population tab', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await open(page);
    await expect(page.locator('#tab-population')).toBeVisible();
    await expect(page.locator('#population-cards .card')).toHaveCount(16);
    for (const tab of ['dashboard', 'integrity', 'genome', 'lab', 'archive', 'notes', 'population']) {
      await page.click(`#tab-${tab}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${tab} tab`).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
});

test.describe('physics arena', () => {
  test('steps real physics: time advances, pause freezes, step moves one timestep, reset restarts', async ({ page }) => {
    await open(page);
    const steps = () => page.evaluate(() => (window as any).artifactBreeder.arena.sim.steps as number);
    const a = await steps();
    await page.waitForTimeout(600);
    const b = await steps();
    expect(b).toBeGreaterThan(a);

    await page.click('#btn-play'); // pause
    await expect(page.locator('#btn-play')).toHaveText('Play');
    const c = await steps();
    await page.waitForTimeout(400);
    expect(await steps()).toBe(c);

    await page.click('#btn-step-sim');
    expect(await steps()).toBe(c + 1);

    await page.click('#btn-reset');
    expect(await steps()).toBe(0);
    await expect(page.locator('#phase-pill')).toContainText('Settling');
    await page.click('#btn-play');
    await expect(page.locator('#btn-play')).toHaveText('Pause');
  });

  test('bodies move continuously under the solver, and the replay reproduces the scored evaluation', async ({ page }) => {
    await open(page);
    await page.selectOption('#speed-select', '1');
    await page.click('#btn-reset');
    // Sample the chassis for a while: motion must be continuous (no teleporting).
    const maxJump = await page.evaluate(async () => {
      const app = (window as any).artifactBreeder;
      let last = app.arena.sim.chassis.getPosition().x as number;
      let lastStep = app.arena.sim.steps as number;
      let worst = 0;
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const sim = app.arena.sim;
        const x = sim.chassis.getPosition().x as number;
        const elapsed = (sim.steps - lastStep) * sim.cfg.dt;
        if (elapsed > 0) worst = Math.max(worst, Math.abs(x - last) / elapsed);
        last = x;
        lastStep = sim.steps;
      }
      return worst;
    });
    expect(maxJump).toBeLessThan(30); // m/s, the simulation's own speed guard

    await page.selectOption('#speed-select', '8');
    await page.click('#btn-reset');
    await expect(page.locator('#replay-note')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#replay-note')).toHaveAttribute('data-match', 'true');
    await expect(page.locator('#replay-note')).toContainText('reproduced');
    const shown = await page.locator('#live-distance').textContent();
    const stored = await page.evaluate(() => (window as any).artifactBreeder.current().evaluation.metrics.distance as number);
    expect(Number(shown!.replace('−', '-'))).toBeCloseTo(stored, 2);
  });

  test('overlay toggles, zoom and speed controls work without errors', async ({ page }) => {
    const errors = await open(page);
    for (const id of ['tg-joints', 'tg-collision', 'tg-trails', 'tg-follow', 'tg-loop']) {
      const before = await page.getAttribute(`#${id}`, 'aria-pressed');
      await page.click(`#${id}`);
      expect(await page.getAttribute(`#${id}`, 'aria-pressed')).not.toBe(before);
    }
    const z0 = await page.evaluate(() => (window as any).artifactBreeder.arena.zoom as number);
    await page.click('#btn-zoom-in');
    const z1 = await page.evaluate(() => (window as any).artifactBreeder.arena.zoom as number);
    expect(z1).toBeGreaterThan(z0);
    await page.click('#btn-zoom-out');
    await page.click('#btn-zoom-fit');
    await page.selectOption('#speed-select', '4');
    expect(await page.evaluate(() => (window as any).artifactBreeder.arena.speed)).toBe(4);
    await page.waitForTimeout(500);
    // The canvas is actually being painted (not blank).
    const painted = await page.evaluate(() => {
      const c = document.getElementById('arena-canvas') as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      const colours = new Set<number>();
      for (let i = 0; i < d.length; i += 4 * 97) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      return colours.size;
    });
    expect(painted).toBeGreaterThan(5);
    expect(errors).toEqual([]);
  });
});

test.describe('evolution', () => {
  test('evolving one generation replaces the population with new, evaluated mechanisms', async ({ page }) => {
    await open(page);
    const before = await snapshot(page);
    await page.click('#btn-step');
    await page.waitForFunction(() => document.documentElement.dataset.generation === '1');
    await idle(page);
    const after = await snapshot(page);
    expect(after.generation).toBe(1);
    expect(after.history.length).toBe(2);
    expect(after.ids.every((id) => id.startsWith('g1-'))).toBe(true);
    expect(after.fitness.every((f) => typeof f === 'number')).toBe(true);
    const changed = after.genomes.filter((g) => !before.genomes.includes(g)).length;
    expect(changed).toBeGreaterThanOrEqual(10);
    await expect(page.locator('#gen-now')).toHaveText('1');
    await expect(page.locator('#population-cards .card')).toHaveCount(16);
    // Elites carry their measured fitness; the best is never lost.
    expect(after.history[1].best!).toBeGreaterThanOrEqual(before.history[0].best!);
  });

  test('runs 10 generations of 16 organisms and reports the real statistics', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('#btn-run')).toHaveText('Run to generation 10');
    await page.click('#btn-run');
    await expect(page.locator('#btn-stop')).toBeEnabled();
    await idle(page);
    const s = await snapshot(page);
    expect(s.generation).toBe(10);
    expect(s.history.length).toBe(11);
    expect(s.ids.length).toBe(16);
    for (let i = 1; i < s.history.length; i++) expect(s.history[i].championFitness!).toBeGreaterThanOrEqual(s.history[i - 1].championFitness!);
    // The dashboard shows the numbers held in the experiment state, not invented ones.
    const best = s.history[10].best!;
    const tiles = await page.locator('#dash-tiles').innerText();
    expect(tiles.replace(/−/g, '-')).toContain(best.toFixed(2));
    await expect(page.locator('#dash-verdict')).toContainText(/Best fitness rose|No improvement/);
    for (const id of ['chart-fitness', 'chart-diversity']) {
      const drawn = await page.evaluate((cid) => {
        const c = document.getElementById(cid) as HTMLCanvasElement;
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
        return n;
      }, id);
      expect(drawn, `${id} has drawn pixels`).toBeGreaterThan(200);
    }
    await expect(page.locator('#btn-run')).toHaveText('Run 10 more');
    await expect(page.locator('#lineage .step').first()).toBeVisible();
    expect(errors).toEqual([]);
    await page.screenshot({ path: 'test-results/screens/desktop-after-10-generations.png' });
  });

  test('Stop cancels at once, keeps finished results, and the run can be resumed', async ({ page }) => {
    await open(page);
    await page.click('#tab-lab');
    await page.fill('#lab-generations', '200');
    await page.locator('#lab-generations').dispatchEvent('change');
    await page.click('#btn-start-experiment');
    await idle(page);
    await page.click('#btn-run');
    await page.waitForFunction(() => Number(document.documentElement.dataset.generation) >= 2);
    // Stop in the middle of a generation's evaluation.
    await page.waitForFunction(() => {
      const evo = (window as any).artifactBreeder.evo;
      const done = evo.population.filter((p: any) => p.evaluation).length;
      return done >= 5 && done <= 12;
    });
    const t0 = Date.now();
    await page.click('#btn-stop');
    await idle(page);
    expect(Date.now() - t0).toBeLessThan(1500);
    const stopped = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      return { generation: app.evo.generation, evaluated: app.evo.population.filter((p: any) => p.evaluation).length, pending: app.evo.pendingTasks().length, history: app.evo.history.length, poolPending: app.pool.pending };
    });
    expect(stopped.generation).toBeGreaterThanOrEqual(2);
    expect(stopped.generation).toBeLessThan(200);
    expect(stopped.pending).toBeGreaterThan(0);
    expect(stopped.evaluated).toBeGreaterThanOrEqual(5); // finished results were kept
    expect(stopped.evaluated + stopped.pending).toBe(16);
    expect(stopped.poolPending).toBe(0);
    expect(stopped.history).toBe(stopped.generation); // no statistics for a half-evaluated generation
    await expect(page.locator('#status-text')).toContainText('Stopped');

    // Resume: the unfinished generation is completed first, then one more is evolved.
    await page.click('#btn-step');
    await idle(page);
    const s = await snapshot(page);
    expect(s.generation).toBe(stopped.generation + 1);
    expect(s.fitness.every((f) => typeof f === 'number')).toBe(true);
    expect(s.history.length).toBe(s.generation + 1);
  });

  test('the same seed reproduces the same experiment; a new seed does not', async ({ page }) => {
    await open(page);
    await startExperiment(page, 77);
    await expect(page.locator('#seed-now')).toHaveText('77');
    await expect(page.locator('#population-cards .card')).toHaveCount(8);
    for (let i = 0; i < 3; i++) {
      await page.click('#btn-step');
      await idle(page);
    }
    const first = await snapshot(page);

    await startExperiment(page, 77);
    for (let i = 0; i < 3; i++) {
      await page.click('#btn-step');
      await idle(page);
    }
    const second = await snapshot(page);
    expect(second.history).toEqual(first.history);
    expect(second.genomes).toEqual(first.genomes);

    await page.click('#btn-new-seed');
    await idle(page);
    const third = await snapshot(page);
    expect(third.seed).not.toBe(77);
    expect(third.generation).toBe(0);
    expect(third.genomes).not.toEqual(first.genomes);
  });

  test('example experiments start from their documented seeds', async ({ page }) => {
    await open(page);
    await page.click('#tab-lab');
    await page.click('#btn-example-C-steady-rough');
    await idle(page);
    const info = await page.evaluate(() => {
      const evo = (window as any).artifactBreeder.evo;
      return { seed: evo.config.seed, pop: evo.population.length, terrain: evo.sim.terrain, upright: evo.weights.upright };
    });
    expect(info).toEqual({ seed: 314159, pop: 20, terrain: 'rough', upright: 3 });
    await expect(page.locator('#seed-now')).toHaveText('314159');
  });
});

test.describe('inspecting and editing organisms', () => {
  test('selecting a card loads that organism into the arena and dashboard', async ({ page }) => {
    await open(page);
    const worst = page.locator('#population-cards .card').last();
    const id = await worst.getAttribute('data-id');
    await worst.click();
    await expect(worst).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#arena-who')).toContainText(id!);
    await expect(page.locator('#organism-name')).toContainText(id!);
    const steps = await page.evaluate(() => (window as any).artifactBreeder.arena.sim.steps as number);
    expect(steps).toBeLessThan(120); // arena restarted with the new organism
    // The dashboard links to the integrity check for this organism.
    await page.click('#btn-robustness');
    await expect(page.locator('#tab-integrity')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#integrity-organism')).toContainText(id!);
    await expect(page.locator('#integrity-status')).toContainText('complete', { timeout: 60_000 });
    await expect(page.locator('#integrity-table tbody tr')).toHaveCount(21);
  });

  test('editing a gene creates a new, valid, freshly evaluated candidate', async ({ page }) => {
    await open(page);
    const sourceId = await page.locator('#population-cards .card[aria-pressed="true"]').getAttribute('data-id');
    await page.click('#tab-genome');
    await expect(page.locator('#btn-apply-genome')).toBeDisabled();
    await page.click('#gene-chassis > summary');
    await page.fill('#g-chassis-length', '1.87');
    await page.locator('#g-chassis-length').dispatchEvent('change');
    await page.fill('#g-frequency', '99'); // out of range: must be clamped, not accepted
    await page.locator('#g-frequency').dispatchEvent('change');
    await expect(page.locator('#g-frequency')).toHaveValue('2.50');
    await expect(page.locator('#btn-apply-genome')).toBeEnabled();
    await page.click('#btn-apply-genome');
    await expect(page.locator('#genome-message')).toContainText('Added g0-16');
    await expect(page.locator('#population-cards .card')).toHaveCount(17);
    const added = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      const ind = app.evo.population.find((p: any) => p.id === 'g0-16');
      return { origin: ind.origin, parents: ind.parents, length: ind.genome.chassis.length, frequency: ind.genome.frequency, evaluated: !!ind.evaluation, interventions: app.evo.interventions.length, selected: app.selectedId };
    });
    expect(added).toEqual({ origin: 'edited', parents: [sourceId], length: 1.87, frequency: 2.5, evaluated: true, interventions: 1, selected: 'g0-16' });
    // The original organism is untouched.
    const original = await page.evaluate((sid) => (window as any).artifactBreeder.evo.population.find((p: any) => p.id === sid).genome.chassis.length, sourceId);
    expect(original).not.toBe(1.87);
  });

  test('structural edits and raw JSON are validated', async ({ page }) => {
    await open(page);
    await page.click('#tab-genome');
    const limbsBefore = await page.locator('#genome-editor > details[id^="g-l"]').count();
    await page.click('#btn-add-limb');
    await expect(page.locator('#genome-editor > details[id^="g-l"]')).toHaveCount(limbsBefore + 1);
    await page.click('#genome-json-details > summary');
    await page.fill('#genome-json', '{ this is not json');
    await page.click('#btn-load-json');
    await expect(page.locator('#genome-message')).toHaveClass(/error/);
    await expect(page.locator('#genome-message')).toContainText('not valid JSON');
    const valid = JSON.stringify({
      version: 1,
      chassis: { length: 1, height: 0.2, density: 5, friction: 0.8 },
      frequency: 1.2,
      limbs: [{ attachX: 0, attachY: -1, segments: [{ length: 0.4, width: 0.08, density: 5, friction: 1, restAngle: 0.3, limitLo: -0.7, limitHi: 0.7, amplitude: 0.5, bias: 0, phase: 0, harmonic: 1, maxTorque: 9999, maxSpeed: 4, direction: 1 }] }],
    });
    await page.fill('#genome-json', valid);
    await page.click('#btn-load-json');
    await expect(page.locator('#genome-message')).toHaveClass(/ok/);
    await expect(page.locator('#genome-editor > details[id^="g-l"]')).toHaveCount(1);
    await page.click('#btn-apply-genome');
    await expect(page.locator('#genome-message')).toContainText('Added');
    const torque = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      return app.current().genome.limbs[0].segments[0].maxTorque as number;
    });
    expect(torque).toBe(60); // clamped to the motor torque limit
  });
});

test.describe('archive and exports', () => {
  test('saves an artifact, keeps it across a reload, shows it in the arena and deletes it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await idle(page);
    const selected = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      return { id: app.selectedId as string, genome: JSON.stringify(app.current().genome), fitness: app.current().evaluation.fitness as number };
    });
    await page.fill('#artifact-name', 'Test Walker');
    await page.click('#btn-archive');
    await page.click('#tab-archive');
    await expect(page.locator('#archive-list .artifact')).toHaveCount(1);
    await expect(page.locator('#archive-list .artifact h3')).toHaveText('Test Walker');

    await page.reload();
    await idle(page);
    await page.click('#tab-archive');
    await expect(page.locator('#archive-list .artifact')).toHaveCount(1);
    const stored = await page.evaluate(() => {
      const a = (window as any).artifactBreeder.archive.list()[0];
      return { name: a.name, genome: JSON.stringify(a.genome), fitness: a.evaluation.fitness, seed: a.seed, id: a.individualId, history: a.history.length, hasSim: typeof a.sim.dt === 'number', ancestry: a.ancestry.length };
    });
    expect(stored).toEqual({ name: 'Test Walker', genome: selected.genome, fitness: selected.fitness, seed: 1, id: selected.id, history: 1, hasSim: true, ancestry: 1 });

    await page.click('#archive-list [data-action="view"]');
    await expect(page.locator('#arena-who')).toContainText('archive: Test Walker');

    await page.click('#archive-list [data-action="delete"]');
    await page.click('#archive-list [data-action="confirm-delete"]');
    await expect(page.locator('#archive-empty')).toBeVisible();
    await page.reload();
    await idle(page);
    expect(await page.evaluate(() => (window as any).artifactBreeder.archive.list().length)).toBe(0);
  });

  test('exports genome JSON, geometry JSON, SVG and experiment JSON that match the live state', async ({ page }) => {
    await open(page);
    const genome = await page.evaluate(() => JSON.stringify((window as any).artifactBreeder.current().genome));
    const parts = await page.evaluate(() => (window as any).artifactBreeder.arena.sim.plan.parts.length as number);

    await page.click('#btn-export-genome');
    await expect(page.locator('#export-dialog')).toBeVisible();
    const genomeFile = JSON.parse(await page.inputValue('#export-text'));
    expect(genomeFile.format).toBe('artifact-breeder.genome');
    expect(JSON.stringify(genomeFile.genome)).toBe(genome);
    expect(genomeFile.evaluation.metrics.valid).toBe(true);
    expect(genomeFile.provenance.experimentSeed).toBe(1);
    // A real file download with the same content.
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-download')]);
    expect(download.suggestedFilename()).toMatch(/\.genome\.json$/);
    const saved = fs.readFileSync((await download.path())!, 'utf8');
    expect(JSON.parse(saved)).toEqual(genomeFile);
    await page.click('#export-close');
    await expect(page.locator('#export-dialog')).toBeHidden();

    await page.click('#btn-export-geometry');
    const geometry = JSON.parse(await page.inputValue('#export-text'));
    expect(geometry.status).toBe('geometry-only');
    expect(geometry.parts.length).toBe(parts);
    expect(geometry.joints.length).toBe(parts - 1);
    await page.keyboard.press('Escape');

    await page.click('#btn-export-svg');
    await expect(page.locator('#export-preview svg')).toBeVisible();
    await expect(page.locator('#export-preview svg polygon')).toHaveCount(parts);
    const svg = await page.inputValue('#export-text');
    expect(svg).toContain('not a fabrication-ready assembly');
    await page.click('#export-close');

    await page.click('#tab-lab');
    await page.click('#btn-export-experiment');
    const experiment = JSON.parse(await page.inputValue('#export-text'));
    expect(experiment.format).toBe('artifact-breeder.experiment');
    expect(experiment.config.seed).toBe(1);
    expect(experiment.population.length).toBe(16);
    expect(experiment.history.length).toBe(1);
    expect(experiment.formatVersion).toBe(3);
    expect(experiment.sim.dt).toBeCloseTo(1 / 240, 12);
    expect(experiment.sim.velocityIterations).toBe(64);
    expect(experiment.sim.continuousPhysics).toBe(false);
    expect(experiment.population[0].evaluation.metrics.integrity.maxJointSeparation).toBeGreaterThanOrEqual(0);
    await page.click('#export-close');
  });

  test('an exported experiment file loads back to the same state', async ({ page }, testInfo) => {
    await open(page);
    await page.click('#btn-step');
    await idle(page);
    const before = await snapshot(page);
    const text = await page.evaluate(() => JSON.stringify((window as any).artifactBreeder.evo.serialize()));
    const file = testInfo.outputPath('experiment.json');
    fs.writeFileSync(file, text);
    await page.click('#btn-new-seed');
    await idle(page);
    await page.click('#tab-lab');
    await page.setInputFiles('#experiment-file', file);
    await expect(page.locator('#lab-message')).toContainText('Loaded experiment');
    await idle(page);
    const after = await snapshot(page);
    expect(after).toEqual(before);
  });
});

test.describe('web workers', () => {
  test('evaluations run in workers and give exactly the main-thread results', async ({ page }) => {
    const run = async (hash: string) => {
      await page.goto('about:blank');
      await page.goto('/' + hash);
      await idle(page);
      const pool = await page.evaluate(() => ({ mode: (window as any).artifactBreeder.pool.mode, workers: (window as any).artifactBreeder.pool.workerCount }));
      await startExperiment(page, 4242);
      for (let i = 0; i < 2; i++) {
        await page.click('#btn-step');
        await idle(page);
      }
      const full = await page.evaluate(() => JSON.stringify((window as any).artifactBreeder.evo.serialize()));
      return { pool, full };
    };
    const workers = await run('');
    const main = await run('#main-thread');
    expect(workers.pool.mode).toBe('workers');
    expect(workers.pool.workers).toBeGreaterThanOrEqual(1);
    expect(main.pool).toEqual({ mode: 'main-thread', workers: 0 });
    // Whole experiment state — genomes, every metric, history — is identical.
    expect(workers.full).toBe(main.full);
  });

  test('the interface keeps animating while a generation is evaluated', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const w = window as any;
      w.__gaps = [];
      let last = performance.now();
      const tick = (t: number) => {
        if (document.documentElement.dataset.running === 'true') w.__gaps.push(t - last);
        last = t;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.click('#btn-step');
    await page.waitForFunction(() => document.documentElement.dataset.running === 'true');
    const stepsBefore = await page.evaluate(() => (window as any).artifactBreeder.arena.sim.steps as number);
    await page.waitForFunction(
      (before) =>
        document.documentElement.dataset.running === 'true' &&
        (window as any).artifactBreeder.arena.sim.steps !== before,
      stepsBefore,
      { polling: 20 },
    );
    const stepsDuring = await page.evaluate(() => (window as any).artifactBreeder.arena.sim.steps as number);
    await page.waitForFunction(() => document.documentElement.dataset.generation === '1');
    await idle(page);
    const gaps: number[] = await page.evaluate(() => (window as any).__gaps);
    const sorted = [...gaps].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    test.info().annotations.push({ type: 'frame gaps while evolving', description: `frames ${gaps.length}, median ${median.toFixed(1)} ms, 95th pct ${p95.toFixed(1)} ms, max ${sorted[sorted.length - 1].toFixed(1)} ms` });
    console.log(`frame gaps while evolving: frames ${gaps.length}, median ${median.toFixed(1)} ms, 95th pct ${p95.toFixed(1)} ms, max ${sorted[sorted.length - 1].toFixed(1)} ms`);
    expect(gaps.length).toBeGreaterThan(20);
    // One evaluation takes ~90 ms on the main thread; with workers frames keep coming.
    expect(median).toBeLessThan(40);
    expect(p95).toBeLessThan(90);
    // Sampled while evaluation was still running, before completion can reset the arena.
    expect(stepsDuring).not.toBe(stepsBefore);
  });

  test('memory does not grow without bound over 25 generations', async ({ page }) => {
    await open(page);
    await startExperiment(page, 9, 8);
    const heap = () =>
      page.evaluate(() => {
        (window as any).gc?.();
        return { used: (performance as any).memory.usedJSHeapSize as number, hasGc: typeof (window as any).gc === 'function' };
      });
    for (let i = 0; i < 5; i++) {
      await page.click('#btn-step');
      await idle(page);
    }
    const early = await heap();
    for (let i = 0; i < 20; i++) {
      await page.click('#btn-step');
      await idle(page);
    }
    const late = await heap();
    const info = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      return { generation: app.evo.generation, workers: app.pool.workerCount, pending: app.pool.pending, completed: app.pool.completed, lineage: app.evo.getLineage().length };
    });
    const growthMb = (late.used - early.used) / 1e6;
    console.log(`main-thread heap after gc: generation 5 ${(early.used / 1e6).toFixed(1)} MB, generation 25 ${(late.used / 1e6).toFixed(1)} MB, growth ${growthMb.toFixed(1)} MB (gc exposed: ${early.hasGc})`);
    expect(early.hasGc).toBe(true);
    expect(info.generation).toBe(25);
    expect(info.pending).toBe(0);
    expect(info.workers).toBeGreaterThanOrEqual(1);
    // Only the lineage records and history grow: 20 generations × 8 organisms of small records.
    expect(info.lineage).toBe(26 * 8);
    expect(growthMb).toBeLessThan(10);
  });
});

test.describe('robust evolution', () => {
  test('robust mode screens everyone, validates the leaders and ranks them by their worst run', async ({ page }) => {
    const errors = await open(page);
    await page.click('#tab-lab');
    await page.selectOption('#lab-mode', 'robust');
    await expect(page.locator('#lab-mode-hint')).toContainText('held out');
    await page.fill('#lab-seed', '31');
    await page.locator('#lab-seed').dispatchEvent('change');
    await page.click('#btn-start-experiment');
    await idle(page);
    await page.click('#btn-step');
    await idle(page);
    const state = await page.evaluate(() => {
      const evo = (window as any).artifactBreeder.evo;
      const ranked = evo.ranked();
      return {
        robust: evo.config.robust,
        k: evo.config.validateTop,
        top: ranked.slice(0, evo.config.validateTop).map((p: any) => ({ validated: !!p.validation?.complete, valid: p.evaluation.metrics.valid, score: evo.score(p), nominal: p.evaluation.fitness, runs: p.validation ? Object.keys(p.validation.runs).sort() : [], worst: p.validation ? Math.min(p.evaluation.fitness, ...Object.values(p.validation.runs).map((r: any) => r.fitness)) : null })),
        validated: evo.population.filter((p: any) => p.validation?.complete).length,
        conditions: [...new Set(evo.population.flatMap((p: any) => (p.validation ? Object.keys(p.validation.runs) : [])))].sort(),
        champion: evo.champion ? { validated: !!evo.champion.validation?.complete, score: evo.score(evo.champion) } : null,
        cost: evo.cost,
        simRuns: evo.simRuns,
        pending: evo.pendingTasks().length,
        elites: evo.population.filter((p: any) => p.origin === 'elite').map((p: any) => !!p.validation?.complete),
      };
    });
    expect(state.robust).toBe(true);
    expect(state.pending).toBe(0);
    for (const t of state.top.filter((x: any) => x.valid)) {
      expect(t.validated).toBe(true);
      expect(t.runs).toEqual(['double-iterations', 'half-timestep', 'raised-start']);
      expect(t.score).toBe(t.worst);
      expect(t.score).toBeLessThanOrEqual(t.nominal);
    }
    expect(state.validated).toBeGreaterThanOrEqual(1);
    expect(state.validated).toBeLessThan(16);
    // The held-out setting is never part of optimisation.
    expect(state.conditions).toEqual(['double-iterations', 'half-timestep', 'raised-start']);
    expect(state.champion!.validated).toBe(true);
    expect(state.elites).toEqual([true, true]);
    expect(state.cost).toBeGreaterThan(state.simRuns - 0.001); // validation runs cost more than nominal ones
    await expect(page.locator('#population-cards .card[data-validated="true"]')).toHaveCount(state.validated);
    await expect(page.locator('#population-cards .card').first()).toContainText('validated');
    await page.click('#tab-dashboard');
    await expect(page.locator('#dash-tiles')).toContainText('Robust');
    await expect(page.locator('#fitness-legend')).toContainText('Best robust');
    expect(errors).toEqual([]);
  });
});

test.describe('physics integrity panel', () => {
  test('checks the selected organism under other numerical settings and reports a verdict', async ({ page }) => {
    const errors = await open(page);
    await page.click('#tab-integrity');
    await expect(page.locator('#integrity-scope')).toContainText('not a convergence guarantee or hardware validation');
    await expect(page.locator('#integrity-table tbody tr')).toHaveCount(21);
    await expect(page.locator('#integrity-robust')).toHaveText('not run');
    await page.click('#btn-integrity');
    await expect(page.locator('#integrity-status')).toContainText('complete', { timeout: 60_000 });
    for (const id of ['nominal', 'half-timestep', 'double-iterations', 'raised-start', 'held-out', 'double-timestep', 'quarter-timestep', 'unpowered', 'legacy-v01']) {
      await expect(page.locator(`#integrity-table tr[data-run="${id}"] td[data-col="distance"]`)).toContainText(/m|DQ/);
    }
    await expect(page.locator('#integrity-verdict')).toBeVisible();
    await expect(page.locator('#integrity-verdict')).toContainText('No hardware validation');
    await expect(page.locator('#integrity-chart-box')).toBeVisible();
    const check = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      const panel = app.integrity;
      const results = Object.fromEntries(panel.results);
      const v = app.current();
      return {
        verdict: panel.lastVerdict.verdict,
        nominalIsStored: JSON.stringify(results.nominal) === JSON.stringify(v.evaluation),
        heldOutDt: panel.suite.find((r: any) => r.id === 'held-out').sim.dt,
        heldOutIts: panel.suite.find((r: any) => r.id === 'held-out').sim.velocityIterations,
        twin: Math.abs(results.unpowered.metrics.distance),
        robustShown: document.getElementById('integrity-robust')!.textContent,
        robustTrue: Math.min(results.nominal.fitness, results['half-timestep'].fitness, results['double-iterations'].fitness, results['raised-start'].fitness),
      };
    });
    expect(['consistent', 'sensitive', 'not-credible', 'no-locomotion']).toContain(check.verdict);
    expect(check.nominalIsStored).toBe(true);
    expect(check.heldOutDt).toBeCloseTo(1 / 960, 12);
    expect(check.heldOutIts).toBe(128);
    expect(check.twin).toBeLessThan(0.5);
    expect(Number(check.robustShown!.replace('−', '-'))).toBeCloseTo(check.robustTrue, 2);
    expect(errors).toEqual([]);
  });

  test('exposes the v0.1 champion B as a solver artefact', async ({ page }) => {
    await open(page);
    // Score champion B exactly as v0.1 did: start the legacy-solver example and load its genome.
    await page.click('#tab-lab');
    await page.click('#btn-example-E-legacy-solver');
    await idle(page);
    await expect(page.locator('#lab-legacy-warning')).toBeVisible();
    const genome = fs.readFileSync(path.resolve('baseline/v0.1/experiments/B-efficient.champion.genome.json'), 'utf8');
    const stored = JSON.parse(genome).evaluation.metrics.distance as number;
    await page.click('#tab-genome');
    await page.click('#genome-json-details > summary');
    await page.fill('#genome-json', genome);
    await page.click('#btn-load-json');
    await page.click('#btn-apply-genome');
    await expect(page.locator('#genome-message')).toContainText('Added');
    const scored = await page.evaluate(() => (window as any).artifactBreeder.current().evaluation.metrics.distance as number);
    // The stored number was computed in Node. Chrome agrees to well under a micrometre, not bit for bit.
    expect(Math.abs(scored - stored)).toBeLessThan(1e-6);
    expect(scored).toBeGreaterThan(12);

    await page.click('#tab-integrity');
    await page.click('#btn-integrity');
    await expect(page.locator('#integrity-status')).toContainText('complete', { timeout: 90_000 });
    await expect(page.locator('#integrity-verdict')).toHaveAttribute('data-verdict', 'not-credible');
    await expect(page.locator('#integrity-verdict')).toContainText('Not credible');
    await expect(page.locator('#integrity-warnings')).toContainText('v0.1-style solver settings');
    const upgraded = await page.evaluate(() => Object.fromEntries((window as any).artifactBreeder.integrity.results).upgrade.metrics.distance as number);
    expect(upgraded).toBeLessThan(5);
    await page.screenshot({ path: 'test-results/screens/integrity-champion-B.png' });
  });

  test('a v0.1 experiment file loads, is flagged as legacy and reproduces its v0.1 numbers', async ({ page }) => {
    await open(page);
    const file = path.resolve('baseline/v0.1/experiments/A-go-far.experiment.json');
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    await page.click('#tab-lab');
    await page.setInputFiles('#experiment-file', file);
    await expect(page.locator('#lab-message')).toContainText('Loaded experiment');
    await idle(page);
    const loaded = await page.evaluate(() => {
      const evo = (window as any).artifactBreeder.evo;
      return { generation: evo.generation, toi: evo.sim.continuousPhysics, its: evo.sim.velocityIterations, dt: evo.sim.dt, best: evo.history.map((h: any) => h.best), guard: evo.sim.maxJointSeparation };
    });
    expect(loaded.generation).toBe(10);
    expect(loaded.toi).toBe(true);
    expect(loaded.its).toBe(8);
    expect(loaded.dt).toBeCloseTo(1 / 120, 12);
    expect(loaded.guard).toBe(0);
    expect(loaded.best).toEqual(stored.history.map((h: any) => h.best));
    await expect(page.locator('#lab-legacy-warning')).toBeVisible();
    await expect(page.locator('#seed-now')).toHaveText('20261117');
    // The arena replay of the v0.1 champion reproduces the stored v0.1 evaluation. The file was
    // written by Node, so agreement is to within 0.01 mm ('close'), not bit for bit.
    await page.selectOption('#speed-select', '8');
    await page.click('#btn-reset');
    await expect(page.locator('#replay-note')).toHaveAttribute('data-match', /^(true|close)$/, { timeout: 30_000 });
    await expect(page.locator('#replay-note')).toContainText(/reproduced|matches/);
    const gap = await page.evaluate(() => {
      const app = (window as any).artifactBreeder;
      return Math.abs(app.arena.sim.metrics().distance - app.current().evaluation.metrics.distance);
    });
    expect(gap).toBeLessThan(1e-6);
    await page.click('#tab-dashboard');
    await expect(page.locator('#dash-warnings')).toContainText('v0.1-style solver settings');
  });
});

test.describe('offline build', () => {
  test('dist/index.html runs from file:// with all network access blocked', async ({ browser }) => {
    const context = await browser.newContext();
    const requests: string[] = [];
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('file:')) return route.continue();
      requests.push(url);
      return route.abort();
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('file://' + path.resolve('dist/index.html'));
    await idle(page);
    await expect(page.locator('#population-cards .card')).toHaveCount(16);
    await page.click('#btn-step');
    await idle(page);
    expect((await snapshot(page)).generation).toBe(1);
    // Bundled fonts are present without any network request.
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [document.fonts.check("500 15px 'Barlow Semi Condensed'"), document.fonts.check("400 12px 'IBM Plex Mono'")];
    });
    expect(fonts).toEqual([true, true]);
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
    // Web Workers run from the single file under file:// too (inlined, started from a blob: URL).
    const pool = await page.evaluate(() => ({ mode: (window as any).artifactBreeder.pool.mode, workers: (window as any).artifactBreeder.pool.workerCount, reason: (window as any).artifactBreeder.pool.fallbackReason }));
    expect(pool.reason).toBeNull();
    expect(pool.mode).toBe('workers');
    expect(pool.workers).toBeGreaterThanOrEqual(1);
    await page.click('#tab-integrity');
    await page.click('#btn-integrity');
    await expect(page.locator('#integrity-status')).toContainText('complete', { timeout: 60_000 });
    await expect(page.locator('#integrity-verdict')).toBeVisible();
    const html = fs.readFileSync(path.resolve('dist/index.html'), 'utf8');
    expect(html).not.toMatch(/<script[^>]+src=["']https?:/);
    expect(html).not.toMatch(/<link[^>]+href=["']https?:/);
    await context.close();
  });
});

test('phone layout screenshot after evolution (visual record)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.click('#btn-run');
  await idle(page);
  await page.click('#tab-dashboard');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/screens/phone-dashboard.png', fullPage: true });
  await page.click('#tab-genome');
  await page.click('#gene-chassis > summary');
  await page.screenshot({ path: 'test-results/screens/phone-genome.png', fullPage: true });
  expect((await snapshot(page)).generation).toBe(10);
});

test.describe('v0.3 adaptive validation and evidence',()=>{
  test('adaptive mode validates its leaders in workers and survives another generation',async({page})=>{
    await open(page);await page.click('#tab-lab');await page.selectOption('#lab-mode','adaptive');
    await page.fill('#lab-population','8');await page.locator('#lab-population').dispatchEvent('change');
    await page.click('#btn-start-experiment');await idle(page);
    const check=()=>page.evaluate(()=>{const a=(window as any).artifactBreeder;return {adaptive:a.evo.config.adaptive,workers:a.pool.mode,champ:a.evo.champion?.validation?.complete,leaders:a.evo.ranked().slice(0,a.evo.config.validateTop).every((p:any)=>!p.evaluation.metrics.valid||p.validation?.complete),format:a.evo.serialize().formatVersion};});
    expect(await check()).toEqual({adaptive:true,workers:'workers',champ:true,leaders:true,format:3});
    await page.click('#btn-step');await idle(page);expect((await check()).leaders).toBe(true);
    await page.click('#tab-dashboard');await expect(page.locator('#dash-tiles')).toContainText('Adaptive');
  });
  test('reports numerical agreement separately and exports exact diagnostic settings',async({page})=>{
    await open(page);await page.click('#tab-integrity');await page.click('#btn-integrity');
    await expect(page.locator('#integrity-status')).toContainText('complete',{timeout:120_000});
    await expect(page.locator('#integrity-table tbody tr')).toHaveCount(21);
    await expect(page.locator('#numerical-agreement')).toHaveAttribute('data-status',/agreement|unresolved|disqualified/);
    await expect(page.locator('#integrity-verdict')).toContainText('Independent mechanical holdouts');
    await page.click('#btn-export-integrity');
    await expect(page.locator('#export-dialog')).toBeVisible();
    const raw=await page.locator('#export-text').inputValue();const data=JSON.parse(raw);
    expect(data.suite).toHaveLength(21);expect(Object.keys(data.results)).toHaveLength(21);
    expect(data.results['strict-quarter'].metrics.simTime).toBe(14);
  });
});

test('trajectory worker exports bounded, reproducible SI evidence',async({page})=>{
 await open(page);await page.click('#tab-integrity');await page.click('#btn-export-trace');
 await expect(page.locator('#export-dialog')).toBeVisible({timeout:120_000});
 const d=JSON.parse(await page.locator('#export-text').inputValue());
 expect(d.appVersion).toBe(manifest.version);expect(d.schemaVersion).toBe(1);expect(d.units.time).toBe('s');
 expect(d.samples.length).toBeGreaterThan(1);expect(d.samples.length).toBeLessThanOrEqual(2000);expect(d.events.length).toBeLessThanOrEqual(4000);
 const selected=await page.evaluate(()=>(window as any).artifactBreeder.current().evaluation.metrics);
 expect(d.metrics).toEqual(selected);expect(d.samples[0].time).toBe(0);expect(d.samples.at(-1).terminal).toBe(true);
});
