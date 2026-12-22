/** Evolution Dashboard: generation statistics, charts and the selected organism's measurements. */
import type { App } from './app';
import { h, clear, fmt } from './dom';
import { drawLineChart } from './charts';
import { nickname } from './names';
import { exportCadGeometry, exportGenome, exportSvg } from '../core/exports';
import { integrityWarnings } from '../core/integrity';

const SERIES = {
  best: '#e8a23d',
  mean: '#58c4d6',
  median: '#c98bd6',
  champion: '#e9edf4',
  robust: '#8fcf7a',
  diversity: '#8fcf7a',
};

export class DashboardPanel {
  readonly el: HTMLElement;
  private tiles = h('div', { class: 'tiles', id: 'dash-tiles' });
  private verdict = h('p', { class: 'hint', id: 'dash-verdict' });
  private fitnessCanvas = h('canvas', { id: 'chart-fitness' });
  private diversityCanvas = h('canvas', { id: 'chart-diversity' });
  private organism = h('div', { class: 'block', id: 'organism-stats' });
  private robustness = h('div', { class: 'block', id: 'robustness' });
  private fitnessLegend = h('div', { class: 'legend', id: 'fitness-legend' });

  constructor(private app: App) {
    const legend = (items: [string, string][]) => h('div', { class: 'legend' }, items.map(([label, color]) => h('span', null, h('i', { style: `background:${color}` }), label)));
    this.el = h(
      'section',
      { class: 'panel', id: 'panel-dashboard', 'aria-label': 'Evolution dashboard' },
      h('div', { class: 'block' }, h('h2', null, 'This experiment'), this.tiles, this.verdict),
      h(
        'div',
        { class: 'block' },
        h('h2', null, 'Fitness by generation'),
        h(
          'div',
          { class: 'chart' },
          this.fitnessLegend,
          this.fitnessCanvas,
        ),
      ),
      h('div', { class: 'block' }, h('h2', null, 'Population diversity'), h('div', { class: 'chart short' }, legend([['Mean pairwise genome distance (0 = clones)', SERIES.diversity]]), this.diversityCanvas)),
      this.organism,
      this.robustness,
    );
  }

  render(): void {
    const evo = this.app.evo;
    if (!evo) return;
    const stats = evo.history[evo.history.length - 1];
    const tile = (k: string, v: string, s = '') => h('div', { class: 'tile' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v), s ? h('div', { class: 's' }, s) : null);
    const robust = evo.config.robust;
    clear(this.tiles);
    this.tiles.append(
      tile('Generation', String(evo.generation), `target ${Math.max(this.app.target, evo.generation)}`),
      tile(robust ? 'Best nominal fitness' : 'Best fitness', fmt(stats?.best), stats?.bestId ?? ''),
      tile(robust ? 'Best robust so far' : 'Best so far', fmt(evo.champion ? evo.score(evo.champion) : null), evo.champion ? `${evo.champion.id}` : robust ? 'none validated yet' : ''),
      tile('Mean', fmt(stats?.mean)),
      tile('Median', fmt(stats?.median)),
      tile('Diversity', fmt(stats?.diversity, 3), stats ? `${stats.disqualified} disqualified` : ''),
      tile('Scoring', evo.config.adaptive ? 'Adaptive' : robust ? 'Robust' : 'Single run', robust ? `${stats?.validated ?? 0} validated this generation` : 'original objective'),
      tile('Physics runs', String(evo.simRuns), `${this.app.pool.mode === 'workers' ? `${this.app.pool.workerCount} worker${this.app.pool.workerCount === 1 ? '' : 's'}` : 'main thread'}`),
      tile('Compute', fmt(evo.cost, 0), 'modeled nominal-run equivalents'),
    );
    clear(this.fitnessLegend);
    const legendItems: [string, string][] = [
      [robust ? 'Best nominal' : 'Best', SERIES.best],
      ['Mean', SERIES.mean],
      ['Median', SERIES.median],
      [robust ? 'Best robust so far' : 'Best so far', SERIES.champion],
    ];
    if (robust) legendItems.push(['Best robust, this generation', SERIES.robust]);
    for (const [label, color] of legendItems) this.fitnessLegend.append(h('span', null, h('i', { style: `background:${color}` }), label));

    // A plain statement of what actually happened; no promise of improvement.
    const h0 = evo.history[0];
    const start = robust ? (h0?.championFitness ?? null) : (h0?.best ?? null);
    const what = robust ? 'Best robust score' : 'Best fitness';
    if (evo.history.length < 2 || !h0 || start === null || stats?.championFitness == null) {
      this.verdict.textContent = robust
        ? 'Generation 0 is a random population. Its leaders have been re-run under three other numerical settings; the robust score is the worst of those runs.'
        : 'Generation 0 is a random population. Evolve it to see whether selection finds anything better.';
    } else {
      const delta = stats.championFitness - start;
      const lastGain = [...evo.history].reverse().find((s, i, arr) => {
        const prev = arr[i + 1];
        return prev && s.championFitness !== null && prev.championFitness !== null && s.championFitness > prev.championFitness;
      });
      this.verdict.textContent =
        delta > 1e-9
          ? `${what} rose from ${fmt(start)} to ${fmt(stats.championFitness)} over ${evo.generation} generation${evo.generation === 1 ? '' : 's'}; the last gain came in generation ${lastGain?.generation ?? 0}.`
          : `No improvement over the random start after ${evo.generation} generation${evo.generation === 1 ? '' : 's'}: ${what.toLowerCase()} is still ${fmt(start)}.`;
    }
    this.redrawCharts();
    this.renderOrganism();
  }

