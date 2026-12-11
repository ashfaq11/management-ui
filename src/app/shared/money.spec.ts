import { inr, inr2, InrPipe, setCurrency, setSettings, CUR } from './money';
import { fmtDt } from './dt.pipe';
import { waNumber } from './wa';

describe('money', () => {
  it('uses the rupee sign with Indian grouping', () => {
    expect(inr(5900)).toBe('₹5,900');
    expect(inr(1234567)).toBe('₹12,34,567');
  });
  it('shows 2 decimals only when needed', () => {
    expect(inr(1234.5)).toBe('₹1,234.50');
    expect(inr('99.999')).toBe('₹100');
  });
  it('inr2 always shows 2 decimals', () => { expect(inr2(5900)).toBe('₹5,900.00'); });
  it('puts the sign before the symbol and tolerates empty values', () => {
    expect(inr(-5900)).toBe('−₹5,900');
    expect(inr(null)).toBe('₹0');
    expect(inr2(-0.001)).toBe('₹0.00');
  });
  it('pipe delegates', () => {
    const p = new InrPipe();
    expect(p.transform(10)).toBe('₹10');
    expect(p.transform(10, true)).toBe('₹10.00');
  });

  it('follows the business currency', () => {
    setCurrency('USD');
    expect(inr(1234567)).toBe('$1,234,567');
    expect(inr2(-5)).toBe('−$5.00');
    setCurrency('nonsense');
    expect(CUR.code).toBe('INR');
    expect(inr(123456)).toBe('₹1,23,456');
  });

  it('applies regional settings and falls back to India defaults', () => {
    setSettings({ currency: 'AED', phone_code: '971', tax_label: 'VAT', default_tax_rate: 5, date_format: 'dd/MM/yyyy', timezone: 'Asia/Dubai' });
    expect(inr(10)).toBe('AED 10');
    expect(waNumber('5012345678')).toBe('9715012345678');
    expect(fmtDt('2026-11-27T15:41', 'd')).toBe('27/11/2026');
    expect(CUR.taxLabel).toBe('VAT');
    setSettings(null);
    expect([CUR.code, CUR.phoneCode, CUR.taxLabel, CUR.taxRate, CUR.dateFormat]).toEqual(['INR', '91', 'Tax', 18, 'd MMM yyyy']);
  });
});
