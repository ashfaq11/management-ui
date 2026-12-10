import { Pipe, PipeTransform } from '@angular/core';

/** The one place money is formatted: rupee sign, Indian (lakh/crore) grouping, sign before the symbol. */
export const RUPEE = '₹';

function fmt(v: number | string | null | undefined, min: number, max: number): string {
  const n = Number(v ?? 0) || 0;
  const body = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: min, maximumFractionDigits: max });
  // never show "-₹0.00" for a value that rounds to zero
  const zero = Number(body.replace(/,/g, '')) === 0;
  return (n < 0 && !zero ? '−' : '') + RUPEE + body;
}

/** 5900 -> "₹5,900"; 1234.5 -> "₹1,234.50"; -5900 -> "−₹5,900". Whole amounts drop the decimals. */
export function inr(v: number | string | null | undefined): string {
  const n = Number(v ?? 0) || 0;
  return Math.round(n * 100) % 100 === 0 ? fmt(n, 0, 0) : fmt(n, 2, 2);
}

/** Always two decimals: 5900 -> "₹5,900.00" (balances, prices, totals). */
export function inr2(v: number | string | null | undefined): string { return fmt(v, 2, 2); }

/** `{{ x | inr }}` for whole-or-2dp, `{{ x | inr: true }}` to always show 2 decimals. */
@Pipe({ name: 'inr' })
export class InrPipe implements PipeTransform {
  transform(v: number | string | null | undefined, fixed = false): string { return fixed ? inr2(v) : inr(v); }
}
