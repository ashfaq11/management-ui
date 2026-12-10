import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { Wa } from '../shared/wa';
import { DtPipe } from '../shared/dt.pipe';

import { CUR } from '../shared/money';
export interface DueItem { type: 'appointment' | 'membership' | 'topup'; ref: string | number; label: string; amount: number; on: string }
export interface DueCustomer {
  customer_id: number; customer: string; phone: string | null;
  appointment_due: number; appointment_count: number; membership_due: number; membership_count: number;
  total_due: number; oldest: string | null; days_overdue: number; items: DueItem[];
}
export interface DuesResponse { customers: DueCustomer[]; totals: { customers: number; total_due: number; appointment_due: number; membership_due: number } }
export type DuesFilter = 'all' | 'appointments' | 'memberships' | 'overdue';

export const inr = (n: number | null | undefined) => CUR.sym + Math.round(Number(n ?? 0)).toLocaleString('en-IN');

export function filterDues(rows: DueCustomer[], f: DuesFilter): DueCustomer[] {
  return rows.filter((r) => f === 'all' || (f === 'appointments' ? r.appointment_due > 0 : f === 'memberships' ? r.membership_due > 0 : r.days_overdue >= 30));
}
/** Ageing bucket: drives the badge colour and wording. */
export function ageing(days: number): { label: string; tone: 'ok' | 'gold' | 'bad' } {
  const d = Number(days) || 0;
  return d >= 30 ? { label: `${d} days overdue`, tone: 'bad' } : d >= 8 ? { label: `${d} days`, tone: 'gold' } : { label: d <= 0 ? 'Today' : `${d} day${d === 1 ? '' : 's'}`, tone: 'ok' };
}
/** What the customer owes for, e.g. "appointments and membership". */
export function dueFor(r: DueCustomer): string {
  const parts = [r.appointment_due > 0 ? 'appointments' : '', r.membership_due > 0 ? 'membership' : ''].filter(Boolean);
  return parts.length ? parts.join(' and ') : 'services';
}
export function csvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // avoid spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function duesCsv(rows: DueCustomer[]): string {
  const head = ['Customer', 'Phone', 'Appointment due', 'Membership due', 'Total due', 'Oldest', 'Days overdue'];
  return [head, ...rows.map((r) => [r.customer, r.phone ?? '', r.appointment_due, r.membership_due, r.total_due, r.oldest ?? '', r.days_overdue])]
    .map((l) => l.map(csvCell).join(',')).join('\r\n');
}

