import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Appointment, Customer, CustomerPage, Payment } from '../core/models';
import { Icon } from './icons';

import { CUR } from './money';
export interface SearchHit { group: 'Customers' | 'Appointments' | 'Payments'; id: string; title: string; sub: string; url: string; query?: Record<string, string | number>; }

const has = (q: string, ...parts: (string | number | null | undefined)[]) => {
  const hay = parts.filter((p) => p != null).join(' ').toLowerCase();
  return q.split(/\s+/).every((t) => hay.includes(t));
};

/** The word sent to the server: the longest one, since it narrows the most (the server matches one phrase). */
export function serverTerm(term: string): string {
  return term.trim().split(/\s+/).reduce((best, w) => (w.length > best.length ? w : best), '');
}

/** Pure matching so it can be unit tested. */
export function matchAppointments(list: Appointment[], term: string, limit = 5): SearchHit[] {
  const q = term.trim().toLowerCase();
  if (!q) return [];
  return list.filter((a) => has(q, a.id, a.customer, a.phone, a.service, a.therapist, a.start_at)).slice(0, limit).map((a) => ({
    group: 'Appointments' as const, id: 'a' + a.id, title: `${a.customer ?? 'Customer'} · ${a.service ?? ''}`.trim(),
    sub: `${a.start_at.replace('T', ' ').slice(0, 16)} · ${a.therapist ?? ''} · ${a.status}`, url: `/appointments/${a.id}`,
  }));
}
export function matchPayments(list: Payment[], term: string, limit = 5): SearchHit[] {
  const q = term.trim().toLowerCase();
  if (!q) return [];
  return list.filter((p) => has(q, p.invoice_number, p.customer, p.phone, p.reference, p.amount, p.method)).slice(0, limit).map((p) => ({
    group: 'Payments' as const, id: 'p' + p.id, title: `${p.invoice_number ?? 'Payment #' + p.id} · ${p.customer ?? ''}`.replace(/ · $/, ''),
    sub: `${CUR.sym}${p.amount} · ${p.method} · ${(p.received_at ?? '').replace('T', ' ').slice(0, 16)}`, url: '/payments',
    query: p.received_at ? { day: p.received_at.slice(0, 10) } : undefined,
  }));
}

