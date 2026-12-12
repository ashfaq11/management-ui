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

import { isShortBalance, shortBalanceTitle } from './appointments';

describe('short membership balance', () => {
  const e = new Error('Only 2200 Rs left on Deep Tissue (needs 2600); use what is left and collect the rest');
  it('is recognised from the server message', () => {
    expect(isShortBalance(e)).toBe(true);
    expect(isShortBalance(new Error('Slot taken'))).toBe(false);
  });
  it('turns the refusal into a question', () => {
    expect(shortBalanceTitle(e)).toBe('Only 2200 Rs left on Deep Tissue (needs 2600). Use what is left and collect the rest?');
  });
});

import { membershipShare } from './appointments';

describe('membership share at checkout', () => {
  it('a balance that covers the visit pays the whole price', () => {
    expect(membershipShare(2000, 3, 1.5)).toBe(2000);
  });
  it('a short balance pays its share and money pays the rest', () => {
    expect(membershipShare(2000, 1, 1.5)).toBe(1333.33);
    expect(membershipShare(2000, 500, 2000)).toBe(500);
  });
});
