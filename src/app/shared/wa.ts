import { Injectable, inject, signal } from '@angular/core';
import { Api } from '../core/api';

import { CUR } from './money';
export const WA_KEYS = ['confirmation', 'reminder', 'thankyou', 'receipt', 'topup', 'renew', 'hello', 'dues'] as const;
export type WaKey = typeof WA_KEYS[number];
export const WA_LABELS: Record<WaKey, string> = {
  confirmation: 'Appointment confirmation', thankyou: 'Thank-you (after the visit)',
  reminder: 'Appointment reminder', receipt: 'Visit receipt (after completing)', topup: 'Low balance · top up',
  renew: 'Membership ended · renew', hello: 'General message (customer list)', dues: 'Outstanding dues · payment reminder',
};
export const WA_DEFAULTS: Record<WaKey, string> = {
  confirmation: 'Hello {name} 😊🙏\n\nYour appointment at *{business}* is confirmed!\n\n*📅 Appointment Details:*\n*Therapy:* {service}\n*Duration:* {duration}\n*Time:* {time_range}, {date}\n*Therapist:* {therapist}\n{membership}\nWe look forward to welcoming you and providing you with a relaxing and refreshing experience. 🌿✨\n\n*Warm regards,*\n*{business}*{signoff}',
  thankyou: 'Dear {name},\n\nThank you for visiting *{business}* today. We hope you had a relaxing and refreshing experience with us.\n\n*Today\'s Session Details:*\nTherapy: {service}\nTherapist: {therapist}\nTime: {time_range} ({duration_hours})\n{membership}\nWe look forward to welcoming you again soon.\n\nWarm regards,\n*{business}*{signoff}',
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

/** "60 Minutes", or with asHours "1 Hour" / "1.5 Hours": how long a session runs, in the words used in messages. */
export function durationWords(min: number, asHours = false): string {
  const m = Math.round(Number(min) || 0);
  if (asHours) { const h = Math.round(m / 60 * 100) / 100; return `${h} ${h === 1 ? 'Hour' : 'Hours'}`; }
  return `${m} Minutes`;
}
/** The membership lines for a message ('' when the customer has none): number and what is left. */
export function membershipBlock(id: number | null | undefined, unit: string | null | undefined, left: number | string | null | undefined): string {
  if (!id) return '';
  const n = Math.round(Number(left) * 100) / 100;
  const bal = unit === 'hours' ? `${n} ${n === 1 ? 'Hour' : 'Hours'}` : CUR.sym + n.toLocaleString(CUR.locale);
  return `\n*🎫 Membership Details:*\n*Membership ID:* MH-${id}\n*Remaining Balance:* ${bal}\n`;
}

/** Templates offered by the appointment WhatsApp picker. Placeholders: {name} {service} {therapist} {date} {time} {time_range} {duration} {duration_hours} {when} {membership} {business} {signoff}. */
export const WA_PICKER = [
  { id: 'confirmation', label: 'Confirmation', saved: 'confirmation', text: WA_DEFAULTS.confirmation },
  { id: 'reminder', label: 'Reminder', saved: 'reminder', text: WA_DEFAULTS.reminder },
  { id: 'thankyou', label: 'Thank-you', saved: 'thankyou', text: WA_DEFAULTS.thankyou },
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
  /** '\n*Manager – Name*\n📞 phone' from the business profile, or ''. */
  signoff = signal('');
  private loaded = false;
  load(force = false) {
    if (this.loaded && !force) return;
    this.loaded = true;
    this.api.get<Partial<Record<WaKey, string>>>('/spa/templates').then((t) => this.saved.set(t ?? {})).catch(() => (this.loaded = false));
    this.api.get<{ manager_name?: string; manager_phone?: string; contact_phone?: string }>('/spa/profile').then((p) => {
      const phone = p.manager_phone || p.contact_phone;
      this.signoff.set((p.manager_name ? `\n*Manager – ${p.manager_name}*` : '') + (phone ? `\n📞 ${phone}` : ''));
    }).catch(() => undefined);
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
    return renderTemplate((t.saved && this.saved()[t.saved]) || t.text, { signoff: this.signoff(), ...vars });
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
