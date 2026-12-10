import { describe, expect, it } from 'vitest';
import { listRangeDates } from './appointments';

describe('listRangeDates', () => {
  it('today is a single day', () => {
    expect(listRangeDates('today', '2026-12-10')).toEqual(['2026-12-10', '2026-12-10']);
  });
  it('next7 starts at base and ends after it', () => {
    const [a, b] = listRangeDates('next7', '2026-12-10');
    expect(a).toBe('2026-12-10');
    expect(b > a).toBe(true);
  });
  it('last30 ends at base and starts earlier', () => {
    const [a, b] = listRangeDates('last30', '2026-12-10');
    expect(b).toBe('2026-12-10');
    expect(a < b).toBe(true);
  });
  it('month covers the whole calendar month', () => {
    expect(listRangeDates('month', '2026-12-10')).toEqual(['2026-12-01', '2026-12-31']);
  });
});
