/** Discovery Archive: named mechanisms kept with genome, settings, performance, seed and ancestry. */
import type { App } from './app';
import { h, clear, fmt } from './dom';
import { drawThumbnail } from './arena';
import type { ArchivedArtifact } from '../core/persistence';
import { exportCadGeometry, exportGenome, exportSvg, APP_NAME, APP_VERSION, EXPORT_DISCLAIMER, UNITS } from '../core/exports';

export class ArchivePanel {
  readonly el: HTMLElement;
  private list = h('div', { class: 'block', id: 'archive-list' });
  private storageNote = h('p', { class: 'hint', id: 'archive-storage-note' });
  private confirming: string | null = null;
  private renaming: string | null = null;

  constructor(private app: App) {
    const fileInput = h('input', {
      type: 'file',
      id: 'archive-file',
      accept: '.json,application/json',
      hidden: true,
      onchange: async () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (!file) return;
        try {
          const added = this.app.archive.importAll(await file.text());
          this.app.toast(`Imported ${added} artifact${added === 1 ? '' : 's'} from ${file.name}.`);
          this.render();
        } catch (e) {
          this.app.toast((e as Error).message, 'error');
        }
      },
    });
    this.el = h(
      'section',
      { class: 'panel', id: 'panel-archive', 'aria-label': 'Discovery archive' },
      h(
        'div',
        { class: 'block' },
        h('h2', null, 'Discovery archive'),
        h('p', { class: 'hint' }, 'Save any organism from the Dashboard tab. Each artifact keeps its genome, measured performance, simulation settings, seed and ancestry.'),
        this.storageNote,
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              id: 'btn-export-archive',
              class: 'small',
              onclick: () => this.app.exporter.open({ title: 'Whole archive', filename: 'artifact-breeder.archive.json', text: this.app.archive.exportAll(), mime: 'application/json' }),
            },
            'Export archive',
          ),
          h('button', { id: 'btn-import-archive', class: 'small', onclick: () => fileInput.click() }, 'Import archive file'),
          fileInput,
        ),
      ),
      this.list,
    );
  }

  render(): void {
    const archive = this.app.archive;
    this.storageNote.textContent = archive.persistent
      ? 'Stored in this browser only. Export the archive to keep it elsewhere or move it to another device.'
      : 'This browser is not keeping storage here, so the archive lasts only until the page closes. Export it to keep it.';
    clear(this.list);
    const items = archive.list();
    if (items.length === 0) {
      this.list.append(h('div', { class: 'empty', id: 'archive-empty' }, 'No artifacts yet. Select an organism, open the Dashboard tab and choose "Save to archive".'));
      return;
    }
    for (const a of items) this.list.append(this.card(a));
  }

  private card(a: ArchivedArtifact): HTMLElement {
    const canvas = h('canvas', { width: 96, height: 72 });
    const ev = a.evaluation;
    const fileBase = a.name.replace(/[^\w.-]+/g, '-');
    const title =
      this.renaming === a.id
        ? (() => {
            const input = h('input', { type: 'text', id: `rename-${a.id}`, value: a.name, 'aria-label': 'New name' });
            const commit = () => {
              this.app.archive.rename(a.id, input.value);
              this.renaming = null;
              this.render();
            };
            input.addEventListener('keydown', (e) => e.key === 'Enter' && commit());
            return h('div', { class: 'row' }, input, h('button', { class: 'small', onclick: commit }, 'Save name'));
          })()
        : h('h3', null, a.name);
    const metadata = {
      format: 'artifact-breeder.artifact',
      formatVersion: 1,
      app: APP_NAME,
      appVersion: APP_VERSION,
      units: UNITS,
      disclaimer: EXPORT_DISCLAIMER,
      artifact: a,
    };
    const el = h(
      'article',
      { class: 'artifact', 'data-artifact': a.id },
      canvas,
      h(
        'div',
        { class: 'block', style: 'gap:3px;min-width:0' },
        title,
        h('div', { class: 'meta' }, ev ? (ev.metrics.valid ? `fitness ${fmt(ev.fitness)} · ${fmt(ev.metrics.distance)} m` : 'disqualified') : 'not evaluated'),
        h('div', { class: 'meta' }, `seed ${a.seed} · generation ${a.generation} · ${a.individualId}`),
        h('div', { class: 'meta' }, `saved ${a.savedAt.slice(0, 16).replace('T', ' ')} UTC${a.interventions.length ? ' · run had manual edits' : ''}`),
      ),
      h(
        'div',
        { class: 'actions' },
        h(
          'button',
          {
            class: 'small',
            'data-action': 'view',
            onclick: () => {
              this.app.viewExternal({ genome: a.genome, evaluation: a.evaluation, label: `archive: ${a.name}`, individual: null, sim: a.sim, weights: a.weights });
              this.app.toast(`Showing "${a.name}" in the arena with its original simulation settings.`);
            },
          },
          'View in arena',
        ),
        h(
          'button',
          {
            class: 'small',
            'data-action': 'inject',
            title: 'Evaluate under the current experiment and add to its population',
            onclick: () => this.app.injectGenome(a.genome, 'imported', null, `imported from archive "${a.name}"`),
          },
          'Add to population',
        ),
        h(
          'button',
          {
            class: 'small',
            'data-action': 'reproduce',
            title: 'Start a new experiment with this artifact\'s seed and settings',
            onclick: () => this.app.startExperiment(a.evoConfig, a.sim, a.weights),
          },
          'Reproduce experiment',
        ),
        h('button', { class: 'small', 'data-action': 'export-genome', onclick: () => this.app.exporter.open({ title: 'Genome JSON', filename: `${fileBase}.genome.json`, text: JSON.stringify(exportGenome(a.genome, a.name, ev, { seed: a.seed, generation: a.generation, id: a.individualId, sim: a.sim, weights: a.weights }), null, 2), mime: 'application/json' }) }, 'Genome JSON'),
        h('button', { class: 'small', 'data-action': 'export-metadata', onclick: () => this.app.exporter.open({ title: 'Artifact metadata and results', filename: `${fileBase}.artifact.json`, text: JSON.stringify(metadata, null, 2), mime: 'application/json' }) }, 'Metadata JSON'),
        h('button', { class: 'small', 'data-action': 'export-svg', onclick: () => this.app.exporter.open({ title: 'SVG mechanism diagram', filename: `${fileBase}.svg`, text: exportSvg(a.genome, a.name, ev), mime: 'image/svg+xml' }) }, 'SVG'),
        h('button', { class: 'small', 'data-action': 'export-geometry', onclick: () => this.app.exporter.open({ title: '2D geometry for CAD reconstruction', filename: `${fileBase}.geometry.json`, text: JSON.stringify(exportCadGeometry(a.genome, a.name), null, 2), mime: 'application/json' }) }, 'Geometry JSON'),
        h(
          'button',
          {
            class: 'small',
            'data-action': 'rename',
            onclick: () => {
              this.renaming = a.id;
              this.render();
            },
          },
          'Rename',
        ),
        this.confirming === a.id
          ? [
              h(
                'button',
                {
                  class: 'small danger',
                  'data-action': 'confirm-delete',
                  onclick: () => {
                    this.app.archive.remove(a.id);
                    this.confirming = null;
                    this.render();
                  },
                },
                'Confirm delete',
              ),
              h(
                'button',
                {
                  class: 'small',
                  onclick: () => {
                    this.confirming = null;
                    this.render();
                  },
                },
                'Keep',
              ),
            ]
          : h(
              'button',
              {
                class: 'small danger',
                'data-action': 'delete',
                onclick: () => {
                  this.confirming = a.id;
                  this.render();
                },
              },
              'Delete',
            ),
      ),
    );
    // Draw after insertion is not required: the canvas has explicit pixel dimensions.
    drawThumbnail(canvas, a.genome);
    return el;
  }
}
