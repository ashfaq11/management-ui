import { EmptyState } from '../shared/empty-state';
import { Skeleton } from '../shared/skeleton';
import { DtPipe } from '../shared/dt.pipe';
import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { Payment, PaymentReport } from '../core/models';
import { today } from '../core/util';

import { exportTable } from '../shared/export';
import { Confirm } from '../shared/confirm';
import { Toast } from '../shared/toast';
import { PaginationComponent } from '../shared/pagination';
import { CUR } from '../shared/money';
@Component({
  selector: 'app-payments', imports: [EmptyState, Skeleton, DtPipe, FormsModule, DecimalPipe, PaginationComponent],
  styles: [`
    .summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px}
    .settle{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--card)}
    .settle span{display:block;color:var(--mut);font-size:12px;font-weight:650;text-transform:uppercase}
    .settle strong{display:block;font-size:22px;margin-top:6px}
    .method{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)}
    .refund-box{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;padding:12px;background:var(--bg);border-radius:10px}
  `],
  template: `
  <div class="page-head"><div><h1>Payments &amp; settlement</h1><p>Collections, receipts and refunds for the selected day.</p></div>
    <div style="display:flex;gap:10px;align-items:flex-end"><div><label>Settlement date</label><input type="date" [(ngModel)]="day" (ngModelChange)="load()"></div>
      <button class="p" style="margin:0" (click)="settlementPdf()">Download settlement PDF</button></div>
  </div>
  @if (error()) { <div class="msg err">{{ error() }}</div> }
  <div class="summary">
    <div class="settle"><span>Gross received</span><strong>{{ C.sym }}{{ summary().gross | number:'1.2-2' }}</strong></div>
    <div class="settle"><span>Refunds issued</span><strong>{{ C.sym }}{{ summary().refunds | number:'1.2-2' }}</strong></div>
    <div class="settle"><span>Net collections</span><strong>{{ C.sym }}{{ summary().net | number:'1.2-2' }}</strong></div>
    <div class="settle"><span>Payment activities</span><strong>{{ rows().length }}</strong></div>
  </div>
  @if (summary().methods.length) {
    <div class="card"><h2>Collection by method</h2>
      @for (m of summary().methods; track m.method) {
        <div class="method"><span>{{ methodName(m.method) }} <small>· {{ m.count }} received</small></span>
          <strong>{{ C.sym }}{{ m.gross | number:'1.2-2' }} <small>· refunds {{ C.sym }}{{ m.refunds | number:'1.2-2' }}</small></strong></div>
      }
    </div>
  }
  <div class="card">
    <div class="row" style="align-items:center;justify-content:space-between"><h2 style="display:flex;align-items:center;gap:8px">Payment ledger <span style="display:inline-flex;gap:6px;margin-left:auto"><button class="s" (click)="exp('pdf')">PDF</button><button class="s" (click)="exp('xlsx')">Excel</button></span></h2>
      <button class="s" (click)="load()" [disabled]="loading()">{{ loading() ? 'Loading...' : 'Refresh' }}</button></div>
    <div class="wrap"><table>
      <tr><th>Type</th><th>Date / time</th><th>Customer</th><th>Invoice / visit</th><th>Method</th><th class="num">Amount</th><th>Reference / note</th><th></th></tr>
      @for (p of rows().slice((page() - 1) * pageSize(), page() * pageSize()); track (p.event_type || 'payment') + '-' + p.id) {
        <tr><td><span class="badge">{{ p.event_type === 'refund' ? 'Refund' : 'Payment' }}</span>
            @if (p.event_type !== 'refund') { <small>SP-{{ (p.payment_id || p.id).toString().padStart(6,'0') }}</small> }
          </td>
          <td>{{ p.received_at | dt }}</td>
          <td>{{ p.customer }}<br><small>{{ p.phone }}</small></td>
          <td>@if (p.invoice_number) { <b>{{ p.invoice_number }}</b> } @else { #{{ p.appointment_id }} } · {{ p.start_at | dt }}</td>
          <td>{{ methodName(p.method) }}</td>
          <td class="num"><strong>{{ p.event_type === 'refund' ? '− ' : '' }}{{ p.amount | number:'1.2-2' }}</strong></td>
          <td>{{ p.reference || p.note || '—' }}</td>
          <td style="white-space:nowrap">
            <button class="s" (click)="receipt(p)">{{ p.event_type === 'refund' ? 'Original receipt' : 'Receipt PDF' }}</button>
            @if (p.event_type !== 'refund') { <button class="s" (click)="receipt(p, 'share')">Share PDF</button> }
            @if (p.event_type !== 'refund' && auth.isAdmin() && p.amount > p.refunded_amount && refundId() !== p.id) {
              <button class="s" (click)="beginRefund(p)">Refund</button>
            }</td></tr>
        @if (refundId() === p.id) {
          <tr class="detail"><td colspan="8">
            <div class="refund-box">
              <div><label>Refund amount (max {{ C.sym }}{{ (p.amount-p.refunded_amount) | number:'1.2-2' }})</label>
                <input type="number" min="0.01" step="0.01" [max]="p.amount-p.refunded_amount" [(ngModel)]="refundAmount"></div>
              <div><label>Reason (optional)</label><input [(ngModel)]="refundReason" maxlength="500"></div>
              <div style="display:flex;gap:8px;align-items:end"><button class="p" (click)="refund(p)">Confirm refund</button>
                <button class="s" (click)="refundId.set(null)">Cancel</button></div>
            </div>
          </td></tr>
        }
      } @empty { <tr><td colspan="8">@if (loading()) { <app-skeleton [rows]="4" [height]="34" /> } @else { <app-empty-state icon="{{ C.sym }}" title="No payments on this date" hint="Pick another settlement date to see its payments." /> }</td></tr> }
    </table></div>
    <app-pagination [total]="rows().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (sizeChange)="pageSize.set($event); page.set(1)" />
  </div>
  `,
})
export class Payments implements OnInit {
  protected readonly C = CUR;
  private confirm = inject(Confirm);
  private toast = inject(Toast);
  private api = inject(Api);
  auth = inject(Auth);
  day = today();
  rows = signal<Payment[]>([]); page = signal(1); pageSize = signal(10);
  report = signal<PaymentReport | null>(null);
  loading = signal(false);
  error = signal('');
  refundId = signal<number | null>(null);
  refundAmount: number | null = null;
  refundReason = '';

