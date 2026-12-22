/**
 * Genome Inspector: edit a working copy of the selected organism's genome. Applying an
 * edit repairs and validates the genome, evaluates it under the experiment's settings and
 * adds it to the population as a new candidate (the original is left untouched).
 */
import type { App } from './app';
import { h, clear } from './dom';
import { LIMB_COLORS } from './arena';
import {
  type Genome,
  type GeneSpec,
  type SegmentGene,
  ATTACH_SPEC,
  CHASSIS_KEYS,
  CHASSIS_SPECS,
  FREQUENCY_SPEC,
  MAX_LIMBS,
  MAX_SEGMENTS,
  SEGMENT_KEYS,
  SEGMENT_SPECS,
  cloneGenome,
  deserializeGenome,
  repairGenome,
  serializeGenome,
} from '../core/genome';
import { validateCandidate } from '../core/evolution';
import { compileGenome } from '../core/morphology';

function defaultSegment(first: boolean): SegmentGene {
  return {
    length: 0.5,
    width: 0.09,
    density: 5,
    friction: 0.9,
    restAngle: first ? 0 : 0.4,
    limitLo: -0.8,
    limitHi: 0.8,
    amplitude: 0.5,
    bias: 0,
    phase: 0,
    harmonic: 1,
    maxTorque: 30,
    maxSpeed: 4,
    direction: 1,
  };
}

export class InspectorPanel {
  readonly el: HTMLElement;
  private draft: Genome | null = null;
  private sourceId: string | null = null;
  private dirty = false;
  private body = h('div', { class: 'block', id: 'genome-editor' });
  private summary = h('p', { class: 'hint', id: 'genome-summary' });
  private message = h('div', { class: 'msg', id: 'genome-message', hidden: true });
  private json = h('textarea', { id: 'genome-json', rows: 10, spellcheck: 'false', 'aria-label': 'Genome JSON' });
  private btnApply = h('button', { id: 'btn-apply-genome', class: 'primary', onclick: () => this.apply() }, 'Evaluate as new candidate');
  private btnRevert = h('button', { id: 'btn-revert-genome', onclick: () => this.load() }, 'Revert');
  private openLimbs = new Set<string>();

  constructor(private app: App) {
    this.el = h(
      'section',
      { class: 'panel', id: 'panel-genome', 'aria-label': 'Genome inspector' },
      h('div', { class: 'block' }, h('h2', null, 'Genome inspector'), this.summary),
      this.body,
      h(
        'details',
        { id: 'genome-json-details' },
        h('summary', null, 'Raw genome JSON'),
        h(
          'div',
          { class: 'body' },
          this.json,
          h(
            'div',
            { class: 'row' },
            h('button', { id: 'btn-load-json', class: 'small', onclick: () => this.loadJson() }, 'Load JSON into editor'),
            h('span', { class: 'hint' }, 'Values outside the legal ranges are clamped.'),
          ),
        ),
      ),
      this.message,
      h('div', { class: 'sticky-actions' }, this.btnApply, this.btnRevert),
    );
  }

  /** Reset the working copy from the organism currently shown in the arena. */
  load(): void {
    const v = this.app.current();
    this.draft = v ? cloneGenome(v.genome) : null;
    this.sourceId = v?.individual?.id ?? null;
    this.dirty = false;
    this.message.hidden = true;
    this.render();
  }

  private say(text: string, tone: 'ok' | 'error' | 'info' = 'info'): void {
    this.message.textContent = text;
    this.message.className = `msg${tone === 'info' ? '' : ` ${tone}`}`;
    this.message.hidden = false;
  }

  private touched(): void {
    this.dirty = true;
    this.btnApply.disabled = false;
    this.btnRevert.disabled = false;
    if (this.draft) this.json.value = serializeGenome(this.draft);
    this.renderSummary();
  }

