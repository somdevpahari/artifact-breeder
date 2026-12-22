/**
 * Physics Integrity panel: re-runs the selected organism under other numerical settings
 * and reports whether its score holds up. This checks the simulation, not the machine.
 */
import type { App } from './app';
import { h, clear, fmt } from './dom';
import { drawLineChart } from './charts';
import { nickname } from './names';
import type { Evaluation } from '../core/fitness';
import { buildSuite, integrityWarnings, robustnessVerdict, unpoweredTwin, VALIDATION_CONDITIONS, type SuiteRun, type VerdictInfo } from '../core/integrity';
import { numericalAgreement, spread, MECHANICAL_PROBES, MECHANICAL_HOLDOUTS } from '../core/robustness';
import { isLegacyNumerics } from '../core/physics';
import TraceWorker from './traceWorker?worker&inline';
import {APP_VERSION} from '../core/exports';
import { ReliabilityPanel } from './reliabilityPanel';
import { CancelledError } from './workerPool';

const ROLE_TAG: Record<string, string> = {
  mechanical: 'physical',
  nominal: 'scored',
  upgrade: 'check',
  validation: 'validation',
  'held-out': 'held-out',
  convergence: 'curve',
  control: 'control',
  legacy: 'v0.1',
};

export class IntegrityPanel {
  readonly el: HTMLElement;
  private head = h('div', { class: 'block', id: 'integrity-head' });
  private verdict = h('div', { class: 'verdict', id: 'integrity-verdict', hidden: true });
  private chartBox = h('div', { class: 'chart short', id: 'integrity-chart-box', hidden: true });
  private chart = h('canvas', { id: 'integrity-chart' });
  private table = h('div', { class: 'scroll-x', id: 'integrity-table' });
  private warnings = h('div', { class: 'block', id: 'integrity-warnings' });
  private status = h('span', { class: 'hint', id: 'integrity-status' });
  private btn = h('button', { id: 'btn-integrity', class: 'primary', onclick: () => void this.run() }, 'Run integrity check');
  private traceWorker: Worker | null = null;
  private traceButton = h('button', {id:'btn-export-trace', onclick:()=>this.exportTrace()}, 'Export trajectory');
  private results = new Map<string, Evaluation>();
  private suite: SuiteRun[] = [];
  private busy = false;
  private token = 0;
  /** Verdict of the last completed check (read by automated tests). */
  lastVerdict: VerdictInfo | null = null;

  private readonly reliability: ReliabilityPanel;

  constructor(private app: App) {
    this.reliability = new ReliabilityPanel(app);
    this.chartBox.append(h('div', { class: 'legend' }, h('span', null, h('i', { style: 'background:#58c4d6' }), 'Net displacement [m] against timestep, at the base solver effort')), this.chart);
    this.el = h(
      'section',
      { class: 'panel', id: 'panel-integrity', 'aria-label': 'Physics integrity' },
      h(
        'div',
        { class: 'block' },
        h('h2', null, 'Physics integrity'),
        h(
          'p',
          { class: 'hint' },
          'Tests numerical refinement separately from physical changes in height, orientation, friction, terrain and contact restitution. Physical sensitivity can be real; these probes do not establish chaos or isolate a unique cause.',
        ),
        h('p', { class: 'hint', id: 'integrity-scope' }, 'This is a check of the simulation. Agreement on these tests is finite evidence, not a convergence guarantee or hardware validation.'),
      ),
      this.head,
      h('div', { class: 'row' }, this.btn, h('button',{id:'btn-export-integrity',onclick:()=>{
        const v=this.app.current(); if(!v)return;
        this.app.exporter.open({title:'Physics and mechanical evidence',filename:`artifact-breeder-v${APP_VERSION}-integrity.json`,mime:'application/json',text:JSON.stringify({appVersion:APP_VERSION,genome:v.genome,weights:v.weights,suite:this.suite,results:Object.fromEntries(this.results),scope:'Finite numerical and mechanical probes; no hardware validation; missing rows were not run.'},null,2)});
      }},'Export evidence'), this.traceButton, this.status),
      this.reliability.el,
      this.verdict,
      this.chartBox,
      this.table,
      this.warnings,
      h(
        'details',
        { id: 'integrity-why' },
        h('summary', null, 'Why can an excellent organism fail this check?'),
        h(
          'div',
          { class: 'body prose' },
          h(
            'ul',
            null,
            h('li', null, 'The solver stops after a fixed number of iterations. What is left over acts like slack in the joints and softness in the contacts. Evolution finds gaits that use that slack; with more iterations the slack disappears and so does the gait.'),
            h('li', null, 'Under the v0.1 settings some organisms travelled metres with their motors only holding a pose. The "unpowered twin" row tests for that directly.'),
            h('li', null, 'Changes in starting height or solver settings can change later contacts. Trajectory divergence alone does not establish chaos; compare time-resolved evidence and neighboring starts.'),
            h('li', null, 'Selection picks the best of many noisy scores, so the winner\'s score is biased upwards. Independent conditions test generalization; a finite holdout set is still only a sample.'),
          ),
        ),
      ),
    );
  }

