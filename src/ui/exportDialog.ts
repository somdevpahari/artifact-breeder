/**
 * Export dialog: shows the exported text, with Copy and Download.
 *
 * Downloads use three routes, in order: the host page's save capability when the app is
 * embedded as a claude.ai artifact, a normal browser download otherwise, and Copy as the
 * fallback that always works.
 */
import { h, clear } from './dom';

export interface ExportRequest {
  title: string;
  filename: string;
  text: string;
  mime: string;
}

interface HostDownloads {
  save(file: { filename: string; data: string | Blob }): Promise<unknown>;
}
interface HostBridge {
  use(name: string): Promise<unknown>;
}

export class ExportDialog {
  readonly el: HTMLElement;
  private title = h('h3', { id: 'export-title' });
  private filename = h('code', { id: 'export-filename' });
  private preview = h('div', { class: 'preview', id: 'export-preview', hidden: true });
  private text = h('textarea', { id: 'export-text', rows: 12, readonly: true, spellcheck: 'false', 'aria-label': 'Exported content' });
  private note = h('p', { class: 'hint', id: 'export-note' });
  private current: ExportRequest | null = null;
  /** Record of the last export, so automated tests can check what was produced. */
  last: ExportRequest | null = null;

  constructor(private notify: (message: string, tone?: 'info' | 'error') => void) {
    this.el = h(
      'div',
      { class: 'overlay', id: 'export-dialog', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'export-title', onclick: (e: Event) => e.target === this.el && this.close() },
      h(
        'div',
        { class: 'dialog' },
        h('div', { class: 'panel-head' }, this.title, h('button', { id: 'export-close', class: 'small ghost', onclick: () => this.close() }, 'Close')),
        this.filename,
        this.preview,
        this.text,
        this.note,
        h('div', { class: 'row' }, h('button', { id: 'export-copy', class: 'primary', onclick: () => void this.copy() }, 'Copy'), h('button', { id: 'export-download', onclick: () => void this.download() }, 'Download file')),
      ),
    );
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.el.hidden) this.close();
    });
  }

  open(req: ExportRequest): void {
    this.current = req;
    this.last = req;
    this.title.textContent = req.title;
    this.filename.textContent = req.filename;
    this.text.value = req.text;
    clear(this.preview);
    this.preview.hidden = req.mime !== 'image/svg+xml';
    if (req.mime === 'image/svg+xml') {
      // Parse as SVG (not HTML) so the preview is exactly the exported drawing.
      const doc = new DOMParser().parseFromString(req.text, 'image/svg+xml');
      if (doc.documentElement.nodeName === 'svg') this.preview.append(document.importNode(doc.documentElement, true));
    }
    this.note.textContent =
      req.mime === 'image/svg+xml'
        ? 'Scale 1:1 in millimetres at the rest pose. A geometry reference, not a fabrication drawing.'
        : `${(req.text.length / 1024).toFixed(1)} kB of JSON. Units and a disclaimer are included in the file.`;
    this.el.hidden = false;
  }

  close(): void {
    this.el.hidden = true;
  }

  private async copy(): Promise<void> {
    if (!this.current) return;
    try {
      await navigator.clipboard.writeText(this.current.text);
      this.notify('Copied to the clipboard.');
    } catch {
      this.text.focus();
      this.text.select();
      this.notify('Clipboard access was refused. The text is selected — copy it manually.', 'error');
    }
  }

  private async download(): Promise<void> {
    const req = this.current;
    if (!req) return;
    const host = (window as unknown as { claude?: HostBridge }).claude;
    if (host && typeof host.use === 'function') {
      try {
        const downloads = (await host.use('downloads')) as HostDownloads | null;
        if (!downloads) throw new Error('downloads are not available in this view');
        await downloads.save({ filename: req.filename, data: req.text });
        this.notify(`Saved ${req.filename}.`);
      } catch (e) {
        const err = e as { code?: string; message?: string };
        if (err.code === 'declined') this.notify('Save cancelled.');
        else this.notify(`Saving a file is not possible in this view${err.message ? ` (${err.message})` : ''}. Use Copy instead.`, 'error');
      }
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([req.text], { type: req.mime }));
      const a = h('a', { href: url, download: req.filename });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      this.notify(`Download requested: ${req.filename}. If nothing is saved, use Copy.`);
    } catch {
      this.notify('This browser blocked the download. Use Copy instead.', 'error');
    }
  }
}
