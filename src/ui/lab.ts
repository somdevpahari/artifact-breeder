/** Experiment Laboratory: evolution parameters, objective weights and simulation settings. */
import type { App } from './app';
import { h, clear } from './dom';
import { DEFAULT_EVO, type EvoConfig, type ExperimentState } from '../core/evolution';
import { DEFAULT_WEIGHTS, OBJECTIVE_PRESETS, type FitnessWeights } from '../core/fitness';
import { DEFAULT_SIM, LEGACY_SIM_EXPLICIT, SIM_PARAM_DOCS, isLegacyNumerics, type SimConfig } from '../core/physics';
import { upgradeNumerics } from '../core/integrity';
import { EXAMPLE_EXPERIMENTS } from '../core/examples';
import { exportExperiment } from '../core/exports';
import { toSeed } from '../core/rng';

interface NumOpts {
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export class LabPanel {
  readonly el: HTMLElement;
  private cfg: EvoConfig = { ...DEFAULT_EVO };
  private sim: SimConfig = { ...DEFAULT_SIM };
  private weights: FitnessWeights = { ...DEFAULT_WEIGHTS };
  private form = h('div', { class: 'block', id: 'lab-form' });
  private message = h('div', { class: 'msg', id: 'lab-message', hidden: true });

  constructor(private app: App) {
    const fileInput = h('input', {
      type: 'file',
      id: 'experiment-file',
      accept: '.json,application/json',
      hidden: true,
      onchange: async () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (!file) return;
        try {
          this.app.restoreExperiment(JSON.parse(await file.text()) as ExperimentState);
          this.say(`Loaded experiment from ${file.name}.`, 'ok');
        } catch (e) {
          this.say(`Could not load ${file.name}: ${(e as Error).message}`, 'error');
        }
      },
    });
    this.el = h(
      'section',
      { class: 'panel', id: 'panel-lab', 'aria-label': 'Experiment laboratory' },
      h(
        'div',
        { class: 'block' },
        h('h2', null, 'Example experiments'),
        h('p', { class: 'hint' }, 'Five reproducible configurations. Each starts a fresh experiment from its own seed.'),
        EXAMPLE_EXPERIMENTS.map((ex) =>
          h(
            'button',
            {
              id: `btn-example-${ex.id}`,
              style: 'text-align:left;white-space:normal;height:auto',
              title: ex.description,
              onclick: () => {
                this.cfg = { ...ex.config };
                this.sim = { ...ex.sim };
                this.weights = { ...ex.weights };
                this.start();
              },
            },
            ex.name,
            h('div', { class: 'hint' }, ex.description),
          ),
        ),
      ),
      this.form,
      this.message,
      h(
        'div',
        { class: 'sticky-actions' },
        h('button', { id: 'btn-start-experiment', class: 'primary', onclick: () => this.start() }, 'Start new experiment'),
        h(
          'button',
          {
            id: 'btn-export-experiment',
            onclick: () =>
              this.app.exporter.open({
                title: 'Experiment metadata and results',
                filename: `artifact-breeder-seed-${this.app.evo.config.seed}-gen-${this.app.evo.generation}.experiment.json`,
                text: JSON.stringify(exportExperiment(this.app.evo.serialize()), null, 2),
                mime: 'application/json',
              }),
          },
          'Export experiment',
        ),
        h('button', { id: 'btn-import-experiment', onclick: () => fileInput.click() }, 'Load experiment file'),
        fileInput,
      ),
    );
  }

  private say(text: string, tone: 'ok' | 'error'): void {
    this.message.textContent = text;
    this.message.className = `msg ${tone}`;
    this.message.hidden = false;
  }

  /** Copy the running experiment's settings into the form. */
  syncFromExperiment(): void {
    this.cfg = { ...this.app.evo.config };
    this.sim = { ...this.app.evo.sim };
    this.weights = { ...this.app.evo.weights };
    this.render();
  }

  private start(): void {
    if (this.app.running) {
      this.say('Stop the current run first.', 'error');
      return;
    }
    this.message.hidden = true;
    this.app.startExperiment(this.cfg, this.sim, this.weights);
  }

