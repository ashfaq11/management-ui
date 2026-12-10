import { EmptyState } from '../shared/empty-state';
import { Skeleton } from '../shared/skeleton';
import { Wa } from '../shared/wa';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DtPipe } from '../shared/dt.pipe';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaginationComponent } from '../shared/pagination';
import { Api, errorText } from '../core/api';

import { CUR } from '../shared/money';
type Row = (string | number | null)[];

/** Every customer's membership plans: what they bought, used, have left, payment and expiry. */
@Component({
  selector: 'app-members', imports: [EmptyState, Skeleton, DtPipe, FormsModule, RouterLink, PaginationComponent],
  template: `
  <div class="page-head"><div><h1>Customer Memberships</h1><p>Customers and the membership plans they have opted for.</p></div></div>
  <div class="figs">
    <div class="fig teal"><span>Members</span><b>{{ members() }}</b><small>customers with a plan</small></div>
    <div class="fig blue"><span>Active plans</span><b>{{ active() }}</b><small>balance left, not expired</small></div>
    <div class="fig amber"><span>Payment pending</span><b>{{ pending() }}</b><small>plans not paid yet</small></div>
    <div class="fig red"><span>Expired / used up</span><b>{{ ended() }}</b><small>can be renewed</small></div>
    <div class="fig amber" style="cursor:pointer" (click)="show.set('low'); page.set(1)"><span>Low balance</span><b>{{ low() }}</b><small>offer a top-up</small></div>
  </div>
  <div class="card">
    <div class="row" style="align-items:flex-end">
      <div style="flex:2"><label>Search</label><input [ngModel]="q()" (ngModelChange)="q.set($event); page.set(1)" placeholder="Customer, phone, plan…"></div>
      <div style="flex:0 0 200px"><label>Show</label><select [ngModel]="show()" (ngModelChange)="show.set($event); page.set(1)">
        <option value="all">All plans</option><option value="active">Active</option><option value="pending">Payment pending</option>
        <option value="ended">Expired / used up</option><option value="low">Low balance</option><option value="expiring">Expiring in 7 days</option></select></div>
      <div style="flex:0 0 auto;display:flex;gap:8px"><button class="p" style="margin:0" (click)="file('pdf')">Download PDF</button>
        <button class="p" style="margin:0;background:var(--gold)" (click)="file('xlsx')">Export to Excel</button></div>
    </div>
    @if (err()) { <div class="msg err">{{ err() }}</div> }
    <div class="wrap" style="margin-top:10px"><table>
      <tr><th>Customer</th><th>Membership</th><th>Purchased</th><th class="num">Bought</th><th class="num">Used</th><th class="num">Left</th><th class="num">Sessions</th><th>Last used</th><th class="num">Price</th><th>Payment</th><th>Expires</th><th>Status</th><th></th></tr>
      @for (r of shown().slice((page() - 1) * pageSize(), page() * pageSize()); track $index) {
        <tr><td><b>{{ r[0] }}</b>@if (r[9]) { <br><small style="color:var(--mut)">{{ r[9] }}</small> }</td><td>{{ r[1] }}@if (r[14]) { <br><small style="color:var(--mut)">{{ r[14] }}</small> }@if (n(r[13]) > 0) { <br><small style="color:var(--mut)">{{ r[13] }} top-up{{ n(r[13]) > 1 ? 's' : '' }}</small> }</td><td>{{ r[10] | dt: 'd' }}</td><td class="num">{{ unit(r, 3) }}</td><td class="num">{{ unit(r, 4) }}</td>
          <td class="num"><b>{{ unit(r, 5) }}</b></td><td class="num">{{ n(r[12]) }}</td><td>{{ r[11] ? (r[11] | dt: 'd') : '—' }}</td><td class="num">{{ C.sym }}{{ n(r[6]).toLocaleString(C.locale) }}</td>
          <td>@if (r[7] === 'Pending') { <span class="badge" style="background:var(--gold-soft);color:var(--gold)">Pending</span> }
            @else { <span class="badge" style="background:var(--ok-soft);color:var(--ok)">Paid · {{ src(r[7]) }}</span> }</td>
          <td>{{ r[8] || 'No expiry' }}</td>
          <td>@switch (state(r)) { @case ('active') { <span class="badge" style="background:var(--acc-soft);color:var(--acc)">Active</span> }
            @case ('expired') { <span class="badge" style="background:var(--bad-soft);color:var(--bad)">Expired</span> }
            @default { <span class="badge mute">Used up</span> } }
            @if (isLow(r)) { <span class="badge" style="background:var(--gold-soft);color:var(--gold);margin-left:4px">Low</span> }</td>
          <td>@if (r[9] && (isLow(r) || state(r) !== 'active')) { <a [href]="offer(r)" target="_blank" rel="noopener"
            style="display:inline-block;padding:3px 9px;border-radius:99px;background:#25d366;color:#fff;font-size:12px;font-weight:600;text-decoration:none">WhatsApp offer</a> }</td></tr>
      } @empty { <tr><td colspan="13">@if (loading()) { <app-skeleton [rows]="4" [height]="40" /> } @else { <app-empty-state icon="♙" [title]="rows().length ? 'No members match' : 'No memberships sold yet'" [hint]="rows().length ? 'Try a different search or filter.' : 'Sell a plan from the customer profile to see it here.'" /> }</td></tr> }
    </table></div>
    <app-pagination [total]="shown().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (sizeChange)="pageSize.set($event); page.set(1)" />
    <p class="hint">To add or top up a membership, open the customer from <a routerLink="/customers">Customers</a>.</p>
  </div>`,
})
export class Members implements OnInit {
  protected readonly C = CUR;
  private api = inject(Api); private waT = inject(Wa);
  rows = signal<Row[]>([]); err = signal(''); loading = signal(true); q = signal(''); show = signal('all'); page = signal(1); pageSize = signal(10);
  private route = inject(ActivatedRoute);
  private today = new Date().toISOString().slice(0, 10);
  n(v: unknown) { return Number(v ?? 0); }
  unit(r: Row, i: number) { return r[2] === 'hours' ? `${this.n(r[i])} hrs` : `${CUR.sym}${this.n(r[i]).toLocaleString('en-IN')}`; }
  src(v: unknown) { return ({ cash: 'Cash', upi: 'UPI', card: 'Card', bank_transfer: 'Bank', other: 'Other', paid: 'Paid' } as Record<string, string>)[String(v)] ?? v; }
  state(r: Row) { return r[8] && String(r[8]) < this.today ? 'expired' : this.n(r[5]) > 0 ? 'active' : 'used'; }
  /** Low = active and 2 hours or less left, or 20% or less of what was bought. */
  isLow(r: Row) {
    if (this.state(r) !== 'active') return false;
    const left = this.n(r[5]), bought = this.n(r[3]);
    return (r[2] === 'hours' && left <= 2) || (bought > 0 && left / bought <= 0.2);
  }
  /** Active with a balance and an expiry within the next 7 days (matches the dashboard alert). */
  isExpiring(r: Row) {
    if (this.state(r) !== 'active' || !r[8] || this.n(r[5]) <= 0) return false;
    const end = new Date(this.today).getTime() + 7 * 86400000;
    return String(r[8]) <= new Date(end).toISOString().slice(0, 10);
  }
  low = computed(() => this.rows().filter((r) => this.isLow(r)).length);
  offer(r: Row) {
    return this.waT.link(String(r[9] ?? ''), this.state(r) === 'active' ? 'topup' : 'renew', { name: String(r[0]), plan: String(r[1]), left: this.unit(r, 5) });
  }
  members = computed(() => new Set(this.rows().map((r) => r[0])).size);
  active = computed(() => this.rows().filter((r) => this.state(r) === 'active').length);
  pending = computed(() => this.rows().filter((r) => r[7] === 'Pending').length);
  ended = computed(() => this.rows().filter((r) => this.state(r) !== 'active').length);
  shown = computed(() => {
    const q = this.q().trim().toLowerCase(), f = this.show();
    return this.rows().filter((r) => (!q || `${r[0]} ${r[1]} ${r[9] ?? ''}`.toLowerCase().includes(q))
      && (f === 'all' || (f === 'low' ? this.isLow(r) : f === 'expiring' ? this.isExpiring(r) : f === 'pending' ? r[7] === 'Pending' : f === 'active' ? this.state(r) === 'active' : this.state(r) !== 'active')));
  });
  async file(ext: 'pdf' | 'xlsx') {
    try {
      const res = await this.api.download(`/reports/insights/memberships/${ext}`);
      const a = document.createElement('a'); a.href = URL.createObjectURL(res.blob); a.download = res.name || `members.${ext}`; a.click();
    } catch (e) { this.err.set(errorText(e)); }
  }
  async ngOnInit() {
    const want = this.route.snapshot.queryParamMap.get('show');
    if (want && ['all', 'active', 'pending', 'ended', 'low', 'expiring'].includes(want)) this.show.set(want);
    try {
      // every membership ever sold (not just this month's sales), so older and past memberships show too
      this.rows.set((await this.api.get<{ rows: Row[] }>('/reports/insights/memberships')).rows);
    } catch (e) { this.err.set(errorText(e)); }
    finally { this.loading.set(false); }
  }
}
