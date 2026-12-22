/**
 * Application shell: owns the experiment, the arena and the panels, and runs the
 * (time-sliced) evolution loop on the main thread.
 */
import { Evolution, type EvalTask, type EvoConfig, type ExperimentState, type Individual } from '../core/evolution';
import { APP_VERSION } from '../core/exports';
import type { Validation } from '../core/integrity';
import { scoreMetrics, type Evaluation, type FitnessWeights } from '../core/fitness';
import type { Genome } from '../core/genome';
import type { SimConfig } from '../core/physics';
import { Archive, type StorageLike } from '../core/persistence';
import { EXAMPLE_EXPERIMENTS } from '../core/examples';
import { Arena, drawThumbnail } from './arena';
import { h, clear, fmt } from './dom';
import { nickname } from './names';
import { DashboardPanel } from './dashboard';
import { InspectorPanel } from './inspector';
import { LabPanel } from './lab';
import { ArchivePanel } from './archiveView';
import { ExportDialog } from './exportDialog';
import { buildNotes } from './notes';
import { IntegrityPanel } from './integrityPanel';
import { CancelledError, EvaluatorPool } from './workerPool';

export type TabId = 'population' | 'dashboard' | 'integrity' | 'genome' | 'lab' | 'archive' | 'notes';

const TABS: { id: TabId; label: string }[] = [
  { id: 'population', label: 'Population' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'integrity', label: 'Integrity' },
  { id: 'genome', label: 'Genome' },
  { id: 'lab', label: 'Experiment' },
  { id: 'archive', label: 'Archive' },
  { id: 'notes', label: 'Method' },
];

/** The organism currently shown in the arena. */
export interface Viewed {
  genome: Genome;
  evaluation: Evaluation | null;
  label: string;
  /** Robust-mode validation results, when the organism has them. */
  validation?: Validation | null;
  /** Set when the organism is a member of the current population. */
  individual: Individual | null;
  sim: SimConfig;
  weights: FitnessWeights;
}

function safeStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    s.setItem('artifact-breeder.probe', '1');
    s.removeItem('artifact-breeder.probe');
    return s;
  } catch {
    return null;
  }
}

export class App {
  evo!: Evolution;
  readonly archive: Archive;
  readonly arena: Arena;
  readonly exporter: ExportDialog;
  /** Runs physics evaluations in Web Workers (main-thread fallback when unavailable). */
  readonly pool: EvaluatorPool;
  selectedId: string | null = null;
  external: Viewed | null = null;
  running = false;
  /** Generation that "Run" will evolve to. */
  target = 10;

  private stopFlag = false;
  private tab: TabId = 'dashboard';
  private sortByRank = true;
  private readonly desktop = window.matchMedia('(min-width: 980px)');
  private readonly dashboard: DashboardPanel;
  private readonly inspector: InspectorPanel;
  private readonly lab: LabPanel;
  private readonly archivePanel: ArchivePanel;
  private readonly integrityPanel: IntegrityPanel;
  private toastTimer = 0;
  private lastGalleryRender = 0;
  private lastFrame = 0;

  // Elements updated in place.
  private genNow = h('b', { id: 'gen-now' }, '0');
  private genTarget = h('span', { id: 'gen-target' }, '10');
  private seedNow = h('code', { id: 'seed-now' }, '1');
  private btnStep = h('button', { id: 'btn-step', onclick: () => void this.run(this.evo.generation + 1) }, 'Evolve 1 generation');
  private btnRun = h('button', { id: 'btn-run', class: 'primary', onclick: () => this.runToTarget() }, 'Run');
  private btnStop = h('button', { id: 'btn-stop', onclick: () => this.stop() }, 'Stop');
  private bar = h('div', { class: 'bar' });
  private status = h('span', { class: 'status', id: 'status-text' }, 'Idle');
  private phasePill = h('span', { class: 'pill', id: 'phase-pill' }, 'Settling');
  private who = h('div', { class: 'who', id: 'arena-who' });
  private replayNote = h('div', { class: 'replay-note', id: 'replay-note', hidden: true });
  private liveDistance = h('div', { class: 'v', id: 'live-distance' }, '0.00');
  private liveFitness = h('div', { class: 'v', id: 'live-fitness' }, '0.00');
  private liveEnergy = h('div', { class: 'v', id: 'live-energy' }, '0');
  private liveUpright = h('div', { class: 'v', id: 'live-upright' }, '100');
  private btnPlay = h('button', { id: 'btn-play', class: 'small', 'aria-label': 'Pause', onclick: () => this.togglePlay() }, 'Pause');
  private cards = h('div', { class: 'cards', id: 'population-cards' });
  private galleryTitle = h('h2', null, 'Population');
  private galleryPanel!: HTMLElement;
  private tabButtons = new Map<TabId, HTMLButtonElement>();
  private panels = new Map<TabId, HTMLElement>();
  private toastEl = h('div', { class: 'toast', id: 'toast', role: 'status', hidden: true });

