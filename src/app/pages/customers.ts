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
type PastRow = { used_on: string; amount: number | null; note: string; time: string; therapist_id: number | null; service_id: number | null };
type PastVisitDraft = { on_date: string; time: string; therapist_id: number | null; service_id: number | null; duration_min: number | null; price: number | null; notes: string };
type Hist = { id: number; created_at: string; plan: string; service: string; amount: number; unit: string; covered: number | null; reversed_at: string | null; done_by: string | null };
@Component({
  selector: 'app-customers', imports: [DtPipe, RouterLink, DurationPipe, FormsModule, DecimalPipe],
  styles: [`
    /* Pro customer workspace refinements */
    .customer-list{gap:10px}
    .profile-grid{gap:12px}
    .profile-fact{border:1px solid var(--line);border-radius:12px;background:var(--surface-raised)}
    .profile-fact span{letter-spacing:.05em}
    .profile-fact strong{font-size:15px;line-height:1.45}
    @media(max-width:520px){.customer-list{grid-template-columns:1fr}.customer-list>button{margin-top:0!important}}

    .customer-list{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center}
    .customer-pager{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap}
    .profile-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
    .profile-fact{background:var(--bg);border-radius:10px;padding:12px}
    .profile-fact span{display:block;color:var(--mut);font-size:11px;text-transform:uppercase;font-weight:650}
    .profile-fact strong{display:block;margin-top:4px;word-break:break-word}
  `],
  template: `
  <div class="card"><div class="page-head"><div><h1>Customers</h1><p>Customer records, visit history and prepaid wallets.</p></div>
      <span class="badge">{{ total() }} customers</span></div>
    <div class="customer-list"><div><label>Search name or phone</label>
      <input [ngModel]="q" (ngModelChange)="search($event)" placeholder="Type a name or phone number"></div>
      <button class="s" style="margin-top:22px" (click)="clearSearch()">Clear</button></div>
    <div class="wrap"><table><tr><th>Name</th><th>Phone</th><th>Membership left</th><th>Since</th><th></th></tr>
    @for (c of list(); track c.id) {
      <tr><td>{{ c.name }}</td><td>{{ c.phone }}</td><td>@if ($any(c).hours_left || $any(c).rupees_left) { <button class="s" title="View / edit membership" (click)="openPlans(c.id)">
          {{ $any(c).hours_left ? (+$any(c).hours_left) + ' hrs' : '' }}{{ $any(c).hours_left && $any(c).rupees_left ? ' · ' : '' }}{{ $any(c).rupees_left ? '₹' + (+$any(c).rupees_left) : '' }}</button> } @else { <small>—</small> }</td><td>{{ c.created_at | dt: 'd' }}</td>
        <td style="white-space:nowrap"><button class="p" [disabled]="bookingCustomerId() === c.id" (click)="bookFromList(c.id)">{{ bookingCustomerId() === c.id ? 'Opening…' : 'Book' }}</button>
          <button class="s" (click)="open(c.id)">History</button>
          <button class="s" (click)="editFromList(c.id)">Edit</button>
          @if (c.phone) { <a [href]="wa(c.phone, c.name)" target="_blank" rel="noopener"><button class="s" title="WhatsApp">WhatsApp</button></a> }</td></tr>
    } @empty { <tr><td colspan="5">No customers found. Try another name or phone number.</td></tr> }</table></div>
    <div class="customer-pager"><small>Showing {{ list().length ? (page()-1)*pageSize()+1 : 0 }}–{{ (page()-1)*pageSize()+list().length }} of {{ total() }}</small>
      <div style="display:flex;gap:8px"><button class="s" [disabled]="page()<=1" (click)="changePage(-1)">Previous</button>
        <button class="s" [disabled]="page()*pageSize()>=total()" (click)="changePage(1)">Next</button></div></div>
    @if (err()) { <div class="msg err">{{ err() }}</div> }
  </div>
  @if (sel(); as c) {
    <div class="card">@if (form) {
        <h2>Edit customer details · {{ c.name }}</h2>
        <div class="grid">
          <div><label>Name *</label><input [(ngModel)]="form.name"></div>
          <div><label>Phone *</label><input [(ngModel)]="form.phone"></div>
          <div><label>Email</label><input [(ngModel)]="form.email"></div>
          <div><label>Gender</label><select [(ngModel)]="form.gender"><option value="">-</option><option>Female</option><option>Male</option><option>Other</option></select></div>
          <div><label>Date of birth</label><input type="date" [(ngModel)]="form.dob"></div>
          <div><label>Address</label><input [(ngModel)]="form.address"></div>
          <div><label>Preferred payment method (optional)</label><select [(ngModel)]="form.preferred_payment_method">
            <option value="">No preference</option><option value="cash">Cash</option><option value="upi">UPI</option>
            <option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></div>
        </div>
        <label>Notes</label><textarea rows="2" [(ngModel)]="form.notes"></textarea>
        <button class="p" (click)="save(c.id)">Save changes</button>
        <button class="s" style="margin-left:8px" (click)="form = null">Cancel</button>
        @if (formErr()) { <div class="msg err">{{ formErr() }}</div> }
      } @else {
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <h2 style="margin:0;flex:1">{{ c.name }}</h2>
          <a [routerLink]="['/appointments']" [queryParams]="bookingParams(c)"><button class="p" style="margin:0">Book appointment</button></a>
          <button class="s" (click)="startEdit(c)">Edit customer details</button>
          @if (auth.isAdmin()) { <a [href]="'/audit?ref=customer:' + c.id"><button class="s">Change history</button></a> }
        </div>
        <div class="profile-grid">
          <div class="profile-fact"><span>Phone</span><strong>{{ c.phone }}</strong></div>
          <div class="profile-fact"><span>Email</span><strong>{{ c.email || '—' }}</strong></div>
          <div class="profile-fact"><span>Preferred payment</span><strong>{{ methodName(c.preferred_payment_method) }}</strong></div>
          <div class="profile-fact"><span>Customer since</span><strong>{{ c.created_at | dt: 'd' }}</strong></div>
        </div>
        @if (c.notes) { <p>{{ c.notes }}</p> }
      }
      <h3>Membership balance</h3>
      <div class="grid" style="margin-bottom:12px">
        <div><label>Hours available</label><h2>{{ availableBalance(c, 'hours') | number: '1.2-2' }} hrs</h2></div>
        <div><label>Rupees available</label><h2>Rs {{ availableBalance(c, 'rupees') | number: '1.2-2' }}</h2></div>
      </div>
      <h3>Membership plans</h3>
      <div class="wrap" id="cust-plans"><table><tr><th>Plan</th><th>Unit</th><th>Purchased</th><th>Used</th><th>Balance</th><th>Expires</th><th>Status</th><th>Payment</th>@if (auth.isAdmin()) {<th></th>}</tr>
        @for (p of (c.plans ?? []); track p.id) {
          <tr><td>{{ p.name }}</td><td>{{ p.plan_type === 'hours' ? 'Hours' : 'Rupees' }}</td>
            <td>{{ p.purchased_amount | number: '1.2-2' }}</td>
            <td>{{ p.used_amount | number: '1.2-2' }}</td>
            <td><strong>{{ p.balance | number: '1.2-2' }}</strong></td><td>{{ (p.expires_on | dt) || 'Never' }}</td>
            <td>{{ planStatus(p) }}@if (+p.balance > 0 && ((p.plan_type === 'hours' && +p.balance <= 2) || +p.balance / +p.purchased_amount <= 0.2)) {
              <span class="badge" style="background:var(--gold-soft);color:var(--gold);margin-left:4px">Low</span> }</td>
            <td>@if (p.paid_at) { <span class="badge" style="background:var(--ok-soft);color:var(--ok)">Paid</span> <button class="s" style="margin-left:6px" (click)="planReceipt(c.id, p.id)">Receipt</button> }
              @else { <span class="badge" style="background:var(--gold-soft);color:var(--gold)">Pending{{ p.price_paid ? ' · ₹' + (+p.price_paid).toLocaleString('en-IN') : '' }}</span>
                @if (true) { <select style="width:auto;min-height:30px;padding:2px 26px 2px 8px;margin-left:6px" [(ngModel)]="markVia"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank</option><option value="other">Other</option></select><button class="s" style="margin-left:6px" (click)="markPaid(c.id, p.id)">Mark paid</button> } }
              @for (x of p.pending_topups ?? []; track x.id) {
                <div style="margin-top:4px"><span class="badge" style="background:var(--gold-soft);color:var(--gold)">Top-up pending{{ x.price_paid ? ' · ₹' + (+x.price_paid).toLocaleString('en-IN') : '' }}</span>
                @if (true) { <select style="width:auto;min-height:30px;padding:2px 26px 2px 8px;margin-left:6px" [(ngModel)]="markVia"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank</option><option value="other">Other</option></select><button class="s" style="margin-left:6px" (click)="markTopupPaid(c.id, x.id, p.id)">Mark paid</button> }</div> }</td>
            @if (auth.isAdmin()) { <td style="white-space:nowrap"><button class="s" (click)="startPlan(p, 'topup')">Top up</button>
              <button class="s" (click)="startPlan(p, 'edit')">Edit</button><button class="s" (click)="startPlan(p, 'past')">+ Past visits</button><button class="s" style="color:var(--bad,#c33)" (click)="removePlan(c.id, p)">Remove</button></td> }</tr>
          @if (planEdit?.id === p.id) {
            <tr class="detail"><td colspan="8">
              @if (planEdit!.mode === 'topup') {
                <div class="row">
                  <div><label>Add {{ p.plan_type === 'hours' ? 'hours' : 'rupees' }} to "{{ p.name }}"</label>
                    <input type="number" min="0.01" step="0.01" [(ngModel)]="planEdit!.amount"></div>
                  <div><label>Cost (Rs, optional)</label>
                    <input type="number" min="0" step="0.01" [(ngModel)]="planEdit!.price_paid" [placeholder]="p.plan_type === 'rupees' ? 'same as amount' : ''"></div>
                  <div style="flex:0 0 auto"><label>Payment</label><select [(ngModel)]="planEdit!.paid"><option value="cash">Paid · Cash</option><option value="upi">Paid · UPI</option><option value="card">Paid · Card</option><option value="bank_transfer">Paid · Bank transfer</option><option value="other">Paid · Other</option><option value="pending">Pending (pay later)</option></select></div>
                  <div><label>Note (optional)</label><input [(ngModel)]="planEdit!.note" placeholder="e.g. paid by UPI"></div>
                </div>
                <small>New balance: {{ (+p.balance + +(planEdit!.amount || 0)) | number: '1.2-2' }}</small>
              } @else if (planEdit!.mode === 'past') {
                <p style="margin:0 0 6px"><b>Earlier visits on "{{ p.name }}"</b> <small>taken before this app · each lowers the balance ({{ +p.balance }} left)</small></p>
                @for (x of pastRows; track $index) {
                  <div class="row" style="align-items:flex-end">
                    <div style="flex:0 0 150px"><label>Visit date</label><input type="date" [max]="todayStr" [(ngModel)]="x.used_on"></div>
                    <div style="flex:0 0 110px"><label>Time</label><input type="time" [(ngModel)]="x.time"></div>
                    <div><label>Therapist</label><select [(ngModel)]="x.therapist_id"><option [ngValue]="null">—</option>@for (t of thList(); track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }</select></div>
                    <div><label>Service</label><select [(ngModel)]="x.service_id"><option [ngValue]="null">—</option>@for (v of svList(); track v.id) { <option [ngValue]="v.id">{{ v.name }} · {{ v.duration_min }} min</option> }</select></div>
                    <div style="flex:0 0 120px"><label>{{ p.plan_type === 'hours' ? 'Hours used' : 'Rs used' }}</label><input type="number" min="0.25" step="0.25" [(ngModel)]="x.amount"></div>
                    <div><label>Note</label><input [(ngModel)]="x.note"></div>
                    <div style="flex:0 0 auto"><button class="s" (click)="pastRows.splice($index, 1)">✕</button></div>
                  </div>
                }
                <button class="s" (click)="pastRows.push({ used_on: '', amount: null, note: '', time: '10:00', therapist_id: null, service_id: null })">+ Add another visit</button>
                <small style="margin-left:8px">Total {{ pastTotal(pastRows) }} · left after {{ +p.balance - pastTotal(pastRows) | number: '1.0-2' }}</small><br>
              } @else {
                <div class="row">
                  <div><label>Purchased on</label><input type="date" [max]="todayStr" [(ngModel)]="planEdit!.purchased_on"></div>
                  <div><label>Plan name</label><input [(ngModel)]="planEdit!.name"></div>
                  <div><label>Adjust balance left — lower it to reduce ({{ p.plan_type === 'hours' ? 'hours' : 'Rs' }})</label><input type="number" min="0" step="0.25" [(ngModel)]="planEdit!.balance"></div>
                  <div><label>Expiry date (blank = never)</label><input type="date" [(ngModel)]="planEdit!.expires_on"></div>
                  <div><label>Notes</label><input [(ngModel)]="planEdit!.notes"></div>
                </div>
              }
              <button class="p" (click)="planEdit!.mode === 'past' ? savePast(c.id, p.id) : savePlan(c.id)">{{ planEdit!.mode === 'topup' ? 'Add top-up' : planEdit!.mode === 'past' ? 'Save visits' : 'Save plan' }}</button>
              <button class="s" style="margin-left:8px" (click)="planEdit = null">Cancel</button>
            </td></tr>
          }
        } @empty { <tr><td colspan="8">No membership plans yet.</td></tr> }
      </table></div>
      @if (auth.isAdmin()) {
        <details class="sec" [open]="oldOpen" (toggle)="oldOpen = $any($event.target).open; oldOpen && loadLists()"><summary>+ Add a membership from old records <small>bought before using the app, with the visits already taken</small></summary>
          <div class="row">
            <div style="flex:2"><label>Membership plan</label><select [(ngModel)]="old.package_id">
              <option [ngValue]="null">Other (type it below)</option>
              @for (k of packages(); track k.id) { <option [ngValue]="k.id">{{ pkgLabel(k) }}</option> }</select></div>
            @if (!old.package_id) {
              <div><label>Name</label><input [(ngModel)]="old.name" placeholder="e.g. Gold 10 hrs"></div>
              <div style="flex:0 0 110px"><label>Type</label><select [(ngModel)]="old.plan_type"><option value="hours">Hours</option><option value="rupees">Rupees</option></select></div>
            }
            <div style="flex:0 0 120px"><label>{{ old.plan_type === 'rupees' && !old.package_id ? 'Rs bought' : 'Hours bought' }}{{ old.package_id ? ' (blank = plan)' : '' }}</label><input type="number" min="0.25" step="0.25" [(ngModel)]="old.purchased_amount"></div>
          </div>
          <div class="row">
            <div><label>Purchased on *</label><input type="date" [max]="todayStr" [(ngModel)]="old.purchased_on"></div>
            <div><label>Expires on {{ old.package_id ? '(blank = plan validity)' : '(blank = never)' }}</label><input type="date" [(ngModel)]="old.expires_on"></div>
            <div><label>Price paid (Rs)</label><input type="number" min="0" [(ngModel)]="old.price_paid" [placeholder]="old.package_id ? 'blank = plan price' : ''"></div>
            <div style="flex:0 0 170px"><label>Payment</label><select [(ngModel)]="old.paid"><option value="cash">Paid · Cash</option><option value="upi">Paid · UPI</option><option value="card">Paid · Card</option><option value="bank_transfer">Paid · Bank</option><option value="other">Paid · Other</option><option value="pending">Pending</option></select></div>
          </div>
          <p style="margin:8px 0 4px"><b>Visits already taken</b> <small>add each visit with its date, or just a total below</small></p>
          @for (x of old.sessions; track $index) {
            <div class="row" style="align-items:flex-end">
              <div style="flex:0 0 150px"><label>Visit date</label><input type="date" [max]="todayStr" [(ngModel)]="x.used_on"></div>
                    <div style="flex:0 0 110px"><label>Time</label><input type="time" [(ngModel)]="x.time"></div>
                    <div><label>Therapist</label><select [(ngModel)]="x.therapist_id"><option [ngValue]="null">—</option>@for (t of thList(); track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }</select></div>
                    <div><label>Service</label><select [(ngModel)]="x.service_id"><option [ngValue]="null">—</option>@for (v of svList(); track v.id) { <option [ngValue]="v.id">{{ v.name }} · {{ v.duration_min }} min</option> }</select></div>
              <div style="flex:0 0 120px"><label>Used</label><input type="number" min="0.25" step="0.25" [(ngModel)]="x.amount"></div>
              <div><label>Note</label><input [(ngModel)]="x.note"></div>
              <div style="flex:0 0 auto"><button class="s" (click)="old.sessions.splice($index, 1)">✕</button></div>
            </div>
          }
          <button class="s" (click)="old.sessions.push({ used_on: '', amount: null, note: '', time: '10:00', therapist_id: null, service_id: null })">+ Add a visit</button>
          <div class="row" style="margin-top:6px"><div style="flex:0 0 220px"><label>Or total used (no dates)</label><input type="number" min="0" step="0.25" [(ngModel)]="old.used_before"></div></div>
          <small>Used in total: {{ pastTotal(old.sessions) + (+(old.used_before ?? 0) || 0) }}</small><br>
          <button class="p" (click)="saveOld(c.id)">Save old membership</button>
        </details>
      }
      <h4>Assign a membership</h4>
      @if (packages().length) {
        <div class="row" style="align-items:flex-end">
          <div style="flex:2"><label>Membership plan</label><select [(ngModel)]="assign.package_id">
            <option [ngValue]="null">Choose a membership…</option>
            @for (k of packages(); track k.id) { @if (k.is_active) { <option [ngValue]="k.id">{{ pkgLabel(k) }}</option> } }</select></div>
          <div style="flex:0 0 190px"><label>Payment</label><select [(ngModel)]="assign.paid"><option value="cash">Paid · Cash</option><option value="upi">Paid · UPI</option><option value="card">Paid · Card</option><option value="bank_transfer">Paid · Bank transfer</option><option value="other">Paid · Other</option><option value="pending">Pending (pay later)</option></select></div>
          <div style="flex:0 0 auto"><button class="p" style="margin:0" (click)="assignPlan(c.id)" [disabled]="!assign.package_id">Assign membership</button></div>
        </div>
      } @else { <small>No membership plans yet. {{ auth.isAdmin() ? 'Add them in the Membership Plans tab.' : 'Ask an admin to add them.' }}</small> }
      @if (planMsg()) { <div class="msg" [class.err]="planErr()">{{ planMsg() }}</div> }
      <details class="sec" (toggle)="$any($event.target).open && !hist() && loadHist(c.id)"><summary>Membership usage history</summary>
      <h3 style="margin-top:6px">
        <button class="s" (click)="loadHist(c.id)">Refresh</button>
        @if (hist()?.length) { <button class="s" (click)="exportHist(c.name, 'pdf')">PDF</button><button class="s" (click)="exportHist(c.name, 'xlsx')">Excel</button> }</h3>
      @if (hist(); as h) {
        <div class="wrap"><table><tr><th>Date</th><th>Plan</th><th>Service</th><th class="num">Used</th><th>Status</th><th>By</th></tr>
          @for (r of h; track r.id) { <tr><td>{{ $any(r).start_at | dt }}</td><td>{{ r.plan }}</td><td>{{ r.service }}</td>
            <td class="num">{{ r.unit === 'hours' ? r.amount + ' hrs' : '₹' + r.amount }}</td><td>{{ r.reversed_at ? 'Returned' : r.covered != null ? 'Part-paid' : 'Used' }}</td><td>{{ r.done_by || '—' }}</td></tr>
          } @empty { <tr><td colspan="6">No deductions yet.</td></tr> }</table></div>
      }
      </details>

      <h3>Payment history</h3>
      <div class="wrap"><table><tr><th>Receipt</th><th>Received</th><th>For</th><th>Method</th><th class="num">Received</th><th class="num">Refunded</th><th></th></tr>
        @for (p of (c.payments ?? []); track p.id) {
          <tr><td>{{ p.invoice_number || ('SP-' + p.id.toString().padStart(6,'0')) }}</td><td>{{ when(p.received_at) }}</td>
            <td>{{ p.invoice_number || ('Visit #' + p.appointment_id) }}</td><td>{{ methodName(p.method) }}</td>
            <td class="num">{{ p.amount | number:'1.2-2' }}</td><td class="num">{{ p.refunded_amount | number:'1.2-2' }}</td>
            <td style="white-space:nowrap"><button class="s" (click)="receipt(p)">Download</button>
              <button class="s" (click)="receipt(p, 'share')">Share PDF</button></td></tr>
        }
        @for (m of ($any(c).plan_payments ?? []); track m.receipt_kind + '-' + m.id) {
          <tr><td>{{ m.receipt_kind === 'topup' ? 'TOP-' : 'MEM-' }}{{ m.id.toString().padStart(6,'0') }}</td><td>{{ (m.paid_at || m.created_at) | dt }}</td>
            <td>{{ m.receipt_kind === 'topup' ? 'Top-up: ' : 'Membership: ' }}{{ m.name }}{{ m.imported ? ' (old records)' : '' }}</td>
            <td>{{ m.payment_method ? methodName(m.payment_method) : 'Pending' }}</td>
            <td class="num">{{ m.paid_at ? (+m.price_paid | number:'1.2-2') : '—' }}@if (!m.paid_at) { <br><small>₹{{ +m.price_paid }} due</small> }</td><td class="num">—</td>
            <td>@if (m.paid_at) {
              <div class="row" style="gap:4px;flex-wrap:wrap">
                <button class="s" (click)="planReceipt(c.id, m.plan_id || m.id, m.receipt_kind, 'download', m.id)">Download</button>
                <button class="s" (click)="planReceipt(c.id, m.plan_id || m.id, m.receipt_kind, 'preview', m.id)">Preview</button>
                <button class="s" (click)="planReceipt(c.id, m.plan_id || m.id, m.receipt_kind, 'print', m.id)">Print</button>
                <button class="s" (click)="planReceipt(c.id, m.plan_id || m.id, m.receipt_kind, 'share', m.id)">Share</button>
              </div>
            }</td></tr>
        }
        @if (!(c.payments ?? []).length && !($any(c).plan_payments ?? []).length) { <tr><td colspan="7">No payment records yet.</td></tr> }
      </table></div>
      <details class="sec">
      <summary>Past history · {{ (c.appointments ?? []).length }} visit(s)</summary>
      <h3 style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">Past history
        @if (auth.isAdmin()) { <button class="s" (click)="openPastVisits()">+ Add past visits</button> }
        <a [routerLink]="['/appointments']" [queryParams]="bookingParams(c)"><button class="s">+ New booking</button></a>
        <button class="s" (click)="refreshAppointments(c.id)">Refresh</button>
      </h3>
      @if (pastVisitsOpen && auth.isAdmin()) {
        <div class="card" style="margin:10px 0;background:var(--bg)">
          <b>Add earlier visits</b>
          <p class="hint" style="margin:4px 0 10px">Add multiple historical service visits together. This does not change membership balances or create payments.</p>
          @for (v of pastVisitRows; track $index) {
            <div class="row" style="align-items:flex-end;border-bottom:1px solid var(--line);padding:8px 0">
              <div style="flex:0 0 145px"><label>Date *</label><input type="date" [max]="todayStr" [(ngModel)]="v.on_date"></div>
              <div style="flex:0 0 105px"><label>Time *</label><input type="time" [(ngModel)]="v.time"></div>
              <div style="flex:1;min-width:150px"><label>Therapist *</label><select [(ngModel)]="v.therapist_id"><option [ngValue]="null">Choose therapist</option>@for (t of thList(); track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }</select></div>
              <div style="flex:1;min-width:150px"><label>Service *</label><select [(ngModel)]="v.service_id"><option [ngValue]="null">Choose service</option>@for (sv of svList(); track sv.id) { <option [ngValue]="sv.id">{{ sv.name }} · {{ sv.duration_min }} min</option> }</select></div>
              <div style="flex:0 0 115px"><label>Duration min</label><input type="number" min="1" max="720" [(ngModel)]="v.duration_min" placeholder="Service default"></div>
              <div style="flex:0 0 125px"><label>Price ₹</label><input type="number" min="0" step="0.01" [(ngModel)]="v.price" placeholder="Service price"></div>
              <div style="flex:1;min-width:150px"><label>Note</label><input [(ngModel)]="v.notes" maxlength="500" placeholder="Optional"></div>
              <button class="s" type="button" (click)="removePastVisitRow($index)" [disabled]="pastVisitRows.length === 1" aria-label="Remove visit">✕</button>
            </div>
          }
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            <button class="s" type="button" (click)="addPastVisitRow()">+ Add another visit</button>
            <button class="p" type="button" (click)="savePastVisits(c.id)" [disabled]="pastVisitBusy()">{{ pastVisitBusy() ? 'Saving…' : 'Save all visits' }}</button>
            <button class="s" type="button" (click)="cancelPastVisits()" [disabled]="pastVisitBusy()">Cancel</button>
          </div>
          @if (pastVisitError()) { <div class="msg err">{{ pastVisitError() }}</div> }
        </div>
      }
      <div class="grid">
        <div><label>From</label><input type="date" [(ngModel)]="hf.from"></div>
        <div><label>To</label><input type="date" [(ngModel)]="hf.to"></div>
        <div><label>Therapist</label><select [(ngModel)]="hf.therapist">
          <option value="">All</option>
          @for (t of distinct(c, 'therapist'); track t) { <option [value]="t">{{ t }}</option> }</select></div>
        <div><label>Service</label><select [(ngModel)]="hf.service">
          <option value="">All</option>
          @for (x of distinct(c, 'service'); track x) { <option [value]="x">{{ x }}</option> }</select></div>
        <div><label>Status</label><select [(ngModel)]="hf.status">
          <option value="">All</option>
          @for (x of distinct(c, 'status'); track x) { <option [value]="x">{{ x }}</option> }</select></div>
      </div>
      @if (hf.from || hf.to || hf.therapist || hf.service || hf.status) {
        <button class="s" style="margin:10px 0" (click)="clearHist()">Clear filters</button>
      }
      @let rows = history(c);
      <p style="margin:8px 0;color:var(--mut)">{{ rows.length }} visit(s) &middot; completed total Rs {{ spent(rows) | number: '1.2-2' }}</p>
      <div class="wrap"><table><tr><th>When</th><th>Service</th><th>Duration</th><th>Therapist</th><th class="num">Price</th><th>Appointment</th><th>Payment</th><th>Plan deduction</th></tr>
      @for (a of rows; track a.id) {
        <tr><td>{{ a.start_at | dt }}</td><td>{{ a.service }}</td><td>{{ a.duration_min ? (a.duration_min | dur) : '—' }}</td><td>{{ a.therapist }}</td>
          <td class="num">{{ a.price | number: '1.2-2' }}</td><td><span class="badge">{{ a.status }}</span>@if ($any(a).old_record) { <small style="color:var(--mut)"> · old records</small> }</td>
          <td><span class="badge">{{ paymentLabel(a) }}</span></td>
          <td>@if (a.plan_deducted != null && a.plan_unit) {
            {{ a.plan_name }} · {{ a.plan_unit === 'hours' ? (a.plan_deducted | number: '1.2-2') + ' hrs' : ('Rs ' + (a.plan_deducted | number: '1.2-2')) }}
            @if (a.plan_reversed_at) { <br><small>Reversed {{ when(a.plan_reversed_at) }}</small> }
          } @else { — }</td></tr>
      } @empty { <tr><td colspan="8">No visits match.</td></tr> }
      </table></div>
      </details>
    </div>
  }`,
})
export class Customers implements OnInit {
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
    const gives = k.plan_type === 'hours' ? `${+k.amount} hrs` : `₹${(+k.amount).toLocaleString('en-IN')} wallet`;
    return `${k.name} · ${gives} · ₹${(+k.price).toLocaleString('en-IN')}${k.validity_days ? ' · ' + k.validity_days + ' days' : ''}`;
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
        { k: 'Includes', v: pkg.plan_type === 'hours' ? `${+pkg.amount} hours` : `₹${(+pkg.amount).toLocaleString('en-IN')} wallet` },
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
        const added = e.plan_type === 'hours' ? `${+(e.amount ?? 0)} hours` : `₹${(+(e.amount ?? 0)).toLocaleString('en-IN')}`;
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
    const unit = p.plan_type === 'hours' ? `${Number(p.amount)} hours` : `₹${Number(p.amount)}`;
    const paid = p.price_paid === null || String(p.price_paid) === '' ? '' : ` · price ₹${Number(p.price_paid)}`;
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
