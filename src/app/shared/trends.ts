import { DashboardDaily } from '../core/models';

export type TrendMetric = 'appointments' | 'service_value' | 'collections' | 'new_customers';

export interface Comparison {
  current: number;
  previous: number;
  change: number;
  /** null when the previous total is 0 (percent change undefined). */
  pct: number | null;
  direction: 'up' | 'down' | 'flat';
}

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Last n days of the daily series (oldest -> newest). */
export function lastDays(daily: DashboardDaily[] | undefined | null, n = 7): DashboardDaily[] {
  return (daily ?? []).slice(-n);
}

/** Extract a numeric series for one metric. */
export function series(rows: DashboardDaily[], key: TrendMetric): number[] {
  return rows.map(r => num(r[key]));
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + num(b), 0);
}

/** Percent change, null when previous is 0. */
export function pctChange(current: number, previous: number): number | null {
  const c = num(current), p = num(previous);
  return p === 0 ? null : ((c - p) / Math.abs(p)) * 100;
}

export function compare(current: number, previous: number): Comparison {
  const c = num(current), p = num(previous);
  const change = c - p;
  return { current: c, previous: p, change, pct: pctChange(c, p), direction: change > 0 ? 'up' : change < 0 ? 'down' : 'flat' };
}

/** Compare the latest `window` days against the `window` days before them. */
export function compareWindows(daily: DashboardDaily[] | undefined | null, key: TrendMetric, window = 7): Comparison {
  const rows = daily ?? [];
  const cur = rows.slice(-window);
  const prev = rows.slice(-window * 2, -window);
  return compare(sum(series(cur, key)), sum(series(prev, key)));
}

/** True when there is more than one window of data to compare. */
export function hasComparison(daily: DashboardDaily[] | undefined | null, window = 7): boolean {
  return (daily?.length ?? 0) > window;
}
