import { autoRefresh } from '../shared/auto-refresh';
import { DtPipe, fmtDt } from '../shared/dt.pipe';
import { WA_PICKER, Wa, WaPickerId, durationWords, membershipBlock } from '../shared/wa';
import { CalBook, CalMove, CalendarGrid, CalShift, findConflicts, minutesOf, toIso } from '../shared/calendar-grid';
import { Toast } from '../shared/toast';
import { DecimalPipe } from '@angular/common';
import { Component, computed, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { DayBoard } from '../shared/day-board';
import { DurationPipe } from '../shared/duration.pipe';
import { SearchSelect, therapistOptions } from '../shared/search-select';
import { Auth } from '../core/auth';
import { Api, errorText } from '../core/api';
import { Appointment, Customer, CustomerPlan, Payment, PaymentMethod, STATUSES, Service, ShiftAssignment, Status, Therapist } from '../core/models';
import { WhenPicker } from '../shared/when-picker';
import { today } from '../core/util';

import { Confirm } from '../shared/confirm';
import { Done, DoneSpec } from '../shared/done-dialog';
import { CUR } from '../shared/money';
/** Which page of the Appointments menu this route shows. */
export type ApptMode = 'calendar' | 'new' | 'list' | 'edit';
export type ListRange = 'today' | 'week' | 'next7' | 'last7' | 'last30' | 'month';
export const LIST_RANGES: { id: ListRange; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'week', label: 'This week' }, { id: 'next7', label: 'Next 7 days' },
  { id: 'last7', label: 'Last 7 days' }, { id: 'last30', label: 'Last 30 days' }, { id: 'month', label: 'This month' }];
/** The [from, to] dates (inclusive) of a list preset, counted from `base` (YYYY-MM-DD). */
/** The server refuses a deduction when the membership is short and says to use what is left and collect the rest. */
/** What a membership pays of a visit's price: all of it when the balance covers the need, else its share (as the server works it out). */
export const membershipShare = (price: number, balance: number, need: number) =>
  balance >= need ? price : Math.round((need ? price * balance / need : 0) * 100) / 100;
export const isShortBalance = (e: unknown) => /use what is left and collect the rest/i.test(errorText(e));
export const shortBalanceTitle = (e: unknown) => errorText(e).replace(/;?\s*use what is left and collect the rest\.?$/i, '') + '. Use what is left and collect the rest?';

export function listRangeDates(range: ListRange, base: string): [string, string] {
  const d = new Date(base + 'T12:00:00');
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const add = (n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  switch (range) {
    case 'today': return [base, base];
    case 'week': { const off = (d.getDay() + 6) % 7; return [iso(add(-off)), iso(add(6 - off))]; }
    case 'next7': return [base, iso(add(6))];
    case 'last7': return [iso(add(-6)), base];
    case 'last30': return [iso(add(-29)), base];
    case 'month': { const a = new Date(d.getFullYear(), d.getMonth(), 1, 12), b = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12); return [iso(a), iso(b)]; }
  }
}
@Component({
  selector: 'app-appointments', imports: [DtPipe, DayBoard, CalendarGrid, DurationPipe, SearchSelect, FormsModule, DecimalPipe, WhenPicker, RouterLink, RouterLinkActive],
  styleUrl: './appointments.css',
  templateUrl: './appointments.html',
})
export class Appointments implements OnInit {
  protected readonly C = CUR;
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  mode = signal<ApptMode>((inject(ActivatedRoute).snapshot.data['mode'] as ApptMode) ?? 'calendar');
  listRanges = LIST_RANGES;
  listRange = signal<ListRange>('week');
  /** The appointment shown on the edit page. */
  current = signal<Appointment | null>(null);
  notFound = signal(false);
  title = computed(() => ({ calendar: 'Calendar', new: 'Book appointment', list: 'All appointments', edit: this.current() ? 'Appointment #' + this.current()!.id : 'Appointment' } as Record<ApptMode, string>)[this.mode()]);
  canEdit = computed(() => this.mode() !== 'edit' || this.current()?.status === 'booked');

  private confirm = inject(Confirm);
  private done = inject(Done);
  private toast = inject(Toast);
  tOpts = computed(() => therapistOptions(this.therapists()));
  searchTerm = signal('');
  statusFilter = signal<'all' | Status>('all');
  visibleRows = computed(() => {
    const q = this.searchTerm().trim().toLocaleLowerCase();
    return this.rows().filter((a) => {
      if (this.statusFilter() !== 'all' && a.status !== this.statusFilter()) return false;
      if (!q) return true;
      return [a.id, a.customer, a.phone, a.service, a.therapist]
        .some((value) => String(value ?? '').toLocaleLowerCase().includes(q));
    });
  });
  paymentActivities = signal<Payment[] | null>(null);
  appointmentPaymentRows = computed(() => (this.paymentActivities() ?? [])
    .filter((payment) => payment.appointment_id != null && payment.pos_sale_id == null));
  cashCollection = computed(() => {
    const rows = this.appointmentPaymentRows().filter((payment) => payment.method === 'cash');
    const gross = rows.filter((payment) => payment.event_type !== 'refund')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    const refunds = rows.filter((payment) => payment.event_type === 'refund')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    return { gross, refunds, net: gross - refunds };
  });
  appointmentCollection = computed(() => {
    const rows = this.appointmentPaymentRows();
    const gross = rows.filter((payment) => payment.event_type !== 'refund')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    const refunds = rows.filter((payment) => payment.event_type === 'refund')
      .reduce((sum, payment) => sum + Number(payment.amount), 0);
    return { gross, refunds, net: gross - refunds };
  });
  appointmentSummary = computed(() => {
    const items = this.rows();
    return {
      total: items.length,
      booked: items.filter((a) => a.status === 'booked').length,
      completed: items.filter((a) => a.status === 'completed').length,
      due: items.reduce((sum, a) => sum + ((a.status === 'booked' || a.status === 'completed') ? Math.max(0, Number(a.balance_due ?? 0)) : 0), 0),
    };
  });
  clearFilters() { this.searchTerm.set(''); this.statusFilter.set('all'); }
  private api = inject(Api); private waT = inject(Wa);
  statuses = STATUSES;
  customers = signal<Customer[]>([]); customerSearch = ''; private customerSearchSequence = 0;
  therapists = signal<Therapist[]>([]); services = signal<Service[]>([]);
  rows = signal<Appointment[]>([]); day = signal(today());
  calendarMode = signal<'day'|'week'|'month'>('day');
  therapistFilter: number | null = null;
  collecting = signal<Appointment | null>(null);
  paymentAmount: number | null = null; paymentMethod: PaymentMethod = 'cash';
  paymentReference = ''; paymentNote = ''; savingPayment = signal(false); paymentError = signal('');
  msg = signal(''); isErr = signal(false);
  editId = signal<number | null>(null);
  slotValid = false;
  recommendedService = false;
  savingBooking = signal(false);
  private customerLoadSequence = 0;
  pendingCompletion = signal<Appointment | null>(null);
  pendingLoading = signal(false);
  collectOnCompletion = true;
  completionPaymentAmount: number | null = null;
  completionPaymentMethod: PaymentMethod | '' = 'cash';
  /** Checkout: the membership picked for this visit (nothing is deducted until Complete). */
  coPlan: { type: 'hours' | 'rupees'; planId?: number } | null = null;
  coWaive = false; coWaiveReason = '';
  readonly payMethods: { v: PaymentMethod; label: string }[] = [
    { v: 'cash', label: 'Cash' }, { v: 'upi', label: 'UPI' }, { v: 'card', label: 'Card' },
    { v: 'bank_transfer', label: 'Bank' }, { v: 'other', label: 'Other' }];
  completionPlans = signal<CustomerPlan[]>([]);
  f: { customer_id?: number; therapist_id?: number; service_id?: number; start_at: string; price: number | null; duration_min: number | null; notes: string | null } =
    { start_at: '', price: null, duration_min: null, notes: null };

  /** Calendar and list keep up with bookings made on other devices (the booking and edit forms are left alone). */
  readonly autoRefreshing = autoRefresh(() => this.mode() === 'calendar' || this.mode() === 'list' ? this.load() : undefined);