@Component({
  selector: 'app-global-search',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .back{position:fixed;inset:0;z-index:60;background:rgba(10,17,26,.5);display:flex;align-items:flex-start;justify-content:center;padding:10vh 12px 12px;backdrop-filter:blur(3px)}
    .box{width:min(620px,100%);max-height:76vh;display:flex;flex-direction:column;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.3);overflow:hidden}
    .field{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line);font-size:18px;color:var(--mut)}
    .field input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--ink);font:inherit;font-size:16px;padding:6px 0;box-shadow:none}
    .field kbd{font:inherit;font-size:11px;border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--mut)}
    .list{overflow-y:auto;padding:6px 8px 10px;margin:0;list-style:none}
    .grp{margin:10px 8px 4px;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--mut)}
    .hit{display:block;width:100%;text-align:left;border:0;background:transparent;color:var(--ink);font:inherit;padding:9px 10px;border-radius:9px;cursor:pointer}
    .hit strong{display:block;font-size:14px;font-weight:600}.hit small{display:block;font-size:12px;color:var(--mut);margin-top:2px}
    .hit.act,.hit:hover{background:var(--acc-soft);color:var(--acc)}
    .hit.act small,.hit:hover small{color:inherit;opacity:.85}
    .empty{padding:12px 14px;text-align:center;font-size:13px;color:var(--mut);border-top:1px solid var(--line)}`],
  template: `
  @if (open()) {
    <div class="back" (mousedown)="$event.target === $event.currentTarget && close()">
      <div class="box" role="dialog" aria-modal="true" aria-label="Search" (keydown)="onKey($event)">
        <div class="field">
          <app-icon name="search" />
          <input #inp type="search" role="combobox" aria-label="Search customers, appointments and payments" placeholder="Search customers, appointments, payments…"
            aria-autocomplete="list" aria-controls="gs-list" aria-haspopup="listbox" [attr.aria-expanded]="hits().length > 0"
            [attr.aria-activedescendant]="hits().length ? 'gs-' + hits()[active()].id : null"
            autocomplete="off" [value]="q()" (input)="onInput($any($event.target).value)" />
          <kbd>Esc</kbd>
        </div>
        <ul class="list" id="gs-list" role="listbox" aria-label="Results">
          @for (g of groups(); track g.name) {
            <li role="presentation"><p class="grp" role="presentation">{{ g.name }}</p></li>
            @for (h of g.items; track h.id) {
              <li role="presentation"><button type="button" class="hit" role="option" tabindex="-1" [id]="'gs-' + h.id" [class.act]="hits()[active()]?.id === h.id"
                [attr.aria-selected]="hits()[active()]?.id === h.id" (mouseenter)="active.set(hits().indexOf(h))" (click)="go(h)">
                <strong>{{ h.title }}</strong><small>{{ h.sub }}</small></button></li>
            }
          }
        </ul>
        <div class="empty" role="status" aria-live="polite">{{ status() }}</div>
      </div>
    </div>
  }`,
})
export class GlobalSearch {
  private api = inject(Api); private router = inject(Router);
  private inp = viewChild<ElementRef<HTMLInputElement>>('inp');
  open = signal(false);
  q = signal(''); active = signal(0); loading = signal(false); failed = signal(false);
  private customers = signal<SearchHit[]>([]); private appts = signal<Appointment[]>([]); private pays = signal<Payment[]>([]);
  private term = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined; private seq = 0; private opener: HTMLElement | null = null;

  hits = computed(() => {
    const t = this.term();
    return [...this.customers(), ...matchAppointments(this.appts(), t), ...matchPayments(this.pays(), t)];
  });
  groups = computed(() => {
    const out: { name: string; items: SearchHit[] }[] = [];
    for (const h of this.hits()) { let g = out.find((x) => x.name === h.group); if (!g) out.push(g = { name: h.group, items: [] }); g.items.push(h); }
    return out;
  });
  /** Announced through aria-live. */
  status = computed(() => {
    if (this.failed()) return 'Search failed. Try again.';
    if (!this.term()) return 'Type to search. Arrow keys to move, Enter to open, Esc to close.';
    if (this.loading()) return 'Searching…';
    const n = this.hits().length;
    return n ? `${n} result${n === 1 ? '' : 's'}` : 'No results';
  });

  @HostListener('document:keydown', ['$event'])
  onGlobalKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (this.open()) this.close(); else this.show(); }
  }

  show() {
    this.opener = document.activeElement as HTMLElement | null;
    this.q.set(''); this.term.set(''); this.customers.set([]); this.active.set(0); this.failed.set(false);
    this.open.set(true);
    setTimeout(() => this.inp()?.nativeElement.focus());
  }
  close() {
    this.open.set(false); clearTimeout(this.timer);
    setTimeout(() => this.opener?.focus?.());
  }

  onInput(v: string) {
    this.q.set(v); clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(v.trim()), 250);
  }
  private async run(term: string) {
    const my = ++this.seq;
    this.active.set(0);
    if (!term) { this.term.set(''); this.customers.set([]); this.loading.set(false); return; }
    this.loading.set(true); this.failed.set(false);
    try {
      const [c, a, p] = await Promise.all([
        this.api.get<CustomerPage>('/customers/page', { q: term, page: 1, page_size: 5 }),
        // Ask the server, newest first, so recent bookings and payments on any day are found (not only the oldest
        // 1,500 bookings or today's payments). It matches one word; the other words are matched here.
        this.api.get<Appointment[]>('/appointments', { q: serverTerm(term), newest_first: 'true', limit: 50 }).catch(() => [] as Appointment[]),
        this.api.get<Payment[]>('/payments/search', { q: serverTerm(term), limit: 25 }).catch(() => [] as Payment[]),
      ]);
      if (my !== this.seq) return;
      this.appts.set(Array.isArray(a) ? a : []);
      this.pays.set(Array.isArray(p) ? p : []);
      this.customers.set((c?.items ?? []).map((x: Customer) => ({ group: 'Customers' as const, id: 'c' + x.id, title: x.name, sub: x.phone, url: '/customers', query: { q: x.name } })));
      this.term.set(term);
    } catch { if (my === this.seq) { this.failed.set(true); this.term.set(term); this.customers.set([]); } }
    finally { if (my === this.seq) this.loading.set(false); }
  }

  onKey(e: KeyboardEvent) {
    const n = this.hits().length;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
    else if (e.key === 'ArrowDown' && n) { e.preventDefault(); this.move((this.active() + 1) % n); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); this.move((this.active() - 1 + n) % n); }
    else if (e.key === 'Enter') { const h = this.hits()[this.active()]; if (h) { e.preventDefault(); this.go(h); } }
    else if (e.key === 'Tab') { e.preventDefault(); this.inp()?.nativeElement.focus(); } // focus trap: input is the only tab stop
  }
  private move(i: number) {
    this.active.set(i);
    setTimeout(() => document.getElementById('gs-' + this.hits()[i]?.id)?.scrollIntoView({ block: 'nearest' }));
  }
  go(h: SearchHit) {
    this.open.set(false); clearTimeout(this.timer);
    void this.router.navigate([h.url], { queryParams: h.query });
  }
}
