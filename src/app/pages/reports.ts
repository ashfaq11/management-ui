import { DtPipe, fmtDt } from '../shared/dt.pipe';
import { inr, inr2, CUR } from '../shared/money';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DurationPipe } from '../shared/duration.pipe';
import { Insights } from './insights';
import { ClosingSummary } from './closing';
import { PaginationComponent } from '../shared/pagination';
import { SearchSelect } from '../shared/search-select';
import { Api, errorText } from '../core/api';
import { Customer, IncentiveReport, Service, Summary, Therapist } from '../core/models';
import { thisMonth, today } from '../core/util';

interface PrepaidPlan {
  id: number; customer_id: number; customer: string; phone: string; name: string; plan_type: 'hours' | 'rupees';
  purchased_amount: number; balance: number; used_amount: number; expires_on: string | null; created_at: string;
}
interface PlanRedemption {
  id: number; appointment_id: number; amount: number; unit: 'hours' | 'rupees'; deducted_at: string;
  reversed_at: string | null; plan_id: number; plan_name: string; customer_id: number; customer: string; phone: string;
  start_at: string; duration_min: number; price: number; service: string; therapist: string;
}
interface PlanReport {
  from: string; to: string;
  summary: {
    plans_added: number; topups: number; topped_up_hours: number; topped_up_rupees: number; sold_hours: number; sold_rupees: number; available_hours: number; available_rupees: number;
    deducted_hours: number; deducted_rupees: number; reversed_hours: number; reversed_rupees: number; redemptions: number;
  };
  plans: PrepaidPlan[];
  redemptions: PlanRedemption[];
}

interface ShiftReport {
  from: string; to: string;
  summary: {
    shift_templates: number; assigned_therapists: number; shift_assignments: number;
    appointments: number; completed: number; completed_minutes: number; completed_revenue: number;
  };
  shifts: { id: number; name: string; start_time: string; end_time: string; is_active: boolean }[];
  assignments: {
    shift_id: number; shift_name: string; start_time: string; end_time: string; shift_is_active: boolean;
    day_of_week: number; day_name: string; therapist_id: number; therapist: string;
    appointment_count: number; completed_count: number; completed_minutes: number; completed_revenue: number;
  }[];
}

