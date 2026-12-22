// Builds docs/BENCHMARKS.md and docs/figures/*.svg from investigation/data/*.json.
// Every number and plot comes from those files.   npx tsx scripts/make-benchmark-report.ts
import fs from 'node:fs';
import { composeGrid, lineChart, scatterChart, type Chart } from './lib/svgplot';
import { mean, quantile, sd } from './lib/panel';

const sweeps = JSON.parse(fs.readFileSync('investigation/data/champion-sweeps.json', 'utf8')).organisms as any[];
const panelSummary = JSON.parse(fs.readFileSync('investigation/data/panel-summary.json', 'utf8'));
const panel: any[] = [];
for (const f of fs.readdirSync('investigation/data')) if (/^panel-shard\d+\.json$/.test(f)) panel.push(...JSON.parse(fs.readFileSync(`investigation/data/${f}`, 'utf8')));
panel.sort((a, b) => a.id.localeCompare(b.id));
const f = (v: number | null | undefined, d = 2) => (v === null || v === undefined || Number.isNaN(v) ? '–' : v.toFixed(d));
const C = { v01: '#c2410c', v02: '#0f766e', a: '#1d4ed8', b: '#7c3aed', grey: '#64748b' };
const HZ = [60, 120, 240, 480, 960];
const fig = (name: string, svg: string) => fs.writeFileSync(`docs/figures/${name}.svg`, svg);
const names: Record<string, string> = { 'champion-A': 'Champion A', 'champion-B': 'Champion B', 'champion-C': 'Champion C (rough ground)', 'evolved-A2': 'A2 (runner-up of run A)', 'evolved-B3': 'B3 (member of run B)', biped: 'Hand-made biped' };

// Figure 1: displacement against timestep.
const fig1: Chart[] = sweeps.map((o) =>
  lineChart(
    { title: names[o.id], xLabel: 'timestep [s]', yLabel: 'net displacement [m]' },
    HZ.map((h) => `1/${h}`),
    [
      { name: 'v0.1 solver: 8 it, TOI on', color: C.v01, values: HZ.map((h) => o.timestep.find((t: any) => t.hz === h && t.solver.startsWith('v0.1')).distance), err: HZ.map((h) => o.timestep.find((t: any) => t.hz === h && t.solver.startsWith('v0.1')).distanceSd) },
      { name: '64 it, TOI off', color: C.v02, values: HZ.map((h) => o.timestep.find((t: any) => t.hz === h && !t.solver.startsWith('v0.1')).distance), err: HZ.map((h) => o.timestep.find((t: any) => t.hz === h && !t.solver.startsWith('v0.1')).distanceSd) },
    ],
    'bottom-left',
  ),
);
fig('fig1-displacement-vs-timestep', composeGrid(fig1, 3, 'Mean ± sd over 8 runs whose spawn heights differ by 10 µm. Simulated duration is 12 s in every case.'));

// Figure 2: displacement against velocity iterations.
const VI = [4, 8, 16, 32, 64, 128, 256];
const fig2: Chart[] = sweeps.map((o) =>
  lineChart(
    { title: names[o.id], xLabel: 'velocity iterations per step', yLabel: 'net displacement [m]' },
    VI.map(String),
    [120, 240].map((hz, k) => ({ name: `timestep 1/${hz} s`, color: k ? C.v02 : C.a, values: VI.map((v) => o.velocityIterations.find((t: any) => t.hz === hz && t.vi === v).distance), err: VI.map((v) => o.velocityIterations.find((t: any) => t.hz === hz && t.vi === v).distanceSd) })),
    'bottom-left',
  ),
);
fig('fig2-displacement-vs-iterations', composeGrid(fig2, 3, 'TOI off. Mean ± sd over 8 runs whose spawn heights differ by 10 µm.'));

