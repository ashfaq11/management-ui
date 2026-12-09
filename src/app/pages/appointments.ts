import { DtPipe, fmtDt } from '../shared/dt.pipe';
import { Wa } from '../shared/wa';
import { DecimalPipe } from '@angular/common';
import { Component, computed, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DayBoard } from '../shared/day-board';
import { DurationPipe } from '../shared/duration.pipe';
import { SearchSelect, therapistOptions } from '../shared/search-select';
import { Auth } from '../core/auth';
import { Api, errorText } from '../core/api';
import { Appointment, Customer, CustomerPlan, Payment, PaymentMethod, STATUSES, Service, Status, Therapist } from '../core/models';
import { WhenPicker } from '../shared/when-picker';
import { today } from '../core/util';

import { Confirm } from '../shared/confirm';
import { Done } from '../shared/done-dialog';
@Component({
  selector: 'app-appointments', imports: [DtPipe, DayBoard, DurationPipe, SearchSelect, FormsModule, DecimalPipe, WhenPicker],
  styles: [`
    /* Pro appointment planner refinements */
    .cal-toolbar{position:sticky;top:58px;z-index:3;padding:8px 0;background:var(--bg)}
    .cal-cell{transition:border-color .14s,background .14s,box-shadow .14s}
    .cal-cell:hover{border-color:var(--acc);box-shadow:var(--shadow)}
    .cal-item{font-size:11px;line-height:1.4}
    .cal-week>section{min-height:120px}
    @media(max-width:700px){
      .cal-toolbar{top:54px}
      .cal-grid{grid-template-columns:repeat(7,minmax(72px,1fr));overflow-x:auto;padding-bottom:6px}
      .cal-cell{min-height:88px}
      .cal-week{grid-template-columns:1fr}
      .cal-week>section{min-height:0}
    }

    .cal-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .appt-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:16px}
    .appt-metric{min-width:0;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}
    .appt-metric small{display:block;color:var(--mut);font-size:11px;font-weight:650}
    .appt-metric strong{display:block;margin-top:4px;font-size:22px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
    .appt-filters{display:flex;gap:8px;flex:1;min-width:min(100%,280px)}
    .appt-filters input{min-width:140px;flex:1}
    .appt-filters select{max-width:170px}
    .filter-count{font-size:11px;color:var(--mut);white-space:nowrap}
    @media(max-width:650px){.appt-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.appt-filters{order:3;flex-basis:100%}.filter-count{display:none}}
    .cal-toolbar .spacer{flex:1}
    .mode-switch{display:flex;gap:4px;background:var(--bg);padding:4px;border-radius:10px}
    .mode-switch button{border:0;background:transparent;border-radius:8px;padding:7px 12px;color:var(--mut)}
    .mode-switch button.active{background:var(--card);color:var(--acc);font-weight:700;box-shadow:var(--shadow)}
    .cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
    .cal-cell{min-width:0;min-height:105px;padding:7px;border:1px solid var(--line);border-radius:10px;background:var(--card);cursor:pointer}
    .cal-cell.today{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}
    .cal-cell.selected{background:var(--acc-soft)}
    .cal-cell.muted{opacity:.48}
    .cal-date{font-weight:750;font-size:12px;display:flex;justify-content:space-between;gap:3px}
    .cal-item{display:block;font-size:10px;line-height:1.3;margin-top:5px;padding:3px 5px;border-radius:5px;background:var(--acc-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pay-state{display:inline-flex;align-items:center;border-radius:99px;padding:3px 8px;font-size:11px;font-weight:700;white-space:nowrap}
    .pay-pending{background:#fff1df;color:#8a4b0a}.pay-partial{background:#fff8ce;color:#725a00}
    .pay-paid{background:#e3f5e9;color:#17643b}.pay-prepaid{background:#e9e6ff;color:#5141a0}
    .cal-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}
    .cal-week>section{min-width:0;border:1px solid var(--line);border-radius:10px;padding:8px;background:var(--card)}
    .cal-week h4{font-size:12px;margin:0 0 8px;color:var(--mut)}
    .cal-week .cal-item{font-size:11px;white-space:normal}
    .collection{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end}
    .appointments-board{display:block}
    .mobile-agenda{display:none}
    .mobile-appt{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:12px;min-width:0}
    .mobile-appt-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
    .mobile-appt-time{font-size:18px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
    .mobile-appt-name{font-weight:750;overflow-wrap:anywhere}
    .mobile-appt-meta{font-size:12px;color:var(--mut);margin-top:3px}
    .mobile-appt-money{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:12px}
    .mobile-appt-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
    .mobile-appt-actions button,.mobile-appt-actions a{min-height:36px}
    .mobile-appt-status{display:flex;gap:8px;align-items:center;margin-top:10px}
    .mobile-appt-status select{max-width:160px}
    @media(max-width:760px){
      .cal-cell{min-height:74px;padding:4px}.cal-item{font-size:9px}.cal-week{grid-template-columns:repeat(2,minmax(0,1fr))}
      .appointments-table{display:none}.appointments-board{display:none}.mobile-agenda{display:grid;gap:9px}
      .mobile-appt-actions .s{flex:1 1 auto}
    }
  `],
  template: `
  <div class="card"><h2>{{ editId() ? "Edit appointment #" + editId() : "Book appointment" }}</h2>
    <div class="grid">
      <div><label>Search customer</label><input name="customerSearch" [ngModel]="customerSearch" (ngModelChange)="searchCustomers($event)" placeholder="Search by customer name or phone number">
        <select name="c" [ngModel]="f.customer_id ?? null" (ngModelChange)="pickCustomer($event)">
          <option [ngValue]="null" disabled>Choose customer…</option>
          @for (c of filteredCustomers(); track c.id) { <option [ngValue]="c.id">{{ c.name }} - {{ c.phone }}</option> }
          @empty { <option disabled [ngValue]="null">No matching customers</option> }
        </select>
        <small>{{ customerSearch.trim() ? filteredCustomers().length + ' matching customers' : 'Showing first 5 customers. Search to find others.' }}</small>
        @if (f.customer_id) { <div style="margin-top:4px">@if (activePlans().length) { <span class="pill" [class]="lowPlan() ? 'pill gold' : 'pill ok'">{{ lowPlan() ? 'Low balance' : 'Member' }} · {{ planSummary() }}</span> }
          @else { <span class="pill acc">No membership</span> }
          @if (lastVisit()) { <small style="margin-left:6px">Last: {{ lastVisit() }}</small> }</div> }
      </div>
      <div><label>Therapist</label><app-search-select [options]="tOpts()" [(value)]="f.therapist_id" placeholder="Search therapist…" /></div>
      <div><label>Service</label><select [(ngModel)]="f.service_id">
        <option [ngValue]="undefined">Choose service…</option>
        @for (s of services(); track s.id) { <option [ngValue]="s.id">{{ s.name }} · {{ s.duration_min }} min · ₹{{ s.price }}</option> }</select>
        @if (recommendedService) { <small>Suggested from the customer’s previous visit.</small> }</div>
      <div><label>{{ editId() ? "Price (blank = keep, or list price if service changed)" : "Price override (optional)" }}</label><input type="number" min="0" [(ngModel)]="f.price"></div>
      <div><label>Discount</label><div style="display:flex;gap:6px">
        <select style="flex:0 0 90px" [(ngModel)]="discType"><option value="none">None</option><option value="amount">₹ off</option><option value="percent">% off</option></select>
        @if (discType !== 'none') { <input type="number" min="0" [max]="discType === 'percent' ? 100 : null" [(ngModel)]="discValue" [placeholder]="discType === 'percent' ? 'e.g. 10' : 'e.g. 200'"> }</div>
        @if (discType !== 'none' && discValue) { <small>Pay ₹{{ finalPrice() | number: '1.0-2' }} (₹{{ listPrice() - finalPrice() | number: '1.0-2' }} off ₹{{ listPrice() | number: '1.0-2' }})</small> }</div>
      <div><label>Duration (min) &middot; blank = {{ editId() ? "keep" : "service default " + serviceMinutes() }}</label>
        <input type="number" min="5" max="720" step="5" [(ngModel)]="f.duration_min" (ngModelChange)="bookHours = null"
          [placeholder]="'' + serviceMinutes()">
        <div class="chips">@for (m of [30, 60, 90, 120]; track m) {<button type="button" [class.on]="f.duration_min === m" (click)="f.duration_min = m; bookHours = null">{{ m }} min</button>}</div></div>
      <div><label>Notes</label><input [(ngModel)]="f.notes"></div>
      @if (!editId() && f.customer_id) {
        @if (activePlans().length) {
          <div><label>Pay from membership (optional) · {{ planSummary() }}</label>
            <select [ngModel]="bookPlanId" (ngModelChange)="pickBookPlan($event)"><option [ngValue]="null">No — decide at completion</option>
              @for (p of activePlans(); track p.id) { <option [ngValue]="p.id">Deduct now from {{ p.name }} · {{ p.plan_type === 'hours' ? (+p.balance) + ' hrs' : '₹' + (+p.balance) }} left{{ p.expires_on ? ' · till ' + (p.expires_on | dt) : '' }}{{ p.paid_at ? '' : ' · payment pending' }}</option> }</select></div>
          @if (bookPlan === 'hours') {
            <div><label>Hours to deduct</label><input type="number" min="0.25" step="0.25" [ngModel]="bookHours ?? autoHours()" (ngModelChange)="bookHours = $event"></div>
          }
          @if (bookPlan) { <div><label>&nbsp;</label><small [class.shift-warn]="bookPreview().short">{{ bookPreview().text }}</small></div> }
        } @else if (packages().length) {
          <div><label>No membership · sell one (optional)</label>
            <select [(ngModel)]="sellPkg"><option [ngValue]="null">No plan</option>
              @for (k of packages(); track k.id) { @if (k.is_active) { <option [ngValue]="k.id">{{ k.name }} · ₹{{ k.price }}</option> } }</select></div>
          @if (sellPkg) {
            <div><label>Plan payment</label><select [(ngModel)]="sellPay"><option value="cash">Paid · Cash</option><option value="upi">Paid · UPI</option>
              <option value="card">Paid · Card</option><option value="bank_transfer">Paid · Bank</option><option value="pending">Pending</option></select></div>
            <div><label>Use it for this visit?</label><select [(ngModel)]="sellUse"><option [ngValue]="true">Yes, deduct now</option><option [ngValue]="false">No</option></select></div>
          }
        }
      }
    </div>
    @if (auth.isAdmin()) { <label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" style="width:auto" [ngModel]="pastEntry" (ngModelChange)="pastEntry = $event; pastDone = $event">
      Past visit (enter an earlier appointment from old records)</label>
    }
    @if (!editId()) {
      <div class="row" style="align-items:flex-end;margin:6px 0">
        <div style="flex:0 0 200px"><label>Status</label><div class="chips" style="margin:0">
          <button type="button" [class.on]="!pastDone" (click)="pastDone = false">Booked</button>
          <button type="button" [class.on]="pastDone" (click)="pastDone = true">✓ Completed</button></div></div>
        @if (pastDone && !bookPlanId && !(sellPkg && sellUse)) {
          <div style="flex:0 0 190px"><label>Collect payment now</label><select [(ngModel)]="payNow">
            <option value="">Not now (collect later)</option><option value="cash">Cash</option><option value="upi">UPI</option>
            <option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></div>
          @if (payNow) { <div style="flex:0 0 140px"><label>Amount (₹)</label><input type="number" min="1" [ngModel]="payAmount ?? finalPrice()" (ngModelChange)="payAmount = $event"></div> }
        }
        @if (pastDone && (bookPlanId || (sellPkg && sellUse))) { <small>Paid from the membership.</small> }
      </div>
    }
    <app-when-picker [(value)]="f.start_at" [(selectionValid)]="slotValid"
      [therapistId]="f.therapist_id" [durationMin]="duration()" [excludeId]="editId()" [allowPast]="pastEntry" />
    <button class="p" style="margin-top:10px" [disabled]="!slotValid || savingBooking()" (click)="save()">{{ savingBooking() ? 'Processing…' : editId() ? "Save changes" : pastDone ? (payNow ? "Save, complete & collect" : "Save as completed") : "Book" }}</button>
    @if (editId()) { <button class="s" style="margin-left:8px" (click)="cancelEdit()">Cancel</button> }
    @if (msg()) { <div class="msg" [class.err]="isErr()">{{ msg() }}</div> }
    @if (receipt()) { <a [href]="receipt()" target="_blank" rel="noopener"><button class="s">Send WhatsApp receipt</button></a> }
  </div>
  @if (pendingCompletion(); as pending) {
    <div class="card">
      <h2>{{ planOnly() ? 'Pay from membership' : 'Complete appointment' }} #{{ pending.id }}</h2>
      <p>{{ pending.customer }} · {{ pending.service }} · {{ pending.duration_min }} min · Rs {{ pending.price | number: '1.2-2' }}</p>
      @if (!planOnly()) {
        <div class="card" style="background:var(--bg);margin:10px 0">
          @if (balanceDue(pending) > 0.005) {
            <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" style="width:auto" [(ngModel)]="collectOnCompletion"> Collect payment now (without membership)</label>
            @if (collectOnCompletion) {
              <div class="collection" style="margin-top:10px">
                <div><label>Amount received (₹)</label><input type="number" min="0.01" step="0.01" [max]="balanceDue(pending)" [(ngModel)]="completionPaymentAmount"></div>
                <div><label>Payment method *</label><select [(ngModel)]="completionPaymentMethod">
                  <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
                  <option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></div>
              </div>
              <small>Only the outstanding balance can be collected. This will not create or change a membership.</small>
            }
          } @else {
            <small class="pay-state pay-paid">Paid in full — no additional payment is required.</small>
          }
        </div>
      }
      @if (pendingLoading()) {
        <p>Loading customer plan balances...</p>
      } @else {
        @if (plansByType('hours').length + plansByType('rupees').length) {
          <label>Choose the membership to use</label>
          <div class="mcards">
            @for (p of plansByType('hours').concat(plansByType('rupees')); track p.id) {
              <div class="mcard" [class.low]="+p.balance < need(p, pending)">
                <div class="mtop"><b>{{ p.name }}</b><span class="pill" [class.ok]="!!p.paid_at" [class.gold]="!p.paid_at">{{ p.paid_at ? 'Paid' : 'Payment pending' }}</span></div>
                <div class="mbal">{{ p.plan_type === 'hours' ? (+p.balance | number: '1.0-2') + ' hrs' : '₹' + (+p.balance | number: '1.0-2') }} <small>left of {{ p.plan_type === 'hours' ? (+p.purchased_amount) + ' hrs' : '₹' + (+p.purchased_amount) }}</small></div>
                <small>{{ p.expires_on ? 'Valid till ' + (p.expires_on | dt) : 'No expiry' }} · bought {{ $any(p).created_at | dt: 'd' }}</small>
                <small>This visit: {{ p.plan_type === 'hours' ? need(p, pending) + ' hrs' : '₹' + need(p, pending) }} · after: {{ p.plan_type === 'hours' ? (max0(+p.balance - need(p, pending)) | number: '1.0-2') + ' hrs' : '₹' + (max0(+p.balance - need(p, pending)) | number: '1.0-2') }}</small>
                @if (+p.balance >= need(p, pending)) {
                  <button class="p" [disabled]="(pending.paid_amount ?? 0) > 0" (click)="completeWith(p.plan_type, false, p.id)">Use this membership</button>
                } @else {
                  <button class="s" [disabled]="(pending.paid_amount ?? 0) > 0" (click)="completeWith(p.plan_type, true, p.id)">Use {{ +p.balance }} left + collect the rest</button>
                }
              </div>
            }
          </div>
        }
        <details class="sec" [open]="!(plansByType('hours').length + plansByType('rupees').length)"><summary>More options (by type, custom hours, no membership)</summary>
        <div class="grid">
          <div>
            <label>Hours wallet balance</label>
            <h2>{{ availableBalance('hours') | number: '1.2-2' }} hrs</h2>
            <label style="margin-top:6px">Hours to deduct</label>
            <input type="number" min="0.25" step="0.25" style="max-width:140px" [ngModel]="deductHours ?? hoursNeeded(pending)" (ngModelChange)="deductHours = $event">
            <small style="display:block">Default {{ hoursNeeded(pending) | number: '1.0-2' }} hrs from the booking; change if needed.</small>
            @for (p of plansByType('hours'); track p.id) {
              <small>{{ p.name }}: {{ p.balance | number: '1.2-2' }} hrs</small><br>
            }
            <button class="p" [disabled]="!canDeduct('hours', pending) || (pending.paid_amount ?? 0) > 0" (click)="completeWith('hours')">Deduct hours</button>
            @if (canDeduct('hours', pending)) { <small style="display:block">After: {{ maxBal('hours') - (deductHours ?? hoursNeeded(pending)) | number: '1.0-2' }} hrs left on that plan</small> }
            @else if (maxBal('hours') > 0) { <button class="s" [disabled]="(pending.paid_amount ?? 0) > 0" (click)="completeWith('hours', true)">Use {{ maxBal('hours') | number: '1.0-2' }} hrs left + collect the rest</button> }
            @else { <small>No active hours balance.</small> }
          </div>
          <div>
            <label>Rupees wallet balance</label>
            <h2>Rs {{ availableBalance('rupees') | number: '1.2-2' }}</h2>
            <p>Required for this appointment: Rs {{ rupeesNeeded(pending) | number: '1.2-2' }}</p>
            @for (p of plansByType('rupees'); track p.id) {
              <small>{{ p.name }}: Rs {{ p.balance | number: '1.2-2' }}</small><br>
            }
            <button class="p" [disabled]="!canDeduct('rupees', pending) || (pending.paid_amount ?? 0) > 0" (click)="completeWith('rupees')">Deduct rupees</button>
            @if (canDeduct('rupees', pending)) { <small style="display:block">After: Rs {{ maxBal('rupees') - rupeesNeeded(pending) | number: '1.0-2' }} left on that plan</small> }
            @else if (maxBal('rupees') > 0) { <button class="s" [disabled]="(pending.paid_amount ?? 0) > 0" (click)="completeWith('rupees', true)">Use Rs {{ maxBal('rupees') | number: '1.0-2' }} left + collect the rest</button> }
            @else { <small>No active rupees balance.</small> }
          </div>
        </div>
        @if ((pending.paid_amount ?? 0) > 0) { <small class="shift-warn">A payment has already been recorded for this appointment. Refund it before using a membership plan.</small> }
        @for (p of unpaidPlans(); track p.id) { <small class="shift-warn" style="display:block">⚠ {{ p.name }}: membership payment is still pending — collect it first.</small> }
        @for (p of expiredPlans(); track p.id) { <small class="shift-warn" style="display:block">⚠ {{ p.name }} expired on {{ p.expires_on | dt }} ({{ p.balance }} left, can't be used).</small> }
        </details>
        <small>The oldest eligible plan with enough balance will be used. Balances are not mixed between hours and rupees.</small>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          @if (!planOnly()) { <button class="s" (click)="completeWith(null)">Complete without plan deduction</button> }
          <button class="s" (click)="cancelCompletion()">Cancel</button>
        </div>
      }
      @if (msg()) { <div class="msg" [class.err]="isErr()">{{ msg() }}</div> }
    </div>
  }
  @if (collecting(); as a) {
    <div class="card">
      <div class="row" style="justify-content:space-between;align-items:center"><h2>Collect payment · Appointment #{{ a.id }}</h2>
        <button class="s" (click)="cancelPayment()">Close</button></div>
      <p>{{ a.customer }} · {{ a.service }} · Outstanding ₹{{ a.balance_due | number:'1.2-2' }}</p>
      <div class="collection">
        <div><label>Amount received (INR)</label><input type="number" min="0.01" step="0.01" [max]="a.balance_due ?? 0" [(ngModel)]="paymentAmount"></div>
        <div><label>Payment method</label><select [(ngModel)]="paymentMethod">
          <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
          <option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></div>
        <div><label>Transaction reference (optional)</label><input [(ngModel)]="paymentReference" maxlength="120"></div>
        <div><label>Note (optional)</label><input [(ngModel)]="paymentNote" maxlength="500"></div>
      </div>
      <button class="p" [disabled]="!canSavePayment() || savingPayment()"
        (click)="savePayment()">{{ savingPayment() ? 'Saving...' : 'Record payment & create receipt' }}</button>
      @if (paymentError()) { <div class="msg err">{{ paymentError() }}</div> }
    </div>
  }
  <div class="card">
    <div class="appt-metrics" aria-label="Appointment summary">
      <div class="appt-metric"><small>Appointments</small><strong>{{ appointmentSummary().total }}</strong></div>
      <div class="appt-metric"><small>Booked</small><strong>{{ appointmentSummary().booked }}</strong></div>
      <div class="appt-metric"><small>Completed</small><strong>{{ appointmentSummary().completed }}</strong></div>
      <div class="appt-metric"><small>Outstanding</small><strong>₹{{ appointmentSummary().due | number:'1.0-0' }}</strong></div>
      <div class="appt-metric"><small>Appointment cash · {{ day() }}</small>
        @if (paymentActivities() !== null) { <strong>₹{{ cashCollection().net | number:'1.2-2' }}</strong><small>Gross ₹{{ cashCollection().gross | number:'1.2-2' }} · Refunds ₹{{ cashCollection().refunds | number:'1.2-2' }}</small> }
        @else { <strong>—</strong><small>Payment data unavailable</small> }
      </div>
      <div class="appt-metric"><small>Appointment total · {{ day() }}</small>
        @if (paymentActivities() !== null) { <strong>₹{{ appointmentCollection().net | number:'1.2-2' }}</strong><small>All methods · net of refunds</small> }
        @else { <strong>—</strong><small>Payment data unavailable</small> }
      </div>
    </div>
    <div class="cal-toolbar">
      <div class="mode-switch">
        <button type="button" [class.active]="calendarMode() === 'day'" (click)="setMode('day')">Day</button>
        <button type="button" [class.active]="calendarMode() === 'week'" (click)="setMode('week')">Week</button>
        <button type="button" [class.active]="calendarMode() === 'month'" (click)="setMode('month')">Month</button>
      </div>
      <button class="s" (click)="movePeriod(-1)" aria-label="Previous period">&lsaquo;</button>
      <strong>{{ periodLabel() }}</strong>
      <button class="s" (click)="movePeriod(1)" aria-label="Next period">&rsaquo;</button>
      <button class="s" (click)="goToday()">Today</button>
      @if (calendarMode() === 'day') {
        <button type="button" class="s" [class.active]="board()" (click)="board.set(!board())">{{ board() ? 'List view' : 'Therapist board' }}</button>
      }
      <span class="spacer"></span>
      <div class="appt-filters">
        <input aria-label="Search appointments" type="search" placeholder="Search customer, phone, service or ID…" [ngModel]="searchTerm()" (ngModelChange)="searchTerm.set($event)">
        <select aria-label="Filter by appointment status" [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event)">
          <option value="all">All statuses</option>
          @for (s of statuses; track s) { <option [value]="s">{{ s.replace('_', ' ') }}</option> }
        </select>
      </div>
      @if (searchTerm() || statusFilter() !== 'all') { <button class="s" type="button" (click)="clearFilters()">Clear filters</button> }
      <span class="filter-count">{{ visibleRows().length }} of {{ rows().length }}</span>
      <select style="max-width:200px" [(ngModel)]="therapistFilter" (ngModelChange)="load()">
        <option [ngValue]="null">All therapists</option>
        @for (t of therapists(); track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }
      </select>
    </div>
    @if (calendarMode() === 'month') {
      <div class="cal-grid">
        @for (w of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']; track w) { <div class="cal-date" style="color:var(--mut);padding:4px">{{ w }}</div> }
        @for (d of calendarDays(); track d) {
          <div class="cal-cell" [class.today]="d === todayStr()" [class.selected]="d === day()" [class.muted]="d.slice(0,7) !== day().slice(0,7)"
            (click)="selectDay(d)">
            <div class="cal-date"><span>{{ dayNumber(d) }}</span><span>{{ appointmentsFor(d).length || '' }}</span></div>
            @for (a of appointmentsFor(d).slice(0,3); track a.id) {
              <span class="cal-item">{{ a.start_at | dt: 't' }} {{ a.customer }}</span>
            }
            @if (appointmentsFor(d).length > 3) { <small>+{{ appointmentsFor(d).length-3 }} more</small> }
          </div>
        }
      </div>
    } @else if (calendarMode() === 'week') {
      <div class="cal-week">
        @for (d of calendarDays(); track d) {
          <section [class.open]="d === day()">
            <h4><button class="link" (click)="selectDay(d)">{{ weekday(d) }} · {{ dayNumber(d) }}</button></h4>
            @for (a of appointmentsFor(d); track a.id) {
              <div class="cal-item" [title]="a.customer + ' / ' + a.service">{{ a.start_at | dt: 't' }} · {{ a.customer }}<small>{{ a.therapist }}</small></div>
            } @empty { <small>No bookings · <a href="" (click)="$event.preventDefault(); scrollTop()">+ Book one</a></small> }
          </section>
        }
      </div>
    } @else if (board()) {
      <div class="appointments-board"><app-day-board [appointments]="$any(visibleRows())" [allAppointments]="$any(rows())" [therapists]="therapists()" (pick)="openFromBoard($event)" /></div>
    } @else {
      <div class="wrap appointments-table">
        @if (visibleRows().length) {
          <table><tr><th>Time</th><th>Customer</th><th>Therapist</th><th>Service</th><th>Duration</th><th class="num">Price</th><th class="num">Paid</th><th class="num">Due</th><th>Payment status</th><th>Appointment status</th><th>Actions</th></tr>
          @for (a of visibleRows(); track a.id) {
            <tr [id]="'appt-' + a.id"><td [attr.data-sort]="a.start_at">{{ a.start_at | dt: 't' }}</td><td>{{ a.customer }}<br><small>{{ a.phone }}</small></td>
              <td>{{ a.therapist }}</td><td>{{ a.service }}</td><td>{{ a.duration_min | dur }}</td><td class="num">{{ a.price | number:'1.2-2' }}@if ($any(a).discount > 0) {<br><small style="color:var(--mut)">−₹{{ +$any(a).discount }}{{ $any(a).discount_type === 'percent' ? ' (' + (+$any(a).discount_value) + '%)' : '' }}</small>}</td>
              <td class="num">{{ a.paid_amount || 0 | number:'1.2-2' }}</td><td class="num"><strong>{{ a.balance_due || 0 | number:'1.2-2' }}</strong></td>
              <td><span class="pay-state" [class.pay-pending]="paymentState(a)==='pending'"
                [class.pay-partial]="paymentState(a)==='partial'" [class.pay-paid]="paymentState(a)==='paid'"
                [class.pay-prepaid]="paymentState(a)==='prepaid'">{{ paymentLabel(a) }}</span></td>
              <td><select #st [ngModel]="a.status" (ngModelChange)="setStatus(a, $event, st)">
                @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }</select> @if (auth.isAdmin()) { <a [href]="'/audit?ref=appointment:' + a.id" title="Change history" style="font-size:11px;margin-left:4px">history</a> }</td>
              <td style="white-space:nowrap">
                @if (a.status === 'booked' && wa(a)) { <a [href]="wa(a)" target="_blank" rel="noopener" title="Send WhatsApp reminder"
                  style="display:inline-block;padding:4px 10px;border-radius:8px;background:#25d366;color:#fff;font-size:12.5px;font-weight:600;text-decoration:none;margin-right:4px">WhatsApp</a> }
                @if (a.status === 'completed') {
                  @if ((a.paid_amount ?? 0) > 0) { <button class="s" title="Download receipt PDF" (click)="receiptPdf(a)">🧾 Receipt</button> }
                  @if (a.phone) { <a [href]="thanks(a)" target="_blank" rel="noopener" title="Send thank-you on WhatsApp"
                    style="display:inline-block;padding:4px 10px;border-radius:8px;background:#25d366;color:#fff;font-size:12.5px;font-weight:600;text-decoration:none;margin-right:4px">Thank you</a> }
                }
                @if (a.status === 'booked') { <button class="s" (click)="edit(a)">Edit</button>
                  @if (!a.paid_amount && a.payment_status !== 'prepaid') { <button class="s" (click)="usePlan(a)">Use membership</button> }
                  @if (a.payment_status === 'prepaid') { <button class="s" (click)="usePlan(a)">Change membership</button>
                    <button class="s" (click)="dropPlan(a)">Remove membership</button> } }
                @if ((a.balance_due ?? 0) > 0 && (a.status === 'booked' || a.status === 'completed')) {
                  <button class="s" (click)="startPayment(a)">Collect</button>
                }
              </td></tr>
          }
          </table>
        } @else { <p>{{ rows().length ? 'No appointments match these filters.' : 'No appointments for this period.' }}</p> }
      </div>
    }
    @if (calendarMode() === 'day') {
      <div class="mobile-agenda" aria-label="Appointments agenda">
        @for (a of visibleRows(); track a.id) {
          <article class="mobile-appt" [id]="'mobile-appt-' + a.id">
            <div class="mobile-appt-head">
              <div style="min-width:0">
                <div class="mobile-appt-time">{{ a.start_at | dt: 't' }}</div>
                <div class="mobile-appt-name">{{ a.customer }}</div>
                <div class="mobile-appt-meta">{{ a.phone || 'No phone number' }} · {{ a.service }}</div>
                <div class="mobile-appt-meta">{{ a.therapist }} · {{ a.duration_min | dur }}</div>
              </div>
              <span class="pay-state" [class.pay-pending]="paymentState(a)==='pending'"
                [class.pay-partial]="paymentState(a)==='partial'" [class.pay-paid]="paymentState(a)==='paid'"
                [class.pay-prepaid]="paymentState(a)==='prepaid'">{{ paymentLabel(a) }}</span>
            </div>
            <div class="mobile-appt-money">
              <span>Price <b>₹{{ a.price | number:'1.0-2' }}</b></span>
              <span>Paid <b>₹{{ a.paid_amount || 0 | number:'1.0-2' }}</b></span>
              <span>Due <b>₹{{ a.balance_due || 0 | number:'1.0-2' }}</b></span>
            </div>
            <div class="mobile-appt-status">
              <label [attr.for]="'mobile-status-' + a.id">Appointment</label>
              <select [id]="'mobile-status-' + a.id" #mobileStatus [ngModel]="a.status"
                (ngModelChange)="setStatus(a, $event, mobileStatus)">
                @for (s of statuses; track s) { <option [value]="s">{{ s.replace('_', ' ') }}</option> }
              </select>
            </div>
            <div class="mobile-appt-actions">
              @if (a.status === 'booked') {
                <button class="s" type="button" (click)="edit(a)">Edit / reschedule</button>
                @if (wa(a)) { <a class="s" [href]="wa(a)" target="_blank" rel="noopener">WhatsApp reminder</a> }
              }
              @if ((a.balance_due ?? 0) > 0 && (a.status === 'booked' || a.status === 'completed')) {
                <button class="p" type="button" (click)="startPayment(a)">Collect ₹{{ a.balance_due | number:'1.0-2' }}</button>
              }
              @if (a.status === 'completed' && (a.paid_amount ?? 0) > 0) {
                <button class="s" type="button" (click)="receiptPdf(a)">Receipt PDF</button>
              }
              @if (a.status === 'completed' && a.phone) {
                <a class="s" [href]="thanks(a)" target="_blank" rel="noopener">Thank you</a>
              }
              @if (a.status === 'booked' && a.payment_status === 'prepaid') {
                <button class="s" type="button" (click)="usePlan(a)">Change membership</button>
                <button class="s" type="button" (click)="dropPlan(a)">Remove membership</button>
              }
              @if (a.status === 'booked' && !a.paid_amount && a.payment_status !== 'prepaid') {
                <button class="s" type="button" (click)="usePlan(a)">Use membership</button>
              }
            </div>
          </article>
        } @empty {
          <p>{{ rows().length ? 'No appointments match these filters.' : 'No appointments for this day.' }}</p>
        }
      </div>
    }
    @if (calendarMode() !== 'day') {
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="s" (click)="calendarMode.set('day')">Open selected day · {{ day() }}</button>
      </div>
    }
    <small style="display:block;margin-top:10px">Appointments are validated against each therapist's assigned shift. Payments reduce the outstanding balance; prepaid redemptions settle the appointment separately.</small>
  </div>`,
})
export class Appointments implements OnInit {
  private confirm = inject(Confirm);
  private done = inject(Done);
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
  completionPaymentMethod: PaymentMethod = 'cash';
  completionPlans = signal<CustomerPlan[]>([]);
  f: { customer_id?: number; therapist_id?: number; service_id?: number; start_at: string; price: number | null; duration_min: number | null; notes: string | null } =
    { start_at: '', price: null, duration_min: null, notes: null };

