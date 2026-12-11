import { autoRefresh } from '../shared/auto-refresh';
import { DecimalPipe } from '@angular/common';
import { DtPipe } from '../shared/dt.pipe';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { DashboardData } from '../core/models';
import { TodayBookings } from '../shared/today-bookings';
import { Skeleton } from '../shared/skeleton';
import { Sparkline } from '../shared/sparkline';
import { Comparison, TrendMetric, compareWindows, hasComparison, lastDays, series } from '../shared/trends';

import { CUR } from '../shared/money';
interface OperationsAlerts {
  low_stock: number;
  appointment_dues: { count: number; amount: number };
  membership_dues: { count: number; amount: number };
  expiring_memberships: number;
  invoice_mismatches: { count: number; difference: number };
  refund_exceptions: number;
  open_support_tickets: number;
}

@Component({
  selector: 'app-dashboard',
  imports: [DtPipe, DecimalPipe, RouterLink, TodayBookings, Skeleton, Sparkline],
  styles: [`
    .welcome{padding:26px 28px;border-radius:22px;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:18px;background:radial-gradient(ellipse at 85% 15%,rgba(255,255,255,.16),transparent 34%),linear-gradient(115deg,var(--hdr1),var(--hdr2) 62%,var(--hdr3));color:#fff;margin-bottom:18px;box-shadow:0 14px 34px rgba(18,58,70,.14)}
    .metric{border-radius:17px;box-shadow:var(--shadow);position:relative;overflow:hidden;background:linear-gradient(145deg,var(--card),color-mix(in srgb,var(--card) 92%,var(--acc-soft)));border:1px solid var(--line);padding:16px 17px;min-width:0;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
    .metric:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--metric-color) 35%,var(--line));box-shadow:0 9px 24px rgba(20,40,50,.08)}
    .panel{border:1px solid var(--line);border-radius:18px;box-shadow:var(--shadow);min-width:0;background:var(--card);padding:19px}
    .panel-head{gap:12px;display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}
    .main-grid{align-items:stretch;display:grid;grid-template-columns:minmax(0,1.55fr) minmax(280px,1fr);gap:14px;margin-top:14px}
    .quick-link{border:1px solid var(--line);border-radius:12px;transition:border-color .15s,background .15s,transform .15s;display:flex;align-items:center;gap:9px;min-height:54px;padding:10px;background:var(--card);text-decoration:none;color:var(--ink);font-size:12px;font-weight:700}
    .quick-link:hover{transform:translateY(-1px);border-color:var(--acc);box-shadow:var(--shadow);background:var(--acc-soft)}
    .appt{border-radius:11px;display:grid;grid-template-columns:60px minmax(0,1fr) auto;gap:10px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}
    .ops-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:13px}
    .ops-item{display:block;text-decoration:none;color:inherit;transition:border-color .16s,box-shadow .16s;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);min-width:0}
    .ops-item:hover{border-color:var(--acc);box-shadow:var(--shadow)}
    .ops-item:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
    .ops-item span{display:block;font-size:10px;color:var(--mut);font-weight:700;text-transform:uppercase;letter-spacing:.04em}
    .ops-item strong{display:block;margin-top:5px;font-size:19px;font-variant-numeric:tabular-nums}
    .ops-item small{display:block;margin-top:3px;color:var(--mut);font-size:10px}
    .ops-item.alert strong{color:var(--bad)}
    .spark{margin-top:10px;--spark-h:30px}
    .cmp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:9px;margin-top:13px}
    .cmp-item{padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);min-width:0}
    .cmp-label{display:block;font-size:10px;color:var(--mut);font-weight:700;text-transform:uppercase;letter-spacing:.04em}
    .cmp-item strong{display:block;margin-top:5px;font-size:20px;font-variant-numeric:tabular-nums}
    .cmp-item small{display:block;margin-top:3px;color:var(--mut);font-size:11px;font-variant-numeric:tabular-nums}
    .cmp-delta{display:inline-block;margin-top:7px;font-size:12px;font-weight:750;color:var(--mut);font-variant-numeric:tabular-nums}
    .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    .cmp-delta.up{color:var(--ok)}
    .cmp-delta.down{color:var(--bad)}
    .ops-note{font-size:11px;color:var(--mut);margin:10px 0 0}
    :host{display:block;--dash-radius:18px}
    .welcome:after{content:"";position:absolute;width:210px;height:210px;border:1px solid rgba(255,255,255,.12);border-radius:50%;right:8%;top:-125px;box-shadow:0 0 0 24px rgba(255,255,255,.035),0 0 0 50px rgba(255,255,255,.025);pointer-events:none}
    .welcome h1{font-size:25px;line-height:1.2;margin:5px 0 5px;letter-spacing:-.035em}
    .welcome-actions a{text-decoration:none}
    .welcome button{cursor:pointer;transition:transform .16s,background .16s;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.1);color:#fff;border-radius:10px;padding:9px 13px;font-weight:650}
    .welcome button:hover{transform:translateY(-1px)}
    .welcome-copy{position:relative;z-index:1}
    .eyebrow{font-size:11px;text-transform:uppercase;letter-spacing:.13em;font-weight:750;color:#a8dcd6}
    .welcome p{margin:0;color:rgba(255,255,255,.72);font-size:13px}
    .welcome-actions{position:relative;z-index:1;display:flex;gap:8px;flex-wrap:wrap}
    .welcome button.primary{background:#fff;color:#123a46;border-color:#fff}
    .welcome button:disabled{opacity:.6}
    .section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:22px 0 12px}
    .section-head h2{margin:0;font-size:16px;letter-spacing:-.01em}
    .section-head p{margin:2px 0 0;font-size:12px;color:var(--mut)}
    .kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
    .metric:before{content:"";position:absolute;inset:0 auto 0 0;width:3px;background:var(--metric-color,var(--acc))}
    .metric-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .metric-label{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.055em;color:var(--mut)}
    .metric-icon{width:30px;height:30px;display:grid;place-items:center;border-radius:9px;background:var(--metric-soft,var(--acc-soft));color:var(--metric-color,var(--acc));font-size:15px}
    .metric strong{display:block;margin-top:9px;font-size:25px;line-height:1.1;letter-spacing:-.035em;font-variant-numeric:tabular-nums}
    .metric small{display:block;margin-top:6px;font-size:11px;color:var(--mut);line-height:1.45}
    .delta{font-weight:700;margin-top:2px!important}.delta.up{color:var(--ok)}.delta.down{color:var(--bad)}
    .metric.teal{--metric-color:var(--acc);--metric-soft:var(--acc-soft)}
    .metric.blue{--metric-color:var(--blue);--metric-soft:var(--blue-soft)}
    .metric.green{--metric-color:var(--ok);--metric-soft:var(--ok-soft)}
    .metric.amber{--metric-color:var(--gold);--metric-soft:var(--gold-soft)}
    .metric.red{--metric-color:var(--bad);--metric-soft:var(--bad-soft)}
    .metric.violet{--metric-color:var(--violet);--metric-soft:var(--violet-soft)}
    .main-grid.single{grid-template-columns:1fr}
    .kpis.four{grid-template-columns:repeat(2,minmax(0,1fr))}
    .panel-head h2{font-size:15px;margin:0}
    .insight-strip{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}
    .insight{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 15px;border:1px solid var(--line);border-radius:13px;background:var(--card)}
    .insight-label{font-size:11px;color:var(--mut);font-weight:650}
    .insight strong{display:block;margin-top:3px;font-size:18px;font-variant-numeric:tabular-nums}
    .insight-note{font-size:11px;color:var(--mut);text-align:right}
    .chart-value{font-size:10px;color:var(--mut);font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
    .chart-month{font-size:10px;color:var(--mut);white-space:nowrap}
    .chart-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px}
    .chart-legend{display:flex;align-items:center;gap:7px;font-size:11px;color:var(--mut)}
    .chart-legend i{width:8px;height:8px;border-radius:3px;background:var(--acc);display:inline-block}
    .chart-note{font-size:10px;color:var(--mut)}
    .panel-head p{font-size:12px;color:var(--mut);margin:3px 0 0}
    .periods{display:flex;gap:4px;padding:3px;background:var(--bg);border:1px solid var(--line);border-radius:10px}
    .periods button{border:0;background:transparent;color:var(--mut);border-radius:7px;padding:5px 9px;font-size:11px;font-weight:700}
    .periods button.active{background:var(--card);color:var(--acc);box-shadow:0 1px 3px rgba(0,0,0,.1)}
    .chart-summary{display:flex;align-items:baseline;gap:8px;margin:17px 0 4px}
    .chart-summary strong{font-size:24px;letter-spacing:-.03em}
    .chart-summary span{font-size:11px;color:var(--mut)}
    .chart{height:164px;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;align-items:end;padding:8px 2px 0}
    .chart-col{height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:7px;min-width:0}
    .chart-track{height:112px;width:min(100%,38px);display:flex;align-items:flex-end;background:var(--bg);border-radius:8px 8px 4px 4px;overflow:hidden}
    .chart-bar{width:100%;min-height:3px;border-radius:7px 7px 2px 2px;background:linear-gradient(180deg,var(--acc-2),var(--acc));transition:height .35s ease}
    .status-list{display:grid;gap:15px;margin-top:20px}
    .status-row{display:grid;grid-template-columns:92px 1fr 28px;align-items:center;gap:10px;font-size:12px}
    .status-name{color:var(--mut);font-weight:600}
    .status-count{text-align:right;font-weight:750;font-variant-numeric:tabular-nums}
    .status-track{height:8px;background:var(--bg);border-radius:99px;overflow:hidden}
    .status-fill{height:100%;border-radius:99px;min-width:0}
    .status-fill.booked{background:var(--blue)}
    .status-fill.completed{background:var(--ok)}
    .status-fill.cancelled{background:var(--gold)}
    .status-fill.no-show{background:var(--bad)}
    .shift-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:9px;margin-top:13px}
    .team-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin:14px 0}
    .team-kpi{padding:12px 14px;border:1px solid var(--line);border-radius:13px;background:var(--bg);min-width:0}
    .team-kpi span{display:block;font-size:10px;color:var(--mut);font-weight:750;text-transform:uppercase;letter-spacing:.045em}
    .team-kpi strong{display:block;margin-top:5px;font-size:20px;letter-spacing:-.025em;font-variant-numeric:tabular-nums}
    .team-table{width:100%;border-collapse:collapse;min-width:620px}
    .team-table th,.team-table td{padding:10px 9px;border-bottom:1px solid var(--line);text-align:right;font-size:12px;font-variant-numeric:tabular-nums}
    .team-table th:first-child,.team-table td:first-child{text-align:left}
    .team-table th{color:var(--mut);font-size:10px;text-transform:uppercase;letter-spacing:.045em}
    .team-person{font-weight:750;color:var(--ink)}
    .team-revenue{font-weight:800;color:var(--acc)}
    .team-sub{display:block;font-size:10px;color:var(--mut);font-weight:500;margin-top:2px}
    .shift-card{display:flex;align-items:center;gap:10px;padding:11px;border:1px solid var(--line);border-radius:12px;min-width:0}
    .avatar{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;flex:none;background:var(--acc-soft);color:var(--acc);font-weight:800}
    .shift-info{min-width:0;flex:1}
    .shift-info b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .shift-info small{display:block;font-size:11px;margin-top:2px}
    .duty{font-size:10px;font-weight:750;border-radius:99px;padding:4px 8px;background:var(--ok-soft);color:var(--ok);white-space:nowrap}
    .duty.off{background:var(--bg);color:var(--mut)}
    .appointments{display:grid;gap:0;margin-top:8px}
    .appt:last-child{border-bottom:0}
    .appt-time{font-size:12px;font-weight:800;color:var(--acc);font-variant-numeric:tabular-nums}
    .appt-main{min-width:0}
    .appt-main b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .appt-main small{display:block;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
    .payment-pill{font-size:10px;font-weight:750;padding:5px 8px;border-radius:99px;background:var(--ok-soft);color:var(--ok);white-space:nowrap}
    .payment-pill.due{background:var(--gold-soft);color:var(--gold)}
    .panel-link{display:inline-flex;align-items:center;gap:6px;margin-top:10px;text-decoration:none;font-size:12px;font-weight:750;color:var(--acc)}
    .panel-link:hover{text-decoration:underline}
    .quick-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:13px}
    .quick-icon{width:30px;height:30px;border-radius:9px;background:var(--bg);display:grid;place-items:center;color:var(--acc);font-size:15px;flex:none}
    .empty b{display:block;color:var(--ink);font-size:13px;margin-bottom:3px}
    .error{padding:12px 14px;border:1px solid var(--bad);border-radius:12px;background:var(--bad-soft);color:var(--bad);font-size:13px;margin-bottom:12px}
    .welcome-context{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:13px}
    .welcome-context span{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border:1px solid rgba(255,255,255,.2);border-radius:99px;background:rgba(255,255,255,.09);font-size:10px;font-weight:700;color:rgba(255,255,255,.88)}
    .welcome-context i{width:6px;height:6px;border-radius:50%;background:#8de0b1;box-shadow:0 0 0 3px rgba(141,224,177,.14)}
    .welcome-actions a button{min-height:39px}
    .welcome-actions button:focus-visible{outline:3px solid rgba(255,255,255,.65);outline-offset:3px}
    @media(max-width:900px){
      .kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
      .main-grid{grid-template-columns:1fr}
    }
    @media(max-width:760px){
      .ops-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
      .welcome{align-items:flex-start;flex-direction:column}
      .kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @media(max-width:560px){
      .team-kpis{grid-template-columns:1fr}
      .team-kpi strong{font-size:18px}
      .welcome{align-items:flex-start;flex-direction:column;padding:19px}
      .welcome h1{font-size:22px}
      .insight-strip{grid-template-columns:1fr}
      .insight{padding:11px 12px}
      .kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .metric{padding:12px}
      .metric strong{font-size:21px}
      .metric-label{font-size:10px}
      .metric-icon{width:27px;height:27px}
      .panel{padding:14px}
      .chart{gap:5px}
      .appt{grid-template-columns:50px minmax(0,1fr)}
      .payment-pill{grid-column:2;justify-self:start}
    }
    @media(max-width:440px){
      .welcome h1{font-size:22px}
      .kpis{grid-template-columns:1fr}
    }
    @media(prefers-reduced-motion:reduce){
      .chart-bar,.quick-link{transition:none}
    }
  `],
  template: `
    <section class="welcome">
      <div class="welcome-copy">
        <div class="eyebrow">StudioDesk · Business overview</div>
        <h1>{{ greeting() }}, {{ welcomeName() }}</h1>
        <p>Your workspace at a glance. Here’s what’s happening today.</p>
        <div class="welcome-context" aria-label="Workspace and date">
          <span><i aria-hidden="true"></i>{{ workspaceName() }}</span>
          <span>Today · {{ todayLabel() }}</span>
        </div>
      </div>
      <div class="welcome-actions">
        <button type="button" (click)="load()" [disabled]="loading()">{{ loading() ? 'Refreshing…' : '↻ Refresh' }}</button>
        <a routerLink="/appointments"><button type="button" class="primary">＋ Book appointment</button></a>
      </div>
    </section>

    @if (error()) { <div class="error" role="alert">{{ error() }}</div> }

    @if (data(); as d) {
      <div class="section-head">
        <div><h2>Today's performance</h2><p>{{ todayLabel() }} · Live business summary</p></div>
        @if (auth.isAdmin()) { <a class="panel-link" routerLink="/reports">View detailed reports ↗</a> }
      </div>
      <section class="kpis" [class.four]="!auth.isAdmin()" aria-label="Today's key performance indicators">
        <article class="metric teal"><div class="metric-top"><span class="metric-label">Appointments</span><span class="metric-icon">▦</span></div>
          <strong>{{ d.today.total }}</strong><small>{{ d.today.booked }} booked · {{ d.today.completed }} completed</small>@if (delta(d.today.total, d.yesterday?.total); as dl) { <small class="delta" [class.up]="dl.up" [class.down]="!dl.up">{{ dl.text }}</small> }
          @if (week().length) { <app-sparkline class="spark" [values]="spark('appointments')" label="Appointments" /> }</article>
        @if (auth.isAdmin()) {
        <article class="metric green"><div class="metric-top"><span class="metric-label">Collections</span><span class="metric-icon">{{ C.sym }}</span></div>
          <strong>{{ C.sym }}{{ d.collections.net | number:'1.0-0' }}</strong><small>{{ C.sym }}{{ d.collections.gross | number:'1.0-0' }} received · {{ C.sym }}{{ d.collections.refunds | number:'1.0-0' }} refunded</small>@if (delta(d.collections.net, d.yesterday?.collections_net); as dl) { <small class="delta" [class.up]="dl.up" [class.down]="!dl.up">{{ dl.text }}</small> }
          @if (week().length) { <app-sparkline class="spark" [values]="spark('collections')" label="Collections" unit="{{ C.sym }}" /> }</article>
        <article class="metric blue"><div class="metric-top"><span class="metric-label">Service value</span><span class="metric-icon">✦</span></div>
          <strong>{{ C.sym }}{{ d.today.completed_value | number:'1.0-0' }}</strong><small>From {{ d.today.completed }} completed visits</small>@if (delta(d.today.completed_value, d.yesterday?.completed_value); as dl) { <small class="delta" [class.up]="dl.up" [class.down]="!dl.up">{{ dl.text }}</small> }
          @if (week().length) { <app-sparkline class="spark" [values]="spark('service_value')" label="Service value" unit="{{ C.sym }}" /> }</article>
        }
        <article class="metric violet"><div class="metric-top"><span class="metric-label">Customers</span><span class="metric-icon">♙</span></div>
          <strong>{{ d.total_customers }}</strong><small>{{ d.customers_today }} new customers today</small>@if (delta(d.customers_today, d.yesterday?.new_customers); as dl) { <small class="delta" [class.up]="dl.up" [class.down]="!dl.up">{{ dl.text }}</small> }
          @if (week().length) { <app-sparkline class="spark" [values]="spark('new_customers')" label="New customers" /> }</article>
        <article class="metric amber"><div class="metric-top"><span class="metric-label">Team on shift</span><span class="metric-icon">◷</span></div>
          <strong>{{ d.therapists_on_shift }}</strong><small>Therapists scheduled on today's roster</small></article>
        <article class="metric red"><div class="metric-top"><span class="metric-label">Cancelled / no-show</span><span class="metric-icon">!</span></div>
          <strong>{{ d.today.cancelled + d.today.no_show }}</strong><small>{{ d.today.cancelled }} cancelled · {{ d.today.no_show }} no-show</small></article>
      </section>
      <section class="insight-strip" aria-label="Operational insights">
        <article class="insight">
          <div><span class="insight-label">Today's completion rate</span><strong>{{ completionRate(d.today.completed,d.today.total) }}%</strong></div>
          <span class="insight-note">{{ d.today.completed }} of {{ d.today.total }} appointments</span>
        </article>
        <article class="insight">
          <div><span class="insight-label">Team currently on duty</span><strong>{{ onDutyCount(d.today_shifts) }}</strong></div>
          <span class="insight-note">From today's assigned shifts</span>
        </article>
      </section>

      @if (comparisons().length) {
        <section class="panel cmp" style="margin-top:14px" aria-labelledby="cmp-title">
          <div class="panel-head"><div><h2 id="cmp-title">7-day comparison</h2><p>Last 7 days vs the 7 days before</p></div></div>
          <div class="cmp-grid">
            @for (c of comparisons(); track c.key) {
              <article class="cmp-item">
                <span class="cmp-label">{{ c.label }}</span>
                <strong>{{ c.money ? C.sym + '' : '' }}{{ c.cmp.current | number:'1.0-0' }}</strong>
                <small>Previous 7 days: {{ c.money ? C.sym + '' : '' }}{{ c.cmp.previous | number:'1.0-0' }}</small>
                <span class="cmp-delta" [class.up]="c.cmp.direction === 'up'" [class.down]="c.cmp.direction === 'down'">
                  <span aria-hidden="true">{{ c.cmp.direction === 'up' ? '▲' : c.cmp.direction === 'down' ? '▼' : '–' }}
                    {{ c.cmp.change > 0 ? '+' : c.cmp.change < 0 ? '−' : '' }}{{ c.money ? C.sym + '' : '' }}{{ abs(c.cmp.change) | number:'1.0-0' }}
                    ({{ c.cmp.pct === null ? 'n/a' : (c.cmp.pct > 0 ? '+' : c.cmp.pct < 0 ? '−' : '') + (abs(c.cmp.pct) | number:'1.0-1') + '%' }})</span>
                  <span class="sr">{{ deltaLabel(c) }}</span>
                </span>
              </article>
            }
          </div>
        </section>
      }

      @if (auth.isAdmin() && opsAlerts(); as alerts) {
        <section class="panel" style="margin-top:14px" aria-label="Operational exceptions and financial reconciliation">
          <div class="panel-head">
            <div><h2>Operational control centre</h2><p>Exceptions requiring attention · live from your business ledger</p></div>
            <span class="insight-note">Refreshes with dashboard</span>
          </div>
          <div class="ops-grid">
            <a class="ops-item" routerLink="/products" [queryParams]="{ stock: 'low' }" [class.alert]="alerts.low_stock > 0"><span>Low-stock products</span><strong>{{ alerts.low_stock }}</strong><small>At or below reorder level</small></a>
            <a class="ops-item" routerLink="/dues" [class.alert]="alerts.appointment_dues.count > 0"><span>Appointment dues</span><strong>{{ alerts.appointment_dues.count }}</strong><small>{{ C.sym }}{{ alerts.appointment_dues.amount | number:'1.0-0' }} outstanding</small></a>
            <a class="ops-item" routerLink="/dues" [class.alert]="alerts.membership_dues.count > 0"><span>Membership dues</span><strong>{{ alerts.membership_dues.count }}</strong><small>{{ C.sym }}{{ alerts.membership_dues.amount | number:'1.0-0' }} pending</small></a>
            <a class="ops-item" routerLink="/members" [queryParams]="{ show: 'expiring' }" [class.alert]="alerts.expiring_memberships > 0"><span>Memberships expiring</span><strong>{{ alerts.expiring_memberships }}</strong><small>Within 7 days · with balance</small></a>
            <a class="ops-item" routerLink="/pos" [class.alert]="alerts.invoice_mismatches.count > 0"><span>POS mismatches</span><strong>{{ alerts.invoice_mismatches.count }}</strong><small>{{ C.sym }}{{ alerts.invoice_mismatches.difference | number:'1.0-2' }} gross difference</small></a>
            <a class="ops-item" routerLink="/payments" [class.alert]="alerts.refund_exceptions > 0"><span>Refund exceptions</span><strong>{{ alerts.refund_exceptions }}</strong><small>Refunds exceed original payment</small></a>
            <a class="ops-item" routerLink="/support" [queryParams]="{ status: 'open' }" [class.alert]="alerts.open_support_tickets > 0"><span>Open support tickets</span><strong>{{ alerts.open_support_tickets }}</strong><small>Awaiting resolution</small></a>
          </div>
          <p class="ops-note">These are exception indicators, not automatic corrections. Review the underlying transactions before changing financial records.</p>
        </section>
      }
      <div class="main-grid" [class.single]="!auth.isAdmin()">
        @if (auth.isAdmin()) {
        <section class="panel">
          <div class="panel-head">
            <div><h2>Revenue & business activity</h2><p>Completed service value over time</p></div>
            <div class="periods" role="group" aria-label="Chart period">
              <button type="button" [class.active]="period() === 3" (click)="period.set(3)">3 months</button>
              <button type="button" [class.active]="period() === 6" (click)="period.set(6)">6 months</button>
            </div>
          </div>
          <div class="chart-summary"><strong>{{ C.sym }}{{ periodRevenue() | number:'1.0-0' }}</strong><span>total service value · selected period</span></div>
          @if (visibleMonths().length) {
            <div class="chart" role="img" [style.grid-template-columns]="'repeat(' + visibleMonths().length + ',minmax(0,1fr))'" [attr.aria-label]="'Monthly completed service value: ' + chartDescription()">
              @for (m of visibleMonths(); track m.month) {
                <div class="chart-col">
                  <span class="chart-value">{{ compactCurrency(m.revenue) }}</span>
                  <div class="chart-track"><div class="chart-bar" [style.height.%]="barHeight(m.revenue)"></div></div>
                  <span class="chart-month">{{ monthName(m.month) }}</span>
                </div>
              }
            </div>
          } @else { <div class="empty">No monthly performance data available yet.</div> }
          <div class="chart-foot"><span class="chart-legend"><i></i>Completed service value</span><span class="chart-note">Visits and new customers are listed in the monthly detail below.</span></div>
          @if (visibleMonths().length) {
            <div class="wrap" style="margin-top:12px">
              <table>
                <thead><tr><th>Month</th><th class="num">Visits</th><th class="num">New customers</th><th class="num">Service value</th></tr></thead>
                <tbody>
                  @for (m of visibleMonths(); track m.month) {
                    <tr><td>{{ monthName(m.month) }}</td><td class="num">{{ m.completed }}</td><td class="num">{{ m.new_customers }}</td><td class="num">{{ C.sym }}{{ m.revenue | number:'1.0-0' }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
        }

        <section class="panel">
          <div class="panel-head"><div><h2>Appointment breakdown</h2><p>Today's booking status</p></div></div>
          <div class="status-list">
            <div class="status-row"><span class="status-name">Booked</span><div class="status-track"><div class="status-fill booked" [style.width.%]="statusWidth(d.today.booked,d.today.total)"></div></div><b class="status-count">{{ d.today.booked }}</b></div>
            <div class="status-row"><span class="status-name">Completed</span><div class="status-track"><div class="status-fill completed" [style.width.%]="statusWidth(d.today.completed,d.today.total)"></div></div><b class="status-count">{{ d.today.completed }}</b></div>
            <div class="status-row"><span class="status-name">Cancelled</span><div class="status-track"><div class="status-fill cancelled" [style.width.%]="statusWidth(d.today.cancelled,d.today.total)"></div></div><b class="status-count">{{ d.today.cancelled }}</b></div>
            <div class="status-row"><span class="status-name">No-show</span><div class="status-track"><div class="status-fill no-show" [style.width.%]="statusWidth(d.today.no_show,d.today.total)"></div></div><b class="status-count">{{ d.today.no_show }}</b></div>
          </div>
          <a class="panel-link" routerLink="/appointments">Manage appointments →</a>
        </section>
      </div>

      <section class="panel" style="margin-top:14px">
        <div class="panel-head"><div><h2>Today's team</h2><p>Shift roster and booking allocation</p></div>@if (auth.isAdmin()) { <a class="panel-link" routerLink="/staff">Manage team →</a> }</div>
        @if (d.today_shifts?.length) {
          <div class="shift-grid">
            @for (x of d.today_shifts; track x.therapist_id) {
              <div class="shift-card">
                <span class="avatar">{{ x.therapist.charAt(0).toUpperCase() }}</span>
                <div class="shift-info"><b>{{ x.therapist }}</b><small>{{ x.shift }} · {{ x.start_time }}–{{ x.end_time }} · {{ x.bookings }} bookings</small></div>
                <span class="duty" [class.off]="!x.on_duty">{{ x.on_duty ? 'On duty' : 'Off now' }}</span>
              </div>
            }
          </div>
        } @else { <div class="empty"><b>No shifts assigned today</b>Set up your team roster under Shifts.</div> }
      </section>

      @if (auth.isAdmin()) {
      <section class="panel" style="margin-top:14px">
        <div class="panel-head"><div><h2>Team performance</h2><p>Completed appointment revenue by therapist · Today</p></div><a class="panel-link" routerLink="/reports">Full performance report →</a></div>
        @if (d.team_performance?.length) {
          <div class="team-kpis">
            <div class="team-kpi"><span>Team appointment revenue</span><strong>{{ C.sym }}{{ teamRevenue(d.team_performance) | number:'1.0-0' }}</strong></div>
            <div class="team-kpi"><span>Completed appointments</span><strong>{{ teamCompleted(d.team_performance) }}</strong></div>
            <div class="team-kpi"><span>Top revenue contributor</span><strong>{{ topTeamMember(d.team_performance)?.therapist || '—' }}</strong><small class="team-sub">{{ C.sym }}{{ topTeamMember(d.team_performance)?.revenue || 0 | number:'1.0-0' }} completed service value</small></div>
          </div>
          <div class="wrap">
            <table class="team-table">
              <thead><tr><th>Team member</th><th>Booked</th><th>Completed</th><th>Cancelled</th><th>No-show</th><th>Avg. per completed</th><th>Revenue</th></tr></thead>
              <tbody>
                @for (member of d.team_performance; track member.therapist_id) {
                  <tr><td><span class="team-person">{{ member.therapist }}</span></td><td>{{ member.booked }}</td><td>{{ member.completed }}</td><td>{{ member.cancelled }}</td><td>{{ member.no_show }}</td><td>{{ C.sym }}{{ averageAppointmentRevenue(member.revenue,member.completed) | number:'1.0-0' }}</td><td class="team-revenue">{{ C.sym }}{{ member.revenue | number:'1.0-0' }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        } @else { <div class="empty"><b>No team appointment activity today</b>Completed appointment revenue and staff performance will appear here as appointments are handled.</div> }
      </section>
      }

            <app-today-bookings />

      <div class="main-grid">
        <section class="panel">
          <div class="panel-head"><div><h2>Upcoming appointments</h2><p>Remaining appointments scheduled for today</p></div></div>
          @if (d.upcoming.length) {
            <div class="appointments">
              @for (a of d.upcoming; track a.id) {
                <div class="appt">
                  <span class="appt-time">{{ a.start_at | dt: 't' }}</span>
                  <div class="appt-main"><b>{{ a.customer }}</b><small>{{ a.service }} · {{ a.therapist }} · {{ a.duration_min }} min</small></div>
                  <span class="payment-pill" [class.due]="(a.balance_due ?? 0) > 0">{{ (a.balance_due ?? 0) > 0 ? ('Due ' + C.sym + (a.balance_due | number:'1.0-0')) : 'Settled' }}</span>
                </div>
              }
            </div>
          } @else { <div class="empty"><b>You're all caught up</b>No upcoming appointments for the rest of today.</div> }
          <a class="panel-link" routerLink="/appointments">Open appointment calendar →</a>
        </section>

        <section class="panel">
          <div class="panel-head"><div><h2>Quick actions</h2><p>Common tasks, one click away</p></div></div>
          <div class="quick-grid">
            <a class="quick-link" routerLink="/appointments"><span class="quick-icon">＋</span>Book visit</a>
            <a class="quick-link" routerLink="/onboarding"><span class="quick-icon">♙</span>New customer</a>
            <a class="quick-link" routerLink="/customers"><span class="quick-icon">⌕</span>Find customer</a>
            <a class="quick-link" routerLink="/payments"><span class="quick-icon">{{ C.sym }}</span>Collect payment</a>
            @if (auth.isAdmin()) {
              <a class="quick-link" routerLink="/reports"><span class="quick-icon">▥</span>Business reports</a>
              <a class="quick-link" routerLink="/staff"><span class="quick-icon">♧</span>Team & shifts</a>
            }
          </div>
        </section>
      </div>
    } @else if (loading()) {
      <section class="kpis" aria-label="Loading dashboard">
        @for (i of [1,2,3,4,5,6]; track i) { <div class="skeleton"></div> }
      </section>
      <section class="panel" style="margin-top:14px"><app-skeleton [rows]="3" [height]="96" /></section>
    } @else if (!error()) {
      <section class="panel"><div class="empty"><b>No dashboard data available</b>Refresh the dashboard or try again later.</div></section>
    }
  `,
})
export class Dashboard implements OnInit {
  protected readonly C = CUR;
  private api = inject(Api);
  auth = inject(Auth);
  data = signal<DashboardData | null>(null);
  opsAlerts = signal<OperationsAlerts | null>(null);
  loading = signal(false);
  error = signal('');
  period = signal<3 | 6>(6);