@Component({
  selector: 'app-reports', imports: [DtPipe, DurationPipe, FormsModule, DecimalPipe, Insights, ClosingSummary, PaginationComponent, SearchSelect],
  template: `
  <nav class="rtabs">@for (g of groups; track g.name) { <button [class.on]="group().name === g.name" (click)="tab = g.tabs[0][0]">{{ g.name }}</button> }</nav>
  <nav class="rsub">@for (t of group().tabs; track t[0]) { <button [class.on]="tab === t[0]" (click)="tab = t[0]">{{ t[1] }}</button> }</nav>
  @if (tab === 'daily' || tab === 'monthly') { <app-closing [mode]="tab" /> }
  @else if (!isLocal()) { <app-insights [kind]="tab" /> } @else {
  <header class="rhead">
    <h2 class="crumb">{{ group().name }} <i>&rsaquo;</i> {{ tabLabel() }} <span class="dot">&middot;</span> <span class="per">{{ periodLabel() }}</span>
      <span class="rchip" title="Date range">{{ rangeText() }}</span></h2>
    <div class="racts">
      <button class="s" (click)="download('pdf')" [disabled]="busy()">{{ busy() ? 'Preparing...' : 'Download PDF' }}</button>
      <button class="s" (click)="download('xlsx')" [disabled]="busy()">Export to Excel</button>
    </div>
  </header>
  <div class="card rfilters"><div class="fline">
    <div><label>Period</label>
      <select [ngModel]="mode" (ngModelChange)="mode = $event; load()">
        <option value="month">Month</option><option value="range">Date range</option><option value="year">Yearly financial report</option></select></div>
    @if (mode === 'month') {
      <div><label>Month</label>
        <input type="month" [ngModel]="month" (ngModelChange)="month = $event; load()"></div>
    } @else if (mode === 'year') {
      <div><label>Year basis</label><select [ngModel]="basis" (ngModelChange)="basis = $event; changeBasis()">
        <option value="financial">Financial year (Apr–Mar)</option><option value="calendar">Calendar year (Jan–Dec)</option></select></div>
      <div><label>{{ basis === 'financial' ? 'Financial year ending' : 'Calendar year' }}</label>
        <input type="number" min="2000" max="2100" [ngModel]="year" (ngModelChange)="year = +$event; changeYear()"></div>
    } @else {
      <div><label>From</label><input type="date" [max]="to" [ngModel]="from" (ngModelChange)="from = $event; load()"></div>
      <div><label>To</label><input type="date" [min]="from" [ngModel]="to" (ngModelChange)="to = $event; load()"></div>
    }
    <div class="more"><button type="button" class="s" [class.on]="moreOpen || filtered()" (click)="moreOpen = !moreOpen" [attr.aria-expanded]="moreOpen || filtered()">More filters{{ filtered() ? ' (on)' : '' }} {{ moreOpen || filtered() ? '▴' : '▾' }}</button>
      @if (filtered()) { <button type="button" class="s" (click)="clear()">Clear</button> }</div>
  </div>
  @if (moreOpen || filtered()) { <div class="row body" style="margin-top:10px">
    <div><label>Therapist</label>
      <select [ngModel]="therapistId" (ngModelChange)="therapistId = $event; load()">
        <option [ngValue]="null">All therapists</option>
        @for (t of therapists(); track t.id) { <option [ngValue]="t.id">{{ t.name }}</option> }
      </select></div>
    <div><label>Customer</label>
      <app-search-select [options]="cOpts()" [remote]="true" placeholder="All customers · type a name or phone" [value]="customerId"
        (valueChange)="pickCustomer($event)" (queryChange)="searchCustomers($event)" /></div>
    <div><label>Service</label>
      <select [ngModel]="serviceId" (ngModelChange)="serviceId = $event; load()">
        <option [ngValue]="null">All services</option>
        @for (x of services(); track x.id) { <option [ngValue]="x.id">{{ x.name }} · {{ x.duration_min }} min</option> }
      </select></div>
    <div><label>Payment type</label>
      <select [ngModel]="method" (ngModelChange)="method = $event; load()">
        <option [ngValue]="null">All payment types</option>
        <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
        <option value="bank_transfer">Bank transfer</option><option value="other">Other</option>
        <option value="plan">Paid from plan</option><option value="unpaid">Unpaid</option>
      </select></div>
  </div> }
  </div>
  @if (err()) { <div class="msg err">{{ err() }}</div> }
  @if (yearly(); as annual) {
    <section class="card" style="margin:16px 0">
      <h3>Year-over-year comparison</h3>
      <div class="glance">
        <div><span>Collections</span><b>{{ inr(annual.collected) }}</b><small>{{ delta(annual.collected, priorYearly()?.collected ?? 0) }} vs previous year</small></div>
        <div><span>Expenses</span><b>{{ inr(annual.expenses) }}</b><small>{{ delta(annual.expenses, priorYearly()?.expenses ?? 0) }} vs previous year</small></div>
        <div><span>Payroll</span><b>{{ inr(annual.payroll) }}</b><small>{{ delta(annual.payroll, priorYearly()?.payroll ?? 0) }} vs previous year</small></div>
        <div><span>Net profit</span><b>{{ inr(annual.profit) }}</b><small>{{ delta(annual.profit, priorYearly()?.profit ?? 0) }} vs previous year</small></div>
      </div>
      <h3>Monthly financial breakdown</h3>
      <div class="wrap"><table><tr><th>Month</th><th class="num">Service revenue</th><th class="num">Membership sales</th><th class="num">Retail sales</th><th class="num">Retail cost</th><th class="num">Tax</th><th class="num">Tips</th><th class="num">Collections</th><th class="num">Expenses</th><th class="num">Payroll</th><th class="num">Net profit</th></tr>
        @for (m of annual.monthly; track m.month) {
          <tr><td>{{ m.month }}</td><td class="num">{{ inr(m.revenue) }}</td><td class="num">{{ inr(m.plan_sales) }}</td><td class="num">{{ inr(m.retail_sales) }}</td><td class="num">{{ inr(m.retail_cost) }}</td><td class="num">{{ inr(m.pos_tax) }}</td><td class="num">{{ inr(m.tips) }}</td><td class="num">{{ inr(m.collected) }}</td><td class="num">{{ inr(m.expenses) }}</td><td class="num">{{ inr(m.payroll) }}</td><td class="num">{{ inr(m.profit) }}</td></tr>
        }
        <tr><th>Total</th><th class="num">{{ inr(annual.revenue) }}</th><th class="num">{{ inr(annual.plan_sales) }}</th><th class="num">{{ inr(annual.retail_sales) }}</th><th class="num">{{ inr(annual.retail_cost) }}</th><th class="num">{{ inr(annual.pos_tax) }}</th><th class="num">{{ inr(annual.tips) }}</th><th class="num">{{ inr(annual.collected) }}</th><th class="num">{{ inr(annual.expenses) }}</th><th class="num">{{ inr(annual.payroll) }}</th><th class="num">{{ inr(annual.profit) }}</th></tr>
      </table></div>
    </section>
  }
  @if ((tab === 'revenue' || tab === 'visits') && sum(); as s) {
    @if (tab === 'revenue') {
    <div class="figs">
      <div class="fig teal"><i class="ic">{{ C.sym }}</i><span>Service revenue</span><b>{{ inr(s.revenue) }}</b>
        <small>completed services</small></div>
      <div class="fig blue"><i class="ic">&#128722;</i><span>Product Revenue</span><b>{{ inr(s.retail_sales ?? 0) }}</b>
        <small>retail products sold · gross margin {{ inr(s.retail_gross_margin ?? 0) }}</small></div>
      <div class="fig blue"><i class="ic">&#10003;</i><span>Services done</span><b>{{ s.services_count }}</b>
        <small>{{ s.services_count ? inr(s.revenue / s.services_count) + ' avg' : '&nbsp;' }}</small></div>
      <div class="fig violet"><i class="ic">&#9719;</i><span>Service time</span><b>{{ hrs(s.minutes) }}</b>
        <small>{{ s.services_count ? hrs(s.minutes / s.services_count) + ' per service' : '&nbsp;' }}</small></div>
      @if (!filtered()) { <div class="fig amber"><i class="ic">&#9733;</i><span>New customers</span><b>{{ s.new_customers }}</b>
        <small>joined this period</small></div> }
    </div>
    @if (ov(); as o) {
      <h3>At a glance <small style="color:var(--mut);font-weight:500">counts only · open Detailed tabs for names</small></h3>
      <div class="glance">
        <div><span>Bookings</span><b>{{ o.bookings.total }}</b><small>{{ o.bookings.completed }} done · {{ o.bookings.booked }} upcoming · {{ o.bookings.cancelled }} cancelled · {{ o.bookings.no_show }} no-show</small></div>
        <div><span>Service hours</span><b>{{ +o.bookings.hours | number: '1.0-1' }}</b><small>{{ o.bookings.customers }} customers served</small></div>
        <div><span>Customers</span><b>{{ o.customers.new_visitors + o.customers.returning_visitors }}</b><small>{{ o.customers.new_visitors }} new · {{ o.customers.returning_visitors }} returning · {{ o.customers.signed_up }} signed up</small></div>
        <div><span>Memberships</span><b>{{ o.memberships.active }} active</b><small>{{ o.memberships.sold }} sold · {{ o.memberships.expiring_week }} expiring this week · {{ o.memberships.unpaid }} unpaid</small></div>
        <div><span>Membership hours used</span><b>{{ +o.memberships.hours_used | number: '1.0-2' }}</b><small>in this period</small></div>
        <div><span>Busiest</span><b>{{ o.busiest_day?.d || '—' }}</b><small>{{ o.busiest_hour ? 'around ' + hr(o.busiest_hour.h) : 'no bookings yet' }} · {{ o.therapists_active }} active therapists</small></div>
      </div>
    }
    }

    @if (s.by_method?.length) {
      <div class="breakup">@for (m of s.by_method; track m.method) {
        <span><em>{{ methodLabel(m.method) }}</em> {{ inr(m.services + (m.pos ?? 0) + m.plans) }}</span> }
        <span class="tot"><em>Total</em> {{ inr(sumIn(s.by_method)) }}</span>
        @if (s.paid_by_plan) { <span class="mute"><em>From plans</em> {{ inr(s.paid_by_plan) }}</span> }
      </div>
    }
    @if (s.collected != null && !filtered()) {
      <div class="flow">
        <h4>Money this period</h4>
        <div class="steps">
          <div class="step"><span>Service revenue</span><b>{{ inr(s.revenue) }}</b></div>
          <div class="step minus"><span>&minus; Paid from plans</span><b>{{ inr(-(s.paid_by_plan ?? 0)) }}</b></div>
          @if (s.waived) { <div class="step minus"><span>&minus; Written off at checkout</span><b>{{ inr(-s.waived) }}</b></div> }
          <div class="step plus"><span>+ Plan sales</span><b>{{ inr(s.plan_sales ?? 0) }}</b>
            @if (s.plan_dues) { <small style="color:var(--gold)">{{ inr(s.plan_dues) }} pending ({{ s.plan_dues_count }})</small> }</div>
          @if (s.retail_sales) { <div class="step plus"><span>+ Product Revenue</span><b>{{ inr(s.retail_sales) }}</b></div> }
          @if (s.pos_tax) { <div class="step"><span>Tax collected</span><b>{{ inr(s.pos_tax) }}</b></div> }
          @if (s.tips) { <div class="step"><span>Tips / gratuity</span><b>{{ inr(s.tips) }}</b></div> }
          <div class="step sum"><span>= Billed</span><b>{{ inr(s.billed ?? s.collected) }}</b></div>
          <div class="step"><span>Money received (after refunds)</span><b>{{ inr(s.collected) }}</b></div>
          @if (s.retail_cost) { <div class="step minus"><span>&minus; Retail product cost</span><b>{{ inr(-(s.retail_cost ?? 0)) }}</b></div> }
          @if (s.profit != null) { <div class="step minus"><span>&minus; Payroll</span><b>{{ inr(-(s.payroll ?? 0)) }}</b></div> }
          <div class="step minus"><span>&minus; Expenses</span><b>{{ inr(-(s.expenses ?? 0)) }}</b></div>
        </div>
        @if (s.profit != null) {
          <div class="net" [class.neg]="s.profit < 0"><span>Net profit</span><b>{{ inr(s.profit) }}</b>
            <small>{{ (s.billed ?? s.collected) ? (s.profit / (s.billed ?? s.collected) * 100 | number: '1.0-0') + '% of billed' : '' }}</small></div>
          @if ((s.billed ?? s.collected) > 0) {
            <div class="bar">
              <i [style.width.%]="pct(s.payroll ?? 0, s.billed ?? s.collected)" style="background:var(--violet)"></i>
              <i [style.width.%]="pct(s.expenses ?? 0, s.billed ?? s.collected)" style="background:var(--gold)"></i>
              <i [style.width.%]="pct(s.profit > 0 ? s.profit : 0, s.billed ?? s.collected)" style="background:var(--ok)"></i>
            </div>
            <div class="legend"><span><em style="background:var(--violet)"></em>Payroll</span>
              <span><em style="background:var(--gold)"></em>Expenses</span><span><em style="background:var(--ok)"></em>Profit</span></div>
          }
        } @else { <p class="hint" style="margin:10px 0 0">Pick a whole month without filters to see payroll and net profit.</p> }
      </div>
    }
    @if (s.by_method?.length) {
      <h3>Money by payment source</h3>
      <div class="wrap"><table><tr><th>Source</th><th class="num">Services</th><th class="num">POS</th><th class="num">Plan sales</th><th class="num">Expenses</th><th class="num">Net</th></tr>
        @for (m of s.by_method; track m.method) {
          <tr><td><b>{{ methodLabel(m.method) }}</b></td><td class="num">{{ inr(m.services) }}</td><td class="num">{{ inr(m.pos ?? 0) }}</td><td class="num">{{ inr(m.plans) }}</td>
            <td class="num">{{ m.expenses ? inr(-m.expenses) : '—' }}</td><td class="num"><b>{{ inr(m.net) }}</b></td></tr>
        }
        @if (s.paid_by_plan) { <tr><td>Membership plan (no new money)</td><td class="num">{{ inr(s.paid_by_plan) }}</td><td></td><td></td><td></td><td class="num">—</td></tr> }
      </table></div>
    }
    @if (tab === 'visits') {
    @if (s.plan_lines?.length) {
      <h3>Plan sales ({{ s.plan_lines!.length }})</h3>
      <div class="wrap"><table><tr><th>Date</th><th>Customer</th><th>Plan</th><th>Kind</th><th class="num">Amount</th><th class="num">Paid</th></tr>
      @for (x of s.plan_lines.slice((planLinesPage() - 1) * pageSize(), planLinesPage() * pageSize()); track $index) {
        <tr><td>{{ when(x.at) }}</td><td>{{ x.customer }}</td><td>{{ x.plan }}</td><td>{{ x.kind === 'topup' ? 'Top-up' : 'New' }}</td>
          <td class="num">{{ x.amount | number: '1.0-2' }} {{ x.plan_type === 'hours' ? 'hrs' : C.sym + '' }}</td><td class="num">{{ x.price_paid | number: '1.2-2' }}</td></tr>
      }
      <tr><th colspan="5">Total</th><th class="num">{{ s.plan_sales | number: '1.2-2' }}</th></tr></table></div>
      <app-pagination [total]="s.plan_lines.length" [page]="planLinesPage()" [pageSize]="pageSize()" (pageChange)="planLinesPage.set($event)" (sizeChange)="pageSize.set($event); resetPages()" />
      <p class="hint">Money collected includes service balances, membership sales, retail sales, tax and tips. Net profit deducts retail product cost, payroll and expenses; tax is excluded from profit.</p>
    }
    }

    @if (tab === 'revenue') {
    <h3>By service</h3>
    <div class="wrap"><table><tr><th>Service</th><th class="num">Done</th><th class="num">Time</th><th class="num">Revenue</th></tr>
    @for (x of s.by_service; track x.service) {
      <tr><td>{{ x.service }}</td><td class="num">{{ x.count }}</td><td class="num">{{ hrs(x.minutes) }}</td><td class="num">{{ x.revenue | number: '1.2-2' }}</td></tr>
    } @empty { <tr><td colspan="4">No completed services this month</td></tr> }
    </table></div>
    @if (s.product_lines?.length) {
      <h3 style="margin-top:18px">Product sales</h3>
      <div class="wrap"><table><tr><th>Product</th><th class="num">Quantity sold</th><th class="num">Product Revenue</th><th class="num">Cost</th><th class="num">Gross margin</th></tr>
        @for (x of s.product_lines.slice((productsPage() - 1) * pageSize(), productsPage() * pageSize()); track x.product) {
          <tr><td>{{ x.product }}</td><td class="num">{{ x.quantity | number: '1.0-3' }}</td>
            <td class="num">{{ inr(x.revenue) }}</td><td class="num">{{ inr(x.cost) }}</td><td class="num">{{ inr(x.gross_margin) }}</td></tr>
        }
        <tr><th>Total</th><th class="num">{{ productQuantity(s.product_lines) | number: '1.0-3' }}</th>
          <th class="num">{{ inr(s.retail_sales ?? 0) }}</th><th class="num">{{ inr(s.retail_cost ?? 0) }}</th>
          <th class="num">{{ inr(s.retail_gross_margin ?? 0) }}</th></tr>
      </table></div>
      <app-pagination [total]="s.product_lines.length" [page]="productsPage()" [pageSize]="pageSize()" (pageChange)="productsPage.set($event)" (sizeChange)="pageSize.set($event); resetPages()" />
    } @else { <p class="hint">No product sales in this period.</p> }

    }
    @if (tab === 'visits') {
    <details class="sec" open><summary>By therapist <small>services and amount per therapist</small></summary><div class="body">
    <div class="wrap"><table><tr><th>Therapist / service</th><th class="num">Done</th><th class="num">Time</th><th class="num">Amount</th></tr>
    @for (t of s.by_therapist; track t.therapist_id) {
      <tr style="font-weight:700;background:var(--acc-soft)"><td>{{ t.therapist }}</td><td class="num">{{ t.count }}</td><td class="num">{{ hrs(t.minutes) }}</td>
        <td class="num">{{ t.revenue | number: '1.2-2' }}</td></tr>
      @for (x of t.services; track x.service) {
        <tr><td style="padding-left:20px">{{ x.service }}</td><td class="num">{{ x.count }}</td><td class="num">{{ hrs(x.minutes) }}</td>
          <td class="num">{{ x.revenue | number: '1.2-2' }}</td></tr>
      }
    } @empty { <tr><td colspan="4">No completed services this month</td></tr> }
    </table></div>

    </div></details>
    <details class="sec" open><summary>All services done ({{ s.lines.length }}) <small>every visit with customer and therapist</small></summary><div class="body">
    <div class="wrap"><table><tr><th>Date</th><th>Customer</th><th>Service</th><th>Therapist</th><th>Duration</th><th>Paid via</th><th class="num">Price</th></tr>
    @for (x of s.lines.slice((serviceLinesPage() - 1) * pageSize(), serviceLinesPage() * pageSize()); track x.id) {
      <tr><td>{{ when(x.start_at) }}</td><td>{{ x.customer }}</td><td>{{ x.service }}</td><td>{{ x.therapist }}</td><td>{{ x.duration_min | dur }}</td><td>{{ via(x.paid_via) }}</td>
        <td class="num">{{ x.price | number: '1.2-2' }}</td></tr>
    } @empty { <tr><td colspan="7">No completed services this month</td></tr> }
    @if (s.lines.length) {
      <tr><th colspan="4">Total</th><th>{{ s.minutes | dur }}</th><th></th><th class="num">{{ s.revenue | number: '1.2-2' }}</th></tr>
    }
    </table></div>
    <app-pagination [total]="s.lines.length" [page]="serviceLinesPage()" [pageSize]="pageSize()" (pageChange)="serviceLinesPage.set($event)" (sizeChange)="pageSize.set($event); resetPages()" />
    </div></details>
    }
  }
  @if (tab === 'musage' && planReport(); as p) {
    <h2 style="margin-top:22px">Membership reporting</h2>
    <p style="color:var(--mut)">Plan sales are for the selected period. Available balances show current, non-expired customer wallets.</p>
    <div class="grid">
      <div><label>Hours sold in period</label><h2>{{ p.summary.sold_hours | number: '1.2-2' }} hrs</h2></div>
      <div><label>Rupees sold in period</label><h2>{{ inr2(p.summary.sold_rupees) }}</h2></div>
      <div><label>Hours available now</label><h2>{{ p.summary.available_hours | number: '1.2-2' }} hrs</h2></div>
      <div><label>Rupees available now</label><h2>{{ inr2(p.summary.available_rupees) }}</h2></div>
      <div><label>Hours deducted in period</label><h2>{{ p.summary.deducted_hours | number: '1.2-2' }} hrs</h2>
        <small>Reversed: {{ p.summary.reversed_hours | number: '1.2-2' }} hrs</small></div>
      <div><label>Rupees deducted in period</label><h2>{{ inr2(p.summary.deducted_rupees) }}</h2>
        <small>Reversed: {{ inr2(p.summary.reversed_rupees) }}</small></div>
      <div><label>Memberships sold</label><h2>{{ p.summary.plans_added }}</h2>
        <small>Top-ups: {{ p.summary.topups }} · {{ p.summary.topped_up_hours | number: '1.0-2' }} hrs · {{ inr2(p.summary.topped_up_rupees) }}</small></div>
      <div><label>Redemption records</label><h2>{{ p.summary.redemptions }}</h2></div>
    </div>

    <h3>Memberships sold in period</h3>
    <div class="wrap"><table><tr><th>Customer</th><th>Plan</th><th>Type</th><th class="num">Purchased</th><th class="num">Used</th><th class="num">Current balance</th><th>Expiry</th></tr>
      @for (x of p.plans.slice((plansPage() - 1) * pageSize(), plansPage() * pageSize()); track x.id) {
        <tr><td>{{ x.customer }}<br><small>{{ x.phone }}</small></td><td>{{ x.name }}</td>
          <td>{{ x.plan_type === 'hours' ? 'Hours' : 'Rupees' }}</td>
          <td class="num">{{ x.plan_type === 'hours' ? (x.purchased_amount | number: '1.2-2') + ' hrs' : inr2(x.purchased_amount) }}</td>
          <td class="num">{{ x.plan_type === 'hours' ? (x.used_amount | number: '1.2-2') + ' hrs' : inr2(x.used_amount) }}</td>
          <td class="num"><strong>{{ x.plan_type === 'hours' ? (x.balance | number: '1.2-2') + ' hrs' : inr2(x.balance) }}</strong></td>
          <td>{{ (x.expires_on | dt) || 'Never' }}</td></tr>
      } @empty { <tr><td colspan="7">No plans were added in this period.</td></tr> }
    </table></div>
    <app-pagination [total]="p.plans.length" [page]="plansPage()" [pageSize]="pageSize()" (pageChange)="plansPage.set($event)" (sizeChange)="pageSize.set($event); resetPages()" />

    <h3 style="margin-top:16px">Plan deductions and reversals</h3>
    <div class="wrap"><table><tr><th>Appointment</th><th>Customer</th><th>Service</th><th>Therapist</th><th>Plan</th><th class="num">Amount</th><th>Deducted at</th><th>Reversed at</th></tr>
      @for (x of p.redemptions.slice((redemptionsPage() - 1) * pageSize(), redemptionsPage() * pageSize()); track x.id) {
        <tr><td>#{{ x.appointment_id }}<br><small>{{ when(x.start_at) }}</small></td>
          <td>{{ x.customer }}<br><small>{{ x.phone }}</small></td><td>{{ x.service }}</td><td>{{ x.therapist }}</td><td>{{ x.plan_name }}</td>
          <td class="num">{{ x.unit === 'hours' ? (x.amount | number: '1.2-2') + ' hrs' : inr2(x.amount) }}</td>
          <td>{{ when(x.deducted_at) }}</td><td>{{ x.reversed_at ? when(x.reversed_at) : '—' }}</td></tr>
      } @empty { <tr><td colspan="8">No plan deductions or reversals in this period.</td></tr> }
    </table></div>
    <app-pagination [total]="p.redemptions.length" [page]="redemptionsPage()" [pageSize]="pageSize()" (pageChange)="redemptionsPage.set($event)" (sizeChange)="pageSize.set($event); resetPages()" />
  }

  @if (shiftErr()) { <div class="msg">{{ shiftErr() }}</div> }
  @if (tab === 'shifts' && shiftReport(); as sh) {
    <h2 style="margin-top:24px">Therapist shift reporting</h2>
    <p style="color:var(--mut)">Weekly roster and service activity for {{ sh.from }} to {{ sh.to }}. Shift hours are configured under Therapists &amp; services.</p>

    @if (sh.summary.appointments > 0) {
    <div class="wrap shift-sum"><table>
      <tr><th class="num">Therapists assigned</th><th class="num">Weekly assignments</th><th class="num">Appointments in shifts</th><th class="num">Completed</th><th class="num">Time delivered</th><th class="num">Service value</th></tr>
      <tr><td class="num"><strong>{{ sh.summary.assigned_therapists }}</strong></td><td class="num"><strong>{{ sh.summary.shift_assignments }}</strong></td>
        <td class="num"><strong>{{ sh.summary.appointments }}</strong></td><td class="num"><strong>{{ sh.summary.completed }}</strong></td>
        <td class="num"><strong>{{ hrs(sh.summary.completed_minutes) }}</strong></td><td class="num"><strong>{{ inr2(sh.summary.completed_revenue) }}</strong></td></tr>
    </table></div>
    } @else {
    <p class="hint" style="margin:8px 0">No appointments in shifts yet &middot; {{ sh.summary.assigned_therapists }} therapist(s) rostered on {{ sh.summary.shift_assignments }} weekly shift(s).</p>
    }

    <h3 style="margin-top:16px">Shift templates <span class="badge mute">{{ sh.summary.shift_templates }}</span></h3>
    <div class="chips" style="margin:0 0 6px">
      @for (x of sh.shifts; track x.id) {
        <span class="badge" [class.mute]="!x.is_active">{{ x.name }} · {{ x.start_time.slice(0,5) }}–{{ x.end_time.slice(0,5) }}{{ x.is_active ? '' : ' (inactive)' }}</span>
      } @empty { <span style="color:var(--mut)">No shift templates created yet.</span> }
    </div>

    <h3 style="margin-top:16px">Weekly roster</h3>
    <div class="rlegend"><span><i class="sd morning"></i>Morning</span><span><i class="sd evening"></i>Evening</span>
      <span><i class="sd today"></i>Today</span><span class="badge ok">On now</span><span class="badge gold">Next shift</span></div>
    <div class="wrap rscroll"><table class="roster">
      <tr><th class="stick">Therapist</th>@for (d of dayShort; track d; let i = $index) { <th [class.todaycol]="i === todayIdx()">{{ d }}{{ i === todayIdx() ? ' · today' : '' }}</th> }
        <th class="num">Appts</th><th class="num">Done</th><th class="num">Time</th><th class="num">Value</th></tr>
      @for (r of roster(); track r.id) {
        <tr><td class="stick"><strong>{{ r.name }}</strong>
            @if (status(r); as st) { <br><span class="badge" [class.ok]="st.kind === 'now'" [class.gold]="st.kind === 'next'">{{ st.text }}</span> }</td>
          @for (d of days; track d) {
            <td [class.todaycol]="d === todayIdx()">@for (x of r.days[d]; track x.shift_id) { <div class="rs" [class.off]="!x.shift_is_active"><b><i class="sd" [class]="'sd ' + shiftKind(x)"></i>{{ x.shift_name }}</b><small>{{ x.start_time.slice(0,5) }}–{{ x.end_time.slice(0,5) }}</small></div> } @empty { <span class="dash">–</span> }</td>
          }
          <td class="num">{{ r.appts }}</td><td class="num">{{ r.done }}</td><td class="num">{{ hrs(r.minutes) }}</td><td class="num">{{ inr2(r.value) }}</td></tr>
      } @empty { <tr><td colspan="12">No weekly therapist shifts assigned.</td></tr> }
    </table></div>
  }

  @if (tab === 'incentives' && mode === 'month' && inc(); as i) {
    <h2 style="margin-top:16px">Therapist incentives</h2>
    <div class="wrap"><table><tr><th>Therapist</th><th class="num">Services</th><th class="num">Revenue</th><th class="num">%</th><th class="num">Incentive</th><th class="num">Extra</th></tr>
    @for (x of incRows(i); track x.therapist_id) {
      <tr><td>{{ x.therapist }}</td><td class="num">{{ x.services_count }}</td><td class="num">{{ x.service_revenue | number: '1.2-2' }}</td>
        <td class="num">{{ x.incentive_percent }}</td><td class="num">{{ x.incentive | number: '1.2-2' }}</td><td class="num">{{ x.extra_incentive | number: '1.2-2' }}</td></tr>
    }
    @if (therapistId == null) {
      <tr><th colspan="5">Total incentive (incl. extra)</th><th class="num">{{ i.total_incentive | number: '1.2-2' }}</th></tr>
    }</table></div>
  }
  }`,
  styles: [`
    .rhead{display:flex;align-items:center;justify-content:space-between;gap:10px 16px;flex-wrap:wrap;margin:0 0 10px}
    .crumb{margin:0;font-size:18px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .crumb i{font-style:normal;color:var(--mut)} .crumb .dot,.crumb .per{color:var(--mut);font-weight:600}
    .rchip{font-size:12px;font-weight:600;padding:2px 10px;border-radius:99px;background:var(--acc-soft);color:var(--acc)}
    .racts{display:flex;gap:8px;flex-wrap:wrap} .racts button{margin:0;white-space:nowrap;min-height:34px;padding:6px 14px}
    .rfilters{padding:12px 14px;margin-bottom:14px}
    .fline{display:flex;align-items:flex-end;gap:10px 14px;flex-wrap:wrap}
    .fline>div{min-width:0} .fline select,.fline input{min-width:140px}
    .more{display:flex;gap:8px;margin-left:auto} .more button{margin:0;min-height:38px;white-space:nowrap}
    .more button.on{border-color:var(--acc);color:var(--acc)}
    .rscroll{overflow-x:auto;max-width:100%}
    .roster{min-width:900px} .roster th,.roster td{padding:6px 8px;vertical-align:top}
    .roster td.num,.roster th.num{white-space:nowrap}
    .roster .stick{position:sticky;left:0;z-index:1;background:var(--card);min-width:110px;box-shadow:1px 0 0 var(--line)}
    .roster .todaycol{background:var(--acc-soft)} .roster th.todaycol{color:var(--acc)}
    .roster tr:hover td.stick{background:var(--acc-soft)}
    .sd{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;vertical-align:middle;background:var(--mut)}
    .sd.morning{background:var(--gold)} .sd.evening{background:var(--violet)} .sd.today{background:var(--acc)}
    .rlegend{display:flex;gap:14px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--mut);margin:0 0 8px}
    .badge.ok{background:var(--ok-soft);color:var(--ok)}
  `],
})
export class Reports implements OnInit {
  protected readonly C = CUR;
  tab = 'revenue';
  groups: { name: string; tabs: [string, string][] }[] = [
    { name: 'Overview', tabs: [['revenue', 'Summary'], ['daily', 'Daily closing'], ['monthly', 'Monthly closing']] },
    { name: 'Sales', tabs: [['visits', 'All visits'], ['payments', 'Payments'], ['dues', 'Pending dues'], ['busy', 'Busy hours']] },
    { name: 'Staff', tabs: [['therapists', 'Performance'], ['utilisation', 'Utilisation'], ['shifts', 'Shifts'], ['incentives', 'Incentives']] },
    { name: 'Clients', tabs: [['customers', 'Top customers'], ['repeat', 'Repeat customers'], ['lapsed', 'Not seen lately'], ['cancellations', 'Cancellations']] },
    { name: 'Memberships', tabs: [['plans', 'All memberships'], ['musage', 'Sold & used'], ['expiring', 'Expiring soon']] },
    { name: 'Expenses', tabs: [['expenses', 'By type']] },
  ];
  moreOpen = false;
  tabLabel() { return this.group().tabs.find((t) => t[0] === this.tab)?.[1] ?? ''; }
  periodLabel() {
    if (this.mode === 'month') { const [y, m] = this.month.split('-'); return m ? `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m - 1]} ${y}` : ''; }
    if (this.mode === 'year') return this.basis === 'financial' ? `FY ${this.year - 1}-${String(this.year).slice(2)}` : `${this.year}`;
    return 'Custom range';
  }
  rangeText() {
    const d = (v: string) => fmtDt(v + 'T00:00', 'd');
    if (this.mode === 'month' && this.month) {
      const [y, m] = this.month.split('-').map(Number);
      const last = new Date(y, m, 0).getDate();
      return `${d(this.month + '-01')} – ${d(this.month + '-' + String(last).padStart(2, '0'))}`;
    }
    const p = this.period();
    return `${d(p['from'])} – ${d(p['to'])}`;
  }
  /** 0 = Monday, matching the roster's day_of_week. */
  todayIdx() { return (new Date(today() + 'T00:00').getDay() + 6) % 7; }
  shiftKind(x: { start_time: string; shift_name: string }) {
    return /even|night|pm/i.test(x.shift_name) ? 'evening' : /morn|am\b/i.test(x.shift_name) ? 'morning' : (+x.start_time.slice(0, 2) < 12 ? 'morning' : 'evening');
  }
  status(r: { days: ShiftReport['assignments'][] }): { kind: 'now' | 'next'; text: string } | null {
    const now = new Date(); const t = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const ti = this.todayIdx();
    const cur = r.days[ti].find((x) => x.shift_is_active && x.start_time.slice(0, 5) <= t && t < x.end_time.slice(0, 5));
    if (cur) return { kind: 'now', text: 'On now' };
    for (let k = 0; k < 7; k++) {
      const d = (ti + k) % 7;
      const nx = r.days[d].filter((x) => x.shift_is_active && (k > 0 || x.start_time.slice(0, 5) > t)).sort((a, b) => a.start_time.localeCompare(b.start_time))[0];
      if (nx) return { kind: 'next', text: `Next shift ${k === 0 ? 'today' : k === 1 ? 'tomorrow' : this.dayShort[d]} ${nx.start_time.slice(0, 5)}` };
    }
    return null;
  }
  isLocal() { return ['revenue', 'visits', 'musage', 'shifts', 'incentives'].includes(this.tab); }
  ov = signal<any>(null);
  hr(h: number) { return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`; }
  group() { return this.groups.find((g) => g.tabs.some((t) => t[0] === this.tab)) ?? this.groups[0]; }
  private api = inject(Api);
  mode: 'month' | 'range' | 'year' = 'month'; from = thisMonth() + '-01'; to = today();
  month = thisMonth(); year = new Date().getFullYear() + (new Date().getMonth() >= 3 ? 1 : 0); basis: 'financial' | 'calendar' = 'financial';
  yearly = signal<any>(null); priorYearly = signal<any>(null); therapistId: number | null = null;
  therapists = signal<Therapist[]>([]); customers = signal<Customer[]>([]); services = signal<Service[]>([]);
  customerId: number | null = null; serviceId: number | null = null;
  /** Customers matching what was typed (the server returns at most 200), so any customer can be chosen, not only the first 200. */
  private customerSearchSeq = 0;
  private pickedCustomer = signal<Customer | null>(null);
  cOpts = computed(() => {
    const all = this.customers(); const p = this.pickedCustomer();
    const list = p && !all.some((c) => c.id === p.id) ? [p, ...all] : all;
    return list.map((c) => ({ id: c.id, label: c.name, hint: c.phone }));
  });
  async searchCustomers(q: string) {
    const seq = ++this.customerSearchSeq;
    try {
      const found = await this.api.get<Customer[]>('/customers', { q: q.trim() });
      if (seq === this.customerSearchSeq) this.customers.set(found);
    } catch { /* keep the last list */ }
  }
  pickCustomer(id: number | null | undefined) {
    this.customerId = id ?? null;
    this.pickedCustomer.set(this.customers().find((c) => c.id === id) ?? null);
    void this.load();
  }
  busy = signal(false); pageSize = signal(10); planLinesPage = signal(1); productsPage = signal(1); plansPage = signal(1); redemptionsPage = signal(1); serviceLinesPage = signal(1); sum = signal<Summary | null>(null); inc = signal<IncentiveReport | null>(null);
  planReport = signal<PlanReport | null>(null); shiftReport = signal<ShiftReport | null>(null);
  shiftErr = signal(''); err = signal('');
  readonly days = [0, 1, 2, 3, 4, 5, 6]; readonly dayShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  roster = computed(() => {
    const byT = new Map<number, { id: number; name: string; days: ShiftReport['assignments'][]; appts: number; done: number; minutes: number; value: number }>();
    for (const x of this.shiftReport()?.assignments ?? []) {
      let r = byT.get(x.therapist_id);
      if (!r) { r = { id: x.therapist_id, name: x.therapist, days: this.days.map(() => []), appts: 0, done: 0, minutes: 0, value: 0 }; byT.set(x.therapist_id, r); }
      r.days[x.day_of_week].push(x);
      r.appts += x.appointment_count; r.done += x.completed_count; r.minutes += +x.completed_minutes; r.value += +x.completed_revenue;
    }
    return [...byT.values()].sort((a, b) => a.name.localeCompare(b.name));
  });

  async ngOnInit() {
    try {
      const [t, c, sv] = await Promise.all([this.api.get<Therapist[]>('/therapists'),
        this.api.get<Customer[]>('/customers'), this.api.get<Service[]>('/services')]);
      this.therapists.set(t); this.customers.set(c); this.services.set(sv);
    } catch { /* the filters just stay empty */ }
    return this.load();
  }

  resetPages() { this.planLinesPage.set(1); this.productsPage.set(1); this.plansPage.set(1); this.redemptionsPage.set(1); this.serviceLinesPage.set(1); }

  async load() {
    this.resetPages();
    if (this.mode === 'month' ? !this.month : this.mode === 'year' ? !this.year : !(this.from && this.to)) return;
    try {
      if (this.mode === 'year') {
        const [annual, previous] = await Promise.all([
          this.api.get<any>('/reports/yearly', { year: this.year, basis: this.basis, therapist_id: this.therapistId ?? undefined, customer_id: this.customerId ?? undefined, service_id: this.serviceId ?? undefined, method: this.method ?? undefined }),
          this.api.get<any>('/reports/yearly', { year: this.year - 1, basis: this.basis, therapist_id: this.therapistId ?? undefined, customer_id: this.customerId ?? undefined, service_id: this.serviceId ?? undefined, method: this.method ?? undefined })]);
        this.yearly.set(annual); this.priorYearly.set(previous); this.sum.set(annual); this.ov.set(null);
        this.from = annual.from; this.to = annual.to;
      } else {
        this.yearly.set(null); this.priorYearly.set(null);
        this.api.get<any>('/reports/overview', this.period()).then((o) => this.ov.set(o)).catch(() => this.ov.set(null));
      }
      const [s, i, p] = await Promise.all([
        this.mode === 'year' ? Promise.resolve(this.yearly() as Summary) : this.api.get<Summary>('/reports/summary', this.query()),
        this.api.get<IncentiveReport>('/reports/incentives', { month: this.month }),
        this.api.get<PlanReport>('/reports/plans', { ...this.period(), customer_id: this.customerId ?? undefined })]);
      this.sum.set(s); this.inc.set(i); this.planReport.set(p); this.err.set('');
      try {
        const sh = await this.api.get<ShiftReport>('/reports/shifts', { ...this.period(), therapist_id: this.therapistId ?? undefined });
        this.shiftReport.set(sh); this.shiftErr.set('');
      } catch (e) {
        this.shiftReport.set(null);
        this.shiftErr.set('Shift reporting is unavailable until the backend shift update is deployed. Other reports are still available.');
      }
    } catch (e) { this.err.set(errorText(e)); }
  }

  /** The same report (period + filters) as a PDF, or every completed service as a CSV for Excel. */
  async download(kind: 'pdf' | 'xlsx') {
    this.busy.set(true);
    try {
      let res: { blob: Blob; name: string | null };
      if (this.mode === 'year' && this.yearly()) {
        const annual = this.yearly();
        const rows = annual.monthly.map((m: any) => [m.month, m.revenue, m.plan_sales, m.retail_sales, m.retail_cost, m.pos_tax, m.tips, m.collected, m.expenses, m.payroll, m.profit]);
        rows.push(['TOTAL', annual.revenue, annual.plan_sales, annual.retail_sales, annual.retail_cost, annual.pos_tax, annual.tips, annual.collected, annual.expenses, annual.payroll, annual.profit]);
        res = await this.api.postBlob(`/export/${kind}`, { title: 'Yearly Financial Report', period: `${annual.from} to ${annual.to}`,
          columns: ['Month', 'Service revenue', 'Membership sales', 'Retail sales', 'Retail cost', 'Tax collected', 'Tips', 'Collections', 'Expenses', 'Payroll', 'Net profit'], rows });
      } else {
        const q = Object.entries(this.query()).filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
        res = await this.api.download(`/reports/summary/${kind}?${q}`);
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(res.blob);
      a.download = res.name || `report.${kind}`;
      a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { this.err.set(errorText(e)); }
    this.busy.set(false);
  }

  query(): Record<string, string | number | undefined> {
    return { ...this.period(), therapist_id: this.therapistId ?? undefined,
      customer_id: this.customerId ?? undefined, service_id: this.serviceId ?? undefined, method: this.method ?? undefined };
  }
  method: string | null = null;
  filtered() { return this.therapistId != null || this.customerId != null || this.serviceId != null || this.method != null; }
  clear() { this.therapistId = this.customerId = this.serviceId = null; this.method = null; void this.load(); }
  sumIn(rows: { services: number; pos?: number; plans: number }[]) { return rows.reduce((a, m) => a + m.services + (m.pos ?? 0) + m.plans, 0); }
  productQuantity(rows: { quantity: number }[]) { return rows.reduce((a, x) => a + Number(x.quantity || 0), 0); }
  via(v?: string | null) {
    if (!v) return '—'; if (v === 'plan') return 'Plan'; if (v === 'unpaid') return 'Unpaid';
    return v.split(',').map((m) => this.methodLabel(m)).join(', ');
  }

  /** Query for the chosen period: a month, or a from/to range (both days included). */
  period(): Record<string, string> {
    if (this.mode === 'month') return { month: this.month };
    if (this.mode === 'year') return this.basis === 'financial'
      ? { from: `${this.year - 1}-04-01`, to: `${this.year}-03-31` }
      : { from: `${this.year}-01-01`, to: `${this.year}-12-31` };
    return { from: this.from, to: this.to };
  }
  changeYear() { void this.load(); }
  changeBasis() { void this.load(); }
  delta(current: number, previous: number) { return previous === 0 ? (current === 0 ? '0%' : '—') : `${current >= previous ? '+' : ''}${((current - previous) / Math.abs(previous) * 100).toFixed(1)}%`; }

  incRows(i: IncentiveReport) {
    return this.therapistId == null ? i.therapists : i.therapists.filter((t) => t.therapist_id === this.therapistId);
  }

  /** "2026-11-12T09:00" -> "12 Nov, 09:00" (already the spa's local time). */
  when(v: string): string { return fmtDt(v); }
  /** 90 -> '1 h 30 min' */
  hrs(m?: number) { m = Math.round(+(m ?? 0)); const h = Math.floor(m / 60); return (h ? h + ' h ' : '') + (m % 60 || !h ? (m % 60) + ' min' : '').trim(); }
  readonly inr = inr; readonly inr2 = inr2;
  pct(part: number, whole: number) { return whole > 0 ? Math.max(0, Math.min(100, (part / whole) * 100)) : 0; }
  methodLabel(m: string) { return ({ cash: 'Cash', upi: 'UPI', card: 'Card', bank_transfer: 'Bank transfer', other: 'Other' } as Record<string, string>)[m] ?? m; }
  inGroup(keys: string[]) { return keys.includes(this.tab); }
}