  /** Export a bounded nominal trace in a separate inline worker; never feeds selection. */
  private exportTrace():void {
    const v=this.app.current();if(!v||this.traceWorker)return;
    const token=this.token;
    this.traceButton.disabled=true;this.status.textContent='Recording nominal trajectory…';
    try {
      const worker=new TraceWorker();this.traceWorker=worker;
      const finish=()=>{worker.terminate();if(this.traceWorker===worker)this.traceWorker=null;this.traceButton.disabled=false;};
      worker.onmessage=(event)=>{
        finish();if(token!==this.token)return;
        if(event.data.error){this.status.textContent=`Trace failed: ${event.data.error}`;return;}
        this.app.exporter.open({title:'Nominal trajectory (SI units)',filename:`artifact-breeder-v${APP_VERSION}-trace.json`,mime:'application/json',text:JSON.stringify({appVersion:APP_VERSION,...event.data.trace})});
        this.status.textContent=`Trace ready: ${event.data.trace.samples.length} samples; ${event.data.trace.droppedSamples} samples and ${event.data.trace.droppedEvents} events omitted by caps.`;
      };
      worker.onerror=()=>{finish();if(token===this.token)this.status.textContent='Trace worker failed. Use the source diagnostic script.';};
      worker.postMessage({genome:v.genome,sim:v.sim});
    } catch(error){this.traceWorker?.terminate();this.traceWorker=null;this.traceButton.disabled=false;this.status.textContent=`Trace unavailable: ${(error as Error).message}`;}
  }

  /** Forget results when the selected organism changes. */
  reset(): void {
    this.token++;
    this.reliability.reset();
    this.traceWorker?.terminate(); this.traceWorker=null; this.traceButton.disabled=false;
    this.results.clear();
    this.lastVerdict = null;
    this.busy = false;
    if (!this.el.hidden) this.render();
  }

  render(): void {
    const v = this.app.current();
    clear(this.head);
    clear(this.table);
    clear(this.warnings);
    this.verdict.hidden = true;
    this.chartBox.hidden = true;
    this.btn.disabled = !v || !v.evaluation || this.busy;
    if (!v) {
      this.head.append(h('div', { class: 'empty' }, 'Select an organism to check it.'));
      this.status.textContent = '';
      return;
    }
    const ev = v.evaluation;
    this.suite = buildSuite(v.sim);
    // The scored run and any robust-mode validation runs are already known: show them at once.
    if (ev && !this.results.has('nominal')) this.results.set('nominal', ev);
    if (v.validation && !isLegacyNumerics(v.sim)) {
      for (const c of VALIDATION_CONDITIONS) if (v.validation.runs[c.id] && !this.results.has(c.id)) this.results.set(c.id, v.validation.runs[c.id]);
    }
    const legacy = isLegacyNumerics(v.sim);
    this.head.append(
      h('h3', { id: 'integrity-organism' }, `${nickname(v.genome)} · ${v.label}`),
      h(
        'table',
        { class: 'kv', id: 'integrity-summary' },
        h(
          'tbody',
          null,
          h('tr', null, h('th', { scope: 'row' }, legacy ? 'Fitness as scored (v0.1 solver)' : 'Nominal fitness (as scored)'), h('td', null, ev ? (ev.metrics.valid ? fmt(ev.fitness) : 'DQ') : '–')),
          h('tr', null, h('th', { scope: 'row' }, 'Robust score (worst of scored + 3 validation runs)'), h('td', { id: 'integrity-robust' }, this.robustText())),
          h('tr', null, h('th', { scope: 'row' }, 'Held-out test fitness'), h('td', { id: 'integrity-heldout' }, this.fitText('held-out'))),
        ),
      ),
    );
    if (!ev) {
      this.status.textContent = 'Not evaluated yet.';
      return;
    }
    const done = this.suite.filter((r) => this.results.has(r.id)).length;
    if (!this.busy) this.status.textContent = done === this.suite.length ? 'All runs complete.' : `${done} of ${this.suite.length} runs available.`;
    this.renderTable();
    this.renderVerdict();
    this.renderWarnings();
  }