  redrawCharts(): void {
    const evo = this.app.evo;
    if (!evo || this.el.hidden) return;
    const hist = evo.history;
    drawLineChart(
      this.fitnessCanvas,
      [
        { label: 'Mean', color: SERIES.mean, values: hist.map((s) => s.mean) },
        { label: 'Median', color: SERIES.median, values: hist.map((s) => s.median) },
        { label: 'Best so far', color: SERIES.champion, values: hist.map((s) => s.championFitness), dashed: true, width: 1.2 },
        ...(evo.config.robust ? [{ label: 'Best robust', color: SERIES.robust, values: hist.map((s) => s.bestRobust ?? null), width: 1.6 }] : []),
        { label: 'Best', color: SERIES.best, values: hist.map((s) => s.best), width: 2.2 },
      ],
      { yLabel: 'fitness [m]' },
    );
    drawLineChart(this.diversityCanvas, [{ label: 'Diversity', color: SERIES.diversity, values: hist.map((s) => s.diversity) }], { yLabel: 'distance', minZero: true, digits: 2 });
  }

  private renderOrganism(): void {
    const v = this.app.current();
    clear(this.organism);
    clear(this.robustness);
    if (!v) {
      this.organism.append(h('h2', null, 'Selected organism'), h('div', { class: 'empty' }, 'Select an organism in the population to see its measurements.'));
      return;
    }
    const ev = v.evaluation;
    const name = nickname(v.genome);
    const tags: HTMLElement[] = [];
    if (v.individual) tags.push(h('span', { class: 'tag' }, v.individual.origin));
    else tags.push(h('span', { class: 'tag' }, 'archived'));
    if (ev && !ev.metrics.valid) tags.push(h('span', { class: 'tag bad' }, 'disqualified'));
    if (v.validation?.complete) tags.push(h('span', { class: 'tag good' }, 'validated'));
    if (v.individual && this.app.evo.champion?.id === v.individual.id) tags.push(h('span', { class: 'tag champion' }, 'best so far'));

    const rows: [string, string][] = [];
    if (ev) {
      const m = ev.metrics;
      if (!m.valid) rows.push(['Disqualified', m.dqReason ?? 'unknown']);
      if (v.validation?.complete) {
        rows.push(['Robust score (worst of 4 runs)', fmt(v.validation.robustFitness)], ['Weakest setting', v.validation.worstCondition.replace(/-/g, ' ')], ['Fitness spread over the 4 runs (sd)', fmt(v.validation.sdFitness)]);
      }
      rows.push(
        [v.validation?.complete ? 'Nominal fitness' : 'Fitness', fmt(ev.fitness)],
        ['Net forward displacement', `${fmt(m.distance)} m`],
        ['Displacement, second half', `${fmt(m.distanceLate)} m`],
        ['Mean speed', `${fmt(m.meanSpeed, 3)} m/s`],
        ['Motor work', `${fmt(m.energy, 0)} J`],
        ['Cost of transport E/(m·g·d)', m.costOfTransport === null ? '–' : fmt(m.costOfTransport, 2)],
        ['Time upright', `${fmt(m.uprightFraction * 100, 0)} %`],
        ['Mass', `${fmt(m.mass, 2)} kg`],
        ['Moving segments / motors', String(m.segments)],
        ['Peak body speed', `${fmt(m.peakSpeed, 1)} m/s`],
        ['Drift while settling (unscored)', `${fmt(m.settleDrift)} m`],
      );
      if (m.integrity) {
        rows.push(
          ['Widest joint gap', `${fmt(m.integrity.maxJointSeparation * 1000, 1)} mm`],
          ['Deepest ground penetration', `${fmt(m.integrity.maxPenetration * 1000, 1)} mm`],
          ['Energy/work residual rise', `${fmt(m.integrity.energyCreated, 2)} J`],
        );
      }
    }
    const table = h('table', { class: 'kv' }, h('tbody', null, rows.map(([k, val]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', null, val)))));

    const terms = ev?.metrics.valid
      ? h(
          'table',
          { class: 'kv', id: 'fitness-terms' },
          h(
            'tbody',
            null,
            (
              [
                ['Distance term', ev.terms.distance],
                ['Sustained-progress term', ev.terms.sustained],
                ['Upright penalty', ev.terms.upright],
                ['Energy penalty', ev.terms.energy],
                ['Complexity penalty', ev.terms.complexity],
              ] as [string, number][]
            ).map(([k, val]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', null, `${val >= 0 ? '+' : ''}${fmt(val)}`))),
          ),
        )
      : null;

    const lineage = v.individual
      ? h(
          'div',
          { class: 'lineage', id: 'lineage' },
          this.app.evo.ancestry(v.individual.id).flatMap((rec, i) => [
            i > 0 ? '→' : null,
            h('span', { class: 'step', title: `${rec.origin}${rec.fitness !== null ? `, fitness ${rec.fitness.toFixed(2)}` : ''}` }, `${rec.id} ${rec.fitness !== null && rec.valid ? fmt(rec.fitness, 1) : rec.valid === false ? 'DQ' : ''}`),
          ]),
        )
      : null;

    const nameInput = h('input', { type: 'text', id: 'artifact-name', value: name, 'aria-label': 'Artifact name', style: 'flex:1 1 140px' });
    const exportName = () => (nameInput.value.trim() || name).replace(/[^\w.-]+/g, '-');
    const provenance = v.individual
      ? { experimentSeed: this.app.evo.config.seed, generation: v.individual.generation, id: v.individual.id, origin: v.individual.origin, parents: v.individual.parents, sim: v.sim, weights: v.weights }
      : { source: v.label, sim: v.sim, weights: v.weights };

    const content = h(
      'div',
      { class: 'block', style: 'gap:14px' },
      h('div', { class: 'panel-head' }, h('h2', null, 'Selected organism'), h('div', { class: 'row' }, tags)),
      h('h3', { id: 'organism-name' }, `${name} · ${v.label}`),
      v.individual?.mutations.length ? h('p', { class: 'hint' }, `How it was made: ${v.individual.mutations.join(', ')}.`) : null,
      ev ? h('div', { class: 'scroll-x' }, table) : h('div', { class: 'empty' }, 'Not evaluated yet.'),
      terms ? h('div', { class: 'block' }, h('h2', null, 'Fitness breakdown [m]'), terms) : null,
      lineage ? h('div', { class: 'block' }, h('h2', null, 'Ancestry (first parent)'), lineage) : null,
      h(
        'div',
        { class: 'block' },
        h('h2', null, 'Keep or export'),
        h(
          'div',
          { class: 'row' },
          nameInput,
          h(
            'button',
            {
              id: 'btn-archive',
              class: 'primary',
              disabled: !v.individual,
              title: v.individual ? '' : 'Already in the archive',
              onclick: () => this.app.saveToArchive(nameInput.value.trim() || name),
            },
            'Save to archive',
          ),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              id: 'btn-export-genome',
              class: 'small',
              onclick: () => this.app.exporter.open({ title: 'Genome JSON', filename: `${exportName()}.genome.json`, text: JSON.stringify(exportGenome(v.genome, nameInput.value.trim() || name, ev, provenance), null, 2), mime: 'application/json' }),
            },
            'Genome JSON',
          ),
          h(
            'button',
            {
              id: 'btn-export-svg',
              class: 'small',
              onclick: () => this.app.exporter.open({ title: 'SVG mechanism diagram', filename: `${exportName()}.svg`, text: exportSvg(v.genome, nameInput.value.trim() || name, ev), mime: 'image/svg+xml' }),
            },
            'SVG diagram',
          ),
          h(
            'button',
            {
              id: 'btn-export-geometry',
              class: 'small',
              onclick: () => this.app.exporter.open({ title: '2D geometry for CAD reconstruction', filename: `${exportName()}.geometry.json`, text: JSON.stringify(exportCadGeometry(v.genome, nameInput.value.trim() || name), null, 2), mime: 'application/json' }),
            },
            'Geometry JSON',
          ),
        ),
      ),
    );
    this.organism.append(content);

    const warnings = ev ? integrityWarnings(ev.metrics, v.sim) : [];
    this.robustness.append(
      h('h2', null, 'Physics integrity'),
      warnings.length
        ? h('ul', { class: 'warnings', id: 'dash-warnings' }, warnings.map((w) => h('li', null, w.message)))
        : h('p', { class: 'hint', id: 'dash-warnings' }, ev ? 'No numerical warnings for the scored run.' : 'Not evaluated yet.'),
      h('p', { class: 'hint' }, 'A single score says nothing about whether it would survive a finer timestep or a harder-working solver. The Integrity tab re-runs this organism under those settings.'),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            id: 'btn-robustness',
            class: 'small',
            disabled: !ev,
            onclick: () => this.app.openIntegrity(),
          },
          'Open integrity check',
        ),
      ),
    );
  }
}