// Figure 3: constraint errors against timestep (panel medians).
const labels: string[] = panel[0].grid.map((g: any) => g.setting.label);
const med = (label: string, key: string) => {
  const k = labels.indexOf(label);
  return k < 0 ? null : quantile(panel.map((o) => o.grid[k][key]), 0.5) * 1000;
};
const mx = (label: string, key: string) => {
  const k = labels.indexOf(label);
  return k < 0 ? null : Math.max(...panel.map((o) => o.grid[k][key])) * 1000;
};
const H3 = [120, 240, 480];
const variants = [
  { name: '8 it, TOI on (v0.1)', color: C.v01, vi: 8, toi: 'on' },
  { name: '8 it, TOI off', color: C.a, vi: 8, toi: 'off' },
  { name: '64 it, TOI on', color: C.b, vi: 64, toi: 'on' },
  { name: '64 it, TOI off (v0.2)', color: C.v02, vi: 64, toi: 'off' },
];
const fig3 = [
  lineChart({ title: 'Worst joint separation, panel median', xLabel: 'timestep [s]', yLabel: 'separation [mm]', logY: true, yMin: 0.05, yMax: 100 }, H3.map((h) => `1/${h}`), variants.map((v) => ({ name: v.name, color: v.color, values: H3.map((h) => med(`1/${h} s · ${v.vi}/3 it · TOI ${v.toi}`, 'jointSep')) }))),
  lineChart({ title: 'Worst joint separation, panel maximum', xLabel: 'timestep [s]', yLabel: 'separation [mm]', logY: true, yMin: 0.05, yMax: 200 }, H3.map((h) => `1/${h}`), variants.map((v) => ({ name: v.name, color: v.color, values: H3.map((h) => mx(`1/${h} s · ${v.vi}/3 it · TOI ${v.toi}`, 'jointSep')) }))),
  lineChart({ title: 'Deepest ground penetration, panel maximum', xLabel: 'timestep [s]', yLabel: 'penetration [mm]', yMin: 0 }, H3.map((h) => `1/${h}`), variants.map((v) => ({ name: v.name, color: v.color, values: H3.map((h) => mx(`1/${h} s · ${v.vi}/3 it · TOI ${v.toi}`, 'penetration')) }))),
];
fig('fig3-constraint-errors', composeGrid(fig3, 3, '37-organism panel, 4 runs each.'));

// Figure 4: each setting against the fine reference.
const m4 = (a: (number | null)[]) => mean(a.filter((x): x is number => x !== null));
const groups = ['v0.1 champion', 'v0.1 evolved', 'random', 'reference biped'];
const gcol = ['#b91c1c', '#c2410c', '#475569', '#0f766e'];
const scatter = (label: string, title: string) =>
  scatterChart(
    { title, xLabel: 'reference displacement [m] (1/960 s, 64 it)', yLabel: 'displacement at this setting [m]', diagonal: true, width: 430, height: 400 },
    groups.map((g, i) => ({ name: g, color: gcol[i], points: panel.filter((o) => o.group === g).map((o) => ({ x: m4(o.reference.distance), y: m4(o.grid[labels.indexOf(label)].distance) })) })),
  );
fig('fig4-setting-vs-reference', composeGrid([scatter('1/120 s · 8/3 it · TOI on', 'v0.1 settings: 1/120 s, 8 it, TOI on'), scatter('1/120 s · 64/3 it · TOI off', '1/120 s, 64 it, TOI off'), scatter('1/240 s · 64/3 it · TOI off', 'v0.2 nominal: 1/240 s, 64 it, TOI off')], 3, 'Each point is one organism (mean of 4 runs). Points on the dashed line agree with the reference.'));

// Figure 5: accuracy against cost.
const rows = panelSummary.rows as any[];
const pts = (pred: (r: any) => boolean) => rows.filter(pred).map((r) => ({ x: r.ms, y: r.medErr, label: r.label.replace(' s · ', ', ').replace('/3 it · TOI', ' it, TOI') }));
fig(
  'fig5-accuracy-vs-cost',
  composeGrid(
    [
      scatterChart({ title: 'Median |error| against cost per evaluation', xLabel: 'cost per evaluation [ms, Node 22, one core]', yLabel: 'median |error| vs reference [m]', width: 760, height: 420, yMin: 0 }, [
        { name: 'TOI on', color: C.v01, points: pts((r) => r.label.includes('TOI on') && !r.label.startsWith('1/960')) },
        { name: 'TOI off', color: C.v02, points: pts((r) => r.label.includes('TOI off') && !r.label.startsWith('1/960')) },
      ]),
    ],
    1,
    'Cost includes the diagnostics overhead and covers a 12 s run (2 s settle + 10 s scored).',
  ),
);