  private num(id: string, label: string, get: () => number, set: (v: number) => void, o: NumOpts): HTMLElement {
    const input = h('input', { type: 'number', id, min: o.min, max: o.max, step: o.step, value: String(get()) });
    input.addEventListener('change', () => {
      const parsed = Number(input.value);
      const v = Number.isFinite(parsed) ? Math.min(o.max, Math.max(o.min, parsed)) : get();
      set(v);
      input.value = String(v);
    });
    return h('div', { class: 'field two' }, h('label', { for: id }, label, o.unit ? h('small', null, ` [${o.unit}]`) : null), input);
  }

  private render(): void {
    clear(this.form);
    const { cfg, sim, weights } = this;

    const seed = h('input', { type: 'text', id: 'lab-seed', value: String(cfg.seed), inputmode: 'numeric' });
    seed.addEventListener('change', () => {
      cfg.seed = toSeed(seed.value);
      seed.value = String(cfg.seed);
    });

    const matching = OBJECTIVE_PRESETS.find((p) => (Object.keys(p.weights) as (keyof FitnessWeights)[]).every((k) => Math.abs(p.weights[k] - weights[k]) < 1e-12));
    const objective = h(
      'select',
      {
        id: 'lab-objective',
        onchange: () => {
          const preset = OBJECTIVE_PRESETS.find((p) => p.id === objective.value);
          if (preset) {
            this.weights = { ...preset.weights };
            this.render();
          }
        },
      },
      OBJECTIVE_PRESETS.map((p) => h('option', { value: p.id, selected: matching?.id === p.id }, p.name)),
      h('option', { value: 'custom', selected: !matching }, 'Custom weights'),
    );

    const dt = h(
      'select',
      {
        id: 'lab-dt',
        onchange: () => {
          sim.dt = 1 / Number(dt.value);
          this.render();
        },
      },
      [60, 120, 240, 480, 960].map((hz) => h('option', { value: String(hz), selected: Math.abs(sim.dt - 1 / hz) < 1e-9 }, `1/${hz} s`)),
    );
    const mode = h(
      'select',
      {
        id: 'lab-mode',
        onchange: () => {
          cfg.adaptive = mode.value === 'adaptive';
          cfg.robust = mode.value !== 'single';
          this.render();
        },
      },
      h('option', { value: 'single', selected: !cfg.robust }, 'Single run per organism (original)'),
      h('option', { value: 'adaptive', selected: cfg.adaptive }, 'Adaptive: staged validation'),
      h('option', { value: 'robust', selected: cfg.robust && !cfg.adaptive }, 'Robust: validate the leaders'),
    );
    const isV02 = !isLegacyNumerics(sim) && Math.abs(sim.dt - DEFAULT_SIM.dt) < 1e-12 && sim.velocityIterations === DEFAULT_SIM.velocityIterations && sim.settleTime === DEFAULT_SIM.settleTime;
    const isV01 = (sim.continuousPhysics ?? true) && Math.abs(sim.dt - LEGACY_SIM_EXPLICIT.dt) < 1e-12 && sim.velocityIterations === LEGACY_SIM_EXPLICIT.velocityIterations;
    const numerics = h(
      'select',
      {
        id: 'lab-numerics',
        onchange: () => {
          if (numerics.value === 'v02') this.sim = upgradeNumerics(sim);
          if (numerics.value === 'v01') this.sim = { ...sim, dt: LEGACY_SIM_EXPLICIT.dt, velocityIterations: 8, positionIterations: 3, settleTime: 2, continuousPhysics: true, maxJointSeparation: 0, spawnLift: 0 };
          this.render();
        },
      },
      h('option', { value: 'v02', selected: isV02 }, 'Nominal screening numerics (64 iterations)'),
      h('option', { value: 'v01', selected: isV01 }, 'v0.1 solver (legacy, exploitable)'),
      h('option', { value: 'custom', selected: !isV02 && !isV01 }, 'Custom'),
    );
    const toi = h(
      'select',
      {
        id: 'lab-toi',
        onchange: () => {
          sim.continuousPhysics = toi.value === 'on';
          this.render();
        },
      },
      h('option', { value: 'off', selected: sim.continuousPhysics === false }, 'Off (v0.2)'),
      h('option', { value: 'on', selected: sim.continuousPhysics !== false }, 'On (v0.1; pulls joints apart)'),
    );
    const terrain = h(
      'select',
      { id: 'lab-terrain', onchange: () => (sim.terrain = terrain.value === 'rough' ? 'rough' : 'flat') },
      h('option', { value: 'flat', selected: sim.terrain === 'flat' }, 'Flat'),
      h('option', { value: 'rough', selected: sim.terrain === 'rough' }, 'Rough (fixed bump field)'),
    );

    const fixed: (keyof SimConfig)[] = ['positionIterations', 'rampTime', 'kp', 'uprightAngle', 'maxLinearSpeed', 'maxAngularSpeed', 'maxJointSeparation', 'warmStarting', 'blockSolve'];

    const nodes: (Node | null)[] = [
      h('h2', null, 'Evolution'),
      h('p', { class: 'hint' }, 'Changes take effect when you start a new experiment. The seed fixes every random choice.'),
      h('div', { class: 'field two' }, h('label', { for: 'lab-seed' }, 'Random seed'), seed),
      this.num('lab-population', 'Population size', () => cfg.populationSize, (v) => (cfg.populationSize = Math.round(v)), { min: 4, max: 64, step: 1 }),
      this.num('lab-generations', 'Target generations', () => cfg.generations, (v) => (cfg.generations = Math.round(v)), { min: 1, max: 500, step: 1 }),
      this.num('lab-elites', 'Elites kept unchanged', () => cfg.eliteCount, (v) => (cfg.eliteCount = Math.round(v)), { min: 0, max: 16, step: 1 }),
      this.num('lab-tournament', 'Tournament size', () => cfg.tournamentSize, (v) => (cfg.tournamentSize = Math.round(v)), { min: 2, max: 16, step: 1 }),
      this.num('lab-crossover', 'Crossover probability', () => cfg.crossoverRate, (v) => (cfg.crossoverRate = v), { min: 0, max: 1, step: 0.05 }),
      this.num('lab-mutation-rate', 'Mutation probability per gene', () => cfg.mutationRate, (v) => (cfg.mutationRate = v), { min: 0, max: 1, step: 0.01 }),
      this.num('lab-mutation-sigma', 'Mutation step (fraction of range)', () => cfg.mutationSigma, (v) => (cfg.mutationSigma = v), { min: 0, max: 1, step: 0.01 }),
      this.num('lab-structural', 'Structural mutation probability', () => cfg.structuralRate, (v) => (cfg.structuralRate = v), { min: 0, max: 1, step: 0.05 }),
      this.num('lab-immigrants', 'Random immigrants per generation', () => cfg.immigrants, (v) => (cfg.immigrants = Math.round(v)), { min: 0, max: 16, step: 1 }),

      h('h2', { style: 'margin-top:8px' }, 'Scoring'),
      h('div', { class: 'field two' }, h('label', { for: 'lab-mode' }, 'Evaluation'), mode),
      h(
        'p',
        { class: 'hint', id: 'lab-mode-hint' },
        cfg.adaptive ? 'Sequential validation: screen once, then test height, solver iterations and timestep only while a candidate remains competitive. Partial scores are upper bounds; champions require all checks. The validation objective is identical to robust mode. Holdouts never enter selection.' : cfg.robust
          ? 'Every organism is screened once. The leaders are then re-run with half the timestep, with double the solver iterations and from 1 mm higher, and ranked by their worst result. A fourth, finer setting is held out and never used for selection; the Integrity tab reports it.'
          : 'Each organism is scored from one simulation at the settings below. Fast, but the score of a winner is optimistic. Check winners in the Integrity tab.',
      ),
      cfg.robust ? this.num('lab-validate-top', 'Leaders validated per generation', () => cfg.validateTop, (v) => (cfg.validateTop = Math.round(v)), { min: 1, max: 16, step: 1 }) : null,

      h('h2', { style: 'margin-top:8px' }, 'Objective'),
      h('div', { class: 'formula' }, 'F = w_d·d + w_s·d_late − w_u·(1 − u) − w_e·E/(m·g) − w_c·N'),
      h('div', { class: 'field two' }, h('label', { for: 'lab-objective' }, 'Preset'), objective),
      h('p', { class: 'hint' }, matching ? matching.description : 'Custom weights.'),
      this.num('lab-w-distance', 'w_d · forward displacement d', () => weights.distance, (v) => ((weights.distance = v), this.render()), { min: 0, max: 10, step: 0.1 }),
      this.num('lab-w-sustained', 'w_s · second-half displacement', () => weights.sustained, (v) => ((weights.sustained = v), this.render()), { min: 0, max: 10, step: 0.1 }),
      this.num('lab-w-upright', 'w_u · time not upright', () => weights.upright, (v) => ((weights.upright = v), this.render()), { min: 0, max: 20, step: 0.1, unit: 'm' }),
      this.num('lab-w-energy', 'w_e · motor work E/(m·g)', () => weights.energy, (v) => ((weights.energy = v), this.render()), { min: 0, max: 1, step: 0.005 }),
      this.num('lab-w-complexity', 'w_c · per moving segment', () => weights.complexity, (v) => ((weights.complexity = v), this.render()), { min: 0, max: 2, step: 0.01, unit: 'm' }),

      h('h2', { style: 'margin-top:8px' }, 'Simulation'),
      h('div', { class: 'field two' }, h('label', { for: 'lab-numerics' }, 'Numerical settings'), numerics),
      isLegacyNumerics(sim)
        ? h('div', { class: 'msg error', id: 'lab-legacy-warning' }, 'These solver settings are under-converged. The physics investigation found that evolution exploits them: organisms scored here can lose most of their distance when re-checked.')
        : null,
      this.num('lab-eval-time', 'Scored time', () => sim.evalTime, (v) => (sim.evalTime = v), { min: 2, max: 60, step: 1, unit: 's' }),
      this.num('lab-settle-time', 'Settle time (unscored)', () => sim.settleTime, (v) => (sim.settleTime = v), { min: 0, max: 10, step: 0.5, unit: 's' }),
      h('div', { class: 'field two' }, h('label', { for: 'lab-dt' }, 'Fixed timestep'), dt),
      this.num('lab-velocity-iterations', 'Velocity iterations per step', () => sim.velocityIterations, (v) => ((sim.velocityIterations = Math.round(v)), this.render()), { min: 4, max: 256, step: 1 }),
      h('div', { class: 'field two' }, h('label', { for: 'lab-toi' }, 'Time-of-impact sub-stepping'), toi),
      this.num('lab-gravity', 'Gravity', () => sim.gravity, (v) => (sim.gravity = v), { min: 0.5, max: 30, step: 0.01, unit: 'm/s²' }),
      this.num('lab-ground-friction', 'Ground friction', () => sim.groundFriction, (v) => (sim.groundFriction = v), { min: 0.05, max: 2, step: 0.05 }),
      h('div', { class: 'field two' }, h('label', { for: 'lab-terrain' }, 'Terrain'), terrain),
      this.num('lab-roughness', 'Rough-terrain bump height', () => sim.roughness, (v) => (sim.roughness = v), { min: 0, max: 0.2, step: 0.01, unit: 'm' }),
      h(
        'details',
        { id: 'lab-fixed-params' },
        h('summary', null, 'Fixed solver and controller parameters'),
        h(
          'div',
          { class: 'body scroll-x' },
          h(
            'table',
            { class: 'kv' },
            h(
              'tbody',
              null,
              fixed.map((k) => h('tr', null, h('th', { scope: 'row' }, SIM_PARAM_DOCS[k].text), h('td', null, `${typeof sim[k] === 'number' ? Number((sim[k] as number).toFixed(4)) : sim[k]} ${SIM_PARAM_DOCS[k].unit}`))),
            ),
          ),
        ),
      ),
    ];
    this.form.append(...nodes.filter((n): n is Node => n !== null));
  }
}
