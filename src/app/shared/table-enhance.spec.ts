import { PAGE_SIZES, loadPageSize, loadPrefs, pageSizeKey, savePageSize, savePrefs, tableKey, type TablePrefs } from './table-enhance';

function memoryStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}
const prefs: TablePrefs = { sig: 'Name|Phone|Total', sortCol: 2, dir: -1, q: 'ana', size: 50, hidden: [1] };

describe('table preference persistence', () => {
  it('keys tables by route path and index', () => {
    expect(tableKey('/payroll/', 0)).toBe(tableKey('/payroll', 0));
    expect(tableKey('/payroll', 0)).not.toBe(tableKey('/payroll', 1));
    expect(tableKey('/payroll', 0)).not.toBe(tableKey('/staff', 0));
  });

  it('round-trips sort, filter, size and hidden columns', () => {
    const s = memoryStore();
    savePrefs('k', prefs, s);
    expect(loadPrefs('k', prefs.sig, 3, s)).toEqual(prefs);
  });

  it('returns null when nothing is stored or the data is corrupt', () => {
    const s = memoryStore();
    expect(loadPrefs('k', 'x', 3, s)).toBeNull();
    s.setItem('k', '{not json');
    expect(loadPrefs('k', 'x', 3, s)).toBeNull();
    expect(loadPrefs('k', 'x', 3, null)).toBeNull();
  });

  it('ignores prefs saved for a different column layout', () => {
    const s = memoryStore();
    savePrefs('k', prefs, s);
    expect(loadPrefs('k', 'Name|Phone|Total|Extra', 4, s)).toBeNull();
  });

  it('sanitises out-of-range values', () => {
    const s = memoryStore();
    savePrefs('k', { ...prefs, sortCol: 9, size: 7, hidden: [-1, 1, 1, 8] }, s);
    expect(loadPrefs('k', prefs.sig, 3, s)).toMatchObject({ sortCol: -1, size: 25, hidden: [1] });
  });

  it('never hides every column', () => {
    const s = memoryStore();
    savePrefs('k', { ...prefs, hidden: [0, 1, 2] }, s);
    expect(loadPrefs('k', prefs.sig, 3, s)?.hidden).toEqual([]);
  });

  it('stores the pager page size per screen and only accepts allowed sizes', () => {
    const s = memoryStore();
    expect(loadPageSize('/staff', [10, 25, 50], s)).toBeNull();
    savePageSize('/staff', 50, s);
    expect(loadPageSize('/staff', [10, 25, 50], s)).toBe(50);
    expect(loadPageSize('/spas', [10, 25, 50], s)).toBeNull();
    savePageSize('/staff', 100, s);
    expect(loadPageSize('/staff', [10, 25, 50], s)).toBeNull();
    expect(s.m.has(pageSizeKey('/staff'))).toBe(true);
    expect(PAGE_SIZES).toContain(100);
  });

  it('does not throw when storage is unavailable', () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(() => savePrefs('k', prefs, broken)).not.toThrow();
    expect(loadPrefs('k', prefs.sig, 3, broken)).toBeNull();
    expect(() => savePageSize('/x', 10, broken)).not.toThrow();
    expect(loadPageSize('/x', [10], broken)).toBeNull();
  });
});