  private renderSummary(): void {
    const g = this.draft;
    if (!g) {
      this.summary.textContent = 'Select an organism to inspect its genome.';
      return;
    }
    const plan = compileGenome(repairGenome(g));
    this.summary.textContent = `${g.limbs.length} limb${g.limbs.length === 1 ? '' : 's'}, ${plan.joints.length} motorised joints, ${plan.totalMass.toFixed(2)} kg. ${
      this.dirty ? 'Edited — not evaluated yet.' : 'Change any gene, then evaluate the result as a new candidate.'
    }`;
  }

  private field(id: string, spec: GeneSpec, label: string, get: () => number, set: (v: number) => void): HTMLElement {
    const digits = spec.step >= 0.5 ? 1 : spec.step >= 0.01 ? 2 : 3;
    const range = h('input', { type: 'range', id: `${id}-range`, min: spec.min, max: spec.max, step: spec.step, value: String(get()), 'aria-label': `${label} slider` });
    const number = h('input', { type: 'number', id, min: spec.min, max: spec.max, step: spec.step, value: get().toFixed(digits) });
    const commit = (raw: string, from: 'range' | 'number') => {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) return;
      const v = Math.min(spec.max, Math.max(spec.min, parsed));
      set(v);
      if (from === 'range') number.value = v.toFixed(digits);
      else range.value = String(v);
      this.touched();
    };
    range.addEventListener('input', () => commit(range.value, 'range'));
    number.addEventListener('change', () => {
      commit(number.value, 'number');
      number.value = get().toFixed(digits);
    });
    return h('div', { class: 'field' }, h('label', { for: id }, label, ' ', h('small', null, spec.unit === '–' ? '' : `[${spec.unit}]`)), range, number);
  }

  private render(): void {
    clear(this.body);
    const g = this.draft;
    this.btnApply.disabled = !g || !this.dirty;
    this.btnRevert.disabled = !g || !this.dirty;
    this.renderSummary();
    if (!g) {
      this.json.value = '';
      return;
    }
    this.json.value = serializeGenome(g);

    const chassis = h(
      'details',
      { id: 'gene-chassis', open: this.openLimbs.has('chassis') },
      h('summary', null, 'Chassis and rhythm'),
      h(
        'div',
        { class: 'body' },
        CHASSIS_KEYS.map((k) =>
          this.field(
            `g-chassis-${k}`,
            CHASSIS_SPECS[k],
            CHASSIS_SPECS[k].label,
            () => g.chassis[k],
            (v) => (g.chassis[k] = v),
          ),
        ),
        this.field(
          'g-frequency',
          FREQUENCY_SPEC,
          FREQUENCY_SPEC.label,
          () => g.frequency,
          (v) => (g.frequency = v),
        ),
      ),
    );
    this.track(chassis, 'chassis');
    this.body.append(chassis);

    g.limbs.forEach((limb, li) => {
      const color = LIMB_COLORS[li % LIMB_COLORS.length];
      const segs = limb.segments.map((seg, si) => {
        const id = `g-l${li}-s${si}`;
        const harmonic = h(
          'select',
          {
            id: `${id}-harmonic`,
            onchange: () => {
              seg.harmonic = harmonic.value === '2' ? 2 : 1;
              this.touched();
            },
          },
          h('option', { value: '1', selected: seg.harmonic === 1 }, '1× base frequency'),
          h('option', { value: '2', selected: seg.harmonic === 2 }, '2× base frequency'),
        );
        const direction = h(
          'select',
          {
            id: `${id}-direction`,
            onchange: () => {
              seg.direction = direction.value === '-1' ? -1 : 1;
              this.touched();
            },
          },
          h('option', { value: '1', selected: seg.direction === 1 }, 'Forward (+)'),
          h('option', { value: '-1', selected: seg.direction === -1 }, 'Reversed (−)'),
        );
        const d = h(
          'details',
          { id, open: this.openLimbs.has(id) },
          h('summary', null, `Segment ${si + 1} · joint and motor`),
          h(
            'div',
            { class: 'body' },
            SEGMENT_KEYS.map((k) =>
              this.field(
                `${id}-${k}`,
                SEGMENT_SPECS[k],
                SEGMENT_SPECS[k].label,
                () => seg[k],
                (v) => (seg[k] = v),
              ),
            ),
            h('div', { class: 'field two' }, h('label', { for: `${id}-harmonic` }, 'Harmonic'), harmonic),
            h('div', { class: 'field two' }, h('label', { for: `${id}-direction` }, 'Motor direction'), direction),
          ),
        );
        this.track(d, id);
        return d;
      });
      const lid = `g-l${li}`;
      const d = h(
        'details',
        { id: lid, open: this.openLimbs.has(lid) },
        h('summary', null, h('span', { class: 'swatch', style: `background:${color}` }), `Limb ${li + 1} · ${limb.segments.length} segment${limb.segments.length === 1 ? '' : 's'}`),
        h(
          'div',
          { class: 'body' },
          this.field(
            `${lid}-attachX`,
            ATTACH_SPEC,
            'Attach along (rear −1 … front +1)',
            () => limb.attachX,
            (v) => (limb.attachX = v),
          ),
          this.field(
            `${lid}-attachY`,
            ATTACH_SPEC,
            'Attach across (bottom −1 … top +1)',
            () => limb.attachY,
            (v) => (limb.attachY = v),
          ),
          segs,
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'small',
                id: `${lid}-add-segment`,
                disabled: limb.segments.length >= MAX_SEGMENTS,
                onclick: () => {
                  limb.segments.push(defaultSegment(false));
                  this.structureChanged();
                },
              },
              'Add segment',
            ),
            h(
              'button',
              {
                class: 'small',
                id: `${lid}-remove-segment`,
                disabled: limb.segments.length <= 1,
                onclick: () => {
                  limb.segments.pop();
                  this.structureChanged();
                },
              },
              'Remove last segment',
            ),
            h(
              'button',
              {
                class: 'small danger',
                id: `${lid}-remove`,
                disabled: g.limbs.length <= 1,
                onclick: () => {
                  g.limbs.splice(li, 1);
                  this.structureChanged();
                },
              },
              'Remove limb',
            ),
          ),
        ),
      );
      this.track(d, lid);
      this.body.append(d);
    });

    this.body.append(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            id: 'btn-add-limb',
            class: 'small',
            disabled: g.limbs.length >= MAX_LIMBS,
            onclick: () => {
              g.limbs.push({ attachX: 0, attachY: -1, segments: [defaultSegment(true)] });
              this.structureChanged();
            },
          },
          'Add limb',
        ),
      ),
    );
  }

  /** Remember which sections are open so a re-render does not collapse them. */
  private track(details: HTMLDetailsElement, key: string): void {
    details.addEventListener('toggle', () => {
      if (details.open) this.openLimbs.add(key);
      else this.openLimbs.delete(key);
    });
  }

  private structureChanged(): void {
    this.dirty = true;
    this.render();
    this.touched();
  }

  private loadJson(): void {
    try {
      this.draft = deserializeGenome(this.json.value);
      this.dirty = true;
      this.render();
      this.touched();
      this.say('JSON loaded into the editor. Evaluate it to add it to the population.', 'ok');
    } catch (e) {
      this.say((e as Error).message, 'error');
    }
  }

  private apply(): void {
    if (!this.draft) return;
    const repaired = repairGenome(this.draft);
    const errors = validateCandidate(repaired);
    if (errors.length) {
      this.say(`This genome is not a valid mechanism: ${errors.join('; ')}`, 'error');
      return;
    }
    const ind = this.app.injectGenome(repaired, 'edited', this.sourceId, this.sourceId ? `hand-edited copy of ${this.sourceId}` : 'hand-edited genome');
    if (ind) {
      const ev = ind.evaluation!;
      this.say(
        ev.metrics.valid
          ? `Added ${ind.id} to the population: fitness ${ev.fitness.toFixed(2)}, ${ev.metrics.distance.toFixed(2)} m forward.`
          : `Added ${ind.id}, but the simulation disqualified it: ${ev.metrics.dqReason}.`,
        ev.metrics.valid ? 'ok' : 'error',
      );
    }
  }
}