  visibleMonths = computed(() => (this.data()?.monthly ?? []).slice(-this.period()));
  periodRevenue = computed(() => this.visibleMonths().reduce((sum, month) => sum + Number(month.revenue || 0), 0));

  week = computed(() => lastDays(this.data()?.daily, 7));
  /** 7-day comparison rows; money rows are only built for admins. */
  comparisons = computed(() => {
    const daily = this.data()?.daily;
    if (!hasComparison(daily)) return [];
    const rows: { key: TrendMetric; label: string; money: boolean }[] = [
      { key: 'appointments', label: 'Appointments', money: false },
      ...(this.auth.isAdmin() ? [
        { key: 'service_value' as TrendMetric, label: 'Service value', money: true },
        { key: 'collections' as TrendMetric, label: 'Collections', money: true },
      ] : []),
      { key: 'new_customers', label: 'New customers', money: false },
    ];
    return rows.map(r => ({ ...r, cmp: compareWindows(daily, r.key) }));
  });

  readonly autoRefreshing = autoRefresh(() => this.load());
  ngOnInit() { return this.load(); }

  /** 'vs yesterday' change; null when there is nothing to compare against. */
  delta(now: number, before?: number): { text: string; up: boolean } | null {
    if (before === undefined || before === null) return null;
    if (before === 0) return now === 0 ? null : { text: '▲ new vs yesterday', up: true };
    const pct = Math.round(((now - before) / before) * 100);
    if (pct === 0) return { text: '● same as yesterday', up: true };
    return { text: `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs yesterday`, up: pct > 0 };
  }
  spark(key: TrendMetric) { return series(this.week(), key); }
  abs(n: number) { return Math.abs(n); }
  deltaLabel(c: { label: string; money: boolean; cmp: Comparison }) {
    const u = c.money ? CUR.sym + '' : '';
    const dir = c.cmp.direction === 'up' ? 'up' : c.cmp.direction === 'down' ? 'down' : 'unchanged';
    const pct = c.cmp.pct === null ? 'percentage not available' : Math.abs(c.cmp.pct).toFixed(1) + ' percent';
    return `${c.label}: ${dir} ${u}${Math.abs(Math.round(c.cmp.change))}, ${pct}, versus the previous 7 days`;
  }