/** Outstanding dues: who owes what, how old it is, with one-tap WhatsApp reminders. */
@Component({
  selector: 'app-dues', imports: [RouterLink, DtPipe],
  template: `
  <div class="page-head"><div><h1>Outstanding dues</h1><p>Appointment and membership payments still to be collected.</p></div>
    <button class="p" type="button" style="margin:0" [disabled]="!shown().length" (click)="exportCsv()">Export CSV</button></div>
  @if (err()) { <div class="msg err" role="alert">{{ err() }}</div> }
  <div class="figs" aria-live="polite">
    <div class="fig red"><span>Customers owing</span><b>{{ data()?.totals?.customers ?? '–' }}</b><small>with a balance</small></div>
    <div class="fig amber"><span>Total due</span><b>{{ data() ? inr(data()!.totals.total_due) : '–' }}</b><small>to collect</small></div>
    <div class="fig blue"><span>Appointment dues</span><b>{{ data() ? inr(data()!.totals.appointment_due) : '–' }}</b><small>unpaid visits</small></div>
    <div class="fig teal"><span>Membership dues</span><b>{{ data() ? inr(data()!.totals.membership_due) : '–' }}</b><small>unpaid plans</small></div>
  </div>
  <div class="card">
    <label for="dues-q">Search customers</label>
    <input id="dues-q" type="search" [value]="q()" (input)="onSearch($any($event.target).value)" placeholder="Name or phone…">
    <div class="chips" role="group" aria-label="Filter dues">
      @for (c of chips; track c.k) { <button type="button" [class.on]="f() === c.k" [attr.aria-pressed]="f() === c.k" (click)="f.set(c.k)">{{ c.l }}</button> }
    </div>
    @if (loading() && !data()) { <div class="skeleton" style="margin-top:12px" aria-busy="true" aria-label="Loading dues"></div> }
    @else {
      <div class="wrap" style="margin-top:10px"><table>
        <caption style="position:absolute;left:-9999px">Customers with outstanding dues, largest first</caption>
        <tr><th scope="col"></th><th scope="col">Customer</th><th scope="col" class="num">Appointments</th><th scope="col" class="num">Membership</th><th scope="col" class="num">Total due</th><th scope="col">Ageing</th><th scope="col">Actions</th></tr>
        @for (r of shown(); track r.customer_id) {
          <tr>
            <td><button type="button" [attr.aria-expanded]="open() === r.customer_id" [attr.aria-controls]="'dues-' + r.customer_id"
              [attr.aria-label]="(open() === r.customer_id ? 'Hide' : 'Show') + ' items for ' + r.customer" (click)="toggle(r.customer_id)" style="background:none;border:0;cursor:pointer;color:var(--ink);padding:2px 6px">{{ open() === r.customer_id ? '▾' : '▸' }}</button></td>
            <td><b>{{ r.customer }}</b>@if (r.phone) { <br><small style="color:var(--mut)">{{ r.phone }}</small> }</td>
            <td class="num">{{ r.appointment_due ? inr(r.appointment_due) : '—' }}@if (r.appointment_count) { <br><small style="color:var(--mut)">{{ r.appointment_count }} visit{{ r.appointment_count > 1 ? 's' : '' }}</small> }</td>
            <td class="num">{{ r.membership_due ? inr(r.membership_due) : '—' }}@if (r.membership_count) { <br><small style="color:var(--mut)">{{ r.membership_count }} plan{{ r.membership_count > 1 ? 's' : '' }}</small> }</td>
            <td class="num"><b>{{ inr(r.total_due) }}</b></td>
            <td><span class="badge" [style.background]="'var(--' + age(r).tone + '-soft)'" [style.color]="'var(--' + age(r).tone + ')'">{{ age(r).label }}</span></td>
            <td style="white-space:nowrap">
              @if (remind(r); as href) { <a [href]="href" target="_blank" rel="noopener" [attr.aria-label]="'Remind ' + r.customer + ' on WhatsApp'"
                style="display:inline-block;padding:3px 9px;border-radius:99px;background:#25d366;color:#fff;font-size:12px;font-weight:600;text-decoration:none">Remind</a> }
              @else { <button type="button" disabled title="No phone number on file" [attr.aria-label]="'Remind ' + r.customer + ' (no phone number)'">Remind</button> }
              <a [routerLink]="collectLink(r)" [attr.aria-label]="'Collect from ' + r.customer" style="margin-left:6px">Collect</a>
            </td>
          </tr>
          @if (open() === r.customer_id) {
            <tr [id]="'dues-' + r.customer_id"><td></td><td colspan="6">
              <ul style="margin:0;padding-left:16px">
                @for (it of r.items; track $index) { <li><span class="badge mute">{{ it.type }}</span> {{ it.label }} · <b>{{ inr(it.amount) }}</b> · {{ it.on | dt: 'd' }}</li> }
              </ul></td></tr>
          }
        } @empty { <tr><td colspan="7" class="empty">{{ data()?.customers?.length ? 'No dues match this filter.' : 'Nothing outstanding. All dues are collected.' }}</td></tr> }
      </table></div>
    }
  </div>`,
})
export class Dues implements OnInit, OnDestroy {
  private api = inject(Api); private wa = inject(Wa); private auth = inject(Auth);
  data = signal<DuesResponse | null>(null); err = signal(''); loading = signal(true);
  q = signal(''); f = signal<DuesFilter>('all'); open = signal<number | null>(null);
  private timer?: ReturnType<typeof setTimeout>; private seq = 0;
  inr = inr;
  chips: { k: DuesFilter; l: string }[] = [{ k: 'all', l: 'All' }, { k: 'appointments', l: 'Appointments' }, { k: 'memberships', l: 'Memberships' }, { k: 'overdue', l: '30+ days overdue' }];
  shown = computed(() => filterDues(this.data()?.customers ?? [], this.f()));
  age = (r: DueCustomer) => ageing(r.days_overdue);
  toggle(id: number) { this.open.set(this.open() === id ? null : id); }
  collectLink(r: DueCustomer) { return r.appointment_due > 0 ? '/appointments' : '/customers'; }
  remind(r: DueCustomer) {
    return this.wa.link(r.phone, 'dues', { name: r.customer, amount: inr(r.total_due), business: this.auth.spaName() ?? '', for: dueFor(r) });
  }
  onSearch(v: string) { this.q.set(v); clearTimeout(this.timer); this.timer = setTimeout(() => this.load(), 300); }
  async load() {
    const n = ++this.seq; this.loading.set(true);
    try {
      const d = await this.api.get<DuesResponse>('/dues', { q: this.q().trim() || undefined });
      if (n === this.seq) { this.data.set(d); this.err.set(''); }
    } catch (e) { if (n === this.seq) this.err.set(errorText(e)); }
    finally { if (n === this.seq) this.loading.set(false); }
  }
  exportCsv() {
    const blob = new Blob(['﻿' + duesCsv(this.shown())], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'outstanding-dues.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  ngOnInit() { this.wa.load(); this.load(); }
  ngOnDestroy() { clearTimeout(this.timer); }
}
