// Dependency-free SVG charts for the benchmark reports (line charts with error bars,
// scatter plots, and a grid composer). Light theme so the files read well in documents.
export interface LineSeries {
  name: string;
  color: string;
  values: (number | null)[];
  err?: (number | null)[];
  dashed?: boolean;
}

export interface ChartOpts {
  title: string;
  xLabel: string;
  yLabel: string;
  width?: number;
  height?: number;
  yMin?: number;
  yMax?: number;
  logY?: boolean;
  /** Horizontal reference lines. */
  hlines?: { y: number; label: string; color?: string }[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const r = (v: number) => Math.round(v * 10) / 10;

function niceTicks(lo: number, hi: number, n = 5): number[] {
  const span = hi - lo || 1;
  const step0 = Math.pow(10, Math.floor(Math.log10(span / n)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * step0).find((s) => span / s <= n + 1) ?? step0 * 10;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Math.abs(v) < 1e-12 ? 0 : v);
  return ticks;
}

interface Frame {
  X: (x: number) => number;
  Y: (y: number) => number;
  body: string[];
  w: number;
  h: number;
}

function frame(o: ChartOpts, xMin: number, xMax: number, ys: number[], xTicks: { x: number; label: string }[]): Frame {
  const w = o.width ?? 460;
  const h = o.height ?? 300;
  const m = { l: 56, r: 14, t: 50, b: 46 };
  let lo = o.yMin ?? Math.min(...ys);
  let hi = o.yMax ?? Math.max(...ys);
  if (o.logY) {
    lo = Math.log10(Math.max(lo, 1e-6));
    hi = Math.log10(Math.max(hi, 1e-6));
  }
  if (hi - lo < 1e-9) {
    hi += 0.5;
    lo -= 0.5;
  }
  if (o.yMin === undefined) lo -= (hi - lo) * 0.06;
  if (o.yMax === undefined) hi += (hi - lo) * 0.08;
  const X = (x: number) => m.l + ((x - xMin) / (xMax - xMin || 1)) * (w - m.l - m.r);
  const Yraw = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (h - m.t - m.b);
  const Y = (y: number) => Yraw(o.logY ? Math.log10(Math.max(y, 1e-6)) : y);
  const body: string[] = [];
  body.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff"/>`);
  body.push(`<text x="${m.l}" y="18" font-size="13" font-weight="600" fill="#1c2330">${esc(o.title)}</text>`);
  const yt = o.logY ? Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i) : niceTicks(lo, hi);
  for (const t of yt) {
    const y = r(Yraw(t));
    body.push(`<line x1="${m.l}" y1="${y}" x2="${w - m.r}" y2="${y}" stroke="#e3e7ee" stroke-width="1"/>`);
    body.push(`<text x="${m.l - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#5a6577">${o.logY ? String(Number(Math.pow(10, t).toPrecision(2))) : Number(t.toFixed(4))}</text>`);
  }
  if (!o.logY && lo < 0 && hi > 0) body.push(`<line x1="${m.l}" y1="${r(Yraw(0))}" x2="${w - m.r}" y2="${r(Yraw(0))}" stroke="#9aa5b8" stroke-width="1"/>`);
  for (const t of xTicks) {
    body.push(`<line x1="${r(X(t.x))}" y1="${h - m.b}" x2="${r(X(t.x))}" y2="${h - m.b + 4}" stroke="#5a6577"/>`);
    body.push(`<text x="${r(X(t.x))}" y="${h - m.b + 17}" font-size="11" text-anchor="middle" fill="#5a6577">${esc(t.label)}</text>`);
  }
  body.push(`<rect x="${m.l}" y="${m.t}" width="${w - m.l - m.r}" height="${h - m.t - m.b}" fill="none" stroke="#9aa5b8"/>`);
  body.push(`<text x="${(m.l + w - m.r) / 2}" y="${h - 8}" font-size="11.5" text-anchor="middle" fill="#1c2330">${esc(o.xLabel)}</text>`);
  body.push(`<text transform="translate(13 ${(m.t + h - m.b) / 2}) rotate(-90)" font-size="11.5" text-anchor="middle" fill="#1c2330">${esc(o.yLabel)}</text>`);
  for (const hl of o.hlines ?? []) {
    const y = r(Y(hl.y));
    body.push(`<line x1="${m.l}" y1="${y}" x2="${w - m.r}" y2="${y}" stroke="${hl.color ?? '#b03030'}" stroke-width="1" stroke-dasharray="5 4"/>`);
    body.push(`<text x="${w - m.r - 4}" y="${y - 4}" font-size="10.5" text-anchor="end" fill="${hl.color ?? '#b03030'}">${esc(hl.label)}</text>`);
  }
  return { X, Y, body, w, h };
}

/** Legend laid out in a row between the title and the plot area. */
function legend(items: { name: string; color: string; dashed?: boolean }[], x: number, y: number): string[] {
  const out: string[] = [];
  let cx = x;
  for (const s of items) {
    out.push(`<line x1="${cx}" y1="${y}" x2="${cx + 16}" y2="${y}" stroke="${s.color}" stroke-width="2.4"${s.dashed ? ' stroke-dasharray="5 3"' : ''}/>`);
    out.push(`<text x="${cx + 20}" y="${y + 4}" font-size="10.5" fill="#1c2330">${esc(s.name)}</text>`);
    cx += 30 + s.name.length * 5.6;
  }
  return out;
}

export interface Chart {
  svg: string;
  w: number;
  h: number;
}

/** Line chart over categorical x positions (equally spaced), with optional ±error bars. */
export function lineChart(o: ChartOpts, categories: string[], series: LineSeries[], legendAt: 'top-right' | 'bottom-left' | 'top-left' = 'top-right'): Chart {
  const ys: number[] = [];
  for (const s of series)
    s.values.forEach((v, i) => {
      if (v === null) return;
      const e = s.err?.[i] ?? 0;
      ys.push(v - (e ?? 0), v + (e ?? 0));
    });
  for (const hl of o.hlines ?? []) ys.push(hl.y);
  const f = frame(o, -0.4, categories.length - 0.6, ys, categories.map((label, i) => ({ x: i, label })));
  for (const s of series) {
    let d = '';
    s.values.forEach((v, i) => {
      if (v === null) return;
      d += `${d ? 'L' : 'M'} ${r(f.X(i))} ${r(f.Y(v))} `;
      const e = s.err?.[i];
      if (e) f.body.push(`<path d="M ${r(f.X(i))} ${r(f.Y(v - e))} V ${r(f.Y(v + e))} M ${r(f.X(i) - 4)} ${r(f.Y(v - e))} h 8 M ${r(f.X(i) - 4)} ${r(f.Y(v + e))} h 8" stroke="${s.color}" stroke-width="1.2" fill="none"/>`);
      f.body.push(`<circle cx="${r(f.X(i))}" cy="${r(f.Y(v))}" r="3" fill="${s.color}"/>`);
    });
    f.body.push(`<path d="${d.trim()}" fill="none" stroke="${s.color}" stroke-width="2"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`);
  }
  void legendAt;
  f.body.push(...legend(series, 56, 36));
  return { svg: f.body.join('\n'), w: f.w, h: f.h };
}

export interface ScatterGroup {
  name: string;
  color: string;
  points: { x: number; y: number; label?: string }[];
}

/** Scatter plot; `diagonal` draws y = x. */
export function scatterChart(o: ChartOpts & { diagonal?: boolean; xMin?: number; xMax?: number }, groups: ScatterGroup[]): Chart {
  const xs = groups.flatMap((g) => g.points.map((p) => p.x));
  const ys = groups.flatMap((g) => g.points.map((p) => p.y));
  let xMin = o.xMin ?? Math.min(...xs);
  let xMax = o.xMax ?? Math.max(...xs);
  if (o.diagonal) {
    xMin = Math.min(xMin, ...ys);
    xMax = Math.max(xMax, ...ys);
  }
  const pad = (xMax - xMin) * 0.05;
  if (o.xMin === undefined) xMin -= pad;
  if (o.xMax === undefined) xMax += pad;
  const opts = o.diagonal ? { ...o, yMin: xMin, yMax: xMax } : o;
  const f = frame(opts, xMin, xMax, ys, niceTicks(xMin, xMax).map((x) => ({ x, label: String(Number(x.toFixed(3))) })));
  if (o.diagonal) f.body.push(`<line x1="${r(f.X(xMin))}" y1="${r(f.Y(xMin))}" x2="${r(f.X(xMax))}" y2="${r(f.Y(xMax))}" stroke="#9aa5b8" stroke-dasharray="4 4"/>`);
  for (const g of groups)
    for (const p of g.points) {
      f.body.push(`<circle cx="${r(f.X(p.x))}" cy="${r(f.Y(p.y))}" r="4" fill="${g.color}" fill-opacity="0.8" stroke="#ffffff" stroke-width="0.8"/>`);
      if (p.label) f.body.push(`<text x="${r(f.X(p.x) + 6)}" y="${r(f.Y(p.y) - 5)}" font-size="10" fill="#1c2330">${esc(p.label)}</text>`);
    }
  let cx = 60;
  for (const g of groups) {
    f.body.push(`<circle cx="${cx}" cy="36" r="4" fill="${g.color}"/><text x="${cx + 8}" y="40" font-size="10.5" fill="#1c2330">${esc(g.name)}</text>`);
    cx += 22 + g.name.length * 5.6;
  }
  return { svg: f.body.join('\n'), w: f.w, h: f.h };
}

/** Lay charts out in a grid and wrap them in one SVG document. */
export function composeGrid(charts: Chart[], columns: number, caption?: string): string {
  const w = Math.max(...charts.map((c) => c.w));
  const h = Math.max(...charts.map((c) => c.h));
  const rows = Math.ceil(charts.length / columns);
  const cap = caption ? 26 : 0;
  const parts = charts.map((c, i) => `<g transform="translate(${(i % columns) * w} ${Math.floor(i / columns) * h})">\n${c.svg}\n</g>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${columns * w}" height="${rows * h + cap}" viewBox="0 0 ${columns * w} ${rows * h + cap}" font-family="Helvetica, Arial, sans-serif">\n<rect width="100%" height="100%" fill="#ffffff"/>\n${parts.join('\n')}\n${caption ? `<text x="12" y="${rows * h + 17}" font-size="11.5" fill="#5a6577">${esc(caption)}</text>` : ''}\n</svg>\n`;
}
