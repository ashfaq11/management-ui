import { DashboardDaily } from '../core/models';
import { compare, compareWindows, hasComparison, lastDays, pctChange, series, sum } from './trends';

const day = (i: number, v: number): DashboardDaily => ({
  date: `2026-01-${String(i + 1).padStart(2, '0')}`, appointments: v, completed: v, service_value: v * 100, collections: v * 50, new_customers: v % 3,
});
const fourteen = Array.from({ length: 14 }, (_, i) => day(i, i < 7 ? 2 : 3));

describe('trends', () => {
  it('pctChange guards divide by zero', () => {
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(0, 0)).toBeNull();
    expect(pctChange(15, 10)).toBe(50);
    expect(pctChange(5, 10)).toBe(-50);
  });
  it('compare computes direction and change', () => {
    expect(compare(10, 5)).toMatchObject({ change: 5, pct: 100, direction: 'up' });
    expect(compare(5, 10)).toMatchObject({ change: -5, pct: -50, direction: 'down' });
    expect(compare(4, 4)).toMatchObject({ change: 0, pct: 0, direction: 'flat' });
    expect(compare(3, 0)).toMatchObject({ pct: null, direction: 'up' });
  });
  it('compareWindows splits 14 days into 7 vs 7', () => {
    expect(compareWindows(fourteen, 'appointments')).toMatchObject({ current: 21, previous: 14, change: 7, direction: 'up' });
    expect(compareWindows(fourteen, 'service_value').current).toBe(2100);
  });
  it('handles missing / short data', () => {
    expect(compareWindows(undefined, 'collections')).toMatchObject({ current: 0, previous: 0, direction: 'flat', pct: null });
    expect(compareWindows(fourteen.slice(-9), 'appointments').previous).toBe(4);
    expect(hasComparison(undefined)).toBe(false);
    expect(hasComparison(fourteen)).toBe(true);
  });
  it('lastDays / series / sum', () => {
    expect(lastDays(fourteen)).toHaveLength(7);
    expect(lastDays(undefined)).toEqual([]);
    expect(series(lastDays(fourteen, 2), 'appointments')).toEqual([3, 3]);
    expect(sum([1, 2, NaN])).toBe(3);
  });
});
