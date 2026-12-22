// Summarises the panel benchmark: how well does each numerical setting predict the fine
// reference, and what does it cost?   npx tsx scripts/analyze-panel.ts
import fs from 'node:fs';
import { mean, quantile, sd, spearman } from './lib/panel';

const data: any[] = [];
for (const f of fs.readdirSync('investigation/data')) if (/^panel-shard\d+\.json$/.test(f)) data.push(...JSON.parse(fs.readFileSync(`investigation/data/${f}`, 'utf8')));
data.sort((a, b) => a.id.localeCompare(b.id));
const f = (v: number, d = 2) => v.toFixed(d);
const m = (a: (number | null)[]) => mean(a.filter((x): x is number => x !== null));
const labels: string[] = data[0].grid.map((g: any) => g.setting.label);
const ref = data.map((o) => m(o.reference.distance));
const refSd = data.map((o) => sd(o.reference.distance));

const rows = labels.map((label, k) => {
  const cells = data.map((o) => o.grid[k]);
  const dist = cells.map((c) => m(c.distance));
  const err = dist.map((d, i) => Math.abs(d - ref[i]));
  const over = dist.map((d, i) => d - ref[i]);
  const passive = cells.map((c) => Math.abs(c.passiveDistance ?? 0));
  return {
    label,
    medErr: quantile(err, 0.5),
    p90Err: quantile(err, 0.9),
    maxErr: Math.max(...err),
    bias: mean(over),
    rho: spearman(dist, ref),
    chaos: quantile(cells.map((c) => sd(c.distance.filter((x: number | null) => x !== null))), 0.5),
    passiveMovers: passive.filter((p) => p > 0.1).length,
    passiveMax: Math.max(...passive),
    sepMed: quantile(cells.map((c) => c.jointSep), 0.5) * 1000,
    sepMax: Math.max(...cells.map((c) => c.jointSep)) * 1000,
    penMed: quantile(cells.map((c) => c.penetration), 0.5) * 1000,
    penMax: Math.max(...cells.map((c) => c.penetration)) * 1000,
    limMax: Math.max(...cells.map((c) => c.limitOver)),
    created: quantile(cells.map((c) => c.energyCreated), 0.5),
    dq: cells.reduce((n, c) => n + c.distance.filter((x: number | null) => x === null).length, 0),
    ms: mean(cells.map((c) => c.ms)),
  };
});

const lines: string[] = [];
lines.push(`Panel: ${data.length} organisms (${[...new Set(data.map((o) => o.group))].map((g) => `${data.filter((o) => o.group === g).length} ${g}`).join(', ')}).`);
lines.push(`Reference: ${data[0].reference.setting.label}, mean of 4 runs with spawn heights 20 µm apart. Reference chaos (median sd across the 4 runs): ${f(quantile(refSd, 0.5))} m; reference cost ${f(mean(data.map((o) => o.reference.ms)), 0)} ms per run.`);
lines.push(`Unpowered twins moving more than 0.1 m at the reference setting: ${data.filter((o) => Math.abs(o.reference.passiveDistance ?? 0) > 0.1).length} of ${data.length}.`);
lines.push('');
lines.push('| Setting | Median \\|error\\| [m] | 90th pct \\|error\\| [m] | Max \\|error\\| [m] | Mean bias [m] | Rank corr. | Chaos sd [m] | Unpowered twins moving > 0.1 m | Joint sep. med / max [mm] | Penetration med / max [mm] | DQ runs | Cost [ms] |');
lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of rows) lines.push(`| ${r.label} | ${f(r.medErr)} | ${f(r.p90Err)} | ${f(r.maxErr)} | ${r.bias >= 0 ? '+' : ''}${f(r.bias)} | ${f(r.rho, 3)} | ${f(r.chaos)} | ${r.passiveMovers} (max ${f(r.passiveMax)} m) | ${f(r.sepMed, 1)} / ${f(r.sepMax, 1)} | ${f(r.penMed, 1)} / ${f(r.penMax, 1)} | ${r.dq} | ${f(r.ms, 0)} |`);
lines.push('');
lines.push('Per organism: reference distance and distance under selected settings [m]');
const pick = ['1/120 s · 8/3 it · TOI on', '1/120 s · 64/3 it · TOI off', '1/240 s · 16/3 it · TOI off', '1/240 s · 32/3 it · TOI off', '1/480 s · 16/3 it · TOI off'];
lines.push(`| Organism | Reference (mean ± sd) | ${pick.join(' | ')} | Unpowered twin at v0.1 settings | Unpowered twin at reference |`);
lines.push(`|---|---:|${pick.map(() => '---:').join('|')}|---:|---:|`);
data.forEach((o, i) => {
  const cells = pick.map((p) => f(m(o.grid[labels.indexOf(p)].distance)));
  lines.push(`| ${o.id} | ${f(ref[i])} ± ${f(refSd[i])} | ${cells.join(' | ')} | ${f(o.grid[labels.indexOf(pick[0])].passiveDistance ?? NaN)} | ${f(o.reference.passiveDistance ?? NaN)} |`);
});
fs.writeFileSync('investigation/panel-summary.md', lines.join('\n'));
fs.writeFileSync('investigation/data/panel-summary.json', JSON.stringify({ rows, organisms: data.map((o, i) => ({ id: o.id, group: o.group, ref: ref[i], refSd: refSd[i] })) }, null, 1));
console.log(lines.join('\n'));