  greeting() {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  }
  welcomeName() {
    const username = this.auth.me()?.username?.trim();
    return username ? username.charAt(0).toUpperCase() + username.slice(1) : 'there';
  }
  workspaceName() {
    return this.auth.spaName() || 'Management workspace';
  }
  todayLabel() {
    return new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  monthName(value: string) {
    return new Date(value + '-01T12:00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  }
  barHeight(value: number) {
    const max = Math.max(1, ...this.visibleMonths().map(x => Number(x.revenue || 0)));
    return Math.max(2, Number(value || 0) / max * 100);
  }
  compactCurrency(value: number) {
    const amount = Number(value || 0);
    if (amount >= 100000) return CUR.sym + (amount / 100000).toFixed(1) + 'L';
    if (amount >= 1000) return CUR.sym + (amount / 1000).toFixed(1) + 'k';
    return CUR.sym + amount.toFixed(0);
  }
  teamRevenue(rows: NonNullable<DashboardData['team_performance']>) {
    return rows.reduce((sum, row) => sum + Number(row.revenue || 0), 0);
  }
  teamCompleted(rows: NonNullable<DashboardData['team_performance']>) {
    return rows.reduce((sum, row) => sum + Number(row.completed || 0), 0);
  }
  topTeamMember(rows: NonNullable<DashboardData['team_performance']>) {
    return [...rows].sort((a, b) => Number(b.revenue || 0) - Number(a.revenue || 0))[0] ?? null;
  }
  averageAppointmentRevenue(revenue: number, completed: number) {
    return completed > 0 ? Number(revenue || 0) / completed : 0;
  }
  completionRate(completed: number, total: number) {
    return total > 0 ? Math.round(Math.max(0, Math.min(100, Number(completed || 0) / total * 100))) : 0;
  }
  onDutyCount(shifts?: DashboardData['today_shifts']) {
    return (shifts ?? []).filter(shift => shift.on_duty).length;
  }
  statusWidth(value: number, total: number) {
    return total > 0 ? Math.max(0, Math.min(100, Number(value || 0) / total * 100)) : 0;
  }
  chartDescription() {
    return this.visibleMonths().map(m => this.monthName(m.month) + ': ' + CUR.sym + Number(m.revenue || 0).toFixed(0)).join(', ');
  }

  async load() {
    this.loading.set(true);
    try {
      this.data.set(await this.api.get<DashboardData>('/dashboard'));
      if (this.auth.isAdmin()) {
        try { this.opsAlerts.set(await this.api.get<OperationsAlerts>('/operations/alerts')); }
        catch { this.opsAlerts.set(null); } // Keep the core dashboard available if the optional alert query is unavailable.
      } else {
        this.opsAlerts.set(null);
      }
      this.error.set('');
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.loading.set(false);
    }
  }
}