  async ngOnInit() {
    const [c, t, s] = await Promise.all([this.api.get<Customer[]>('/customers'),
      this.api.get<Therapist[]>('/therapists'), this.api.get<Service[]>('/services')]);
    this.customers.set(c);
    this.api.get<ShiftAssignment[]>('/shift-assignments').then((x) => this.shifts.set(x ?? [])).catch(() => this.shifts.set([]));
    this.therapists.set(t.filter((x) => x.is_active)); this.services.set(s.filter((x) => x.is_active));
    const q = new URLSearchParams(location.search);
    if (this.mode() === 'calendar') this.dayView.set(window.innerWidth >= 900 ? 'grid' : 'list');
    if (this.mode() === 'list') { this.calendarMode.set('day'); this.dayView.set('list'); }
    const at = q.get('at');
    if (this.mode() === 'new' && at && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) { this.f.start_at = at; this.day.set(at.slice(0, 10)); }
    if (q.get('past') === '1') { this.pastEntry = true; this.pastDone = true; }
    const therapistId = Number(q.get('therapist')) || undefined;
    const serviceId = Number(q.get('service')) || undefined;
    const planId = Number(q.get('plan')) || undefined;
    const cid = Number(q.get('customer'));
    if (cid) {
      await this.pickCustomer(cid, true, { therapistId, serviceId, planId });
    } else {
      if (therapistId && this.therapists().some((t) => t.id === therapistId)) this.f.therapist_id = therapistId;
      if (serviceId && this.services().some((s) => s.id === serviceId)) {
        this.f.service_id = serviceId; this.recommendedService = true;
      }
    }
    const requestedDate = q.get('date');
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) this.day.set(requestedDate);
    await this.load();
    if (this.mode() === 'edit' && this.current() && this.current()!.status === 'booked') this.edit(this.current()!);
    const completeId = Number(q.get('complete'));
    if (completeId) {
      const target = this.rows().find((a) => a.id === completeId && a.status === 'booked');
      if (target) await this.askCompletion(target);
      else this.say('The selected appointment is no longer available to complete.', true);
    }
  }

  todayStr = today;
  async searchCustomers(value: string) {
    this.customerSearch = value;
    const sequence = ++this.customerSearchSequence;
    try {
      const matches = await this.api.get<Customer[]>('/customers', { q: value.trim() });
      if (sequence === this.customerSearchSequence) this.customers.set(matches);
    } catch (e) {
      if (sequence === this.customerSearchSequence) { this.customers.set([]); this.say(errorText(e), true); }
    }
  }
  /** Customers for the search box; the chosen one always stays in the list so its name shows. */
  picked = signal<Customer | null>(null);
  cOpts = computed(() => {
    const all = this.customers(); const p = this.picked();
    const list = p && !all.some((c) => c.id === p.id) ? [p, ...all] : all;
    return list.map((c) => ({ id: c.id, label: c.name, hint: c.phone }));
  });

  /** Choosing from the list fills the search box with that customer. */
  custPlans = signal<CustomerPlan[]>([]);
  packages = signal<{ id: number; name: string; price: number; plan_type: 'hours' | 'rupees'; is_active: boolean }[]>([]);
  sellPkg: number | null = null; sellPay = 'cash'; sellUse = true;
  activePlans = computed(() => this.custPlans().filter((p) => !!p.paid_at && Number(p.balance) > 0
    && (!p.expires_on || p.expires_on >= today())));
  hasType(t: string) { return this.activePlans().some((p) => p.plan_type === t); }
  planSummary() {
    const h = this.activePlans().filter((p) => p.plan_type === 'hours').reduce((a, p) => a + Number(p.balance), 0);
    const r = this.activePlans().filter((p) => p.plan_type === 'rupees').reduce((a, p) => a + Number(p.balance), 0);
    return [h ? `${h} hrs left` : '', r ? `${CUR.sym}${r.toLocaleString('en-IN')} left` : ''].filter(Boolean).join(', ');
  }
  lastVisit = signal('');
  scrollTop() { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  lowPlan() { return this.activePlans().some((p) => (p.plan_type === 'hours' && +p.balance <= 2) || +p.balance / +p.purchased_amount <= 0.2); }
  private async loadCustPlans(id: number): Promise<void> {
    const sequence = ++this.customerLoadSequence;
    this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null; this.sellPkg = null;
    try {
      const customer = await this.api.get<Customer>('/customers/' + id);
      if (sequence !== this.customerLoadSequence || this.f.customer_id !== id) return;
      this.custPlans.set(customer.plans ?? []);
      if (!this.editId()) this.payBy = customer.preferred_payment_method ?? 'cash';
      const visits = [...(customer.appointments ?? [])].sort((a, b) => b.start_at.localeCompare(a.start_at));
      const last = visits.find((x) => x.status === 'completed') ?? visits[0];
      this.lastVisit.set(last ? `${last.service} with ${last.therapist}, ${last.start_at.slice(0, 10)}` : '');
      if (!this.editId()) {
        this.f.therapist_id = last && this.therapists().some((t) => t.id === last.therapist_id && t.is_active)
          ? last.therapist_id : undefined;
        this.f.service_id = last && this.services().some((x) => x.id === last.service_id && x.is_active)
          ? last.service_id : undefined;
        this.recommendedService = !!this.f.service_id;
      }
    } catch (e) {
      if (sequence === this.customerLoadSequence) this.say('Could not load this customer’s visit and membership details: ' + errorText(e), true);
      return;
    }
    if (!this.packages().length) {
      try { this.packages.set(await this.api.get('/plan-packages')); }
      catch (e) { this.say('Customer loaded, but membership packages could not be loaded: ' + errorText(e), true); }
    }
  }
  async pickCustomer(id: number | null | undefined, fill = true, prefill?: { therapistId?: number; serviceId?: number; planId?: number }) {
    if (!id) {
      if (this.editId()) return;
      this.f.customer_id = undefined; this.f.therapist_id = undefined; this.f.service_id = undefined; this.picked.set(null);
      this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null; this.recommendedService = false;
      return;
    }
    const changed = this.f.customer_id !== id;
    if (changed && !this.editId()) {
      this.f.therapist_id = undefined; this.f.service_id = undefined; this.recommendedService = false;
      this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null;
    }
    this.f.customer_id = id;
    const c = this.customers().find((x) => x.id === id);
    if (c) this.picked.set(c);
    if (c && fill) this.customerSearch = c.name;
    await this.loadCustPlans(id);
    if (this.f.customer_id !== id || this.editId()) return;
    if (prefill?.therapistId && this.therapists().some((t) => t.id === prefill.therapistId)) this.f.therapist_id = prefill.therapistId;
    if (prefill?.serviceId && this.services().some((s) => s.id === prefill.serviceId)) {
      this.f.service_id = prefill.serviceId; this.recommendedService = true;
    }
    if (prefill?.planId && this.activePlans().some((p) => p.id === prefill.planId)) this.pickBookPlan(prefill.planId);
  }

  /** The chosen service's length, so the free-time buttons fit it. */
  serviceMinutes() { return this.services().find((x) => x.id === this.f.service_id)?.duration_min ?? 60; }
  /** The length the free-time buttons must fit: the override if given, else the service's. */
  autoHours() { return Math.round(this.duration() / 60 * 100) / 100; }
  duration() { return this.f.duration_min || this.serviceMinutes(); }
  moveDay(n: number) {
    const d = new Date(this.day() + 'T12:00:00'); d.setDate(d.getDate() + n);
    this.day.set(d.toISOString().slice(0, 10)); void this.load();
  }

  async load() {
    if (this.mode() === 'new') return;
    if (this.mode() === 'edit') { await this.loadCurrent(); return; }
    const [from, to] = this.viewRange();
    this.rows.set(await this.api.get<Appointment[]>('/appointments', {
      from, to, therapist_id: this.therapistFilter ?? undefined,
    }));
    if (this.mode() === 'list') return;
    // Use the payment ledger, filtered to appointment transactions only. The
    // appointment paid_amount field combines methods and cannot identify cash.
    try {
      this.paymentActivities.set(await this.api.get<Payment[]>('/payments', { received_on: this.day() }));
    } catch {
      // Keep the appointment planner usable if the separate payment request fails.
      this.paymentActivities.set(null);
    }
  }

  /** Edit page: the one appointment, by number, whatever its date. */
  private async loadCurrent() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const found = id ? (await this.api.get<Appointment[]>('/appointments', { id }))[0] : undefined;
    this.current.set(found ?? null); this.notFound.set(!found);
    this.rows.set(found ? [found] : []);
  }
  async setListRange(r: ListRange) { this.listRange.set(r); await this.load(); }

  private viewRange(): [string,string] {
    if (this.mode() === 'list') return listRangeDates(this.listRange(), today());
    const d = new Date(this.day() + 'T12:00:00');
    if (this.calendarMode() === 'day') return [this.day(), this.day()];
    if (this.calendarMode() === 'week') {
      const offset = (d.getDay() + 6) % 7; d.setDate(d.getDate() - offset);
      const from = d.toISOString().slice(0,10); d.setDate(d.getDate()+6);
      return [from,d.toISOString().slice(0,10)];
    }
    d.setDate(1); const offset = (d.getDay()+6)%7; d.setDate(1-offset);
    const from = d.toISOString().slice(0,10); d.setDate(d.getDate()+41);
    return [from,d.toISOString().slice(0,10)];
  }
  calendarDays(): string[] {
    const [from] = this.viewRange();
    const count = this.calendarMode() === 'month' ? 42 : 7;
    const d = new Date(from + 'T12:00:00');
    return Array.from({length:count},(_,i)=>{ const x=new Date(d); x.setDate(x.getDate()+i); return x.toISOString().slice(0,10); });
  }
  appointmentsFor(date: string) { return this.visibleRows().filter(a=>a.start_at.slice(0,10)===date); }
  dayNumber(date: string) { return Number(date.slice(8,10)); }
  weekday(date: string) { return new Date(date+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short'}); }
  periodLabel() {
    if(this.calendarMode()==='month') return new Date(this.day()+'T12:00:00').toLocaleDateString('en-IN',{month:'short',year:'numeric'});
    const [from,to]=this.viewRange();
    const fmt=(s:string)=>new Date(s+'T12:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
    return from===to ? fmt(from) : fmt(from)+' – '+fmt(to);
  }
  async setMode(mode:'day'|'week'|'month') { this.calendarMode.set(mode); await this.load(); }
  async selectDay(date:string) { this.day.set(date); this.calendarMode.set('day'); await this.load(); }
  async goToday() { this.day.set(today()); await this.load(); }
  async movePeriod(delta:number) {
    const d=new Date(this.day()+'T12:00:00');
    if(this.calendarMode()==='month') d.setMonth(d.getMonth()+delta,1);
    else d.setDate(d.getDate()+delta*(this.calendarMode()==='week'?7:1));
    this.day.set(d.toISOString().slice(0,10)); await this.load();
  }

  paymentState(a:Appointment): 'pending'|'partial'|'paid'|'prepaid' {
    if (a.payment_status) return a.payment_status;
    if (a.plan_unit) return 'prepaid';
    if (Number(a.balance_due ?? 0) <= 0 && Number(a.paid_amount ?? 0) > 0) return 'paid';
    if (Number(a.paid_amount ?? 0) > 0) return 'partial';
    return 'pending';
  }
  paymentLabel(a:Appointment) {
    const state=this.paymentState(a);
    if(state==='prepaid') return a.plan_unit ? 'Plan · '+(a.plan_unit==='hours'?'Hours':'Rupees') : 'Plan redeemed';
    const paid=Number(a.paid_amount ?? 0), amt=paid>0 ? ' ' + CUR.sym+paid.toLocaleString(CUR.locale,{maximumFractionDigits:2}) : '';
    return ({pending:'Pending',partial:'Partially paid'+amt,paid:'Paid'+amt} as Record<string,string>)[state];
  }

  startPayment(a:Appointment) {
    this.collecting.set(a); this.paymentAmount=Number(a.balance_due ?? 0);
    this.paymentMethod=a.preferred_payment_method ?? 'cash';
    this.paymentReference=''; this.paymentNote=''; this.paymentError.set('');
    const x=a as any; this.payTaxOn=!!x.tax_applied; this.payTaxRate=x.tax_applied ? +x.tax_rate : CUR.taxRate;
  }
  payTaxOn=false; payTaxRate: number | null = CUR.taxRate;
  /** Tax can still be added or removed while the visit is booked; the outstanding amount follows it. */
  canChangePayTax() { const a=this.collecting(); return !!a && a.status==='booked'; }
  payTaxAmount() { const a=this.collecting(); return a && this.payTaxOn ? Math.round(Number(a.price) * Math.max(0, Number(this.payTaxRate) || 0)) / 100 : 0; }
  payOutstanding() {
    const a=this.collecting(); if(!a) return 0;
    return Math.max(0, Math.round((Number(a.balance_due ?? 0) - Number((a as any).tax_amount ?? 0) + this.payTaxAmount()) * 100) / 100);
  }
  payTaxChanged() {
    const x=this.collecting() as any; if(!x) return false;
    return this.payTaxOn !== !!x.tax_applied || (this.payTaxOn && Number(this.payTaxRate) !== Number(x.tax_rate));
  }
  onPayTax() { this.paymentAmount=this.payOutstanding(); }
  cancelPayment() { this.collecting.set(null); this.paymentError.set(''); }
  canSavePayment() {
    const a=this.collecting();
    return !!a && Number(this.paymentAmount)>0 && Number(this.paymentAmount)<=this.payOutstanding();
  }
  async savePayment() {
    if (!(await this.confirm.ask('Record this payment?', '', 'Record payment', false))) return;
    const a=this.collecting(); if(!a || this.savingPayment()) return;
    if(!(Number(this.paymentAmount)>0) || Number(this.paymentAmount)>this.payOutstanding()) {
      this.paymentError.set('Enter an amount greater than zero and no more than the outstanding balance.'); return;
    }
    this.savingPayment.set(true);
    let result: {id:number;receipt_number:string;balance_due:number};
    const paid = { amount: Number(this.paymentAmount), method: this.paymentMethod, reference: this.paymentReference.trim() };
    try {
      if (this.payTaxChanged()) await this.saveTax(a, this.payTaxOn, this.payTaxRate);
      result=await this.api.post<{id:number;receipt_number:string;balance_due:number}>(
        '/appointments/'+a.id+'/payments',
        {amount:Number(this.paymentAmount),method:this.paymentMethod,reference:this.paymentReference.trim()||null,note:this.paymentNote.trim()||null});
      this.say('Payment recorded · '+result.receipt_number+' · remaining due ' + CUR.sym+result.balance_due.toFixed(2));
      this.collecting.set(null);
      await this.load();
    } catch(e) {
      this.paymentError.set(errorText(e));
      this.savingPayment.set(false);
      return;
    }
    this.savingPayment.set(false);
    this.done.show({
      title: 'Payment recorded', subtitle: result.receipt_number, amount: paid.amount, amountLabel: 'received',
      rows: [
        { k: 'Customer', v: a.customer ?? '' }, { k: 'Service', v: a.service ?? '' },
        { k: 'Appointment', v: fmtDt(a.start_at) }, { k: 'Paid by', v: paid.method.replace('_', ' ') + (paid.reference ? ' · ref ' + paid.reference : '') },
        { k: 'Balance due', v: CUR.sym + result.balance_due.toFixed(2) },
      ],
      pdf: () => this.api.download('/payments/' + result.id + '/receipt'), fileName: 'receipt_' + result.receipt_number + '.pdf',
    });
  }

  bookPlan: 'hours' | 'rupees' | null = null; bookHours: number | null = null; bookPlanId: number | null = null;
  /** How the customer will pay when the membership is not used; it is the default at checkout. */
  payBy: PaymentMethod = 'cash';
  /** True while the booking is paid from a membership (deducted now), so no money method is asked. */
  paidByPlan() { return (!!this.bookPlan && !this.bookPreview().short) || (!!this.sellPkg && this.sellUse); }
  pickBookPlan(id: number | null) {
    this.bookPlanId = id;
    this.bookPlan = id ? (this.activePlans().find((p) => p.id === id)?.plan_type ?? null) : null;
  }
  async save() {
    if (this.savingBooking()) return;
    this.savingBooking.set(true);
    try {
      if (!this.f.customer_id) throw new Error('Choose a customer.');
      if (!this.f.therapist_id) throw new Error('Choose a therapist.');
      if (!this.f.service_id) throw new Error('Choose a service.');
      if (!this.f.start_at) throw new Error('Pick a date and a time.');
      if (!this.slotValid) throw new Error('Choose a free appointment time within the therapist\'s assigned shift.');
      const id = this.editId();
      if (!id && this.bookPlan && !(this.bookPreview().short || this.activePlans().some((p) => p.plan_type === this.bookPlan && Number(p.balance) > 0)))
        throw new Error('This membership has no balance left. Choose another membership or pay in full.');
      if (!id && this.sellPkg && this.sellUse && this.sellPay === 'pending')
        throw new Error('Collect the membership payment before using it for this visit, or choose not to use it now.');
      if (!this.skipAsk && !(await this.confirm.ask(id ? 'Save changes to this appointment?' : 'Book this appointment?',
        this.pastDone ? 'This visit will be saved as completed.' : '', 'Yes, save', false))) return;
      const body: Record<string, unknown> = { ...this.f };
      if (body['price'] === null || body['price'] === '') delete body['price'];
      if (this.discType !== 'none' && Number(this.discValue) > 0) { body['discount_type'] = this.discType; body['discount_value'] = Number(this.discValue); }
      else if (id || this.discType === 'none') body['discount_type'] = id ? 'none' : undefined;
      if (this.taxOn) {
        const rate = Number(this.taxRate);
        if (!Number.isFinite(rate) || rate < 0 || rate > 28) throw new Error('Tax rate must be between 0% and 28%.');
        body['apply_tax'] = true; body['tax_rate'] = Math.round(rate * 100) / 100;
      } else if (id) body['apply_tax'] = false;
      if (!body['duration_min']) delete body['duration_min'];
      if (!body['notes']) body['notes'] = null;
      if (!id && this.sellPkg) {
        body['sell_package_id'] = this.sellPkg;
        body['sell_package_paid'] = this.sellPay !== 'pending';
        body['sell_package_method'] = this.sellPay === 'pending' ? null : this.sellPay;
        body['use_sold_package'] = this.sellUse;
      }
      if (!id && this.bookPlan) {
        body['plan_type'] = this.bookPlan;
        if (this.bookPlanId) body['plan_id'] = this.bookPlanId;
        if (this.bookPreview().short || this.forcePartial) body['plan_partial'] = true;
        if (this.bookPlan === 'hours') body['deduct_amount'] = Number(this.bookHours || this.autoHours());
      }
      if (!id && !this.paidByPlan()) body['pay_method'] = this.pastDone && this.payNow ? this.payNow : this.payBy;
      if (!id && this.pastDone) {
        body['complete_now'] = true;
        const amount = Number(this.payAmount ?? this.payDefault());
        // a visit happening now is settled at checkout; only old records may be saved with money still due
        if (!this.pastEntry && this.payDefault() > 0.005 && !this.paidByPlan() && (!this.payNow || this.payDefault() - amount > 0.005))
          throw new Error(`Collect the full ${CUR.sym}${this.payDefault().toFixed(2)} to save this visit as completed, or book it and complete it from the appointment (part payment or write-off).`);
        if (this.payNow && !(this.sellPkg && this.sellUse) && (!this.bookPlan || this.bookPreview().short) && amount > 0) {
          body['collect_amount'] = amount;
          body['collect_method'] = this.payNow;
        }
      }
      const r = id ? await this.api.put<{ id: number }>(`/appointments/${id}`, body)
        : await this.api.post<{
            id: number;
            plan_deduction?: { amount: number; unit: string; plan_name: string; remaining_balance: number } | null;
            membership_id?: number | null;
            payment?: { id: number; receipt_number: string; balance_due: number } | null;
          }>('/appointments', body);
      const d = (r as { plan_deduction?: { amount: number; unit: string; plan_name: string; remaining_balance: number } | null }).plan_deduction;
      const payment = (r as { payment?: { id: number; receipt_number: string; balance_due: number } | null }).payment;
      const recap = id ? null : this.bookingRecap(d, payment, Number(body['collect_amount'] ?? 0), String(body['collect_method'] ?? ''));
      const membership = (r as { membership_id?: number | null }).membership_id;
      this.bookPlan = null; this.bookHours = null; this.bookPlanId = null; this.sellPkg = null;
      const statusText = id ? 'Saved' : this.pastDone ? 'Completed.' : 'Booked.';
      const planText = d ? ` Deducted ${d.amount} ${d.unit} from ${d.plan_name} (${d.remaining_balance} left).` : '';
      const memberText = membership && !d ? ' Membership assigned.' : '';
      const collectedAmt = Number(body['collect_amount'] ?? 0);
      const paymentText = payment ? ` ${CUR.sym}${collectedAmt.toFixed(2)} collected by ${String(body['collect_method'] ?? 'cash').replace('_', ' ')} (receipt ${payment.receipt_number})` +
        (payment.balance_due > 0.005 ? `; ${CUR.sym}${payment.balance_due.toFixed(2)} still due.` : '; fully paid.') : '';
      this.say(statusText + planText + memberText + paymentText);
      if (recap) this.done.show(recap);
      this.pastDone = this.pastEntry; this.payNow = 'cash'; this.payAmount = null;
      this.day.set(this.f.start_at.slice(0, 10));
      this.cancelEdit(); await this.load();
      if (id && this.mode() === 'edit') { this.toast.ok('Appointment saved'); void this.router.navigate(['/appointments', 'list']); }
    } catch (e) {
      if (!this.editId() && this.bookPlan && !this.pastDone && !this.forcePartial && isShortBalance(e)
          && await this.confirm.ask(shortBalanceTitle(e), 'The membership covers what it can; the rest is collected when the visit is completed.', 'Use what is left', false)) {
        this.savingBooking.set(false); this.forcePartial = true; this.skipAsk = true;
        try { await this.save(); } finally { this.forcePartial = false; this.skipAsk = false; }
        return;
      }
      this.say(errorText(e), true);
    }
    finally { this.savingBooking.set(false); }
  }
  private forcePartial = false; private skipAsk = false;

  edit(a: Appointment) {
    this.editId.set(a.id);
    this.slotValid = false;
    this.f = { customer_id: a.customer_id, therapist_id: a.therapist_id, service_id: a.service_id,
      start_at: a.start_at, price: null, duration_min: a.duration_min, notes: a.notes ?? null };
    this.picked.set({ id: a.customer_id, name: a.customer ?? '', phone: a.phone ?? '' } as Customer);
    const x = a as any; this.discType = x.discount_type ?? 'none'; this.discValue = x.discount_value != null ? +x.discount_value : null;
    this.taxOn = !!x.tax_applied; this.taxRate = x.tax_applied ? +x.tax_rate : CUR.taxRate;
    this.msg.set('');
    if (this.mode() !== 'edit') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelEdit() {
    this.editId.set(null);
    this.slotValid = false;
    this.f = { customer_id: undefined, therapist_id: undefined, service_id: undefined, start_at: '', price: null, duration_min: null, notes: null };
    this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null; this.bookHours = null; this.sellPkg = null;
    this.recommendedService = false;
    this.discType = 'none'; this.discValue = null; this.taxOn = false; this.taxRate = CUR.taxRate;
    this.customerSearch = ''; this.picked.set(null);
  }

  async setStatus(a: Appointment, status: Status, el?: HTMLSelectElement) {
    if (status !== 'completed' && !(await this.confirm.ask(`Mark ${a.customer}'s appointment as ${status.replace('_', '-')}?`, status === 'cancelled' || status === 'no_show' ? 'Any membership hours taken will be returned.' : '', 'Yes, change', status === 'cancelled' || status === 'no_show'))) { if (el) el.value = a.status; await this.load(); return; }
    if (status === 'completed') {
      if (a.payment_status === 'prepaid') {
        try {
          await this.api.patch('/appointments/' + a.id + '/status', { status: 'completed' });
          this.say('Appointment completed. The membership deduction was already applied.');
        } catch (e) {
          this.say(errorText(e), true);
        }
        await this.load();
        return;
      }
      await this.askCompletion(a);
      return;
    }
    let keep = false;
    if ((status === 'cancelled' || status === 'no_show') && a.payment_status === 'prepaid')
      keep = !(await this.confirm.ask('Return the membership hours / rupees?', 'Yes returns them. Choose No to keep them deducted (e.g. late-cancel or no-show charge).', 'Yes, return', false));
    try {
      await this.api.patch('/appointments/' + a.id + '/status', { status, ...(keep ? { keep_plan: true } : {}) });
      this.say(status === 'cancelled' ? 'Appointment cancelled. Any active plan deduction was reversed.' : 'Status updated.');
    } catch (e) { this.say(errorText(e), true); }
    await this.load();
  }

  /** One-tap WhatsApp reminder: opens WhatsApp with the message typed; staff press send. Free. */
  wa(a: Appointment) {
    const when = new Date(a.start_at.slice(0, 16)).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    const spa = this.auth.spaName() ?? 'us';
    return this.waT.link(a.phone, 'reminder', { name: a.customer, service: a.service, spa, when, therapist: a.therapist, date: a.start_at.slice(0, 10), time: a.start_at.slice(11, 16) });
  }
  private auth = inject(Auth);
  planOnly = signal(false);
  /** Day view: the classic list, the therapist board, or the drag-and-drop calendar grid. */
  dayView = signal<'list' | 'board' | 'grid'>('list');
  weekGrid = signal(true);
  shifts = signal<CalShift[]>([]);
  weekDates = computed(() => this.calendarDays());
  openFromBoard(id: number) {
    void this.router.navigate(['/appointments', id]);
  }
  goEdit(a: Appointment) { void this.router.navigate(['/appointments', a.id]); }
  /** Calendar: a click on an empty time opens Book with that therapist and time. */
  bookAt(e: CalBook) {
    void this.router.navigate(['/appointments', 'new'], { queryParams: { at: e.start_at, ...(e.therapist_id ? { therapist: e.therapist_id } : {}) } });
  }
  /** Back from the edit page to where the person came from, else the list. */
  back() { if (history.length > 1) history.back(); else void this.router.navigate(['/appointments', 'list']); }

  /** Reschedule (drag-and-drop or the dialog): same PUT as editing a booking, only therapist and start change. */
  reschedDlg = signal<{ a: Appointment; date: string; time: string; therapist_id: number } | null>(null);
  reschedBusy = signal(false);
  openReschedule(id: number) {
    const a = this.rows().find((x) => x.id === id);
    if (!a || a.status !== 'booked') return;
    this.reschedDlg.set({ a, date: a.start_at.slice(0, 10), time: a.start_at.slice(11, 16), therapist_id: a.therapist_id });
    setTimeout(() => document.getElementById('resched-date')?.focus(), 30);
  }
  closeReschedule() { this.reschedDlg.set(null); }
  async submitReschedule() {
    const d = this.reschedDlg();
    if (!d || this.reschedBusy()) return;
    if (!d.date || !d.time) { this.toast.err('Pick a date and a time.'); return; }
    if (await this.moveAppointment({ id: d.a.id, therapist_id: Number(d.therapist_id), start_at: d.date + 'T' + d.time })) this.reschedDlg.set(null);
  }
  /** Returns true when the booking was moved. Asks first, warns about overlaps, and reports the result as a toast. */
  async moveAppointment(m: CalMove): Promise<boolean> {
    const a = this.rows().find((x) => x.id === m.id);
    if (!a || this.reschedBusy()) return false;
    const date = m.start_at.slice(0, 10), start = minutesOf(m.start_at);
    const clash = findConflicts(this.rows(), { id: a.id, therapist_id: m.therapist_id, date, start, duration: Number(a.duration_min) });
    const to = this.therapists().find((t) => t.id === m.therapist_id)?.name ?? a.therapist ?? '';
    const detail = `${a.customer} · ${a.service}
From ${fmtDt(a.start_at)} (${a.therapist})
To ${fmtDt(m.start_at)} (${to})`
      + (clash.length ? `

Warning: this overlaps ${clash.map((c) => c.customer).join(', ')}. The server may refuse it.` : '');
    if (!(await this.confirm.ask('Reschedule this appointment?', detail, 'Yes, reschedule', false))) return false;
    this.reschedBusy.set(true);
    try {
      const x = a as Appointment & { discount_type?: string; discount_value?: number | string | null };
      const body: Record<string, unknown> = {
        customer_id: a.customer_id, service_id: a.service_id, therapist_id: m.therapist_id, start_at: m.start_at,
        duration_min: a.duration_min, notes: a.notes || null,
      };
      if (x.discount_type && x.discount_type !== 'none') { body['discount_type'] = x.discount_type; body['discount_value'] = Number(x.discount_value); }
      await this.api.put('/appointments/' + a.id, body);
      this.toast.ok(`Rescheduled ${a.customer} to ${fmtDt(m.start_at)}`);
      await this.load();
      return true;
    } catch (e) {
      // The server's shift and overlap checks answer with a reason; show it and refresh so the grid shows the truth.
      this.toast.err('Could not reschedule: ' + errorText(e));
      await this.load().catch(() => undefined);
      return false;
    } finally { this.reschedBusy.set(false); }
  }

  async markNoShow(a: Appointment) { await this.setStatus(a, 'no_show'); }

  /** WhatsApp template picker: confirmation, reminder or thank-you for one appointment. */
  waTemplates = WA_PICKER;
  waAppt = signal<Appointment | null>(null);
  waTpl = signal<WaPickerId>('reminder');
  openWaPicker(a: Appointment) {
    this.waAppt.set(a);
    this.waTpl.set(a.status === 'completed' ? 'thankyou' : 'reminder');
  }
  private waVars(a: Appointment) {
    const start = new Date(String(a.start_at).replace(' ', 'T').slice(0, 16));
    const end = new Date(+start + Number(a.duration_min) * 60000);
    const hm = (d: Date) => `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
    return { name: a.customer, service: a.service, therapist: a.therapist, business: this.auth.spaName() ?? 'us',
      date: fmtDt(a.start_at, 'd'), time: fmtDt(a.start_at, 't'), when: fmtDt(a.start_at),
      time_range: isNaN(+start) ? fmtDt(a.start_at, 't') : `${hm(start)} – ${hm(end)}`,
      duration: durationWords(a.duration_min), duration_hours: durationWords(a.duration_min, true),
      membership: membershipBlock(a.membership_id, a.membership_unit, a.membership_left) };
  }
  waPreview = computed(() => { const a = this.waAppt(); return a ? this.waT.pickerText(this.waTpl(), this.waVars(a)) : ''; });
  waHref = computed(() => { const a = this.waAppt(); return a ? this.waT.pickerLink(a.phone, this.waTpl(), this.waVars(a)) : ''; });
  /** Give the hours / rupees back and leave the booking unpaid. */
  async dropPlan(a: Appointment) {
    if (!(await this.confirm.ask('Remove the membership deduction?', 'The hours / rupees go back to the membership and the booking becomes unpaid.', 'Remove', true))) return;
    try { await this.api.delete('/appointments/' + a.id + '/plan'); this.say('Membership deduction removed; balance returned.'); await this.load(); }
    catch (e) { this.say(errorText(e), true); }
  }
  /** Deduct from a plan now, before the visit (the appointment stays booked). */
  usePlan(a: Appointment) { this.planOnly.set(true); void this.askCompletion(a, true); }

  balanceDue(a: Appointment) {
    let due = Number(a.balance_due ?? a.price ?? 0);
    // In the complete dialog the outstanding amount follows the tax choice made there.
    if (a === this.pendingCompletion()) due = due - Number((a as any).tax_amount ?? 0) + this.compTaxAmount();
    return Number.isFinite(due) ? Math.max(0, Math.round(due * 100) / 100) : 0;
  }
  compTaxOn = false; compTaxRate: number | null = CUR.taxRate;
  compTaxAmount() { const a = this.pendingCompletion(); return a && this.compTaxOn ? Math.round(Number(a.price) * Math.max(0, Number(this.compTaxRate) || 0)) / 100 : 0; }
  compTaxChanged() {
    const x = this.pendingCompletion() as any; if (!x) return false;
    return this.compTaxOn !== !!x.tax_applied || (this.compTaxOn && Number(this.compTaxRate) !== Number(x.tax_rate));
  }
  onCompTax() { const a = this.pendingCompletion(); if (a) { this.completionPaymentAmount = this.coDue(a); if (this.coDue(a) > 0.005) this.collectOnCompletion = true; } }

  /** A membership already deducted at booking: checkout only collects what it left. */
  planHeld(a: Appointment) { return a.payment_status === 'prepaid' || !!a.plan_unit; }
  /** The plan checkout would deduct from: the one picked, or the fullest of the picked type. */
  coPlanRow(): CustomerPlan | null {
    const c = this.coPlan; if (!c) return null;
    const rows = this.plansByType(c.type);
    return (c.planId ? rows.find((p) => p.id === c.planId) : [...rows].sort((x, y) => +y.balance - +x.balance)[0]) ?? null;
  }
  /** Whether the picked membership is short for this visit (then it covers its share and money pays the rest). */
  heldCovered(a: Appointment) {
    return Math.max(0, Math.round((Number(a.price) + Number((a as any).tax_amount ?? 0) - Number(a.paid_amount ?? 0) - Number(a.balance_due ?? 0)) * 100) / 100);
  }
  coPartial(a: Appointment) { const p = this.coPlanRow(); return !!p && +p.balance < this.need(p, a); }
  /** What the picked membership pays of the service price (the same share the server works out). */
  coCovered(a: Appointment) {
    const p = this.coPlanRow(); if (!p) return 0;
    return membershipShare(Number(a.price), +p.balance, this.need(p, a));
  }
  /** Amount to collect at checkout: what is still due less what the picked membership pays. */
  coDue(a: Appointment) { return Math.max(0, Math.round((this.balanceDue(a) - this.coCovered(a)) * 100) / 100); }
  /** What would still be owed after the amount received: it has to be written off to complete. */
  coRest(a: Appointment) { return Math.max(0, Math.round((this.coDue(a) - (Number(this.completionPaymentAmount) || 0)) * 100) / 100); }
  pickPlan(type: 'hours' | 'rupees', planId?: number) {
    const a = this.pendingCompletion(); if (!a) return;
    const same = this.coPlan && this.coPlan.type === type && this.coPlan.planId === planId;
    this.coPlan = same ? null : { type, planId };
    this.completionPaymentAmount = this.coDue(a);
    this.coWaive = false;
  }
  isPicked(type: 'hours' | 'rupees', planId?: number) { return !!this.coPlan && this.coPlan.type === type && this.coPlan.planId === planId; }
  methodName(m: string) { return this.payMethods.find((x) => x.v === m)?.label ?? m; }
  coButton(a: Appointment) {
    const due = this.coDue(a), got = Math.min(Number(this.completionPaymentAmount) || 0, due), rest = this.coRest(a);
    if (due <= 0.005) return 'Complete';
    const parts = [got > 0.005 ? `collect ${CUR.sym}${got.toFixed(2)}${this.completionPaymentMethod ? ' by ' + this.methodName(this.completionPaymentMethod) : ''}` : '',
      rest > 0.005 && this.coWaive ? `write off ${CUR.sym}${rest.toFixed(2)}` : ''].filter(Boolean);
    return 'Complete · ' + (parts.join(' · ') || `collect ${CUR.sym}${due.toFixed(2)}`);
  }

  /** Checkout at completion: membership first, money for the rest, then an optional write-off. Nothing is left "for later". */
  async checkout(): Promise<void> {
    const a = this.pendingCompletion();
    if (!a) return;
    const due = this.coDue(a);
    const amount = due > 0.005 ? Math.round((Number(this.completionPaymentAmount) || 0) * 100) / 100 : 0;
    const rest = due > 0.005 ? this.coRest(a) : 0;
    const plan = this.coPlanRow();
    if (this.coPlan && !plan) { this.say('That membership has no balance left. Choose another one.', true); return; }
    if (amount < 0 || amount - due > 0.005) { this.say(`Enter an amount between 0 and ${CUR.sym}${due.toFixed(2)}.`, true); return; }
    if (amount > 0.005 && !this.completionPaymentMethod) { this.say('Choose how the customer paid: cash, UPI, card, bank or other.', true); return; }
    if (rest > 0.005 && !this.coWaive) {
      this.say(`${CUR.sym}${rest.toFixed(2)} is still due. Collect it, or tick “Write off” to waive it.`, true); return;
    }
    if (rest > 0.005 && this.coWaiveReason.trim().length < 2) { this.say('Give a short reason for the write-off.', true); return; }
    const lines = [
      plan ? `Membership: ${plan.name} pays ${CUR.sym}${this.coCovered(a).toFixed(2)}${this.coPartial(a) ? ' (all that is left)' : ''}` : '',
      amount > 0.005 ? `Collect ${CUR.sym}${amount.toFixed(2)} by ${this.methodName(this.completionPaymentMethod)}` : '',
      rest > 0.005 ? `Write off ${CUR.sym}${rest.toFixed(2)} (${this.coWaiveReason.trim()})` : '',
      due <= 0.005 && !plan ? 'Nothing left to collect.' : '',
    ].filter(Boolean).join(' · ');
    if (!(await this.confirm.ask(amount > 0.005 ? `Collect ${CUR.sym}${amount.toFixed(2)} and complete?` : 'Complete this appointment?',
      lines, 'Yes, complete', false))) return;
    try {
      if (a.status === 'booked' && this.compTaxChanged()) await this.saveTax(a, this.compTaxOn, this.compTaxRate);
      const body: Record<string, unknown> = { status: 'completed' };
      if (plan && this.coPlan) {
        body['plan_type'] = this.coPlan.type; body['plan_id'] = plan.id;
        if (this.coPartial(a)) body['partial'] = true;
        if (this.coPlan.type === 'hours' && this.deductHours != null && !this.coPartial(a)) body['deduct_amount'] = Number(this.deductHours);
      }
      if (amount > 0.005) { body['collect_amount'] = amount; body['collect_method'] = this.completionPaymentMethod; }
      if (rest > 0.005) { body['waive_amount'] = rest; body['waive_reason'] = this.coWaiveReason.trim(); }
      type R = { plan_deduction: { plan_name: string; amount: number; unit: 'hours' | 'rupees'; remaining_balance: number; balance_due?: number } | null;
        payment?: { id: number; receipt_number: string; balance_due: number } | null; waived?: number | null };
      const result = await this.api.patch<R>('/appointments/' + a.id + '/status', body);
      const d = result.plan_deduction, pay = result.payment;
      this.deductHours = null;
      this.say(['Appointment completed.', d ? `Deducted ${d.amount} ${d.unit} from ${d.plan_name} (${d.remaining_balance} left).` : '',
        pay ? `${CUR.sym}${amount.toFixed(2)} received by ${this.methodName(String(body['collect_method']))} (receipt ${pay.receipt_number}).` : '',
        result.waived ? `${CUR.sym}${result.waived.toFixed(2)} written off.` : ''].filter(Boolean).join(' '));
      this.receipt.set(this.receiptFor(a, d ? { ...d, balance_due: 0 } : null));
      const waLink = this.receipt() ? { label: 'Send WhatsApp receipt', href: this.receipt() } : undefined;
      this.done.show({
        title: 'Appointment completed', subtitle: pay ? 'Payment ' + pay.receipt_number : d ? d.plan_name : (a.service ?? ''),
        ...(pay ? { amount, amountLabel: 'received' } : {}),
        rows: [{ k: 'Customer', v: a.customer ?? '' }, { k: 'Service', v: a.service ?? '' },
          ...(d ? [{ k: 'Membership', v: `${d.amount} ${d.unit} from ${d.plan_name} · ${d.remaining_balance} left` }] : []),
          ...(pay ? [{ k: 'Paid by', v: this.methodName(String(body['collect_method'])) }] : []),
          ...(result.waived ? [{ k: 'Written off', v: CUR.sym + result.waived.toFixed(2) + ' · ' + String(body['waive_reason']) }] : []),
          { k: 'Balance due', v: CUR.sym + '0.00' }],
        ...(pay ? { pdf: () => this.api.download('/payments/' + pay.id + '/receipt'), fileName: 'receipt_' + pay.receipt_number + '.pdf' } : {}),
        link: waLink,
      });
      this.pendingCompletion.set(null);
      this.completionPlans.set([]);
      await this.load();
    } catch (e) {
      this.say(errorText(e), true);
    }
  }
  /** Save a changed tax choice on the appointment (only while booked) before completing or collecting. */
  private async saveTax(a: Appointment, on: boolean, rateIn: number | null) {
    const rate = Number(rateIn);
    if (on && (!Number.isFinite(rate) || rate < 0 || rate > 28)) throw new Error('Tax rate must be between 0% and 28%.');
    await this.api.put('/appointments/' + a.id, { customer_id: a.customer_id, therapist_id: a.therapist_id, service_id: a.service_id,
      start_at: a.start_at, duration_min: a.duration_min, notes: a.notes ?? null, apply_tax: on, ...(on ? { tax_rate: Math.round(rate * 100) / 100 } : {}) });
  }

  private async askCompletion(a: Appointment, planOnly = false) {
    this.planOnly.set(planOnly);
    this.msg.set('');
    const x = a as any; this.compTaxOn = !!x.tax_applied; this.compTaxRate = x.tax_applied ? +x.tax_rate : CUR.taxRate;
    this.pendingCompletion.set(a);
    const due = this.balanceDue(a);
    this.collectOnCompletion = due > 0.005;
    this.completionPaymentAmount = due;
    // the method chosen at booking comes first, then the customer's usual one; otherwise staff must pick
    this.completionPaymentMethod = a.pay_method ?? a.preferred_payment_method ?? '';
    this.coPlan = null; this.coWaive = false; this.coWaiveReason = ''; this.deductHours = null;
    this.pendingLoading.set(true);
    try {
      const customer = await this.api.get<Customer>('/customers/' + a.customer_id);
      this.completionPlans.set(customer.plans ?? []);
    } catch (e) {
      this.pendingCompletion.set(null);
      this.say(errorText(e), true);
    } finally {
      this.pendingLoading.set(false);
    }
  }

  plansByType(type: 'hours' | 'rupees') {
    const currentDate = today();
    return this.completionPlans().filter((p) => p.plan_type === type && !!p.paid_at && Number(p.balance) > 0
      && (!p.expires_on || p.expires_on >= currentDate));
  }

  availableBalance(type: 'hours' | 'rupees') {
    return this.plansByType(type).reduce((sum, p) => sum + Number(p.balance), 0);
  }

  deductHours: number | null = null;
  hoursNeeded(a: Appointment) { return Math.round((Number(a.duration_min) / 60) * 100) / 100; }
  pastEntry = false; pastDone = false; payNow = 'cash'; payAmount: number | null = null;
  discType: 'none' | 'amount' | 'percent' = 'none'; discValue: number | null = null;
  taxOn = false; taxRate: number | null = CUR.taxRate;
  taxAmount() { return this.taxOn ? Math.round(this.finalPrice() * Math.max(0, Number(this.taxRate) || 0)) / 100 : 0; }
  /** The popup after a new booking: who, what, when, what was charged and how it was paid. */
  private bookingRecap(d: { amount: number; unit: string; plan_name: string; remaining_balance: number } | null | undefined,
      payment: { id: number; receipt_number: string; balance_due: number } | null | undefined, collected: number, method: string): DoneSpec {
    const svc = this.services().find((x) => x.id === this.f.service_id);
    const th = this.therapists().find((x) => x.id === this.f.therapist_id);
    const price = this.finalPrice(), list = this.listPrice();
    const [date, time] = (this.f.start_at || '').split('T');
    const when = date ? new Date(date + 'T' + (time || '00:00')).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    const rows: { k: string; v: string }[] = [
      { k: 'Customer', v: this.picked()?.name ?? '' },
      ...(this.picked()?.phone ? [{ k: 'Phone', v: this.picked()!.phone }] : []),
      { k: 'Service', v: `${svc?.name ?? ''} · ${this.duration()} min` },
      { k: 'Therapist', v: th?.name ?? '' },
      { k: 'When', v: when },
      { k: 'Price', v: CUR.sym + price.toLocaleString(CUR.locale, { minimumFractionDigits: 2 }) + (list > price ? ` (${CUR.sym}${(list - price).toLocaleString(CUR.locale)} off)` : '') },
      ...(this.taxAmount() ? [{ k: `${CUR.taxLabel} (${+(Number(this.taxRate) || 0)}%)`, v: CUR.sym + this.taxAmount().toLocaleString(CUR.locale, { minimumFractionDigits: 2 }) }] : []),
    ];
    if (payment) rows.push({ k: 'Paid by', v: ({ upi: 'UPI', cash: 'Cash', card: 'Card', bank_transfer: 'Bank transfer', other: 'Other' } as Record<string, string>)[method] ?? method }, { k: 'Balance due', v: CUR.sym + Number(payment.balance_due).toLocaleString(CUR.locale, { minimumFractionDigits: 2 }) });
    const unit = (n: number) => d?.unit === 'hours' ? `${n} hrs` : CUR.sym + n.toLocaleString('en-IN');
    if (d) {
      const sess = this.autoHours();
      const short = d.unit === 'hours' && Math.abs(Number(d.amount) - sess) > 0.005;
      rows.push({ k: 'From membership', v: `${unit(d.amount)} · ${d.plan_name}` + (short ? ` (session is ${sess} hrs)` : '') }, { k: 'Membership left', v: unit(d.remaining_balance) });
    }
    if (!payment && !d && this.pastDone) rows.push({ k: 'Payment', v: 'Not collected yet' });
    const completed = this.pastDone;
    return {
      title: completed ? 'Visit completed' : 'Appointment booked',
      subtitle: payment ? 'Payment ' + payment.receipt_number : undefined,
      ...(payment ? { amount: collected, amountLabel: 'received' } : {}),
      rows,
      ...(completed && this.picked()?.phone ? { link: { label: 'Send WhatsApp receipt', href: this.waT.link(this.picked()!.phone, 'receipt', {
        name: this.picked()!.name, service: svc?.name ?? '', spa: this.auth.spaName() ?? 'us',
        used: d ? ` ${d.unit === 'hours' ? d.amount + ' hrs' : CUR.sym + d.amount} used from your membership, ${d.remaining_balance} ${d.unit === 'hours' ? 'hrs' : ''} left.` : '',
        due: payment ? (Number(payment.balance_due) > 0 ? ` Balance to pay: ${CUR.sym}${payment.balance_due}.` : ` Paid: ${CUR.sym}${collected}.`) : '',
        left: d ? `${d.remaining_balance} ${d.unit === 'hours' ? 'hrs' : ''}`.trim() : '' }) } } : {}),
      ...(payment ? { pdf: () => this.api.download('/payments/' + payment.id + '/receipt'), fileName: 'receipt_' + payment.receipt_number + '.pdf' } : {}),
    };
  }
  /** One line that reads back the booking as it stands, shown beside the Book button. */
  bookingSummary(): string {
    const who = this.picked()?.name;
    const svc = this.services().find((x) => x.id === this.f.service_id);
    const th = this.therapists().find((x) => x.id === this.f.therapist_id);
    const when = this.f.start_at ? this.f.start_at.replace('T', ' ').slice(0, 16) : '';
    const parts = [who, svc?.name, th?.name, when].filter(Boolean) as string[];
    if (!parts.length) return 'Choose a customer, service and time';
    return parts.join(' · ') + (svc ? ` · ${CUR.sym}${this.finalPrice()}` : '');
  }
  listPrice() { const v = this.f.price; return v !== null && String(v) !== '' ? Number(v) : Number(this.services().find((x) => x.id === this.f.service_id)?.price ?? 0); }
  finalPrice() {
    const b = this.listPrice(), v = Number(this.discValue) || 0;
    return Math.max(0, Math.round((b - Math.min(b, this.discType === 'percent' ? b * Math.min(v, 100) / 100 : v)) * 100) / 100);
  }
  rupeesNeeded(a: Appointment) { return Math.round(Number(a.price) * 100) / 100; }

  canDeduct(type: 'hours' | 'rupees', a: Appointment) {
    const required = type === 'hours' ? Number(this.deductHours ?? this.hoursNeeded(a)) : this.rupeesNeeded(a);
    if (!(required > 0)) return false;
    return this.plansByType(type).some((p) => Number(p.balance) >= required);
  }

  maxBal(type: 'hours' | 'rupees') { return Math.max(0, ...this.plansByType(type).map((p) => Number(p.balance))); }
  unpaidPlans() { return this.completionPlans().filter((p) => Number(p.balance) > 0 && !p.paid_at); }
  expiredPlans() { const d = today(); return this.completionPlans().filter((p) => Number(p.balance) > 0 && p.expires_on && p.expires_on < d); }
  receipt = signal('');
  bookPreview() {
    const t = this.bookPlan as 'hours' | 'rupees';
    const chosen = this.activePlans().find((p) => p.id === this.bookPlanId);
    // one membership pays a visit: the chosen one, else the biggest balance of that kind
    const bal = chosen ? Number(chosen.balance) : Math.max(0, ...this.activePlans().filter((p) => p.plan_type === t).map((p) => Number(p.balance)));
    const price = this.finalPrice();
    const need = t === 'hours' ? Number(this.bookHours || this.autoHours()) : price;
    if (bal >= need) {
      return { text: t === 'hours' ? `Will deduct ${need} hrs · ${+(bal - need).toFixed(2)} hrs left after` : `${CUR.sym}${bal.toLocaleString('en-IN')} available`, short: false, due: 0 };
    }
    const unit = t === 'hours' ? 'hrs' : '';
    const covered = need > 0 ? Math.round(price * bal / need * 100) / 100 : 0;
    const due = Math.max(0, Math.round((price - covered) * 100) / 100);
    return { text: `Membership covers ${t === 'hours' ? bal + ' ' + unit : CUR.sym + bal.toLocaleString('en-IN')} (${CUR.sym}${covered.toLocaleString('en-IN')}). Customer pays the remaining ${CUR.sym}${due.toLocaleString('en-IN')} by cash, UPI or card${this.pastDone ? ' now' : ' when the visit is completed'}.`,
      short: bal > 0, due };
  }
  /** What the payment box starts with: the whole price, or just the part the membership cannot cover. */
  payDefault() { return Math.round(((this.bookPlan && this.bookPreview().short ? this.bookPreview().due : this.finalPrice()) + this.taxAmount()) * 100) / 100; }
  thanks(a: Appointment) {
    const x = a as any;
    const used = x.plan_name ? ` ${x.plan_unit === 'hours' ? x.plan_deducted + ' hrs' : CUR.sym + x.plan_deducted} used from your ${x.plan_name} membership.` : '';
    const due = Number(a.balance_due || 0) > 0 ? ` Balance to pay: ${CUR.sym}${a.balance_due}.` : Number(a.paid_amount || 0) > 0 ? ` Paid: ${CUR.sym}${a.paid_amount}.` : '';
    return this.waT.link(a.phone, 'receipt', { name: a.customer, service: a.service, spa: this.auth.spaName() ?? 'us', used, due, left: '' });
  }
  async receiptPdf(a: Appointment) {
    try {
      const res = await this.api.download(`/appointments/${a.id}/receipt`);
      const url = URL.createObjectURL(res.blob); const link = document.createElement('a'); link.href = url;
      link.download = res.name || `receipt_${a.id}.pdf`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { this.say(errorText(e), true); }
  }
  private receiptFor(a: Appointment, d: { amount: number; unit: string; remaining_balance: number; balance_due?: number } | null) {
    const used = d ? ` ${d.unit === 'hours' ? d.amount + ' hrs' : CUR.sym + d.amount} used from your membership, ${d.unit === 'hours' ? d.remaining_balance + ' hrs' : CUR.sym + d.remaining_balance} left.` : '';
    const due = d?.balance_due ? ` Balance to pay: ${CUR.sym}${d.balance_due}.` : '';
    return this.waT.link(a.phone, 'receipt', { name: a.customer, service: a.service, spa: this.auth.spaName() ?? 'us', used, due,
      left: d ? (d.unit === 'hours' ? d.remaining_balance + ' hrs' : CUR.sym + d.remaining_balance) : '' });
  }

  need(p: CustomerPlan, a: Appointment) {
    return p.plan_type === 'hours' ? Number(this.deductHours ?? this.hoursNeeded(a)) : this.rupeesNeeded(a);
  }
  max0(n: number) { return Math.max(0, n); }
  async completeWith(type: 'hours' | 'rupees' | null, partial = false, planId?: number): Promise<void> {
    const a = this.pendingCompletion();
    if (!a) return;
    const warn = type && this.unpaidPlans().some((p) => p.plan_type === type) ? 'Note: a membership payment is still pending.' : '';
    const what = partial ? `Use the ${type} left on the membership and collect the rest?` : type ? `Deduct from the ${type} membership?` : 'Complete without using a membership?';
    const due = this.balanceDue(a);
    const collectPayment = type === null && this.collectOnCompletion && due > 0.005;
    if (collectPayment) {
      const amount = Number(this.completionPaymentAmount);
      if (!(amount > 0) || amount - due > 0.005) {
        this.say('Enter an amount greater than zero and no more than the outstanding balance.', true); return;
      }
    }
    if (!(await this.confirm.ask(collectPayment ? 'Complete appointment and collect payment?' : what,
      collectPayment ? 'Payment method: ' + this.completionPaymentMethod : warn, 'Yes, continue', false))) return;
    if (type && !partial && !this.canDeduct(type, a)) return;
    try {
      if (a.status === 'booked' && this.compTaxChanged()) await this.saveTax(a, this.compTaxOn, this.compTaxRate);
      type D = { plan_deduction: { plan_name: string; amount: number; unit: 'hours' | 'rupees'; remaining_balance: number; balance_due?: number } | null; payment?: { id: number; receipt_number: string; balance_due: number } | null };
      const extra = { ...(type === 'hours' && this.deductHours != null && !partial ? { deduct_amount: Number(this.deductHours) } : {}), ...(partial ? { partial: true } : {}), ...(planId ? { plan_id: planId } : {}),
        ...(collectPayment ? { collect_amount: Number(this.completionPaymentAmount), collect_method: this.completionPaymentMethod } : {}) };
      const result = this.planOnly()
        ? await this.api.post<D>('/appointments/' + a.id + '/plan', { status: 'booked', plan_type: type, ...extra })
        : await this.api.patch<D>('/appointments/' + a.id + '/status', { status: 'completed', ...(type ? { plan_type: type } : {}), ...extra });
      this.deductHours = null;
      const d = result.plan_deduction;
      this.say((d
        ? (this.planOnly() ? 'Paid from plan. Deducted ' : 'Completed. Deducted ') + d.amount.toFixed(2) + ' ' + d.unit + ' from ' + d.plan_name + '; remaining balance ' + d.remaining_balance.toFixed(2) + '.'
        : result.payment ? 'Appointment completed and payment ' + result.payment.receipt_number + ' recorded · ' + CUR.sym + Number(this.completionPaymentAmount).toFixed(2) + ' via ' + this.completionPaymentMethod + '.'
        : 'Appointment completed without prepaid-plan deduction.') + (d?.balance_due ? ` Collect ${CUR.sym}${d.balance_due} for the rest.` : ''));
      this.receipt.set(this.planOnly() ? '' : this.receiptFor(a, d));
      const waLink = this.receipt() ? { label: 'Send WhatsApp receipt', href: this.receipt() } : undefined;
      if (result.payment) {
        const pay = result.payment;
        this.done.show({
          title: 'Appointment completed', subtitle: 'Payment ' + pay.receipt_number, amount: Number(this.completionPaymentAmount), amountLabel: 'received',
          rows: [{ k: 'Customer', v: a.customer ?? '' }, { k: 'Service', v: a.service ?? '' }, { k: 'Paid by', v: this.completionPaymentMethod.replace('_', ' ') },
            { k: 'Balance due', v: CUR.sym + Number(pay.balance_due).toFixed(2) }],
          pdf: () => this.api.download('/payments/' + pay.id + '/receipt'), fileName: 'receipt_' + pay.receipt_number + '.pdf', link: waLink,
        });
      } else if (d) {
        this.done.show({
          title: this.planOnly() ? 'Paid from membership' : 'Appointment completed', subtitle: d.plan_name,
          rows: [{ k: 'Customer', v: a.customer ?? '' }, { k: 'Service', v: a.service ?? '' },
            { k: 'Deducted', v: d.amount.toFixed(2) + ' ' + d.unit }, { k: 'Membership balance left', v: d.remaining_balance.toFixed(2) + ' ' + d.unit },
            ...(d.balance_due ? [{ k: 'Still to collect', v: CUR.sym + d.balance_due }] : [])],
          link: waLink,
        });
      }
      this.pendingCompletion.set(null);
      this.completionPlans.set([]);
      await this.load();
    } catch (e) {
      if (!partial && type && isShortBalance(e)
          && await this.confirm.ask(shortBalanceTitle(e), 'The membership covers what it can; the customer pays the rest.', 'Use what is left', false)) {
        return this.completeWith(type, true, planId);
      }
      this.say(errorText(e), true);
    }
  }

  cancelCompletion() {
    this.pendingCompletion.set(null);
    this.completionPlans.set([]);
    this.msg.set('');
  }

  private say(t: string, err = false) { this.msg.set(t); this.isErr.set(err); }
}
