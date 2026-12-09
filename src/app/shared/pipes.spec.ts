import { DurationPipe } from './duration.pipe';
import { fmtDt } from './dt.pipe';

describe('DurationPipe', () => {
  const p = new DurationPipe();
  it.each([[90, '1 h 30 min'], [60, '1 h'], [45, '45 min'], [125, '2 h 5 min'], ['30', '30 min'], [0, '—'], [null, '—'], [undefined, '—']])(
    '%s -> %s', (given, expected) => expect(p.transform(given as number)).toBe(expected));
});

describe('fmtDt', () => {
  const thisYear = new Date().getFullYear();
  it('formats the management wall clock without shifting it', () => {
    expect(fmtDt(`${thisYear}-11-27T15:41`)).toBe('27 Nov, 3:41 pm');
    expect(fmtDt(`${thisYear}-11-27 00:05`, 't')).toBe('12:05 am');
    expect(fmtDt(`${thisYear}-11-27T12:00`, 't')).toBe('12:00 pm');
  });
  it('shows the year for other years and for date-only mode', () => {
    expect(fmtDt('2019-03-05T09:00')).toBe('5 Mar 2019, 9:00 am');
    expect(fmtDt('2026-03-05', 'd')).toBe('5 Mar 2026');
    expect(fmtDt('2026-03-05T09:00', 'd')).toBe('5 Mar 2026');
  });
  it('renders absolute instants in Indian time', () => {
    expect(fmtDt('2026-11-27T10:11:00Z', 't')).toBe('3:41 pm');
  });
  it('returns blanks for empty input and the original text for anything else', () => {
    expect(fmtDt(null)).toBe(''); expect(fmtDt('')).toBe(''); expect(fmtDt(undefined)).toBe('');
    expect(fmtDt('not a date')).toBe('not a date');
  });
});
