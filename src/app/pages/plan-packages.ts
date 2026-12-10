import { EmptyState } from '../shared/empty-state';
import { Skeleton } from '../shared/skeleton';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { PlanPackage } from '../core/models';

/** Admin: the plans the spa sells, at fixed prices. Staff assign these to customers. */
import { Confirm } from '../shared/confirm';
import { PaginationComponent } from '../shared/pagination';
import { CUR } from '../shared/money';
@Component({
  selector: 'app-plan-packages', imports: [EmptyState, Skeleton, FormsModule, DecimalPipe, PaginationComponent],
  template: `
  <div class="page-head"><div><h1>Membership Plans</h1><p>Set up membership plans once; staff assign them to customers at these prices.</p></div></div>
  <div class="card"><h2>Membership plans</h2>
    <p class="hint">The membership plans you sell. Staff can only assign these to customers, at these prices.</p>
    <div class="wrap"><table><tr><th>Package</th><th>Gives</th><th class="num">Price</th><th>Valid for</th><th>Active</th><th></th></tr>
      @for (k of list().slice((page() - 1) * pageSize(), page() * pageSize()); track k.id) {
        <tr><td><b>{{ k.name }}</b></td><td>{{ k.plan_type === 'hours' ? (k.amount | number: '1.0-2') + ' hours' : C.sym + (k.amount | number: '1.0-2') + ' wallet' }}</td>
          <td class="num">{{ C.sym }}{{ k.price | number: '1.0-2' }}</td><td>{{ k.validity_days ? k.validity_days + ' days' : 'No expiry' }}</td>
          <td><input #kc type="checkbox" [checked]="k.is_active" (change)="toggle(k, kc)"></td>
          <td><button class="s" (click)="edit(k)">Edit</button></td></tr>
      } @empty { <tr><td colspan="6">@if (loading()) { <app-skeleton [rows]="4" [height]="40" /> } @else { <app-empty-state icon="▣" title="No packages yet" hint="Add your first one below." /> }</td></tr> }
    </table></div>
    <app-pagination [total]="list().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (sizeChange)="pageSize.set($event); page.set(1)" />
    <h3 style="margin-top:14px">{{ id() ? 'Edit membership plan' : 'Add membership plan' }}</h3>
    <div class="row">
      <div><label>Name *</label><input [(ngModel)]="f.name" placeholder="e.g. 10 Hours Gold"></div>
      <div style="flex:0 0 150px"><label>Type</label><select [(ngModel)]="f.plan_type"><option value="hours">Hours</option><option value="rupees">Rupees wallet</option></select></div>
      <div style="flex:0 0 130px"><label>{{ f.plan_type === 'hours' ? 'Hours' : 'Wallet ' + C.sym }} *</label><input type="number" min="0.5" step="0.5" [(ngModel)]="f.amount"></div>
      <div style="flex:0 0 130px"><label>Price {{ C.sym }} *</label><input type="number" min="0" step="1" [(ngModel)]="f.price"></div>
      <div style="flex:0 0 140px"><label>Valid for (days)</label><input type="number" min="1" [(ngModel)]="f.validity_days" placeholder="no expiry"></div>
    </div>
    <button class="p" (click)="save()">{{ id() ? 'Save membership plan' : 'Add membership plan' }}</button>
    @if (id()) { <button class="s" style="margin-left:8px" (click)="reset()">Cancel</button> }
    @if (msg()) { <div class="msg" [class.err]="err()">{{ msg() }}</div> }
  </div>`,
})
export class PlanPackages implements OnInit {
  protected readonly C = CUR;
  private confirm = inject(Confirm);
  private api = inject(Api);
  list = signal<PlanPackage[]>([]); page = signal(1); pageSize = signal(10); id = signal<number | null>(null); msg = signal(''); loading = signal(true); err = signal(false);
  f = this.blank();
  blank() { return { name: '', plan_type: 'hours' as 'hours' | 'rupees', amount: null as number | null, price: null as number | null, validity_days: null as number | null, is_active: true }; }
  async ngOnInit() { await this.load(); }
  async load() {
    this.loading.set(true);
    try { this.list.set(await this.api.get<PlanPackage[]>('/plan-packages')); this.page.set(1); } finally { this.loading.set(false); }
  }
  edit(k: PlanPackage) { this.id.set(k.id); this.f = { name: k.name, plan_type: k.plan_type, amount: +k.amount, price: +k.price, validity_days: k.validity_days ?? null, is_active: k.is_active }; }
  reset() { this.id.set(null); this.f = this.blank(); }
  private body(k = this.f) {
    return { ...k, name: k.name.trim(), amount: Number(k.amount), price: Number(k.price), validity_days: k.validity_days ? Number(k.validity_days) : null };
  }
  async save() {
    if (!(await this.confirm.ask('Save this membership plan?', '', 'Save', false))) return;
    if (!this.f.name.trim() || !(Number(this.f.amount) > 0) || this.f.price === null || String(this.f.price) === '') {
      this.err.set(true); this.msg.set('Enter a name, amount and price.'); return;
    }
    try {
      const id = this.id();
      if (id) await this.api.put(`/plan-packages/${id}`, this.body()); else await this.api.post('/plan-packages', this.body());
      this.err.set(false); this.msg.set(id ? 'Package updated. Plans already sold keep their terms.' : 'Package added.');
      this.reset(); await this.load();
    } catch (e) { this.err.set(true); this.msg.set(errorText(e)); }
  }
  async toggle(k: PlanPackage, el?: HTMLInputElement) {
    if (!(await this.confirm.ask(`${k.is_active ? 'Hide' : 'Show'} ${k.name}?`, '', 'Yes', false))) { if (el) el.checked = k.is_active; await this.load(); return; }
    try { await this.api.put(`/plan-packages/${k.id}`, this.body({ ...k, amount: +k.amount, price: +k.price, validity_days: k.validity_days ?? null, is_active: !k.is_active })); await this.load(); }
    catch (e) { this.err.set(true); this.msg.set(errorText(e)); }
  }
}
