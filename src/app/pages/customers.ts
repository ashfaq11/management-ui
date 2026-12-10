import { DtPipe, fmtDt } from '../shared/dt.pipe';
import { Wa } from '../shared/wa';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DurationPipe } from '../shared/duration.pipe';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { Customer, CustomerPage, Payment, PaymentMethod, PlanPackage } from '../core/models';
import { today } from '../core/util';

type Edit = { name: string; phone: string; email: string; gender: string; dob: string; address: string; notes: string; preferred_payment_method: PaymentMethod | '' };

import { Router, RouterLink } from '@angular/router';
import { Confirm } from '../shared/confirm';
import { Done } from '../shared/done-dialog';
import { Toast } from '../shared/toast';
import { exportTable } from '../shared/export';
import { CUR } from '../shared/money';
type PastRow = { used_on: string; amount: number | null; note: string; time: string; therapist_id: number | null; service_id: number | null };
type PastVisitDraft = { on_date: string; time: string; therapist_id: number | null; service_id: number | null; duration_min: number | null; price: number | null; notes: string };
type Hist = { id: number; created_at: string; plan: string; service: string; amount: number; unit: string; covered: number | null; reversed_at: string | null; done_by: string | null };
@Component({
  selector: 'app-customers', imports: [DtPipe, RouterLink, DurationPipe, FormsModule, DecimalPipe],
  styleUrl: './customers.css',
  templateUrl: './customers.html',
})
export class Customers implements OnInit {
  protected readonly C = CUR;
  private confirm = inject(Confirm);
  private toast = inject(Toast);
  private done = inject(Done);
  private router = inject(Router);
  bookingCustomerId = signal<number | null>(null);
  pastVisitsOpen = false;
  pastVisitRows: PastVisitDraft[] = [];
  pastVisitBusy = signal(false);
  pastVisitError = signal('');
  /** One select = paid or not + how: 'cash' | 'upi' | ... | 'pending'. */
  markVia = 'cash';
  payOf(v: unknown) { const m = String(v); return { paid: m !== 'pending', payment_method: m === 'pending' ? null : m }; }

