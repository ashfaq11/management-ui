import { thisMonth, today } from './util';

describe('util', () => {
  afterEach(() => vi.useRealTimers());

  it('today() is the local calendar date as YYYY-MM-DD', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 27, 23, 30)); // 27 Nov 2026, 23:30 local time
    expect(today()).toBe('2026-11-27');
    expect(thisMonth()).toBe('2026-11');
  });

  it('does not slip to the next day late in the evening in zones ahead of UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 31, 23, 59));
    expect(today()).toBe('2026-01-31');
  });
});