  private fitText(id: string): string {
    const e = this.results.get(id);
    return e ? (e.metrics.valid ? fmt(e.fitness) : 'DQ') : 'not run';
  }

  private robustText(): string {
    const ids = ['nominal', ...VALIDATION_CONDITIONS.map((c) => c.id)];
    if (this.suite.some((r) => r.id === 'upgrade')) ids.push('upgrade');
    const evs = ids.map((id) => this.results.get(id));
    if (evs.some((e) => !e)) return 'not run';
    if (evs.some((e) => !e!.metrics.valid)) return 'DQ';
    return fmt(Math.min(...evs.map((e) => e!.fitness)));
  }

  private renderTable(): void {
    const scored = this.results.get('nominal');
    const d0 = scored?.metrics.valid ? scored.metrics.distance : null;
    const row = (r: SuiteRun) => {
      const e = this.results.get(r.id);
      const m = e?.metrics;
      const pct = m && m.valid && d0 !== null && Math.abs(d0) > 0.5 && !r.unpowered && r.id !== 'nominal' ? `${fmt((m.distance / d0) * 100, 0)} %` : '–';
      return h(
        'tr',
        { 'data-run': r.id, title: `${r.detail} Timestep 1/${Math.round(1 / r.sim.dt)} s, ${r.sim.velocityIterations} velocity iterations.` },
        h('th', { scope: 'row' }, r.label, ' ', h('span', { class: `tag${r.role === 'held-out' ? ' good' : r.role === 'legacy' || r.role === 'control' ? ' bad' : ''}` }, ROLE_TAG[r.role])),
        h('td', { 'data-col': 'distance' }, !e ? '…' : m!.valid ? `${fmt(m!.distance)} m` : 'DQ'),
        h('td', null, pct),
        h('td', null, !e ? '' : m!.valid ? fmt(e.fitness) : '–'),
        h('td',null,m?.integrity?fmt(m.integrity.maxJointSeparation*1000,2):'–'),
        h('td',null,m?.integrity?fmt(m.integrity.maxPenetration*1000,1):'–'),
      );
    };
    this.table.append(
      h(
        'table',
        { class: 'kv integrity' },
        h('thead', null, h('tr', null, h('th', null, 'Setting'), h('th', null, 'Distance'), h('th', null, 'vs scored'), h('th', null, 'Fitness'), h('th',null,'Joint gap [mm]'), h('th',null,'Depth [mm]'))),
        h('tbody', null, this.suite.map(row)),
      ),
    );
    const measured = this.suite.map((r) => this.results.get(r.id)?.metrics.integrity).filter((i) => !!i);
    if (measured.length) {
      this.table.append(
        h(
          'p',
          { class: 'hint', id: 'integrity-constraints' },
          `Across these runs: widest joint gap ${fmt(Math.max(...measured.map((i) => i!.maxJointSeparation)) * 1000, 1)} mm, deepest ground penetration ${fmt(Math.max(...measured.map((i) => i!.maxPenetration)) * 1000, 1)} mm, largest energy/work residual rise ${fmt(Math.max(...measured.map((i) => i!.energyCreated)), 2)} J.`,
        ),
      );
    }

    // Convergence curve: displacement against timestep at the base solver effort.
    const baseId = this.suite.some((r) => r.id === 'upgrade') ? 'upgrade' : 'nominal';
    const ids = ['double-timestep', baseId, 'half-timestep', 'quarter-timestep'];
    const pts = ids.map((id) => {
      const e = this.results.get(id);
      return e && e.metrics.valid ? e.metrics.distance : null;
    });
    if (pts.filter((p) => p !== null).length >= 3) {
      this.chartBox.hidden = false;
      const labels = ids.map((id) => `1/${Math.round(1 / this.suite.find((r) => r.id === id)!.sim.dt)} s`);
      drawLineChart(this.chart, [{ label: 'distance', color: '#58c4d6', values: pts, width: 2 }], { yLabel: 'distance [m]', xLabels: labels, markAll: true, minZero: true });
    }
  }