  private api = inject(Api); private waT = inject(Wa);
  auth = inject(Auth);
  form: Edit | null = null; formErr = signal('');
  planForm = { name: '', plan_type: 'hours' as 'hours' | 'rupees', amount: 0, price_paid: null as number | null, paid: 'cash', expires_on: '', notes: '' };
  planMsg = signal(''); planErr = signal(false);
  packages = signal<PlanPackage[]>([]);
  assign = { package_id: null as number | null, paid: 'cash' };
  pkgLabel(k: PlanPackage) {
    const gives = k.plan_type === 'hours' ? `${+k.amount} hrs` : `${CUR.sym}${(+k.amount).toLocaleString('en-IN')} wallet`;
    return `${k.name} · ${gives} · ${CUR.sym}${(+k.price).toLocaleString('en-IN')}${k.validity_days ? ' · ' + k.validity_days + ' days' : ''}`;
  }
  /** The "done" popup for a membership sale or top-up: what was bought, how it was paid, and the receipt to print or share. */
  private planDone(cid: number, planId: number, kind: 'plan' | 'topup', title: string, amount: number | null,
                   rows: { k: string; v: string }[], topupId?: number, paidNow = true) {
    const customer = this.sel()?.name ?? this.list().find((x) => x.id === cid)?.name ?? '';
    const path = kind === 'topup' ? `/customers/${cid}/plans/${planId}/topups/${topupId}/receipt` : `/customers/${cid}/plans/${planId}/receipt`;
    this.done.show({
      title, subtitle: paidNow ? undefined : 'Payment pending', amount, amountLabel: amount != null ? (paidNow ? 'received' : 'to be collected') : undefined,
      rows: [{ k: 'Customer', v: customer }, ...rows],
      pdf: paidNow ? () => this.api.download(path) : undefined,
      fileName: (kind === 'topup' ? 'receipt_TOP-' : 'receipt_MEM-') + (topupId ?? planId).toString().padStart(6, '0') + '.pdf',
    });
  }
  async assignPlan(cid: number) {
    const pkg = this.packages().find((k) => k.id === this.assign.package_id);
    if (!(await this.confirm.ask('Assign this membership?', pkg?.name ?? '', 'Assign', false))) return;
    try {
      const paidNow = this.assign.paid !== 'pending';
      const via = this.assign.paid;
      const result = await this.api.post<{ id: number }>(`/customers/${cid}/plans/assign`, { package_id: this.assign.package_id, ...this.payOf(this.assign.paid) });
      this.planErr.set(false); this.planMsg.set('Plan assigned.');
      this.assign = { package_id: null, paid: 'cash' };
      await this.open(cid);
      if (pkg) this.planDone(cid, result.id, 'plan', 'Membership assigned', +pkg.price, [
        { k: 'Plan', v: pkg.name },
        { k: 'Includes', v: pkg.plan_type === 'hours' ? `${+pkg.amount} hours` : `${CUR.sym}${(+pkg.amount).toLocaleString('en-IN')} wallet` },
        ...(pkg.validity_days ? [{ k: 'Valid for', v: `${pkg.validity_days} days` }] : []),
        { k: 'Payment', v: paidNow ? 'Paid · ' + via.replace('_', ' ') : 'Pending' },
      ], undefined, paidNow);
    } catch (x) { this.planErr.set(true); this.planMsg.set(errorText(x)); }
  }
  planEdit: { id: number; mode: 'edit' | 'topup' | 'past'; plan_type: 'hours' | 'rupees'; name: string; expires_on: string; notes: string; balance: number | null; purchased_on: string; amount: number | null; price_paid: number | null; paid: string; note: string } | null = null;
  startPlan(p: { id: number; name: string; plan_type: 'hours' | 'rupees'; expires_on?: string | null; notes?: string | null; balance?: number; created_at?: string }, mode: 'edit' | 'topup' | 'past') {
    this.planMsg.set('');
    this.planEdit = { id: p.id, mode, plan_type: p.plan_type, name: p.name, expires_on: p.expires_on ?? '', notes: p.notes ?? '', balance: p.balance != null ? +p.balance : null, purchased_on: (p.created_at ?? '').slice(0, 10), amount: null, price_paid: null, paid: 'cash', note: '' };
    if (mode === 'past') this.loadLists();
    if (mode === 'past') this.pastRows = [{ used_on: '', amount: null, note: '', time: '10:00', therapist_id: null, service_id: null }];
  }
  async markPaid(cid: number, pid: number) {
    if (!(await this.confirm.ask('Mark this membership as paid?', 'Paid by ' + this.markVia, 'Mark paid', false))) return;
    try {
      await this.api.put(`/customers/${cid}/plans/${pid}/paid`, { paid: true, payment_method: this.markVia });
      this.planErr.set(false); this.planMsg.set('Plan marked paid.');
      await this.open(cid);
      const plan = (this.sel()?.plans ?? []).find((x) => x.id === pid);
      this.planDone(cid, pid, 'plan', 'Membership paid', plan?.price_paid != null ? +plan.price_paid : null,
        [{ k: 'Plan', v: plan?.name ?? '' }, { k: 'Paid by', v: this.markVia.replace('_', ' ') }]);
    } catch (x) { this.planErr.set(true); this.planMsg.set(errorText(x)); }
  }
  async markTopupPaid(cid: number, tid: number, pid: number) {
    if (!(await this.confirm.ask('Mark this top-up as paid?', 'Paid by ' + this.markVia, 'Mark paid', false))) return;
    try {
      await this.api.put(`/plan-topups/${tid}/paid`, { paid: true, payment_method: this.markVia });
      this.planErr.set(false); this.planMsg.set('Top-up marked paid.'); await this.open(cid);
      const plan = (this.sel()?.plans ?? []).find((x) => x.id === pid);
      this.planDone(cid, pid, 'topup', 'Top-up paid', null, [{ k: 'Plan', v: plan?.name ?? '' }, { k: 'Paid by', v: this.markVia.replace('_', ' ') }], tid);
    } catch (x) { this.planErr.set(true); this.planMsg.set(errorText(x)); }
  }
  todayStr = new Date().toLocaleDateString('sv-SE');
  thList = signal<{ id: number; name: string }[]>([]); svList = signal<{ id: number; name: string; duration_min: number }[]>([]);
  private listsLoaded = false;
  private listsLoading = false;
  loadLists() {
    if (this.listsLoaded || this.listsLoading) return;
    this.listsLoading = true;
    Promise.all([
      this.api.get<{ id: number; name: string }[]>('/therapists'),
      this.api.get<{ id: number; name: string; duration_min: number }[]>('/services'),
    ]).then(([therapists, services]) => {
      this.thList.set(therapists);
      this.svList.set(services);
      this.listsLoaded = true;
    }).catch((e) => this.pastVisitError.set(errorText(e))).finally(() => { this.listsLoading = false; });
  }
  blankPastVisit(): PastVisitDraft {
    return { on_date: '', time: '10:00', therapist_id: null, service_id: null, duration_min: null, price: null, notes: '' };
  }
  openPastVisits() {
    this.loadLists();
    this.pastVisitError.set('');
    this.pastVisitRows = [this.blankPastVisit()];
    this.pastVisitsOpen = true;
  }
  addPastVisitRow() { this.pastVisitRows.push(this.blankPastVisit()); }
  removePastVisitRow(index: number) { if (this.pastVisitRows.length > 1) this.pastVisitRows.splice(index, 1); }
  cancelPastVisits() {
    if (!this.pastVisitBusy()) { this.pastVisitsOpen = false; this.pastVisitRows = []; this.pastVisitError.set(''); }
  }
  async savePastVisits(cid: number) {
    if (this.pastVisitBusy()) return;
    try {
      if (!this.pastVisitRows.length) throw new Error('Add at least one past visit.');
      for (const [index, v] of this.pastVisitRows.entries()) {
        if (!v.on_date || !v.time || !v.therapist_id || !v.service_id)
          throw new Error('Complete date, time, therapist and service for visit ' + (index + 1) + '.');
        if (v.on_date > this.todayStr) throw new Error('Past visits cannot be dated in the future.');
        if (v.duration_min != null && (!(Number(v.duration_min) > 0) || Number(v.duration_min) > 720))
          throw new Error('Visit ' + (index + 1) + ' has an invalid duration.');
        if (v.price != null && Number(v.price) < 0) throw new Error('Visit ' + (index + 1) + ' has an invalid price.');
      }
      if (!(await this.confirm.ask('Save these ' + this.pastVisitRows.length + ' past visit(s)?',
        'All visits are saved together. If one visit conflicts, none are saved.', 'Save visits', false))) return;
      this.pastVisitBusy.set(true);
      await this.api.post('/customers/' + cid + '/past-visits', this.pastVisitRows.map((v) => ({
        on_date: v.on_date, time: v.time, therapist_id: v.therapist_id, service_id: v.service_id,
        duration_min: v.duration_min ? Number(v.duration_min) : null,
        price: v.price === null || String(v.price) === '' ? null : Number(v.price), notes: v.notes.trim() || null,
      })));
      this.planErr.set(false); this.planMsg.set('Past visits saved.');
      this.pastVisitsOpen = false; this.pastVisitRows = [];
      await this.open(cid);
    } catch (e) {
      this.pastVisitError.set(e instanceof Error && !('status' in e) ? e.message : errorText(e));
    } finally { this.pastVisitBusy.set(false); }
  }
  oldOpen = false;
  pastRows: PastRow[] = [];
  blankOld() { return { package_id: null as number | null, name: '', plan_type: 'hours', purchased_amount: null as number | null, purchased_on: '',
    expires_on: '', price_paid: null as number | null, paid: 'cash', used_before: null as number | null,
    sessions: [] as PastRow[] }; }
  old = this.blankOld();
  pastTotal(rows: { amount: number | null }[]) { return Math.round(rows.reduce((t, x) => t + (+(x.amount ?? 0) || 0), 0) * 100) / 100; }
  private cleanRows(rows: PastRow[]) {
    const ok = rows.filter((x) => x.used_on || x.amount);
    if (ok.some((x) => !x.used_on || !(+(x.amount ?? 0) > 0))) throw new Error('Each visit needs a date and the amount used.');
    if (ok.some((x) => !!x.therapist_id !== !!x.service_id)) throw new Error('Pick both therapist and service for a visit, or neither.');
    return ok.map((x) => ({ used_on: x.used_on, amount: +(x.amount ?? 0), note: x.note || null,
      ...(x.therapist_id && x.service_id ? { therapist_id: x.therapist_id, service_id: x.service_id, time: x.time || '10:00' } : {}) }));
  }
  async saveOld(cid: number) {
    try {
      const o = this.old; const sessions = this.cleanRows(o.sessions);
      if (!o.purchased_on) throw new Error('Enter the purchase date.');
      if (!(await this.confirm.ask('Save this old membership?', `Bought ${o.purchased_on} · ${this.pastTotal(sessions) + (+(o.used_before ?? 0) || 0)} already used`, 'Save'))) return;
      const r = await this.api.post<{ balance: number }>(`/customers/${cid}/plans/import`, {
        package_id: o.package_id, name: o.package_id ? null : o.name.trim() || null, plan_type: o.package_id ? null : o.plan_type,
        purchased_amount: o.purchased_amount ? +o.purchased_amount : null, purchased_on: o.purchased_on, expires_on: o.expires_on || null,
        price_paid: o.price_paid != null && String(o.price_paid) !== '' ? +o.price_paid : null,
        payment_method: o.paid === 'pending' ? null : o.paid, used_before: +(o.used_before ?? 0) || 0, sessions });
      this.planErr.set(false); this.planMsg.set(`Old membership saved · ${r.balance} left.`); this.old = this.blankOld(); this.oldOpen = false; await this.open(cid); await this.loadHist(cid);
    } catch (e) { this.planErr.set(true); this.planMsg.set(e instanceof Error && !('status' in e) ? e.message : errorText(e)); }
  }
  async savePast(cid: number, pid: number) {
    try {
      const sessions = this.cleanRows(this.pastRows);
      if (!sessions.length) throw new Error('Add at least one visit.');
      if (!(await this.confirm.ask(`Add ${sessions.length} earlier visit(s)?`, `${this.pastTotal(sessions)} will come off the balance`, 'Add'))) return;
      const r = await this.api.post<{ balance: number }>(`/customers/${cid}/plans/${pid}/past-sessions`, sessions);
      this.planErr.set(false); this.planMsg.set(`Visits added · ${r.balance} left.`); this.planEdit = null; await this.open(cid); await this.loadHist(cid);
    } catch (e) { this.planErr.set(true); this.planMsg.set(e instanceof Error && !('status' in e) ? e.message : errorText(e)); }
  }
  async removePlan(cid: number, p: { id: number; name: string; balance: number }) {
    if (!(await this.confirm.ask(`Remove membership "${p.name}"?`, `${+p.balance} left will be removed. Used memberships are ended (history kept); this is recorded in the audit log.`, 'Remove', true))) return;
    try { await this.api.delete(`/customers/${cid}/plans/${p.id}`); this.planErr.set(false); this.planMsg.set('Membership removed.'); await this.open(cid); }
    catch (e) { this.planErr.set(true); this.planMsg.set(errorText(e)); }
  }
  async savePlan(cid: number) {
    if (!(await this.confirm.ask(this.planEdit?.mode === 'topup' ? 'Add this top-up?' : 'Save membership changes?', '', 'Yes, save', false))) return;
    const e = this.planEdit!;
    let topupReceiptId: number | null = null;
    try {
      if (e.mode === 'topup') {
        if (!(Number(e.amount) > 0)) { this.planErr.set(true); this.planMsg.set('Enter an amount greater than zero.'); return; }
        const result = await this.api.post<{ topup_id: number }>(`/customers/${cid}/plans/${e.id}/topup`, { amount: Number(e.amount), note: e.note.trim() || null,
          price_paid: e.price_paid === null || String(e.price_paid) === '' ? null : Number(e.price_paid), ...this.payOf(e.paid) });
        topupReceiptId = result.topup_id;
        this.planMsg.set('Top-up added.');
      } else {
        await this.api.put(`/customers/${cid}/plans/${e.id}`, { name: e.name.trim(), expires_on: e.expires_on || null, notes: e.notes.trim() || null, ...(e.purchased_on ? { purchased_on: e.purchased_on } : {}), ...(e.balance != null && String(e.balance) !== '' ? { balance: Number(e.balance) } : {}) });
        this.planMsg.set('Plan updated.');
      }
      this.planErr.set(false); this.planEdit = null; await this.open(cid);
      if (e.mode === 'topup' && topupReceiptId) {
        const plan = (this.sel()?.plans ?? []).find((x) => x.id === e.id);
        const added = e.plan_type === 'hours' ? `${+(e.amount ?? 0)} hours` : `${CUR.sym}${(+(e.amount ?? 0)).toLocaleString('en-IN')}`;
        const price = e.price_paid === null || String(e.price_paid) === '' ? (e.plan_type === 'rupees' ? Number(e.amount) : null) : Number(e.price_paid);
        this.planDone(cid, e.id, 'topup', 'Top-up added', price,
          [{ k: 'Plan', v: plan?.name ?? e.name }, { k: 'Added', v: added }, ...(plan ? [{ k: 'New balance', v: `${+plan.balance} ${e.plan_type === 'hours' ? 'hours' : 'rupees'}` }] : []),
           { k: 'Payment', v: e.paid === 'pending' ? 'Pending' : 'Paid · ' + e.paid.replace('_', ' ') }],
          topupReceiptId, e.paid !== 'pending');
      }
    } catch (x) { this.planErr.set(true); this.planMsg.set(errorText(x)); }
  }
  q = ''; list = signal<Customer[]>([]); sel = signal<Customer | null>(null); err = signal('');
  page = signal(1); pageSize = signal(25); total = signal(0);
  private searchTimer?: ReturnType<typeof setTimeout>;
  hf = { from: '', to: '', therapist: '', service: '', status: '' };
  ngOnInit() { return this.load(); }
  hist = signal<Hist[] | null>(null);
  async loadHist(cid: number) { try { this.hist.set(await this.api.get<Hist[]>(`/customers/${cid}/plan-history`)); } catch (e) { this.planErr.set(true); this.planMsg.set(errorText(e)); } }
  exportHist(name: string, ext: 'pdf' | 'xlsx') {
    return exportTable(this.api, ext, 'Membership usage · ' + name, '', ['Date', 'Plan', 'Service', 'Used', 'Unit', 'Status', 'By'],
      (this.hist() ?? []).map((r) => [r.created_at.slice(0, 16).replace('T', ' '), r.plan, r.service, +r.amount, r.unit, r.reversed_at ? 'Returned' : r.covered != null ? 'Part-paid' : 'Used', r.done_by ?? '']));
  }
  async refreshAppointments(cid: number) {
    try {
      const fresh = await this.api.get<Customer>(`/customers/${cid}`);
      if (this.sel()?.id === cid) this.sel.set(fresh);
    } catch (e) { this.err.set(errorText(e)); }
  }
  /** The customer's visits, narrowed by the history filters (dates are the business's local days, both included). */
  history(c: Customer) {
    const f = this.hf;
    return (c.appointments ?? []).filter((a) => {
      const day = a.start_at.slice(0, 10);
      return (!f.from || day >= f.from) && (!f.to || day <= f.to) && (!f.therapist || a.therapist === f.therapist)
        && (!f.service || a.service === f.service) && (!f.status || a.status === f.status);
    });
  }
  distinct(c: Customer, k: 'therapist' | 'service' | 'status') {
    return [...new Set((c.appointments ?? []).map((a) => String(a[k] ?? '')).filter(Boolean))].sort();
  }
  spent(rows: { status: string; price: number }[]) {
    return rows.filter((a) => a.status === 'completed').reduce((s, a) => s + Number(a.price), 0);
  }
  when(v: string): string { return fmtDt(v); }
  availableBalance(c: Customer, type: 'hours' | 'rupees') {
    const currentDate = today();
    return (c.plans ?? []).filter((p) => p.plan_type === type && Number(p.balance) > 0
      && (!p.expires_on || p.expires_on >= currentDate)).reduce((sum, p) => sum + Number(p.balance), 0);
  }
  planStatus(p: { balance: number; expires_on?: string | null }) {
    if (p.expires_on && p.expires_on < today()) return 'Expired';
    return Number(p.balance) > 0 ? 'Available' : 'Used up';
  }
  clearHist() { this.hf = { from: '', to: '', therapist: '', service: '', status: '' }; }
  async load() {
    try {
      const result=await this.api.get<CustomerPage>('/customers/page',{q:this.q,page:this.page(),page_size:this.pageSize()});
      this.list.set(result.items); this.total.set(result.total); this.err.set('');
    } catch (e) { this.err.set(errorText(e)); }
  }
  search(value:string) {
    this.q=value;
    if(this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer=setTimeout(()=>{this.page.set(1);void this.load();},300);
  }
  clearSearch() { this.q=''; this.page.set(1); void this.load(); }
  async changePage(delta:number) { this.page.set(Math.max(1,this.page()+delta)); await this.load(); }
  paymentLabel(a: import('../core/models').Appointment) {
    if(a.payment_status==='prepaid') return a.plan_unit ? 'Plan · '+(a.plan_unit==='hours'?'Hours':'Rupees') : 'Plan redeemed';
    return ({pending:'Pending',partial:'Partially paid',paid:'Paid'} as Record<string,string>)[a.payment_status ?? 'pending'];
  }
  methodName(v?:string|null) {
    if(!v) return 'No preference';
    return ({cash:'Cash',upi:'UPI',card:'Card',bank_transfer:'Bank transfer',other:'Other'} as Record<string,string>)[v]??v;
  }
  async receipt(p:Payment, action: 'download' | 'share' = 'download') {
    try {
      const paymentId = p.payment_id || p.id;
      const res = await this.api.download('/payments/' + paymentId + '/receipt');
      const fileName = res.name || 'receipt_SP-' + paymentId.toString().padStart(6, '0') + '.pdf';
      if (action === 'share') {
        await this.sharePaymentPdf(res.blob, fileName);
        return;
      }
      this.downloadReceipt(res.blob, fileName);
    } catch(e) {
      this.err.set(errorText(e));
    }
  }

  private async sharePaymentPdf(blob: Blob, fileName: string) {
    const file = new File([blob], fileName, { type: 'application/pdf' });
    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      try {
        await navigator.share({
          files: [file],
          title: 'Payment receipt',
          text: 'Payment receipt ' + fileName
        });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        // Unsupported file sharing: continue with the manual attachment fallback.
      }
    }
    this.downloadReceipt(blob, fileName);
    window.open('https://wa.me/?text=' + encodeURIComponent(
      'Payment receipt ' + fileName + ' is downloaded. Please attach the PDF to this chat.'
    ), '_blank', 'noopener');
  }

