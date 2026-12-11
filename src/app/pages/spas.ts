import { DecimalPipe } from '@angular/common';
import { DtPipe } from '../shared/dt.pipe';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { Spa } from '../core/models';
import { SpaProfileForm, blankProfile, profileBody, profileMissing } from '../shared/spa-profile-form';

import { Confirm } from '../shared/confirm';
import { PaginationComponent } from '../shared/pagination';
import { CUR, CURRENCIES } from '../shared/money';
@Component({
  selector: 'app-spas', imports: [SpaProfileForm, FormsModule, DecimalPipe, DtPipe, PaginationComponent],
  styles: [`
    .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}
    .grid-spas{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}
    .spa{display:flex;flex-direction:column;gap:10px;margin:0}
    .spa.off{opacity:.6}
    .spa header{display:flex;align-items:center;gap:10px}
    .ava{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-weight:700;color:#fff;
      background:linear-gradient(135deg,var(--acc),var(--gold))}
    .spa h4{margin:0;font-size:16px}
    .facts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}
    .facts div{background:var(--bg);border-radius:10px;padding:8px 4px}
    .facts b{display:block;font-size:17px}.facts span{font-size:11px;color:var(--mut)}
    .acts{display:flex;gap:6px;flex-wrap:wrap}.acts .p{margin:0;flex:1}`],
  template: `
  <div class="page-head"><div><h1>Accounts</h1><p>Manage accounts and open one to work inside it.</p></div>
    <button class="p" (click)="showNew.set(!showNew())">{{ showNew() ? 'Close' : '+ Add new' }}</button></div>

  <div class="kpis">
    <div class="kpi"><span>Accounts</span><b>{{ active() }}<small> / {{ spas().length }}</small></b></div>
    <div class="kpi"><span>Customers</span><b>{{ totals().customers | number }}</b></div>
    <div class="kpi"><span>Staff logins</span><b>{{ totals().people | number }}</b></div>
    <div class="kpi"><span>Revenue this month</span><b>@for (r of revenueByCurrency(); track r.code) { <span style="display:block">{{ symOf(r.code) }}{{ r.total | number: '1.0-0' }}</span> } @empty { 0 }</b>
      @if (revenueByCurrency().length > 1) { <small style="color:var(--mut)">Separate totals per currency (not converted)</small> }</div>
  </div>

  @if (showNew()) {
    <div class="card pop"><h2>Add new</h2>
      <p class="hint">Creates an account and its first admin. The admin can then add team members.</p>
      <div class="row">
        <div><label for="spas-f1">Business name</label><input id="spas-f1" [(ngModel)]="n.name" placeholder="e.g. Lotus Wellness"></div>
        <div><label for="spas-f2">Admin username</label><input id="spas-f2" [(ngModel)]="n.admin_username" autocomplete="off"></div>
        <div><label for="spas-f3">Admin password (8+, letters &amp; numbers)</label><input id="spas-f3" type="password" autocomplete="new-password" [(ngModel)]="n.admin_password"></div>
      </div>
      <div class="row">
        <div><label for="spas-f4">Plan start</label><input id="spas-f4" type="date" [(ngModel)]="n.plan_start"></div>
        <div><label for="spas-f5">Plan end (blank = no end)</label><input id="spas-f5" type="date" [(ngModel)]="n.plan_end"></div>
      </div>
      <app-spa-profile-form [(profile)]="prof" />
      <button class="p" (click)="create()" [disabled]="busy()">Create account</button>
    </div>
  }
  @if (msg()) { <div class="msg" [class.err]="err()">{{ msg() }}</div> }

  <div class="grid-spas">
    @for (s of spas().slice((page() - 1) * pageSize(), page() * pageSize()); track s.id) {
      <div class="card spa" [class.off]="!s.is_active">
        <header><span class="ava">{{ s.name.charAt(0).toUpperCase() }}</span>
          <div style="flex:1;min-width:0">
            @if (editId() === s.id) { <input [(ngModel)]="editName" (keyup.enter)="rename(s)"> }
            @else { <h4>{{ s.name }}</h4><small>Since {{ s.created_at | dt: 'd' }}</small> }
          </div>
          <span class="badge" [class.mute]="!s.is_active" [style.background]="s.expired ? 'var(--bad-soft)' : ''" [style.color]="s.expired ? 'var(--bad)' : ''">
            {{ !s.is_active ? 'Off' : s.expired ? 'Expired' : s.is_trial ? 'Trial' : 'Active' }}</span>
        </header>
        <small>Plan: {{ (s.plan_start | dt: 'd') || '—' }} → {{ (s.plan_end | dt: 'd') || 'no end' }}{{ left(s) }}
          @if (s.contact_phone || s.contact_email) { · {{ s.contact_phone }} {{ s.contact_email }} }</small>
        @if (planId() === s.id) {
          <div class="row" style="margin:0">
            <div><label for="spas-f6">Start</label><input id="spas-f6" type="date" [(ngModel)]="pf.plan_start"></div>
            <div><label for="spas-f7">End</label><input id="spas-f7" type="date" [(ngModel)]="pf.plan_end"></div>
          </div>
          <label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" [(ngModel)]="pf.is_trial"> Trial</label>
          <div class="acts"><button class="p" (click)="savePlan(s)">Save plan</button><button class="s" (click)="planId.set(null)">Cancel</button>
            <button class="s" (click)="extend(30)">+30 days</button><button class="s" (click)="extend(365)">+1 year</button></div>
        }
        <div class="facts">
          <div><b>{{ s.customers }}</b><span>customers</span></div>
          <div><b>{{ s.admins }}/{{ s.staff }}</b><span>admins/staff</span></div>
          <div><b>{{ symOf(s.currency) }}{{ s.revenue_this_month | number: '1.0-0' }}</b><span>this month{{ (s.currency || 'INR') !== 'INR' ? ' · ' + s.currency : '' }}</span></div>
        </div>
        <div class="acts">
          <button class="p" (click)="open(s)" [disabled]="!s.is_active">Open</button>
          @if (editId() === s.id) { <button class="s" (click)="rename(s)">Save</button><button class="s" (click)="editId.set(null)">Cancel</button> }
          @else { <button class="s" (click)="editId.set(s.id); editName = s.name">Rename</button> }
          <button class="s" (click)="toggle(s)">{{ s.is_active ? 'Deactivate' : 'Activate' }}</button>
          <button class="s" (click)="editPlan(s)">Plan dates</button>
        </div>
      </div>
    } @empty { <div class="card"><p class="hint">No accounts yet.</p></div> }
  </div>
  <app-pagination [total]="spas().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (sizeChange)="pageSize.set($event); page.set(1)" />

  <div class="card" style="margin-top:16px"><h2>Renewal contact &amp; sign-up</h2>
    <p class="hint">Shown when an account's plan has ended. New accounts can sign up from the login page for a free trial.</p>
    <div class="row">
      <div><label for="spas-f8">Contact name</label><input id="spas-f8" [(ngModel)]="pc.renewal_name"></div>
      <div><label for="spas-f9">Phone / WhatsApp</label><input id="spas-f9" [(ngModel)]="pc.renewal_phone"></div>
      <div><label for="spas-f10">Email</label><input id="spas-f10" [(ngModel)]="pc.renewal_email"></div>
    </div>
    <div class="row">
      <div style="flex:3"><label for="spas-f11">Message</label><input id="spas-f11" [(ngModel)]="pc.renewal_message" placeholder="e.g. Renew for {{ C.sym }}999/month — call or WhatsApp us"></div>
      <div><label for="spas-f12">Trial days</label><input id="spas-f12" type="number" min="1" max="365" [(ngModel)]="pc.trial_days"></div>
      <div><label for="spas-f13">Public sign-up</label><select id="spas-f13" [(ngModel)]="pc.allow_signup"><option [ngValue]="true">Open</option><option [ngValue]="false">Closed</option></select></div>
    </div>
    <button class="p" (click)="savePlatform()">Save</button>
  </div>`,
})
export class Spas implements OnInit {
  protected readonly C = CUR;
  private confirm = inject(Confirm);
  private api = inject(Api); private auth = inject(Auth); private router = inject(Router);
  spas = signal<Spa[]>([]); page = signal(1); pageSize = signal(10); msg = signal(''); err = signal(false); busy = signal(false);
  showNew = signal(false); editId = signal<number | null>(null); editName = '';
  n = this.blankN();
  blankN() { return { name: '', admin_username: '', admin_password: '', plan_start: new Date().toISOString().slice(0, 10), plan_end: '' }; }
  prof = blankProfile();
  planId = signal<number | null>(null);
  pf = { plan_start: '', plan_end: '', is_trial: false };
  pc = { renewal_name: '', renewal_phone: '', renewal_email: '', renewal_message: '', trial_days: 30, allow_signup: true };
  left(s: Spa) {
    if (!s.plan_end) return '';
    const d = Math.round((new Date(s.plan_end).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / 864e5);
    return d < 0 ? ` (ended ${-d} days ago)` : ` (${d} days left)`;
  }
  private body(s: Spa, over: Record<string, unknown> = {}) {
    return { name: s.name, is_active: s.is_active, plan_start: s.plan_start || null, plan_end: s.plan_end || null, is_trial: !!s.is_trial,
      contact_phone: s.contact_phone || null, contact_email: s.contact_email || null, ...over };
  }
  editPlan(s: Spa) { this.planId.set(s.id); this.pf = { plan_start: s.plan_start || '', plan_end: s.plan_end || '', is_trial: !!s.is_trial }; }
  extend(days: number) {
    const base = this.pf.plan_end && this.pf.plan_end > new Date().toISOString().slice(0, 10) ? new Date(this.pf.plan_end) : new Date();
    base.setDate(base.getDate() + days); this.pf.plan_end = base.toISOString().slice(0, 10); this.pf.is_trial = false;
  }
  async savePlan(s: Spa) {
    if (!(await this.confirm.ask(`Save plan dates for ${s.name}?`, `${this.pf.plan_start || '—'} → ${this.pf.plan_end || 'no end'}`, 'Save', false))) return;
    try {
      await this.api.put(`/spas/${s.id}`, this.body(s, { plan_start: this.pf.plan_start || null, plan_end: this.pf.plan_end || null, is_trial: this.pf.is_trial }));
      this.planId.set(null); this.say(`${s.name}: plan saved`); await this.load();
    } catch (e) { this.say(errorText(e), true); }
  }
  async savePlatform() {
    if (!(await this.confirm.ask('Save renewal contact and sign-up settings?', '', 'Save', false))) return;
    try { await this.api.put('/platform/settings', { ...this.pc, trial_days: Number(this.pc.trial_days) }); this.say('Renewal contact saved'); }
    catch (e) { this.say(errorText(e), true); }
  }
  active = computed(() => this.spas().filter((s) => s.is_active).length);
  /** Each business keeps its own currency, so revenue is totalled per currency and never mixed. */
  revenueByCurrency = computed(() => {
    const m = new Map<string, number>();
    for (const s of this.spas()) m.set(s.currency || 'INR', (m.get(s.currency || 'INR') ?? 0) + Number(s.revenue_this_month || 0));
    return [...m].map(([code, total]) => ({ code, total })).sort((a, b) => b.total - a.total);
  });
  symOf(code: string | null | undefined) { return (CURRENCIES[code || 'INR'] ?? CURRENCIES['INR']).sym; }
  totals = computed(() => this.spas().reduce((a, s) => ({
    customers: a.customers + +s.customers, people: a.people + +s.admins + +s.staff, revenue: a.revenue + +s.revenue_this_month,
  }), { customers: 0, people: 0, revenue: 0 }));

  async ngOnInit() { await this.load(); }
  async load() {
    this.spas.set(await this.api.get<Spa[]>('/spas')); this.page.set(1);
    try { const c = await this.api.get<typeof this.pc>('/platform/contact'); this.pc = { ...this.pc, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null)) }; } catch { /* ignore */ }
  }
  private say(t: string, e = false) { this.msg.set(t); this.err.set(e); }

  async create() {
    if (!(await this.confirm.ask('Create this account and its admin?', this.n.name, 'Create', false))) return;
    this.busy.set(true);
    try {
      const miss = profileMissing(this.prof);
      if (miss.length) { this.say('Please fill: ' + miss.join(', '), true); this.busy.set(false); return; }
      await this.api.post('/spas', { ...this.n, ...profileBody(this.prof), name: this.n.name.trim(), admin_username: this.n.admin_username.trim(),
        plan_start: this.n.plan_start || null, plan_end: this.n.plan_end || null });
      this.prof = blankProfile();
      this.say(`Created ${this.n.name.trim()} with admin ${this.n.admin_username.trim()}`);
      this.n = this.blankN(); this.showNew.set(false); await this.load();
    } catch (e) { this.say(errorText(e), true); }
    this.busy.set(false);
  }
  async rename(s: Spa) {
    const name = this.editName.trim();
    if (!name) { this.say('Enter a name.', true); return; }
    if (name === s.name) { this.editId.set(null); return; }
    if (!(await this.confirm.ask(`Rename ${s.name}?`, `New name: ${name}\nIt shows on receipts, payslips and every login of this business.`, 'Rename', false))) return;
    try {
      await this.api.put(`/spas/${s.id}`, this.body(s, { name }));
      if (this.auth.pick()?.id === s.id) this.auth.choose({ id: s.id, name });
      this.editId.set(null); this.say(`Renamed ${s.name} to ${name}`); await this.load();
    }
    catch (e) { this.say(errorText(e), true); }
  }
  async toggle(s: Spa) {
    if (!(await this.confirm.ask(`${s.is_active ? 'Deactivate' : 'Activate'} ${s.name}?`, s.is_active ? 'All its logins will be signed out.' : '', 'Yes', s.is_active))) return;
    try {
      await this.api.put(`/spas/${s.id}`, this.body(s, { is_active: !s.is_active }));
      if (s.is_active && this.auth.pick()?.id === s.id) this.auth.choose(null);
      this.say(s.is_active ? `${s.name} deactivated; its logins are signed out` : `${s.name} activated`); await this.load();
    } catch (e) { this.say(errorText(e), true); }
  }
  open(s: Spa) { this.auth.choose({ id: s.id, name: s.name }); this.router.navigateByUrl('/appointments'); }
}
