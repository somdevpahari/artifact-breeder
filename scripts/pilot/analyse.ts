// The frozen analysis of the pilot. Pure functions: rows in, numbers and a report out.
import { Rng } from '../../src/core/rng';
import { CLAIM_SHARE, COARSE, FINE, RESAMPLES, RESAMPLE_SEED, SMALLEST_EFFECT, settingName, type Job, type Setting } from './design';
import type { RunResult } from './simulate';

export type Row = Job & ({ crashed: true; error: string } | ({ crashed?: false } & RunResult));
export type Passes = (row: RunResult, seed: number) => boolean;

/** Excess flip rate of one champion (or position) from paired repeats: x at one setting, y at the other. */
export function excess(x: boolean[], y: boolean[]): number {
  const n = x.length;
  if (n !== y.length || n < 2) throw new Error('excess() needs at least two paired repeats');
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < n; i++) {
    const d = Number(x[i]) - Number(y[i]);
    sum += d;
    squares += d * d;
  }
  return (sum * sum - squares) / (n * (n - 1));
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const median = (v: number[]) => quantile([...v].sort((a, b) => a - b), 0.5);

/** Linear-interpolation quantile of sorted values. */
export function quantile(sorted: number[], q: number): number {
  const at = q * (sorted.length - 1);
  const low = Math.floor(at);
  return sorted[low] + (at - low) * (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]);
}

/** 95% interval from resampling whole champions. */
export function interval(perChampion: number[], resamples = RESAMPLES, seed = RESAMPLE_SEED): [number, number] {
  const rng = new Rng(seed);
  const n = perChampion.length;
  const means: number[] = [];
  for (let r = 0; r < resamples; r++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += perChampion[rng.int(0, n - 1)];
    means.push(sum / n);
  }
  means.sort((a, b) => a - b);
  return [quantile(means, 0.025), quantile(means, 0.975)];
}

/** Exact (Clopper-Pearson) 95% interval for k out of n. */
export function exactInterval(k: number, n: number): [number, number] {
  const atMost = (p: number, k0: number) => {
    // P(X <= k0), summed from logs so large n stays accurate.
    if (k0 < 0) return 0;
    if (p <= 0) return 1;
    if (p >= 1) return k0 >= n ? 1 : 0;
    let term = n * Math.log1p(-p);
    let total = Math.exp(term);
    for (let i = 1; i <= k0; i++) {
      term += Math.log((n - i + 1) / i) + Math.log(p) - Math.log1p(-p);
      total += Math.exp(term);
    }
    return total;
  };
  const solve = (f: (p: number) => boolean) => {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      if (f(mid)) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  };
  return [k === 0 ? 0 : solve((p) => 1 - atMost(p, k - 1) < 0.025), k === n ? 1 : solve((p) => atMost(p, k) > 0.025)];
}

export interface Contrast {
  champions: number[];
  left_out: number[];
  perChampion: number[];
  excess: number;
  interval: [number, number];
  between: number;
  withinFirst: number;
  withinSecond: number;
  passFirst: number;
  passSecond: number;
  flipping: number;
  /** Given only when three or fewer champions flip. */
  exact: [number, number] | null;
}