  private downloadReceipt(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async planReceipt(customerId: number, planId: number, kind: 'plan' | 'topup' = 'plan',
                     action: 'download' | 'preview' | 'print' | 'share' = 'download', topupId?: number) {
    try {
      const path = kind === 'topup'
        ? '/customers/' + customerId + '/plans/' + planId + '/topups/' + topupId + '/receipt'
        : '/customers/' + customerId + '/plans/' + planId + '/receipt';
      const res = await this.api.download(path);
      const fileName = res.name || (kind === 'topup' ? 'receipt_TOP-' : 'receipt_MEM-') + (topupId ?? planId).toString().padStart(6, '0') + '.pdf';
      if (action === 'share') {
        const file = new File([res.blob], fileName, { type: 'application/pdf' });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({ files: [file], title: 'Payment receipt', text: 'Payment receipt for ' + (kind === 'topup' ? 'membership top-up' : 'membership plan') });
        } else {
          const shareUrl = URL.createObjectURL(res.blob); const a = document.createElement('a'); a.href = shareUrl; a.download = fileName; a.click(); setTimeout(() => URL.revokeObjectURL(shareUrl), 30000);
          const message = 'Payment receipt ' + fileName + ' has been downloaded. Please attach the PDF to this WhatsApp chat.';
          window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank', 'noopener');
        }
        return;
      }
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a'); a.href = url;
      if (action === 'download') a.download = fileName;
      else { a.target = '_blank'; a.rel = 'noopener'; }
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) this.err.set(errorText(e));
    }
  }
  private pkgLoaded = false;
  async open(id: number) {
    if (!this.pkgLoaded) { this.pkgLoaded = true; this.api.get<PlanPackage[]>('/plan-packages').then((p) => this.packages.set(p)).catch(() => (this.pkgLoaded = false)); }
    this.form = null; this.clearHist(); this.hist.set(null);
    this.pastVisitsOpen = false; this.pastVisitRows = []; this.pastVisitError.set('');
    try { this.sel.set(await this.api.get<Customer>(`/customers/${id}`)); } catch (e) { this.err.set(errorText(e)); }
  }
  async addPlan(id: number) {
    const p = this.planForm;
    if (!p.name.trim() || !(Number(p.amount) > 0)) {
      this.planErr.set(true); this.planMsg.set('Enter a plan name and an amount greater than zero.'); return;
    }
    const unit = p.plan_type === 'hours' ? `${Number(p.amount)} hours` : `${CUR.sym}${Number(p.amount)}`;
    const paid = p.price_paid === null || String(p.price_paid) === '' ? '' : ` · price ${CUR.sym}${Number(p.price_paid)}`;
    if (!(await this.confirm.ask(`Add membership "${p.name.trim()}"?`, `${unit}${paid}`, 'Add membership', false))) return;
    try {
      await this.api.post('/customers/' + id + '/plans', {
        name: p.name.trim(), plan_type: p.plan_type, amount: Number(p.amount),
        expires_on: p.expires_on || null, notes: p.notes.trim() || null,
        price_paid: p.price_paid === null || String(p.price_paid) === '' ? null : Number(p.price_paid), ...this.payOf(p.paid),
      });
      this.planErr.set(false); this.planMsg.set('Plan added.');
      this.planForm = { name: '', plan_type: 'hours', amount: 0, price_paid: null, paid: 'cash', expires_on: '', notes: '' };
      await this.open(id);
    } catch (e) { this.planErr.set(true); this.planMsg.set(errorText(e)); }
  }
  async openPlans(id: number) { await this.open(id); setTimeout(() => document.getElementById('cust-plans')?.scrollIntoView({ behavior: 'smooth' }), 50); }
  bookingParams(c: Customer): { customer: number; therapist?: number; service?: number; plan?: number } {
    const visits = [...(c.appointments ?? [])].sort((a, b) => b.start_at.localeCompare(a.start_at));
    const previous = visits.find((a) => a.status === 'completed') ?? visits[0];
    const activePaidPlans = (c.plans ?? []).filter((p) => !!p.paid_at && Number(p.balance) > 0
      && (!p.expires_on || p.expires_on >= today()));
    const preferredPlan = activePaidPlans.length === 1 ? activePaidPlans[0] : undefined;
    return {
      customer: c.id,
      ...(previous?.therapist_id ? { therapist: previous.therapist_id } : {}),
      ...(previous?.service_id ? { service: previous.service_id } : {}),
      ...(preferredPlan ? { plan: preferredPlan.id } : {}),
    };
  }
  /** Quick rebook from one history row: the booking form opens with this customer, that visit's therapist and service. */
  rebookParams(c: Customer, a: { therapist_id?: number; service_id?: number }): { customer: number; therapist?: number; service?: number; plan?: number } {
    const base = this.bookingParams(c);
    return { customer: c.id, ...(base.plan ? { plan: base.plan } : {}),
      ...(a.therapist_id ? { therapist: a.therapist_id } : {}), ...(a.service_id ? { service: a.service_id } : {}) };
  }
  async bookFromList(id: number) {
    if (this.bookingCustomerId()) return;
    this.bookingCustomerId.set(id);
    this.err.set('');
    try {
      const customer = await this.api.get<Customer>(`/customers/${id}`);
      await this.router.navigate(['/appointments'], { queryParams: this.bookingParams(customer) });
    } catch (e) { this.err.set(errorText(e)); }
    finally { this.bookingCustomerId.set(null); }
  }
  async editFromList(id: number) { await this.open(id); const c = this.sel(); if (c) this.startEdit(c); }
  wa(phone: string, name: string) { return this.waT.link(phone, 'hello', { name }); }
  startEdit(c: Customer) {
    this.formErr.set('');
    this.form = { name: c.name, phone: c.phone, email: c.email ?? '', gender: c.gender ?? '', dob: c.dob ?? '',
      address: c.address ?? '', notes: c.notes ?? '', preferred_payment_method: c.preferred_payment_method ?? '' };
  }
  async save(id: number) {
    if (!(await this.confirm.ask('Save customer details?', '', 'Save', false))) return;
    if (!this.form) return;
    const f = this.form;
    try {
      await this.api.put(`/customers/${id}`, { name: f.name.trim(), phone: f.phone.trim(), email: f.email || null,
        gender: f.gender || null, dob: f.dob || null, address: f.address || null, notes: f.notes || null,
        preferred_payment_method: f.preferred_payment_method || null });
      this.toast.ok(`Saved ${f.name.trim()}'s details`);
      await this.open(id); await this.load();
    } catch (e) { this.formErr.set(errorText(e)); }
  }
}
