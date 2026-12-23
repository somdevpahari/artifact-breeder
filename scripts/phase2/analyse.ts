// The frozen analysis of Phase 2. Pure functions: rows in, numbers and a report out.
import { Rng } from '../../src/core/rng';
import { excess, quantile, type Passes, type Row } from '../pilot/analyse';
import { COARSE, FINE, settingName, type Setting } from '../pilot/design';
import { CLAIM_SHARE, FINEST, RESAMPLES, RESAMPLE_SEED, SMALLEST_EFFECT, type Plan } from './design';

export type { Row };
export type Interval = [number, number];
export type Label = 'small' | 'large' | 'undecided';

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** The rule of the protocol, applied to a 95% interval. */
export function label([low, high]: Interval): Label {
  if (high < SMALLEST_EFFECT) return 'small';
  if (low > SMALLEST_EFFECT) return 'large';
  return 'undecided';
}

/** 95% intervals of several statistics, from the same 10,000 resamples of whole machines. */
export function resample(n: number, statistics: ((pick: Int32Array) => number)[], resamples = RESAMPLES, seed = RESAMPLE_SEED): Interval[] {
  const rng = new Rng(seed);
  const pick = new Int32Array(n);
  const values = statistics.map(() => [] as number[]);
  for (let r = 0; r < resamples; r++) {
    for (let i = 0; i < n; i++) pick[i] = rng.int(0, n - 1);
    statistics.forEach((f, k) => values[k].push(f(pick)));
  }
  return values.map((v) => {
    const sorted = v.filter(Number.isFinite).sort((a, b) => a - b);
    return sorted.length ? [quantile(sorted, 0.025), quantile(sorted, 0.975)] : [NaN, NaN];
  });
}

/** One machine, two settings. Positions are averaged first. All rates are over pairs of different repeats. */
export interface PerMachine {
  seed: number;
  /** Setting-attributable disagreement: between minus within. */
  excess: number;
  between: number;
  /** Average of the two settings. */
  within: number;
  passFirst: number;
  passSecond: number;
}

export interface Comparison {
  first: string;
  second: string;
  machines: number;
  left_out: number[];
  excess: number;
  interval: Interval;
  between: number;
  within: number;
  /** within / between: the share of the disagreement that repeats alone explain. */
  repeatShare: number | null;
  repeatShareInterval: Interval | null;
  passFirst: number;
  passSecond: number;
  passChange: number;
  passChangeInterval: Interval;
  /** Machines whose own estimate is above zero. */
  affected: number;
  /** Share of the total from the ten machines with the largest estimates. */
  topTenShare: number | null;
  /** Smallest and largest result when one machine at a time is left out. */
  leaveOneOut: Interval;
  perMachine: PerMachine[];
}

export type Index = Map<string, Row>;
const key = (test: string, seed: number, setting: string, position: number | null, repeat: number) => `${test}|${seed}|${setting}|${position}|${repeat}`;
export const indexRows = (rows: Row[]): Index => new Map(rows.map((r) => [key(r.test, r.seed, settingName(r), r.position, r.repeat), r]));