/** Compares one verdict between two settings. Positions are averaged within a champion first. */
export function contrast(rows: Row[], test: Job['test'], first: Setting, second: Setting, seeds: number[], passes: Passes): Contrast | null {
  const index = new Map(rows.filter((r) => r.test === test).map((r) => [`${r.seed}|${settingName(r)}|${r.position}|${r.repeat}`, r]));
  const sample = rows.filter((r) => r.test === test);
  const positions = [...new Set(sample.map((r) => r.position))];
  const repeats = [...new Set(sample.map((r) => r.repeat))].sort((a, b) => a - b);
  if (!sample.length || repeats.length < 2) return null;
  const used: number[] = [];
  const left: number[] = [];
  const e: number[] = [];
  const parts: number[][] = [];
  for (const seed of seeds) {
    const cells: number[][] = [];
    let complete = true;
    for (const position of positions) {
      const read = (s: Setting) =>
        repeats.map((repeat) => {
          const row = index.get(`${seed}|${settingName(s)}|${position}|${repeat}`);
          if (!row || row.crashed) complete = false;
          return !!row && !row.crashed && passes(row, seed);
        });
      const x = read(first);
      const y = read(second);
      const n = x.length;
      const k = x.filter(Boolean).length;
      const l = y.filter(Boolean).length;
      const same = x.filter((v, i) => v && y[i]).length;
      // Pairs of different repeats only, so both parts describe independent runs.
      const between = (k + l) / n - (2 * (k * l - same)) / (n * (n - 1));
      cells.push([excess(x, y), between, (2 * k * (n - k)) / (n * (n - 1)), (2 * l * (n - l)) / (n * (n - 1)), k / n, l / n]);
    }
    if (!complete) {
      left.push(seed);
      continue;
    }
    used.push(seed);
    const m = cells[0].map((_, i) => mean(cells.map((c) => c[i])));
    e.push(m[0]);
    parts.push(m);
  }
  if (!used.length) return null;
  const col = (i: number) => mean(parts.map((p) => p[i]));
  const flipping = e.filter((v) => v > 1e-12).length;
  return {
    champions: used,
    left_out: left,
    perChampion: e,
    excess: mean(e),
    interval: interval(e),
    between: col(1),
    withinFirst: col(2),
    withinSecond: col(3),
    passFirst: col(4),
    passSecond: col(5),
    flipping,
    exact: flipping <= 3 ? exactInterval(flipping, used.length) : null,
  };
}

export type Decision = 'go' | 'extend' | 'stop';

/** The gate of the protocol. Only verdicts that may decide are passed in. */
export function gate(intervals: [number, number][], stage: 1 | 2): Decision {
  if (intervals.some(([low, high]) => low > 0 && high >= SMALLEST_EFFECT)) return 'go';
  return stage === 1 ? 'extend' : 'stop';
}

export interface Input {
  stage: 1 | 2;
  seeds: number[];
  claims: Map<number, number>;
  rows: Row[];
  height: { height: number; rate: number; decides: boolean };
  flatSettings: Setting[];
  stepSettings: Setting[];
  /** Champions run at every setting. */
  ladderSeeds: number[];
  smallSeeds: number[];
}

export function analyse(input: Input) {
  const { rows, claims, seeds } = input;
  const keeps = (share: number): Passes => (r, seed) => r.valid && r.distance >= share * claims.get(seed)!;
  const crosses: Passes = (r) => r.valid && r.crossed === true;
  const travels = (metres: number): Passes => (r) => r.valid && r.distance >= metres;
  const claim = contrast(rows, 'flat', COARSE, FINE, seeds, keeps(CLAIM_SHARE));
  const step = contrast(rows, 'step', COARSE, FINE, seeds, crosses);
  const deciding = [claim, ...(input.height.decides ? [step] : [])].filter((c): c is Contrast => c !== null);
  const others = (settings: Setting[]) => settings.filter((s) => settingName(s) !== settingName(FINE));
  const flatDistance = (seed: number, s: Setting) => rows.filter((r) => r.test === 'flat' && r.seed === seed && settingName(r) === settingName(s)).map((r) => (r.crashed ? NaN : r.distance));
  const changeInMetres = (claim?.champions ?? []).map((seed) => mean(flatDistance(seed, FINE)) - mean(flatDistance(seed, COARSE)));
  return {
    stage: input.stage,
    decision: gate(deciding.map((c) => c.interval), input.stage),
    height: input.height,
    claim,
    step,
    otherShares: [0.8, 0.95].map((share) => ({ share, result: contrast(rows, 'flat', COARSE, FINE, seeds, keeps(share)) })),
    fixedDistances: [5, 10, 15].map((metres) => ({ metres, result: contrast(rows, 'flat', COARSE, FINE, seeds, travels(metres)) })),
    claimLadder: others(input.flatSettings).map((s) => ({ setting: settingName(s), result: contrast(rows, 'flat', s, FINE, input.ladderSeeds, keeps(CLAIM_SHARE)) })),
    stepLadder: others(input.stepSettings).map((s) => ({ setting: settingName(s), result: contrast(rows, 'step', s, FINE, input.ladderSeeds, crosses) })),
    smallChanges: {
      normal: contrast(rows, 'flat', COARSE, FINE, input.smallSeeds, keeps(CLAIM_SHARE)),
      tenTimesSmaller: contrast(rows, 'small', COARSE, FINE, input.smallSeeds, keeps(CLAIM_SHARE)),
    },
    metres: changeInMetres.length ? { mean: mean(changeInMetres), median: median(changeInMetres) } : null,
    disqualified: rows.filter((r) => !r.crashed && !r.valid).length,
    crashed: rows.filter((r) => r.crashed).map((r) => r.id),
  };
}

