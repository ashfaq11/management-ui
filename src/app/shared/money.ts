import { Pipe, PipeTransform } from '@angular/core';

/** The business currency (display only; amounts are never converted). Set from the signed-in business. */
export const CURRENCIES: Record<string, { sym: string; locale: string; name: string }> = {
  INR: { sym: '₹', locale: 'en-IN', name: 'Indian rupee (₹)' }, USD: { sym: '$', locale: 'en-US', name: 'US dollar ($)' },
  EUR: { sym: '€', locale: 'en-IE', name: 'Euro (€)' }, GBP: { sym: '£', locale: 'en-GB', name: 'British pound (£)' },
  AED: { sym: 'AED ', locale: 'en-AE', name: 'UAE dirham (AED)' }, SAR: { sym: 'SAR ', locale: 'en-SA', name: 'Saudi riyal (SAR)' },
  SGD: { sym: 'S$', locale: 'en-SG', name: 'Singapore dollar (S$)' }, AUD: { sym: 'A$', locale: 'en-AU', name: 'Australian dollar (A$)' },
  CAD: { sym: 'C$', locale: 'en-CA', name: 'Canadian dollar (C$)' },
};
/** The one place money is formatted: the business's symbol and digit grouping, sign before the symbol. */
export const CUR = { code: 'INR', sym: '₹', locale: 'en-IN',
  timezone: 'Asia/Kolkata', phoneCode: '91', taxLabel: 'Tax', taxRate: 18, dateFormat: 'd MMM yyyy' };
/** Apply a business's regional settings (from /auth/me or /spa/settings); anything missing keeps the India defaults. */
export function setSettings(s: { currency?: string | null; timezone?: string | null; phone_code?: string | null; tax_label?: string | null;
    default_tax_rate?: number | string | null; date_format?: string | null } | null | undefined) {
  setCurrency(s?.currency);
  CUR.timezone = s?.timezone || 'Asia/Kolkata'; CUR.phoneCode = s?.phone_code || '91'; CUR.taxLabel = s?.tax_label || 'Tax';
  CUR.taxRate = s?.default_tax_rate != null ? Number(s.default_tax_rate) : 18; CUR.dateFormat = s?.date_format || 'd MMM yyyy';
}
export function setCurrency(code: string | null | undefined) {
  const key = code && CURRENCIES[code] ? code : 'INR';
  CUR.code = key; CUR.sym = CURRENCIES[key].sym; CUR.locale = CURRENCIES[key].locale;
}

function fmt(v: number | string | null | undefined, min: number, max: number): string {
  const n = Number(v ?? 0) || 0;
  const body = Math.abs(n).toLocaleString(CUR.locale, { minimumFractionDigits: min, maximumFractionDigits: max });
  // never show "-₹0.00" for a value that rounds to zero
  const zero = Number(body.replace(/,/g, '')) === 0;
  return (n < 0 && !zero ? '−' : '') + CUR.sym + body;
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