export function compare(index: Index, plan: Plan, test: 'flat' | 'step', first: Setting, second: Setting, seeds: number[], passes: Passes): Comparison | null {
  const positions = test === 'flat' ? [null] : plan.stepAhead.map((_, p) => p);
  const repeats = Array.from({ length: test === 'flat' ? plan.flatRepeats : plan.stepRepeats }, (_, r) => r);
  const n = repeats.length;
  const perMachine: PerMachine[] = [];
  const left: number[] = [];
  for (const seed of seeds) {
    let complete = true;
    const cells = positions.map((position) => {
      const read = (s: Setting) =>
        repeats.map((repeat) => {
          const row = index.get(key(test, seed, settingName(s), position, repeat));
          if (!row || row.crashed) complete = false;
          return !!row && !row.crashed && passes(row, seed);
        });
      const x = read(first);
      const y = read(second);
      const k = x.filter(Boolean).length;
      const l = y.filter(Boolean).length;
      const both = x.filter((v, i) => v && y[i]).length;
      const pairs = n * (n - 1);
      return {
        excess: excess(x, y),
        between: (k + l) / n - (2 * (k * l - both)) / pairs,
        within: (k * (n - k) + l * (n - l)) / pairs,
        passFirst: k / n,
        passSecond: l / n,
      };
    });
    if (!complete) {
      left.push(seed);
      continue;
    }
    const average = (f: (c: (typeof cells)[number]) => number) => mean(cells.map(f));
    perMachine.push({ seed, excess: average((c) => c.excess), between: average((c) => c.between), within: average((c) => c.within), passFirst: average((c) => c.passFirst), passSecond: average((c) => c.passSecond) });
  }
  const m = perMachine.length;
  if (m < 2) return null;
  const e = perMachine.map((p) => p.excess);
  const total = sum(e);
  const picked = (f: (p: PerMachine) => number) => {
    const v = perMachine.map(f);
    return (pick: Int32Array) => {
      let s = 0;
      for (let i = 0; i < pick.length; i++) s += v[pick[i]];
      return s / pick.length;
    };
  };
  const within = picked((p) => p.within);
  const between = picked((p) => p.between);
  const [interval, shareInterval, changeInterval] = resample(m, [picked((p) => p.excess), (pick) => within(pick) / between(pick), picked((p) => p.passSecond - p.passFirst)]);
  const col = (f: (p: PerMachine) => number) => mean(perMachine.map(f));
  const b = col((p) => p.between);
  const top = [...e].sort((p, q) => q - p).slice(0, 10);
  const without = e.map((v) => (total - v) / (m - 1));
  return {
    first: settingName(first),
    second: settingName(second),
    machines: m,
    left_out: left,
    excess: total / m,
    interval,
    between: b,
    within: col((p) => p.within),
    repeatShare: b > 0 ? col((p) => p.within) / b : null,
    repeatShareInterval: b > 0 ? shareInterval : null,
    passFirst: col((p) => p.passFirst),
    passSecond: col((p) => p.passSecond),
    passChange: col((p) => p.passSecond - p.passFirst),
    passChangeInterval: changeInterval,
    affected: e.filter((v) => v > 1e-12).length,
    topTenShare: total > 1e-12 ? sum(top) / total : null,
    leaveOneOut: [Math.min(...without), Math.max(...without)],
    perMachine,
  };
}

export interface Input {
  plan: Plan;
  claims: Map<number, number>;
  rows: Row[];
  height: { height: number; rate: number; decides: boolean };
}

export function analyse({ plan, claims, rows, height }: Input) {
  const index = indexRows(rows);
  const keeps = (share: number): Passes => (r, seed) => r.valid && r.distance >= share * claims.get(seed)!;
  const crosses: Passes = (r) => r.valid && r.crossed === true;
  const travels = (metres: number): Passes => (r) => r.valid && r.distance >= metres;
  const main = (test: 'flat' | 'step', passes: Passes) => compare(index, plan, test, COARSE, FINE, plan.machines, passes);
  const settling = (test: 'flat' | 'step', passes: Passes) => [
    ...plan.settings.filter((s) => settingName(s) !== settingName(FINE)).map((s) => compare(index, plan, test, s, FINE, plan.machines, passes)),
    compare(index, plan, test, FINE, FINEST, plan.finest, passes),
  ];
  const claim = main('flat', keeps(CLAIM_SHARE));
  const step = main('step', crosses);
  const distances = (seed: number, s: Setting) => rows.filter((r) => r.test === 'flat' && r.seed === seed && settingName(r) === settingName(s)).map((r) => (r.crashed ? NaN : r.distance));
  const metres = (claim?.perMachine ?? []).map((p) => mean(distances(p.seed, FINE)) - mean(distances(p.seed, COARSE))).sort((a, b) => a - b);
  const own = (claim?.perMachine ?? []).map((p) => Math.round(p.passFirst * plan.flatRepeats));
  return {
    height,
    labels: { claim: claim && label(claim.interval), step: step && height.decides ? label(step.interval) : null },
    claim,
    step,
    settling: { claim: settling('flat', keeps(CLAIM_SHARE)), step: settling('step', crosses) },
    otherLimits: [
      ...[0.8, 0.95].map((share) => ({ name: `Keeps at least ${share * 100}%`, result: main('flat', keeps(share)) })),
      ...[5, 10, 15].map((d) => ({ name: `Travels at least ${d} m`, result: main('flat', travels(d)) })),
    ],
    /** How many machines pass their own claim in this many repeats at the setting they were chosen at. */
    ownScore: { repeats: plan.flatRepeats, machinesByPasses: Array.from({ length: plan.flatRepeats + 1 }, (_, k) => own.filter((v) => v === k).length) },
    metres: metres.length ? { mean: mean(metres), median: quantile(metres, 0.5) } : null,
    disqualified: rows.filter((r) => !r.crashed && !r.valid).length,
    crashed: rows.filter((r) => r.crashed).map((r) => r.id),
  };
}