const points = (v: number) => (Math.abs(v) < 5e-4 ? 0 : v * 100).toFixed(1);
const row = (name: string, c: Contrast | null) =>
  c ? `| ${name} | ${points(c.excess)} | ${points(c.interval[0])} to ${points(c.interval[1])} | ${points(c.between)} | ${points((c.withinFirst + c.withinSecond) / 2)} | ${points(c.passFirst)} | ${points(c.passSecond)} | ${c.flipping} of ${c.champions.length} |` : `| ${name} | no data | | | | | | |`;

export function report(a: ReturnType<typeof analyse>): string {
  const head = '| Verdict | Excess flip rate | 95% interval | Flips between settings | Flips within a setting | Pass at first | Pass at second | Champions that flip |\n|---|---|---|---|---|---|---|---|';
  const meaning = { go: 'Go to Phase 2.', extend: 'Not settled. Run the 60 extra champions.', stop: 'Skip this paper and move to Phase 4.' }[a.decision];
  const main = [['Keeps at least 90% of its claim', a.claim], [`Crosses the ${a.height.height.toFixed(2)} m step`, a.step]] as const;
  const out = [
    `# Pilot result, stage ${a.stage}`,
    '',
    `**Gate: ${a.decision}.** ${meaning}`,
    '',
    `All rates are in points (per 100). The first setting is ${settingName(COARSE)} and the second is ${settingName(FINE)}, written as rate x iterations.`,
    '',
    head,
    ...main.map(([n, c]) => row(n, c)),
    '',
    a.height.decides ? `The step height passed ${points(a.height.rate)}% of calibration runs.` : `The step height passed ${points(a.height.rate)}% of calibration runs, outside 20 to 80%, so the step verdict does not count towards the gate.`,
    ...main.flatMap(([n, c]) => (c?.exact ? [`${n}: only ${c.flipping} champions flip, so the interval above is too narrow. The exact interval for the share of flipping champions is ${points(c.exact[0])} to ${points(c.exact[1])} points.`] : [])),
    ...main.flatMap(([n, c]) => (c?.left_out.length ? [`${n}: left out after repeated crashes: ${c.left_out.join(', ')}.`] : [])),
    a.metres ? `Average change in distance: ${a.metres.mean.toFixed(2)} m (median ${a.metres.median.toFixed(2)} m).` : '',
    `Disqualified runs: ${a.disqualified}. Crashed runs: ${a.crashed.length}.`,
    '',
    '## Reported only, not part of the gate',
    '',
    head,
    ...a.otherShares.map((o) => row(`Keeps at least ${o.share * 100}%`, o.result)),
    ...a.fixedDistances.map((o) => row(`Travels at least ${o.metres} m`, o.result)),
    ...(a.stage === 1 ? [row('First 10 champions, normal changes', a.smallChanges.normal), row('First 10 champions, changes ten times smaller', a.smallChanges.tenTimesSmaller)] : []),
    '',
    `### Every other setting against ${settingName(FINE)}`,
    '',
    head,
    ...a.claimLadder.map((o) => row(`Keeps 90%, ${o.setting}`, o.result)),
    ...a.stepLadder.map((o) => row(`Crosses the step, ${o.setting}`, o.result)),
    '',
  ];
  return out.join('\n');
}
