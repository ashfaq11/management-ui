import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../core/api';

import { CUR } from './money';
export const WA_KEYS = ['reminder', 'receipt', 'topup', 'renew', 'hello', 'dues'] as const;
export type WaKey = typeof WA_KEYS[number];
export const WA_LABELS: Record<WaKey, string> = {
  reminder: 'Appointment reminder', receipt: 'Visit receipt (after completing)', topup: 'Low balance · top up',
  renew: 'Membership ended · renew', hello: 'General message (customer list)', dues: 'Outstanding dues · payment reminder',
};
export const WA_DEFAULTS: Record<WaKey, string> = {
  reminder: 'Hi {name}, a reminder of your {service} at {business} on {when} with {therapist}. See you soon!',
  receipt: 'Hi {name}, thank you for visiting {business}! {service} done.{used}{due}',
  topup: 'Hi {name}, your {plan} membership has only {left} left. Top up now and keep enjoying your sessions!',
  renew: 'Hi {name}, your {plan} membership has ended. Renew today and continue your sessions with us!',
  hello: 'Hi {name}, ',
  dues: 'Hi {name}, a gentle reminder from {business}: {amount} is pending for your {for}. Please settle at your earliest convenience. Thank you!',
};

/** Fill {placeholders}; unknown ones become empty. Pure, so it is easy to test. */
export function renderTemplate(text: string, vars: Record<string, string | number | null | undefined>): string {
  const v: Record<string, string | number | null | undefined> = { ...vars, business: vars['business'] ?? vars['spa'] }; // {spa} kept for messages saved earlier
  return text.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
}

/** Templates offered by the appointment WhatsApp picker. Placeholders: {name} {service} {therapist} {date} {time} {when} {business}. */
export const WA_PICKER = [
  { id: 'confirmation', label: 'Confirmation', saved: null, text: 'Hi {name}, your {service} at {business} is confirmed for {when} with {therapist}. See you then!' },
  { id: 'reminder', label: 'Reminder', saved: 'reminder', text: WA_DEFAULTS.reminder },
  { id: 'thankyou', label: 'Thank-you', saved: null, text: 'Hi {name}, thank you for visiting {business}! We hope you enjoyed your {service}. See you again soon!' },
] as const;
export type WaPickerId = typeof WA_PICKER[number]['id'];

/** Digits-only WhatsApp number: drop spaces/+/dashes and a trunk 0; a bare 10-digit number gets the business country code. '' when too short. */
export function waNumber(phone: string | null | undefined): string {
  const n = (phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (n.length < 10) return '';
  return n.length === 10 ? CUR.phoneCode + n : n;
}

/** The business's WhatsApp texts (Settings page), with {placeholders} filled in. */
@Injectable({ providedIn: 'root' })
export class Wa {
  private api = inject(Api);
  saved = signal<Partial<Record<WaKey, string>>>({});
  private loaded = false;
  load(force = false) {
    if (this.loaded && !force) return;
    this.loaded = true;
    this.api.get<Partial<Record<WaKey, string>>>('/spa/templates').then((t) => this.saved.set(t ?? {})).catch(() => (this.loaded = false));
  }
  text(key: WaKey, vars: Record<string, string | number | null | undefined>) {
    this.load();
    const t = this.saved()[key] || WA_DEFAULTS[key];
    return renderTemplate(t, vars);
  }
  /** Text of a picker template (confirmation / reminder / thank-you); the reminder honours the business's saved wording. */
  pickerText(id: WaPickerId, vars: Record<string, string | number | null | undefined>) {
    this.load();
    const t = WA_PICKER.find((x) => x.id === id)!;
    return renderTemplate((t.saved && this.saved()[t.saved]) || t.text, vars);
  }
  pickerLink(phone: string | null | undefined, id: WaPickerId, vars: Record<string, string | number | null | undefined>) {
    const n = waNumber(phone);
    return n ? `https://wa.me/${n}?text=${encodeURIComponent(this.pickerText(id, vars))}` : '';
  }
  link(phone: string | null | undefined, key: WaKey, vars: Record<string, string | number | null | undefined>) {
    const n = waNumber(phone);
    if (!n) return '';
    return `https://wa.me/${n}?text=${encodeURIComponent(this.text(key, vars))}`;
  }
}