// Figure 6: ground friction.
const MU = [0.5, 0.7, 0.9, 1.1, 1.3];
const fig6: Chart[] = sweeps.map((o) =>
  lineChart(
    { title: names[o.id], xLabel: 'ground friction coefficient', yLabel: 'net displacement [m]' },
    MU.map(String),
    [
      { name: 'v0.1 numerics', color: C.v01, values: MU.map((u) => o.groundFriction.find((t: any) => t.mu === u && t.numerics.startsWith('v0.1')).distance), err: MU.map((u) => o.groundFriction.find((t: any) => t.mu === u && t.numerics.startsWith('v0.1')).distanceSd) },
      { name: 'v0.2 numerics', color: C.v02, values: MU.map((u) => o.groundFriction.find((t: any) => t.mu === u && t.numerics.startsWith('v0.2')).distance), err: MU.map((u) => o.groundFriction.find((t: any) => t.mu === u && t.numerics.startsWith('v0.2')).distanceSd) },
    ],
    'bottom-left',
  ),
);
fig('fig6-ground-friction', composeGrid(fig6, 3, 'Mean ± sd over 4 runs. Nominal ground friction is 0.9.'));

// ───────────────────────── document ─────────────────────────
const L: string[] = [];
L.push('# Artifact Breeder v0.2 — Timestep and Solver Sensitivity Benchmarks', '');
L.push('Generated by `scripts/make-benchmark-report.ts` from `investigation/data/*.json`, which are written by `scripts/benchmark-panel.ts` and `scripts/benchmark-champions.ts`. No number here is typed by hand. Interpretation is in `PHYSICS_INVESTIGATION.md`.', '');
L.push('All runs simulate the same physical duration: 2 s settling plus 10 s scored (the v0.1 protocol), whatever the timestep. "TOI" is Box2D\'s time-of-impact sub-stepping. "it" is velocity iterations per step; position iterations are 3 unless stated.', '');
L.push('Because legged contact dynamics are chaotic, every cell is a mean over several runs whose spawn heights differ by 10 or 20 µm. The spread of those runs (sd) is the noise floor: a difference between settings smaller than it is not a numerical effect.', '');

