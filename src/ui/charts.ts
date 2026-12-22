/** Minimal canvas line chart for per-generation statistics. */
export interface Series {
  label: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
  width?: number;
}

export function drawLineChart(canvas: HTMLCanvasElement, series: Series[], opts: { yLabel: string; minZero?: boolean; digits?: number; xLabels?: string[]; markAll?: boolean }): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w === 0 || h === 0) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const m = { l: 46, r: 10, t: 22, b: 22 };
  const pw = w - m.l - m.r;
  const ph = h - m.t - m.b;
  const n = Math.max(1, ...series.map((s) => s.values.length));
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null && Number.isFinite(v));
  let lo = all.length ? Math.min(...all) : 0;
  let hi = all.length ? Math.max(...all) : 1;
  if (opts.minZero) lo = Math.min(0, lo);
  if (hi - lo < 1e-9) {
    hi += 0.5;
    lo -= 0.5;
  }
  const padY = (hi - lo) * 0.08;
  hi += padY;
  if (!opts.minZero) lo -= padY;
  const inset = opts.xLabels ? 26 : 0;
  const X = (i: number) => m.l + inset + (n === 1 ? (pw - 2 * inset) / 2 : (i / (n - 1)) * (pw - 2 * inset));
  const Y = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * ph;

  ctx.font = "11px 'IBM Plex Mono', ui-monospace, monospace";
  ctx.lineWidth = 1;
  // Horizontal grid with value labels.
  const ticks = 4;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= ticks; i++) {
    const v = lo + ((hi - lo) * i) / ticks;
    const y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = 'rgba(148,161,182,0.14)';
    ctx.beginPath();
    ctx.moveTo(m.l, y);
    ctx.lineTo(w - m.r, y);
    ctx.stroke();
    ctx.fillStyle = '#94a1b6';
    ctx.fillText(v.toFixed(opts.digits ?? 1), m.l - 6, y);
  }
  // Zero line when the range crosses it.
  if (lo < 0 && hi > 0) {
    ctx.strokeStyle = 'rgba(148,161,182,0.45)';
    ctx.beginPath();
    ctx.moveTo(m.l, Math.round(Y(0)) + 0.5);
    ctx.lineTo(w - m.r, Math.round(Y(0)) + 0.5);
    ctx.stroke();
  }
  // Generation labels.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const stride = opts.xLabels ? 1 : Math.max(1, Math.ceil(n / 8));
  for (let i = 0; i < n; i += stride) {
    ctx.fillStyle = '#94a1b6';
    ctx.fillText(opts.xLabels ? (opts.xLabels[i] ?? '') : String(i), X(i), h - 6);
  }
  ctx.textAlign = 'left';
  ctx.fillText(opts.yLabel, 2, 10);

  for (const s of series) {
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = s.width ?? 1.8;
    ctx.setLineDash(s.dashed ? [5, 4] : []);
    ctx.beginPath();
    let pen = false;
    s.values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      if (pen) ctx.lineTo(X(i), Y(v));
      else ctx.moveTo(X(i), Y(v));
      pen = true;
    });
    ctx.stroke();
    ctx.setLineDash([]);
    // Emphasise the latest point (and lone points).
    const last = s.values.length - 1;
    s.values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) return;
      if (i === last || n === 1 || opts.markAll) {
        ctx.beginPath();
        ctx.arc(X(i), Y(v), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
}