  private renderVerdict(): void {
    const scored = this.results.get('nominal');
    const checks = this.suite.filter((r) => r.inVerdict);
    if (!scored || checks.some((r) => !this.results.has(r.id))) return;
    const info = robustnessVerdict(
      scored.metrics,
      checks.map((r) => {
        const m = this.results.get(r.id)!.metrics;
        return m.valid ? m.distance : null;
      }),
    );
    this.lastVerdict = info;
    clear(this.verdict);
    this.verdict.hidden = false;
    this.verdict.dataset.verdict = info.verdict;
    this.verdict.append(
      h('div', { class: 'verdict-title' }, h('span', { class: 'pill', 'data-phase': info.verdict === 'consistent' ? 'done' : info.verdict === 'sensitive' ? 'actuate' : 'dq' }, info.title), info.retained !== null ? h('span', { class: 'num' }, `weakest setting keeps ${fmt(info.retained * 100, 0)} %`) : null),
      h('p', null, info.explanation),
      h('p', { class: 'hint' }, 'Combined screening check above; separate numerical and mechanical evidence follows. No hardware validation.'),
    );
    const metrics = Object.fromEntries([...this.results].map(([id,e])=>[id,e.metrics]));
    const agreement = numericalAgreement(metrics, this.suite.some(r=>r.id==='upgrade')?'upgrade':'nominal');
    this.verdict.append(h('h3', null, 'Numerical refinement'), h('p', {id:'numerical-agreement', 'data-status':agreement.status}, `${agreement.status}: ${agreement.explanation}`));
    for (const [title, conditions] of [['Mechanical perturbations',MECHANICAL_PROBES],['Independent mechanical holdouts',MECHANICAL_HOLDOUTS]] as const) {
      const samples = conditions.map(c=>metrics[c.id]).filter(Boolean);
      const result = spread(samples, metrics['strict-quarter']?.distance ?? 0);
      this.verdict.append(h('h3',null,title),h('p',null,`${samples.length}/${conditions.length} runs; ${result.dq} disqualified. Valid distance range ${result.min===null?'–':fmt(result.min)} to ${result.max===null?'–':fmt(result.max)} m. ${agreement.status==='agreement'?'Physical sensitivity under the tested numerical settings.':'Numerics unresolved: physical sensitivity remains confounded.'}`));
    }
    this.verdict.append(
      h('p',{class:'hint'},'Mechanical perturbations use quarter timestep and fourfold solver iterations. Their own convergence is not guaranteed. Holdouts are never used by the optimizer.'),
    );
  }

  private renderWarnings(): void {
    const v = this.app.current();
    const scored = this.results.get('nominal');
    if (!v || !scored) return;
    const list = integrityWarnings(scored.metrics, v.sim).map((w) => w.message);
    const twin = this.results.get('unpowered');
    if (twin && twin.metrics.valid && Math.abs(twin.metrics.distance) > 0.1) {
      list.push(`The unpowered twin travelled ${fmt(twin.metrics.distance)} m with its motors only holding the rest pose. That much of the motion is not driven by the gait.`);
    }
    for (const r of this.suite) {
      const e = this.results.get(r.id);
      if (e && !e.metrics.valid && r.id !== 'nominal') list.push(`Disqualified under "${r.label}": ${e.metrics.dqReason ?? 'unknown reason'}.`);
    }
    const legacyRun = this.results.get('legacy-v01');
    if (legacyRun && legacyRun.metrics.valid && scored.metrics.valid && legacyRun.metrics.distance > Math.max(1, scored.metrics.distance * 1.5)) {
      list.push(`The v0.1 solver would have credited this organism with ${fmt(legacyRun.metrics.distance)} m, against ${fmt(scored.metrics.distance)} m here.`);
    }
    this.warnings.append(
      h('h2', null, 'Numerical warnings'),
      list.length ? h('ul', { class: 'warnings' }, list.map((t) => h('li', null, t))) : h('p', { class: 'hint', id: 'integrity-no-warnings' }, 'None for the scored run.'),
    );
  }

  /** Run every outstanding check through the evaluator pool. */
  async run(): Promise<void> {
    const v = this.app.current();
    if (!v || !v.evaluation || this.busy) return;
    const token = ++this.token;
    this.busy = true;
    this.btn.disabled = true;
    const todo = this.suite.filter((r) => !this.results.has(r.id));
    let done = 0;
    this.status.textContent = `Running ${todo.length} simulations…`;
    const twin = unpoweredTwin(v.genome);
    try {
      await Promise.all(
        todo.map(async (r) => {
          const e = await this.app.pool.run({ genome: r.unpowered ? twin : v.genome, sim: r.sim, weights: v.weights });
          if (token !== this.token) return;
          this.results.set(r.id, e);
          done++;
          this.status.textContent = `Running: ${done} of ${todo.length} simulations done`;
          this.render();
        }),
      );
    } catch (e) {
      if (token === this.token) this.status.textContent = e instanceof CancelledError ? 'Check interrupted. Press the button to continue it.' : `Check failed: ${(e as Error).message}`;
    } finally {
      if (token === this.token) {
        this.busy = false;
        this.render();
      }
    }
  }
}