export type Result = ReturnType<typeof analyse>;

const points = (v: number) => (100 * v).toFixed(1).replace(/^-(0\.0)$/, '$1');
const range = ([a, b]: Interval, f = points) => `${f(a)} to ${f(b)}`;

export function report(a: Result): string {
  const slash = (s: string) => s.replace('x', '/');
  const head = '| Verdict | Label | Caused by settings | 95% interval | Disagree between settings | Disagree within a setting |\n|---|---|---|---|---|---|';
  const row = (name: string, tag: string, c: Comparison | null) => (c ? `| ${name} | ${tag} | ${points(c.excess)} | ${range(c.interval)} | ${points(c.between)} | ${points(c.within)} |` : `| ${name} | no data | | | | |`);
  const plain = '| Comparison | Caused by settings | 95% interval | Disagree between | Disagree within | Pass at first | Pass at second | Machines |\n|---|---|---|---|---|---|---|---|';
  const line = (name: string, c: Comparison | null) =>
    c ? `| ${name} | ${points(c.excess)} | ${range(c.interval)} | ${points(c.between)} | ${points(c.within)} | ${points(c.passFirst)} | ${points(c.passSecond)} | ${c.machines} |` : `| ${name} | no data | | | | | | |`;
  const more = (name: string, c: Comparison | null) =>
    c
      ? [
          `- **${name}.** ${c.interval[0] > 0 ? 'The interval is above zero, so an effect exists.' : 'The interval includes zero, so an effect is not shown.'}`,
          `  - Share explained by repeats: ${c.repeatShare === null ? 'none to give, because no runs disagree' : `${points(c.repeatShare)}% (${range(c.repeatShareInterval!)})`}`,
          `  - Survival: ${points(c.passFirst)}% pass at ${slash(c.first)} and ${points(c.passSecond)}% at ${slash(c.second)}, a change of ${points(c.passChange)} points (${range(c.passChangeInterval)})`,
          `  - Concentration: ${c.affected} of ${c.machines} machines have an estimate above zero. ${c.topTenShare === null ? '' : `The ten largest make up ${points(c.topTenShare)}% of the total. `}Leaving out one machine gives ${range(c.leaveOneOut)}`,
          ...(c.left_out.length ? [`  - Left out after a repeated crash: ${c.left_out.join(', ')}`] : []),
        ].join('\n')
      : `- **${name}.** No data.`;
  const own = a.ownScore.machinesByPasses;
  const r = a.ownScore.repeats;
  const from = (low: number, high: number) => sum(own.slice(low, high + 1));
  const stepName = `Crosses the ${a.height.height.toFixed(2)} m step`;
  return `# Phase 2 result

All rates are in points (per 100). Settings are written as rate/iterations. The main comparison is 240/64 against 1920/512, and the smallest effect that matters is ${points(SMALLEST_EFFECT)} points.

${head}
${row('Keeps at least 90% of its claim', `**${a.labels.claim ?? 'none'}**`, a.claim)}
${row(stepName, `**${a.labels.step ?? 'none'}**`, a.step)}

The step height passed ${points(a.height.rate)}% of calibration runs${a.height.decides ? '.' : ', outside 20 to 80%, so the step verdict gets no label.'}
Disqualified runs: ${a.disqualified}. Crashed runs: ${a.crashed.length ? a.crashed.join(', ') : 0}.

## More on the two verdicts

${more('Keeps at least 90% of its claim', a.claim)}
${more(stepName, a.step)}

Average change in distance from 240/64 to 1920/512: ${a.metres ? `${a.metres.mean.toFixed(2)} m (median ${a.metres.median.toFixed(2)} m)` : 'no data'}.

Own score, out of ${r} repeats at 240/64: ${from(r, r)} machines pass all, ${from(Math.ceil(r / 2), r - 1)} pass half or more but not all, and ${from(0, Math.ceil(r / 2) - 1)} pass fewer than half.

## Do verdicts settle?

${plain}
${a.settling.claim.map((c) => line(c ? `Keeps 90%, ${slash(c.first)} against ${slash(c.second)}` : 'Keeps 90%', c)).join('\n')}
${a.settling.step.map((c) => line(c ? `Crosses the step, ${slash(c.first)} against ${slash(c.second)}` : 'Crosses the step', c)).join('\n')}

## Other limits, 240/64 against 1920/512

${plain}
${a.otherLimits.map((o) => line(o.name, o.result)).join('\n')}
`;
}