  constructor(root: HTMLElement) {
    this.archive = new Archive(safeStorage());
    // `#main-thread` in the address forces evaluation onto the main thread (used to compare results).
    this.pool = new EvaluatorPool(undefined, window.location.hash === '#main-thread');
    const canvas = h('canvas', { id: 'arena-canvas', 'aria-label': 'Physics arena showing the selected organism' });
    this.arena = new Arena(canvas);
    this.arena.onFinish = (sim) => this.onReplayFinished(sim.metrics().distance, sim.dqReason);
    this.exporter = new ExportDialog((msg, tone) => this.toast(msg, tone));
    this.dashboard = new DashboardPanel(this);
    this.inspector = new InspectorPanel(this);
    this.lab = new LabPanel(this);
    this.archivePanel = new ArchivePanel(this);
    this.integrityPanel = new IntegrityPanel(this);

    root.append(this.buildTopBar(), this.buildLayout(canvas), this.exporter.el, this.toastEl);

    const first = EXAMPLE_EXPERIMENTS[0];
    this.startExperiment({ ...first.config, seed: 1 }, first.sim, first.weights);
    this.desktop.addEventListener('change', () => this.setTab(this.tab));
    this.setTab(this.desktop.matches ? 'dashboard' : 'population');
    window.addEventListener('resize', () => this.dashboard.redrawCharts());
    requestAnimationFrame((t) => this.frame(t));
  }

  // ───────────────────────── layout ─────────────────────────

  private buildTopBar(): HTMLElement {
    return h(
      'header',
      { class: 'topbar' },
      h('div', { class: 'brand' }, h('h1', null, 'Artifact ', h('span', null, 'Breeder')), h('span', { class: 'ver' }, `v${APP_VERSION} · 2D evolutionary mechanics lab`)),
      h(
        'div',
        { class: 'runbar' },
        h('div', { class: 'readout' }, 'Generation', this.genNow, 'of', this.genTarget),
        h('div', { class: 'readout' }, 'Seed', this.seedNow),
        this.btnStep,
        this.btnRun,
        this.btnStop,
        h('button', { id: 'btn-new-seed', onclick: () => this.restartWithNewSeed() }, 'New seed'),
      ),
      h('div', { class: 'progress' }, h('div', { class: 'track' }, this.bar), this.status),
    );
  }