  summary() {
    const r = this.report();
    if (r) return r;
    const gross = this.rows().reduce((n,p)=>n+Number(p.amount),0);
    const refunds = this.rows().reduce((n,p)=>n+Number(p.refunded_amount),0);
    return { date:this.day, gross, refunds, net:gross-refunds, methods:[] as PaymentReport['methods'] };
  }

  ngOnInit() {
    // opened from search: show the day the payment was received
    const d = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('day');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) this.day = d;
    return this.load();
  }

  async settlementPdf() {
    try {
      const res = await this.api.download('/payments/settlement/pdf?received_on=' + this.day);
      const a = document.createElement('a'); a.href = URL.createObjectURL(res.blob);
      a.download = res.name || `settlement_${this.day}.pdf`; a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { this.error.set(errorText(e)); }
  }
  async load() {
    this.loading.set(true);
    try {
      const [rows, report] = await Promise.all([
        this.api.get<Payment[]>('/payments', { received_on:this.day }),
        this.api.get<PaymentReport>('/payments/settlement', { received_on:this.day }),
      ]);
      this.rows.set(rows); this.page.set(1);
      this.report.set(report);
      this.error.set('');
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.loading.set(false);
    }
  }

  methodName(method: string) {
    return ({cash:'Cash',upi:'UPI',card:'Card',bank_transfer:'Bank transfer',other:'Other'} as Record<string,string>)[method] ?? method;
  }

  beginRefund(p: Payment) {
    this.refundId.set(p.id);
    this.refundAmount = Number(p.amount)-Number(p.refunded_amount);
    this.refundReason = '';
  }

  async refund(p: Payment) {
    const amount = Number(this.refundAmount);
    const max = Number(p.amount) - Number(p.refunded_amount);
    if (!(amount > 0)) { this.error.set('Enter a refund amount greater than zero.'); return; }
    if (amount > max + 1e-9) { this.error.set(`You can refund at most ${CUR.sym}${max.toFixed(2)} on this payment.`); return; }
    this.error.set('');
    const detail = `${CUR.sym}${amount.toFixed(2)} back to ${p.customer} by ${this.methodName(p.method)}`
      + (this.refundReason.trim() ? `\nReason: ${this.refundReason.trim()}` : '') + '\nThis cannot be undone from here.';
    if (!(await this.confirm.ask(`Refund ${CUR.sym}${amount.toFixed(2)}?`, detail, `Refund ${CUR.sym}${amount.toFixed(2)}`, true))) return;
    try {
      await this.api.post('/payments/'+p.id+'/refunds',{amount,reason:this.refundReason.trim()||null});
      this.refundId.set(null);
      this.toast.ok(`Refunded ${CUR.sym}${amount.toFixed(2)} to ${p.customer}`);
      await this.load();
    } catch (e) { this.error.set(errorText(e)); }
  }

  async receipt(p: Payment, action: 'download' | 'share' = 'download') {
    try {
      const paymentId = p.payment_id || p.id;
      const res = await this.api.download('/payments/' + paymentId + '/receipt');
      const fileName = res.name || 'receipt_SP-' + paymentId.toString().padStart(6, '0') + '.pdf';
      if (action === 'share') {
        await this.sharePaymentPdf(res.blob, fileName);
        return;
      }
      this.downloadReceipt(res.blob, fileName);
    } catch (e) { this.error.set(errorText(e)); }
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
  async exp(ext: 'pdf' | 'xlsx') {
    try {
      await exportTable(this.api, ext, 'Payments', this.day, ['Type', 'Time', 'Customer', 'Method', 'Amount', 'Reference / note'],
        this.rows().map((p) => {
          const x = p as unknown as Record<string, unknown>;
          return [x['event_type'] === 'refund' ? 'Refund' : 'Payment', String(x['received_at'] ?? x['refunded_at'] ?? '').replace('T', ' ').slice(0, 16),
            x['customer'] ?? '', x['method'] ?? '', Number(x['amount'] ?? 0), x['reference'] ?? x['reason'] ?? x['note'] ?? ''];
        }));
    } catch (e) { this.error.set(errorText(e)); }
  }
}