  async ngOnInit() {
    const [c, t, s] = await Promise.all([this.api.get<Customer[]>('/customers'),
      this.api.get<Therapist[]>('/therapists'), this.api.get<Service[]>('/services')]);
    this.customers.set(c);
    this.therapists.set(t.filter((x) => x.is_active)); this.services.set(s.filter((x) => x.is_active));
    const q = new URLSearchParams(location.search);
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
      if (sequence === this.customerSearchSequence) {
        this.customers.set(matches);
        // keep the box and the selection in step: pick the first match when the old choice is not in the results
        if (value.trim() && matches.length === 1) void this.pickCustomer(matches[0].id, false);
        else if (!matches.some((c) => c.id === this.f.customer_id)) {
          this.f.customer_id = undefined; this.f.therapist_id = undefined; this.f.service_id = undefined;
          this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null;
          this.recommendedService = false;
        }
      }
    } catch (e) {
      if (sequence === this.customerSearchSequence) {
        this.customers.set([]);
        this.say(errorText(e), true);
      }
    }
  }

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
    return [h ? `${h} hrs left` : '', r ? `₹${r.toLocaleString('en-IN')} left` : ''].filter(Boolean).join(', ');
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
  async pickCustomer(id: number, fill = true, prefill?: { therapistId?: number; serviceId?: number; planId?: number }) {
    if (!id) return;
    const changed = this.f.customer_id !== id;
    if (changed && !this.editId()) {
      this.f.therapist_id = undefined; this.f.service_id = undefined; this.recommendedService = false;
      this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null;
    }
    this.f.customer_id = id;
    const c = this.customers().find((x) => x.id === id);
    if (c && fill) this.customerSearch = c.name;
    await this.loadCustPlans(id);
    if (this.f.customer_id !== id || this.editId()) return;
    if (prefill?.therapistId && this.therapists().some((t) => t.id === prefill.therapistId)) this.f.therapist_id = prefill.therapistId;
    if (prefill?.serviceId && this.services().some((s) => s.id === prefill.serviceId)) {
      this.f.service_id = prefill.serviceId; this.recommendedService = true;
    }
    if (prefill?.planId && this.activePlans().some((p) => p.id === prefill.planId)) this.pickBookPlan(prefill.planId);
  }

  filteredCustomers(): Customer[] {
    const all = this.customers();
    if (this.customerSearch.trim()) return all;
    const firstFive = all.slice(0, 5);
    const selected = all.find((c) => c.id === this.f.customer_id);
    return selected && !firstFive.some((c) => c.id === selected.id)
      ? [selected, ...firstFive.slice(0, 4)] : firstFive;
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
    const [from, to] = this.viewRange();
    this.rows.set(await this.api.get<Appointment[]>('/appointments', {
      from, to, therapist_id: this.therapistFilter ?? undefined,
    }));
    // Use the payment ledger, filtered to appointment transactions only. The
    // appointment paid_amount field combines methods and cannot identify cash.
    try {
      this.paymentActivities.set(await this.api.get<Payment[]>('/payments', { received_on: this.day() }));
    } catch {
      // Keep the appointment planner usable if the separate payment request fails.
      this.paymentActivities.set(null);
    }
  }

  private viewRange(): [string,string] {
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
    return ({pending:'Pending',partial:'Partially paid',paid:'Paid'} as Record<string,string>)[state];
  }

  startPayment(a:Appointment) {
    this.collecting.set(a); this.paymentAmount=Number(a.balance_due ?? 0);
    this.paymentMethod=a.preferred_payment_method ?? 'cash';
    this.paymentReference=''; this.paymentNote=''; this.paymentError.set('');
  }
  cancelPayment() { this.collecting.set(null); this.paymentError.set(''); }
  canSavePayment() {
    const a=this.collecting();
    return !!a && Number(this.paymentAmount)>0 && Number(this.paymentAmount)<=Number(a.balance_due);
  }
  async savePayment() {
    if (!(await this.confirm.ask('Record this payment?', '', 'Record payment', false))) return;
    const a=this.collecting(); if(!a || this.savingPayment()) return;
    if(!(Number(this.paymentAmount)>0) || Number(this.paymentAmount)>Number(a.balance_due)) {
      this.paymentError.set('Enter an amount greater than zero and no more than the outstanding balance.'); return;
    }
    this.savingPayment.set(true);
    let result: {id:number;receipt_number:string;balance_due:number};
    const paid = { amount: Number(this.paymentAmount), method: this.paymentMethod, reference: this.paymentReference.trim() };
    try {
      result=await this.api.post<{id:number;receipt_number:string;balance_due:number}>(
        '/appointments/'+a.id+'/payments',
        {amount:Number(this.paymentAmount),method:this.paymentMethod,reference:this.paymentReference.trim()||null,note:this.paymentNote.trim()||null});
      this.say('Payment recorded · '+result.receipt_number+' · remaining due ₹'+result.balance_due.toFixed(2));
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
        { k: 'Balance due', v: '₹' + result.balance_due.toFixed(2) },
      ],
      pdf: () => this.api.download('/payments/' + result.id + '/receipt'), fileName: 'receipt_' + result.receipt_number + '.pdf',
    });
  }

  bookPlan: 'hours' | 'rupees' | null = null; bookHours: number | null = null; bookPlanId: number | null = null;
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
      if (!id && this.bookPlan && this.bookPreview().short)
        throw new Error('This membership does not have enough balance for the full visit. Choose “No — decide at completion” or another membership.');
      if (!id && this.sellPkg && this.sellUse && this.sellPay === 'pending')
        throw new Error('Collect the membership payment before using it for this visit, or choose not to use it now.');
      if (!(await this.confirm.ask(id ? 'Save changes to this appointment?' : 'Book this appointment?',
        this.pastDone ? 'This visit will be saved as completed.' : '', 'Yes, save', false))) return;
      const body: Record<string, unknown> = { ...this.f };
      if (body['price'] === null || body['price'] === '') delete body['price'];
      if (this.discType !== 'none' && Number(this.discValue) > 0) { body['discount_type'] = this.discType; body['discount_value'] = Number(this.discValue); }
      else if (id || this.discType === 'none') body['discount_type'] = id ? 'none' : undefined;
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
        if (this.bookPlan === 'hours') body['deduct_amount'] = Number(this.bookHours || this.autoHours());
      }
      if (!id && this.pastDone) {
        body['complete_now'] = true;
        const amount = Number(this.payAmount ?? this.finalPrice());
        if (this.payNow && !(this.sellPkg && this.sellUse) && !this.bookPlan && amount > 0) {
          body['collect_amount'] = amount;
          body['collect_method'] = this.payNow;
        }
      }
      const r = id ? await this.api.put<{ id: number }>(`/appointments/${id}`, body)
        : await this.api.post<{
            id: number;
            plan_deduction?: { amount: number; unit: string; plan_name: string; remaining_balance: number } | null;
            membership_id?: number | null;
            payment?: { receipt_number: string; balance_due: number } | null;
          }>('/appointments', body);
      const d = (r as { plan_deduction?: { amount: number; unit: string; plan_name: string; remaining_balance: number } | null }).plan_deduction;
      const payment = (r as { payment?: { receipt_number: string; balance_due: number } | null }).payment;
      const membership = (r as { membership_id?: number | null }).membership_id;
      this.bookPlan = null; this.bookHours = null; this.bookPlanId = null; this.sellPkg = null;
      const statusText = id ? 'Saved' : this.pastDone ? 'Completed.' : 'Booked.';
      const planText = d ? ` Deducted ${d.amount} ${d.unit} from ${d.plan_name} (${d.remaining_balance} left).` : '';
      const memberText = membership && !d ? ' Membership assigned.' : '';
      const paymentText = payment ? ` ${payment.receipt_number} collected; ₹${payment.balance_due.toFixed(2)} due.` : '';
      this.say(statusText + planText + memberText + paymentText);
      this.pastDone = true; this.payNow = 'cash'; this.payAmount = null;
      this.day.set(this.f.start_at.slice(0, 10));
      this.cancelEdit(); await this.load();
    } catch (e) { this.say(errorText(e), true); }
    finally { this.savingBooking.set(false); }
  }

  edit(a: Appointment) {
    this.editId.set(a.id);
    this.slotValid = false;
    this.f = { customer_id: a.customer_id, therapist_id: a.therapist_id, service_id: a.service_id,
      start_at: a.start_at, price: null, duration_min: a.duration_min, notes: a.notes ?? null };
    const x = a as any; this.discType = x.discount_type ?? 'none'; this.discValue = x.discount_value != null ? +x.discount_value : null;
    this.msg.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelEdit() {
    this.editId.set(null);
    this.slotValid = false;
    this.f = { customer_id: undefined, therapist_id: undefined, service_id: undefined, start_at: '', price: null, duration_min: null, notes: null };
    this.custPlans.set([]); this.lastVisit.set(''); this.bookPlan = null; this.bookPlanId = null; this.bookHours = null; this.sellPkg = null;
    this.recommendedService = false;
    this.discType = 'none'; this.discValue = null;
    this.customerSearch = '';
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
  board = signal(false);
  openFromBoard(id: number) {
    const appointment = this.rows().find((item) => item.id === id);
    if (!appointment) return;
    this.board.set(false);
    this.edit(appointment);
  }
  /** Give the hours / rupees back and leave the booking unpaid. */
  async dropPlan(a: Appointment) {
    if (!(await this.confirm.ask('Remove the membership deduction?', 'The hours / rupees go back to the membership and the booking becomes unpaid.', 'Remove', true))) return;
    try { await this.api.delete('/appointments/' + a.id + '/plan'); this.say('Membership deduction removed; balance returned.'); await this.load(); }
    catch (e) { this.say(errorText(e), true); }
  }
  /** Deduct from a plan now, before the visit (the appointment stays booked). */
  usePlan(a: Appointment) { this.planOnly.set(true); void this.askCompletion(a, true); }

  balanceDue(a: Appointment) {
    const due = Number(a.balance_due ?? a.price ?? 0);
    return Number.isFinite(due) ? Math.max(0, due) : 0;
  }

  private async askCompletion(a: Appointment, planOnly = false) {
    this.planOnly.set(planOnly);
    this.msg.set('');
    this.pendingCompletion.set(a);
    const due = this.balanceDue(a);
    this.collectOnCompletion = due > 0.005;
    this.completionPaymentAmount = due;
    this.completionPaymentMethod = a.preferred_payment_method ?? 'cash';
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
  pastEntry = false; pastDone = true; payNow = 'cash'; payAmount: number | null = null;
  discType: 'none' | 'amount' | 'percent' = 'none'; discValue: number | null = null;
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
    const bal = chosen ? Number(chosen.balance) : this.activePlans().filter((p) => p.plan_type === t).reduce((s, p) => s + Number(p.balance), 0);
    if (t !== 'hours') return { text: `₹${bal.toLocaleString('en-IN')} available`, short: false };
    const need = Number(this.bookHours || this.autoHours());
    return bal >= need ? { text: `Will deduct ${need} hrs · ${+(bal - need).toFixed(2)} hrs left after`, short: false }
      : { text: `Only ${bal} hrs left — short by ${+(need - bal).toFixed(2)} hrs. Deduct at completion instead.`, short: true };
  }
  thanks(a: Appointment) {
    const x = a as any;
    const used = x.plan_name ? ` ${x.plan_unit === 'hours' ? x.plan_deducted + ' hrs' : '₹' + x.plan_deducted} used from your ${x.plan_name} membership.` : '';
    const due = Number(a.balance_due || 0) > 0 ? ` Balance to pay: ₹${a.balance_due}.` : Number(a.paid_amount || 0) > 0 ? ` Paid: ₹${a.paid_amount}.` : '';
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
    const used = d ? ` ${d.unit === 'hours' ? d.amount + ' hrs' : '₹' + d.amount} used from your membership, ${d.unit === 'hours' ? d.remaining_balance + ' hrs' : '₹' + d.remaining_balance} left.` : '';
    const due = d?.balance_due ? ` Balance to pay: ₹${d.balance_due}.` : '';
    return this.waT.link(a.phone, 'receipt', { name: a.customer, service: a.service, spa: this.auth.spaName() ?? 'us', used, due,
      left: d ? (d.unit === 'hours' ? d.remaining_balance + ' hrs' : '₹' + d.remaining_balance) : '' });
  }

  need(p: CustomerPlan, a: Appointment) {
    return p.plan_type === 'hours' ? Number(this.deductHours ?? this.hoursNeeded(a)) : this.rupeesNeeded(a);
  }
  max0(n: number) { return Math.max(0, n); }
  async completeWith(type: 'hours' | 'rupees' | null, partial = false, planId?: number) {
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
        : result.payment ? 'Appointment completed and payment ' + result.payment.receipt_number + ' recorded · ₹' + Number(this.completionPaymentAmount).toFixed(2) + ' via ' + this.completionPaymentMethod + '.'
        : 'Appointment completed without prepaid-plan deduction.') + (d?.balance_due ? ` Collect Rs ${d.balance_due} for the rest.` : ''));
      this.receipt.set(this.planOnly() ? '' : this.receiptFor(a, d));
      const waLink = this.receipt() ? { label: 'Send WhatsApp receipt', href: this.receipt() } : undefined;
      if (result.payment) {
        const pay = result.payment;
        this.done.show({
          title: 'Appointment completed', subtitle: 'Payment ' + pay.receipt_number, amount: Number(this.completionPaymentAmount), amountLabel: 'received',
          rows: [{ k: 'Customer', v: a.customer ?? '' }, { k: 'Service', v: a.service ?? '' }, { k: 'Paid by', v: this.completionPaymentMethod.replace('_', ' ') },
            { k: 'Balance due', v: '₹' + Number(pay.balance_due).toFixed(2) }],
          pdf: () => this.api.download('/payments/' + pay.id + '/receipt'), fileName: 'receipt_' + pay.receipt_number + '.pdf', link: waLink,
        });
      } else if (d) {
        this.done.show({
          title: this.planOnly() ? 'Paid from membership' : 'Appointment completed', subtitle: d.plan_name,
          rows: [{ k: 'Customer', v: a.customer ?? '' }, { k: 'Service', v: a.service ?? '' },
            { k: 'Deducted', v: d.amount.toFixed(2) + ' ' + d.unit }, { k: 'Membership balance left', v: d.remaining_balance.toFixed(2) + ' ' + d.unit },
            ...(d.balance_due ? [{ k: 'Still to collect', v: '₹' + d.balance_due }] : [])],
          link: waLink,
        });
      }
      this.pendingCompletion.set(null);
      this.completionPlans.set([]);
      await this.load();
    } catch (e) {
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
