import { inr, inr2, InrPipe } from './money';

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
});