L.push('## 1. Selected organisms against timestep', '', '![Displacement against timestep](figures/fig1-displacement-vs-timestep.svg)', '');
for (const o of sweeps) {
  L.push(`### ${names[o.id]}`, '');
  L.push('| Solver | Timestep | Displacement [m] | Fitness | Motor work [J] | Upright | Contacts begun [1/s] | Worst joint separation [mm] | Worst limit overshoot [rad] | Deepest penetration [mm] | Energy created [J] | Peak speed [m/s] | Peak spin [rad/s] |');
  L.push('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const t of o.timestep) L.push(`| ${t.solver} | 1/${t.hz} s | ${f(t.distance)} ± ${f(t.distanceSd)} | ${f(t.fitness)} ± ${f(t.fitnessSd)} | ${f(t.energy, 0)} | ${f(t.upright * 100, 0)} % | ${f(t.contactRate, 1)} | ${f(t.jointSepMm, 1)} | ${f(t.limitOver, 3)} | ${f(t.penetrationMm, 1)} | ${f(t.energyCreated, 2)} | ${f(t.maxSpeed, 1)} | ${f(t.maxSpin, 1)} |`);
  L.push('');
}

L.push('## 2. Solver iterations', '', '![Displacement against velocity iterations](figures/fig2-displacement-vs-iterations.svg)', '');
L.push('Displacement [m] against velocity iterations (TOI off, mean ± sd of 8 runs):', '');
L.push(`| Organism | Timestep | ${VI.map((v) => `${v} it`).join(' | ')} |`, `|---|---|${VI.map(() => '---:').join('|')}|`);
for (const o of sweeps) for (const hz of [120, 240]) L.push(`| ${names[o.id]} | 1/${hz} s | ${VI.map((v) => { const t = o.velocityIterations.find((x: any) => x.hz === hz && x.vi === v); return `${f(t.distance)} ± ${f(t.distanceSd)}`; }).join(' | ')} |`);
L.push('', 'Displacement [m] against position iterations (1/240 s, 64 velocity iterations, TOI off, mean of 4 runs):', '');
L.push('| Organism | 1 | 2 | 3 | 6 | 12 |', '|---|---:|---:|---:|---:|---:|');
for (const o of sweeps) L.push(`| ${names[o.id]} | ${o.positionIterations.map((t: any) => f(t.distance)).join(' | ')} |`);
L.push('');

L.push('## 3. Constraint errors', '', '![Joint separation and penetration](figures/fig3-constraint-errors.svg)', '');

L.push('## 4. Panel of 37 organisms against a fine reference', '');
L.push(fs.readFileSync('investigation/panel-summary.md', 'utf8').split('\n').slice(0, 3).join('\n'), '');
L.push('![Each setting against the reference](figures/fig4-setting-vs-reference.svg)', '', '![Accuracy against cost](figures/fig5-accuracy-vs-cost.svg)', '');
L.push('"Error" is the difference between an organism\'s mean displacement at a setting and at the reference. "Mean bias" is the signed mean of that difference: positive means the setting overstates displacement on average. "Chaos sd" is the median, over organisms, of the sd across the 4 perturbed runs.', '');
L.push(fs.readFileSync('investigation/panel-summary.md', 'utf8').split('\n').slice(3).join('\n'), '');

L.push('## 5. Contact parameters', '', '![Displacement against ground friction](figures/fig6-ground-friction.svg)', '');
L.push('Displacement [m] against ground friction coefficient (mean ± sd of 4 runs):', '');
L.push(`| Organism | Numerics | ${MU.map((u) => `μ = ${u}`).join(' | ')} |`, `|---|---|${MU.map(() => '---:').join('|')}|`);
for (const o of sweeps) for (const n of ['v0.1', 'v0.2']) L.push(`| ${names[o.id]} | ${n} | ${MU.map((u) => { const t = o.groundFriction.find((x: any) => x.mu === u && x.numerics.startsWith(n)); return `${f(t.distance)} ± ${f(t.distanceSd)}`; }).join(' | ')} |`);
L.push('', 'Displacement [m] against the contact slop (penetration the solver tolerates; Box2D default 5 mm), mean ± sd of 4 runs:', '');
L.push('| Organism | Numerics | 1 mm | 2.5 mm | 5 mm | 10 mm |', '|---|---|---:|---:|---:|---:|');
for (const o of sweeps) for (const n of ['v0.1', 'v0.2']) L.push(`| ${names[o.id]} | ${n} | ${[1, 2.5, 5, 10].map((s) => { const t = o.linearSlop.find((x: any) => x.slopMm === s && x.numerics.startsWith(n)); return `${f(t.distance)} ± ${f(t.distanceSd)}`; }).join(' | ')} |`);
L.push('');
const spreadOf = (o: any, n: string) => { const v = MU.map((u) => o.groundFriction.find((x: any) => x.mu === u && x.numerics.startsWith(n)).distance); return Math.max(...v) - Math.min(...v); };
L.push(`Range of displacement across the five friction values, v0.1 numerics / v0.2 numerics: ${sweeps.map((o) => `${names[o.id]} ${f(spreadOf(o, 'v0.1'))} / ${f(spreadOf(o, 'v0.2'))} m`).join('; ')}.`, '');
fs.writeFileSync('docs/BENCHMARKS.md', L.join('\n'));
console.log('wrote docs/BENCHMARKS.md and', fs.readdirSync('docs/figures').length, 'figures;', 'sd helper check', sd([1, 2, 3]).toFixed(2));