  private buildLayout(canvas: HTMLCanvasElement): HTMLElement {
    const toggle = (id: string, label: string, key: keyof Arena['toggles']) => {
      const btn = h(
        'button',
        {
          id,
          class: 'small',
          'aria-pressed': String(this.arena.toggles[key]),
          onclick: () => {
            this.arena.toggles[key] = !this.arena.toggles[key];
            btn.setAttribute('aria-pressed', String(this.arena.toggles[key]));
          },
        },
        label,
      );
      return btn;
    };
    const speed = h(
      'select',
      { id: 'speed-select', 'aria-label': 'Simulation speed', onchange: () => (this.arena.speed = Number(speed.value)) },
      [0.25, 0.5, 1, 2, 4, 8].map((s) => h('option', { value: String(s), selected: s === 1 }, `${s}×`)),
    );
    const live = (label: string, value: HTMLElement, unit: string) => h('div', null, h('div', { class: 'k' }, label), h('div', { class: 'row', style: 'gap:5px;align-items:baseline' }, value, h('small', { class: 'hint' }, unit)));

    const arenaPanel = h(
      'section',
      { class: 'arena-panel', 'aria-label': 'Evolution arena' },
      h('div', { class: 'arena-stage' }, canvas, h('div', { class: 'hud' }, this.phasePill, this.who), this.replayNote),
      h(
        'div',
        { class: 'live' },
        live('Distance', this.liveDistance, 'm'),
        live('Fitness', this.liveFitness, ''),
        live('Work', this.liveEnergy, 'J'),
        live('Upright', this.liveUpright, '%'),
      ),
      h(
        'div',
        { class: 'transport' },
        this.btnPlay,
        h('button', { id: 'btn-step-sim', class: 'small', title: 'Advance one fixed timestep', onclick: () => this.arena.stepOnce() }, 'Step'),
        h('button', { id: 'btn-reset', class: 'small', onclick: () => this.resetArena() }, 'Reset'),
        h('label', null, 'Speed', speed),
        h('span', { class: 'sep' }),
        h('button', { id: 'btn-zoom-out', class: 'small', 'aria-label': 'Zoom out', onclick: () => this.arena.zoomBy(1 / 1.25) }, '−'),
        h('button', { id: 'btn-zoom-in', class: 'small', 'aria-label': 'Zoom in', onclick: () => this.arena.zoomBy(1.25) }, '+'),
        h('button', { id: 'btn-zoom-fit', class: 'small', onclick: () => this.arena.fitZoom() }, 'Fit'),
        h('span', { class: 'sep' }),
        toggle('tg-follow', 'Follow', 'follow'),
        toggle('tg-trails', 'Trails', 'trails'),
        toggle('tg-joints', 'Joint limits', 'joints'),
        toggle('tg-collision', 'Collision', 'collision'),
        toggle('tg-loop', 'Loop', 'loop'),
      ),
    );

    const sort = h(
      'button',
      {
        id: 'btn-sort',
        class: 'small ghost',
        onclick: () => {
          this.sortByRank = !this.sortByRank;
          sort.textContent = this.sortByRank ? 'Sorted by fitness' : 'Sorted by index';
          this.renderGallery();
        },
      },
      'Sorted by fitness',
    );
    this.galleryPanel = h(
      'section',
      { class: 'gallery-panel', id: 'panel-population', 'aria-label': 'Population gallery' },
      h('div', { class: 'panel-head' }, this.galleryTitle, sort),
      this.cards,
    );

    const tabs = h(
      'nav',
      { class: 'tabs', role: 'tablist' },
      TABS.map((t) => {
        const b = h('button', { role: 'tab', id: `tab-${t.id}`, 'data-tab': t.id, 'aria-selected': 'false', onclick: () => this.setTab(t.id) }, t.label);
        this.tabButtons.set(t.id, b);
        return b;
      }),
    );
    this.panels.set('dashboard', this.dashboard.el);
    this.panels.set('integrity', this.integrityPanel.el);
    this.panels.set('genome', this.inspector.el);
    this.panels.set('lab', this.lab.el);
    this.panels.set('archive', this.archivePanel.el);
    this.panels.set('notes', buildNotes());
    const side = h('aside', { class: 'side' }, [...this.panels.values()]);
    return h('main', { class: 'layout' }, arenaPanel, tabs, this.galleryPanel, side);
  }

  setTab(tab: TabId): void {
    // On desktop the population gallery is always visible, so it is not a tab there.
    const effective: TabId = this.desktop.matches && tab === 'population' ? 'dashboard' : tab;
    this.tab = effective;
    for (const [id, btn] of this.tabButtons) btn.setAttribute('aria-selected', String(id === effective));
    for (const [id, panel] of this.panels) panel.hidden = id !== effective;
    this.galleryPanel.hidden = effective !== 'population';
    if (effective === 'dashboard') this.dashboard.redrawCharts();
    if (effective === 'population' || this.desktop.matches) this.renderGallery();
    if (effective === 'archive') this.archivePanel.render();
    if (effective === 'integrity') this.integrityPanel.render();
  }

  // ───────────────────────── experiment control ─────────────────────────

  startExperiment(config: Partial<EvoConfig>, sim: Partial<SimConfig>, weights: Partial<FitnessWeights>): void {
    if (this.running) {
      this.toast('Stop the current run before starting a new experiment.', 'error');
      return;
    }
    this.evo = new Evolution(config, sim, weights);
    this.target = this.evo.config.generations;
    this.afterExperimentReplaced();
    void this.run(0);
  }

  restoreExperiment(state: ExperimentState): void {
    if (this.running) {
      this.toast('Stop the current run before loading an experiment.', 'error');
      return;
    }
    this.evo = Evolution.restore(state);
    this.target = Math.max(this.evo.config.generations, this.evo.generation);
    this.afterExperimentReplaced();
    void this.run(this.evo.generation);
  }

  private afterExperimentReplaced(): void {
    this.selectedId = null;
    this.external = null;
    this.lab.syncFromExperiment();
    this.refreshAll();
  }

