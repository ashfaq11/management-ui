import { busiest, cellColor, cellLabel, fmtHours, fmtPct, hourRange, isOver, quietest, UtilCell } from './heatmap';

const c = (dow: number, hour: number, r: number, b: number): UtilCell =>
  ({ dow, hour, rostered_min: r, booked_min: b, utilisation: r ? b / r : null });

describe('heatmap helpers', () => {
  const cells = [c(0, 10, 288, 180), c(0, 11, 120, 30), c(1, 9, 0, 0), c(2, 9, 60, 90), c(3, 9, 60, 0)];
  it('formats', () => {
    expect(fmtHours(180)).toBe('3.0');
    expect(fmtHours(288)).toBe('4.8');
    expect(fmtPct(0.625)).toBe('63%');
    expect(fmtPct(null)).toBe('—');
  });
  it('labels cells', () => {
    expect(cellLabel(cells[0])).toBe('Mon 10:00, 63% booked, 3.0 of 4.8 rostered hours');
    expect(cellLabel(cells[2])).toBe('Tue 09:00, no one rostered');
    expect(cellLabel(cells[3])).toContain('over capacity');
  });
  it('finds quietest and busiest among rostered cells only', () => {
    expect(quietest(cells)[0].dow).toBe(3);
    expect(quietest(cells, 3).map((x) => x.dow)).toEqual([3, 0, 0]);
    expect(busiest(cells)[0].dow).toBe(2);
    expect(quietest([c(0, 9, 0, 0)])).toEqual([]);
  });
  it('colours', () => {
    expect(cellColor(null)).toBe('var(--bg)');
    expect(cellColor(0.5)).toContain('var(--acc)');
    expect(cellColor(2)).toBe(cellColor(1));
    expect(isOver(1.01)).toBe(true);
    expect(isOver(1)).toBe(false);
  });
  it('hour range', () => {
    expect(hourRange(9, 11)).toEqual([9, 10, 11]);
    expect(hourRange(11, 9)).toEqual([]);
  });
});