  restartWithNewSeed(): void {
    const seed = (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
    this.startExperiment({ ...this.evo.config, seed }, this.evo.sim, this.evo.weights);
  }

  runToTarget(): void {
    if (this.evo.generation >= this.target) this.target = this.evo.generation + this.evo.config.generations;
    void this.run(this.target);
  }

  /** Stop immediately: queued and running evaluations are cancelled; finished ones are kept. */
  stop(): void {
    if (this.running) {
      this.stopFlag = true;
      this.pool.cancel();
    }
  }

  /** Evaluate anything outstanding, then evolve until `untilGeneration` (or Stop). */
  async run(untilGeneration: number): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.stopFlag = false;
    this.updateRunControls();
    let note = 'Idle';
    try {
      if (!this.evo.isEvaluated) await this.evaluatePending();
      while (this.evo.generation < untilGeneration && !this.stopFlag) {
        this.evo.nextGeneration();
        this.updateRunControls();
        await this.evaluatePending();
      }
    } catch (e) {
      if (e instanceof CancelledError) {
        const left = this.evo.pendingTasks().length;
        note = left ? `Stopped. Generation ${this.evo.generation} still needs ${left} run${left === 1 ? '' : 's'}; press Evolve or Run to continue.` : 'Stopped';
      } else {
        this.toast(`Evolution stopped: ${(e as Error).message}`, 'error');
      }
    } finally {
      this.running = false;
      this.setProgress(0, note);
      this.updateRunControls();
      // Show the best organism of the newest generation once the run settles.
      const best = this.evo.ranked()[0];
      if (best && best.evaluation && !this.external) this.select(best.id);
      this.refreshAll();
    }
  }

  /**
   * Run every outstanding physics task through the evaluator pool. In robust mode this is
   * two stages: screening of the whole generation, then validation of the leaders.
   */
  private async evaluatePending(): Promise<void> {
    const evo = this.evo;
    for (let tasks = evo.pendingTasks(); tasks.length; tasks = evo.pendingTasks()) {
      const stage = tasks[0].condition === 'nominal' ? (evo.config.robust ? 'screening' : 'evaluating') : 'validating';
      let done = 0;
      const one = async (task: EvalTask) => {
        const evaluation = await this.pool.run({ genome: task.genome, sim: task.sim, weights: task.weights });
        if (this.evo !== evo) return;
        evo.applyResult(task, evaluation);
        done++;
        this.setProgress(done / tasks.length, `Generation ${evo.generation}: ${stage} ${done} of ${tasks.length}`);
        const now = performance.now();
        if (now - this.lastGalleryRender > 120) {
          this.lastGalleryRender = now;
          this.renderGallery();
        }
      };
      // allSettled so that, on cancel, results that had already arrived are still recorded.
      const settled = await Promise.allSettled(tasks.map(one));
      const failed = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failed) throw failed.reason;
    }
    evo.recordStats();
    this.dashboard.render();
    this.renderGallery();
  }

  private setProgress(fraction: number, text: string): void {
    this.bar.style.width = `${Math.round(fraction * 100)}%`;
    this.status.textContent = text;
  }

  private updateRunControls(): void {
    const evo = this.evo;
    this.genNow.textContent = String(evo.generation);
    this.genTarget.textContent = String(Math.max(this.target, evo.generation));
    this.seedNow.textContent = String(evo.config.seed);
    this.btnStep.disabled = this.running;
    this.btnRun.disabled = this.running;
    this.btnStop.disabled = !this.running;
    this.btnRun.textContent = evo.generation >= this.target ? `Run ${evo.config.generations} more` : `Run to generation ${this.target}`;
    document.documentElement.dataset.running = String(this.running);
    document.documentElement.dataset.generation = String(evo.generation);
  }

  // ───────────────────────── selection and arena ─────────────────────────

  current(): Viewed | null {
    if (this.external) return this.external;
    const ind = this.evo.population.find((p) => p.id === this.selectedId);
    if (!ind) return null;
    return { genome: ind.genome, evaluation: ind.evaluation, validation: ind.validation ?? null, label: ind.id, individual: ind, sim: this.evo.sim, weights: this.evo.weights };
  }

  select(id: string): void {
    const ind = this.evo.population.find((p) => p.id === id);
    if (!ind) return;
    this.selectedId = id;
    this.external = null;
    this.loadArena();
    this.refreshSelection();
  }

  /** Show an organism that is not in the population (an archived artifact). */
  viewExternal(v: Viewed): void {
    this.external = v;
    this.selectedId = null;
    this.loadArena();
    this.refreshSelection();
  }

  private loadArena(): void {
    const v = this.current();
    if (!v) return;
    this.arena.load(v.genome, v.sim);
    this.arena.playing = true;
    this.syncPlayButton();
    this.replayNote.hidden = true;
    clear(this.who);
    this.who.append(h('b', null, nickname(v.genome)), ` · ${v.label}`);
  }

  resetArena(): void {
    this.arena.reset();
    this.replayNote.hidden = true;
  }

  togglePlay(): void {
    this.arena.playing = !this.arena.playing;
    this.syncPlayButton();
  }

  private syncPlayButton(): void {
    this.btnPlay.textContent = this.arena.playing ? 'Pause' : 'Play';
    this.btnPlay.setAttribute('aria-label', this.arena.playing ? 'Pause' : 'Play');
  }

  private onReplayFinished(distance: number, dqReason: string | null): void {
    const v = this.current();
    const stored = v?.evaluation?.metrics;
    this.replayNote.hidden = false;
    this.replayNote.className = 'replay-note';
    if (dqReason) {
      this.replayNote.classList.add('warn');
      this.replayNote.textContent = `Disqualified: ${dqReason}`;
    } else if (!stored) {
      this.replayNote.textContent = `Run complete: ${fmt(distance)} m`;
    } else if (stored.valid && Math.abs(stored.distance - distance) < 1e-9) {
      this.replayNote.classList.add('ok');
      this.replayNote.textContent = `Replay reproduced the scored evaluation exactly (${fmt(distance)} m)`;
    } else if (stored.valid && Math.abs(stored.distance - distance) < 1e-5) {
      // Results saved by another runtime (Node, another browser version) differ in the last
      // digits, because JavaScript engines round some maths functions differently.
      this.replayNote.classList.add('ok');
      this.replayNote.textContent = `Replay matches the stored evaluation to within 0.01 mm (${fmt(distance)} m); the stored result was computed by a different JavaScript runtime`;
    } else {
      this.replayNote.classList.add('warn');
      this.replayNote.textContent = `Replay gave ${fmt(distance)} m but the stored evaluation is ${fmt(stored.distance)} m`;
    }
    const gap = stored && stored.valid ? Math.abs(stored.distance - distance) : Infinity;
    this.replayNote.dataset.match = gap < 1e-9 ? 'true' : gap < 1e-5 ? 'close' : 'false';
  }

  private frame(now: number): void {
    const dt = Math.min(0.1, this.lastFrame ? (now - this.lastFrame) / 1000 : 0);
    this.lastFrame = now;
    this.arena.advance(dt);
    this.arena.draw();
    this.updateHud();
    requestAnimationFrame((t) => this.frame(t));
  }

  private updateHud(): void {
    const sim = this.arena.sim;
    const v = this.current();
    if (!sim || !v) return;
    const cfg = sim.cfg;
    let phase: string = sim.phase;
    let text: string;
    if (sim.dqReason) {
      phase = 'dq';
      text = 'Disqualified';
    } else if (sim.phase === 'settle') {
      text = `Settling ${sim.time.toFixed(1)} / ${cfg.settleTime.toFixed(1)} s`;
    } else if (sim.phase === 'actuate') {
      text = `Scoring ${sim.actuationTime.toFixed(1)} / ${cfg.evalTime.toFixed(1)} s`;
    } else {
      text = 'Run complete';
    }
    this.phasePill.dataset.phase = phase;
    this.phasePill.textContent = text;
    const m = sim.metrics();
    this.liveDistance.textContent = fmt(sim.distanceSoFar);
    this.liveFitness.textContent = fmt(scoreMetrics(m, v.weights, cfg.gravity).fitness);
    this.liveEnergy.textContent = fmt(sim.energy, 0);
    this.liveUpright.textContent = fmt(sim.uprightFractionSoFar * 100, 0);
  }

  // ───────────────────────── gallery ─────────────────────────

  renderGallery(): void {
    if (this.galleryPanel.hidden && !this.desktop.matches) return;
    const evo = this.evo;
    const ranked = evo.ranked();
    const rankOf = new Map(ranked.map((p, i) => [p.id, i + 1]));
    const list = this.sortByRank ? ranked : evo.population;
    const pending = evo.population.filter((p) => !p.evaluation).length;
    const robust = evo.config.robust;
    this.galleryTitle.textContent = `Population · generation ${evo.generation} · ${evo.population.length} organisms${evo.config.adaptive ? ' · adaptive validation' : robust ? ' · robust scoring' : ''}${pending ? ` · ${pending} waiting` : ''}`;
    clear(this.cards);
    for (const ind of list) {
      const ev = ind.evaluation;
      const canvas = h('canvas', { width: 118, height: 62 });
      const isChampion = evo.champion?.id === ind.id;
      const card = h(
        'button',
        {
          class: `card${ev && !ev.metrics.valid ? ' dq' : ''}${ev ? '' : ' pending'}`,
          'data-id': ind.id,
          'aria-pressed': String(ind.id === this.selectedId && !this.external),
          'data-validated': String(evo.isValidated(ind)),
          title: `${nickname(ind.genome)} — ${ind.origin}${ind.parents.length ? ` of ${ind.parents.join(' × ')}` : ''}`,
          onclick: () => this.select(ind.id),
        },
        canvas,
        ev ? h('span', { class: 'rank' }, `#${rankOf.get(ind.id)}`) : null,
        h('span', { class: 'id' }, ind.id, h('span', { class: `tag${ind.origin === 'elite' || isChampion ? ' elite' : ''}` }, isChampion ? 'best ever' : ind.origin)),
        h('span', { class: 'fit' }, ev ? (ev.metrics.valid ? fmt(evo.score(ind)) : 'DQ') : '…'),
        h(
          'span',
          { class: 'sub' },
          !ev ? 'waiting' : !ev.metrics.valid ? 'unstable' : robust ? (evo.isValidated(ind) ? `validated · nominal ${fmt(ev.fitness, 1)}` : ind.validation ? `partial ${Object.keys(ind.validation.runs).length}/3 · upper bound` : 'screened only') : `${fmt(ev.metrics.distance)} m`,
        ),
      );
      this.cards.append(card);
      drawThumbnail(canvas, ind.genome);
    }
  }

  // ───────────────────────── editing, archive, helpers ─────────────────────────

  /** Add an edited or imported genome to the population and select it. */
  injectGenome(genome: Genome, kind: 'edited' | 'imported', parentId: string | null, note: string): Individual | null {
    if (this.running) {
      this.toast('Wait for the current run to finish (or press Stop) before adding a candidate.', 'error');
      return null;
    }
    if (!this.evo.isEvaluated) {
      this.toast('This generation is only partly evaluated. Press Evolve or Run to finish it, then add the candidate.', 'error');
      return null;
    }
    try {
      const ind = this.evo.inject(genome, kind, parentId, note);
      this.select(ind.id);
      this.refreshAll();
      return ind;
    } catch (e) {
      this.toast((e as Error).message, 'error');
      return null;
    }
  }

  /** Show the Integrity tab and start the check for the selected organism. */
  openIntegrity(): void {
    this.setTab('integrity');
    void this.integrityPanel.run();
  }

  /** The integrity panel (exposed for automated tests). */
  get integrity(): IntegrityPanel {
    return this.integrityPanel;
  }

  /** Save the selected population member to the discovery archive. */
  saveToArchive(name: string): void {
    const ind = this.current()?.individual;
    if (!ind) return;
    const evo = this.evo;
    this.archive.add({
      name,
      note: '',
      genome: ind.genome,
      evaluation: ind.evaluation,
      validation: ind.validation ?? null,
      sim: evo.sim,
      weights: evo.weights,
      evoConfig: evo.config,
      seed: evo.config.seed,
      generation: ind.generation,
      individualId: ind.id,
      origin: ind.origin,
      ancestry: evo.ancestry(ind.id),
      history: evo.history,
      interventions: evo.interventions,
    });
    this.archivePanel.render();
    this.toast(this.archive.persistent ? `Saved "${name}" to the archive.` : `Saved "${name}" for this session. Export the archive to keep it.`);
  }

  private refreshSelection(): void {
    this.renderGallery();
    this.dashboard.render();
    this.inspector.load();
    this.integrityPanel.reset();
  }

  refreshAll(): void {
    this.updateRunControls();
    this.renderGallery();
    this.dashboard.render();
    this.inspector.load();
    this.archivePanel.render();
    this.integrityPanel.reset();
  }

  toast(message: string, tone: 'info' | 'error' = 'info'): void {
    this.toastEl.textContent = message;
    this.toastEl.className = `toast${tone === 'error' ? ' error' : ''}`;
    this.toastEl.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.hidden = true), tone === 'error' ? 6000 : 3200);
  }
}
