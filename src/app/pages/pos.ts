import { DecimalPipe } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { Customer, PaymentMethod, PlanPackage } from '../core/models';
import { today } from '../core/util';
import { Confirm } from '../shared/confirm';
import { PaginationComponent } from '../shared/pagination';

interface Product {
  id: number; name: string; sku?: string | null; category?: string | null;
  price: number; cost_price: number; stock_qty: number; low_stock_qty: number;
  is_active: boolean; low_stock?: boolean;
}
interface PosAppointment {
  id: number; customer_id: number; start_at: string; status: string; price: number;
  duration_min: number; service: string; therapist: string; balance_due: number;
}
interface PosSale {
  id: number; invoice_number: string; created_at: string; subtotal: number;
  discount: number; tax_amount: number; tip_amount: number; total: number;
  customer?: string | null; item_count: number;
}
interface CartLine {
  key: string; type: 'appointment' | 'product' | 'membership';
  label: string; quantity: number; unitPrice: number;
  productId?: number; packageId?: number; appointmentId?: number;
}
/** Everything the "sale complete" popup shows and prints; captured before the cart is cleared. */
interface SaleReceipt {
  id: number; invoice_number: string; at: Date; customer: string; phone: string; appointment: string;
  lines: { label: string; kind: string; qty: number; unit: number; amount: number }[];
  subtotal: number; discount: number; taxRate: number; tax: number; tip: number; total: number;
  payments: { method: string; amount: number; reference: string }[]; notes: string; memberships: number;
}
interface Tender { method: PaymentMethod; amount: number; reference: string; note: string; }

@Component({
  selector: 'app-pos',
  imports: [PaginationComponent, FormsModule, DecimalPipe],
  styles: [`
    .scrim{position:fixed;inset:0;z-index:90;background:rgba(10,17,26,.55);display:grid;place-items:center;padding:14px;overflow:auto}
    .sale-done{background:var(--card);border-radius:18px;max-width:520px;width:100%;max-height:calc(100vh - 28px);overflow:auto;box-shadow:0 24px 70px rgba(0,0,0,.35);animation:rise .15s ease-out}
    .sale-done header{padding:20px 22px 12px;text-align:center;border-bottom:1px dashed var(--line)}
    .sale-done .tick{width:46px;height:46px;border-radius:50%;background:var(--ok-soft);color:var(--ok);display:grid;place-items:center;font-size:24px;margin:0 auto 8px}
    .sale-done h3{margin:0;font-size:18px}.sale-done header small{color:var(--mut)}
    .sale-done .body{padding:12px 22px}
    .sale-done table{width:100%;border-collapse:collapse;font-size:13px}
    .sale-done td,.sale-done th{padding:5px 0;text-align:left;vertical-align:top}.sale-done .r{text-align:right}
    .sale-done .sum td{padding:3px 0}.sale-done .grand-row td{font-weight:700;font-size:15px;border-top:1px solid var(--line);padding-top:8px}
    .sale-done .meta{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;font-size:12px;color:var(--mut);margin-bottom:10px}.sale-done .meta b{color:var(--ink,inherit)}
    .sale-done .acts{display:flex;gap:8px;flex-wrap:wrap;padding:12px 22px 20px;border-top:1px dashed var(--line)}
    .sale-done .acts button{margin:0;flex:1 1 140px}
    /* Pro POS refinements */
    .pos-grid{gap:16px}
    .pos-card{border-radius:16px;box-shadow:var(--shadow)}
    .pos-card h2{font-size:16px;letter-spacing:-.02em}
    .catalog-item{background:var(--card);transition:transform .15s,border-color .15s,box-shadow .15s}
    .catalog-item:hover{transform:translateY(-2px);border-color:var(--acc);box-shadow:var(--shadow)}
    .catalog-item button{min-height:38px}
    .cart-table th{font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}
    .totals{border-top:1px solid var(--line);padding-top:12px}
    .grand{border-radius:12px;background:var(--acc-soft);padding:12px 14px}
    .tender{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--bg)}
    @media(min-width:901px){.pos-grid>.pos-card:last-child{position:sticky;top:76px;max-height:calc(100vh - 92px);overflow:auto}}
    @media(max-width:600px){.catalog{grid-template-columns:repeat(2,minmax(0,1fr))}.pos-card{padding:12px}.pos-fields{grid-template-columns:1fr 1fr}}

    .pos-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(330px,.9fr);gap:14px;align-items:start}
    .pos-card{background:var(--card);border:1px solid var(--line);border-radius:15px;padding:15px;min-width:0;box-shadow:var(--shadow)}
    .pos-card h2{font-size:15px;margin:0 0 12px}
    .pos-card h3{font-size:13px;margin:14px 0 8px}
    .pos-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;align-items:end}
    .catalog{display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:8px}
    .catalog-item{display:flex;flex-direction:column;align-items:flex-start;gap:7px;padding:11px;border:1px solid var(--line);border-radius:11px;min-width:0}
    .catalog-item b{font-size:12px;line-height:1.35}
    .catalog-item small{color:var(--mut);font-size:11px}
    .catalog-item button{width:100%;margin-top:auto}
    .stock-low{color:var(--bad)!important;font-weight:700}
    .cart-table{width:100%;border-collapse:collapse;font-size:12px}
    .cart-table th,.cart-table td{padding:9px 5px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
    .cart-table th{font-size:10px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}
    .cart-table .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    .qty{width:62px;min-height:32px;padding:5px}
    .totals{display:grid;gap:7px;margin-top:12px;padding-top:10px;border-top:1px solid var(--line)}
    .total-row{display:flex;justify-content:space-between;gap:10px;font-size:12px}
    .total-row.grand{font-size:19px;font-weight:800;padding-top:8px;border-top:1px solid var(--line)}
    .tender{display:grid;grid-template-columns:minmax(100px,.7fr) minmax(110px,1fr) minmax(110px,1fr) 34px;gap:7px;align-items:end;margin-bottom:8px}
    .tender input,.tender select{min-width:0}
    .message{margin-top:10px;padding:10px 12px;border-radius:9px;background:var(--acc-soft);color:var(--acc);font-size:12px}
    .message.err{background:var(--bad-soft);color:var(--bad)}
    .section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .empty{padding:18px;text-align:center;color:var(--mut);font-size:12px;border:1px dashed var(--line);border-radius:10px}
    .admin-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
    @media(max-width:900px){.pos-grid{grid-template-columns:1fr}}
    @media(max-width:520px){.pos-card{padding:12px}.tender{grid-template-columns:1fr 1fr}.tender button{grid-column:2;justify-self:end}.cart-table{font-size:11px}.cart-table th,.cart-table td{padding:7px 3px}}
  `],
  template: `
  <div class="page-head">
    <div><h1>POS checkout</h1><p>Combine appointment balances, retail products and memberships on one invoice.</p></div>
    <button class="s" (click)="loadAll()" [disabled]="loading()">Refresh</button>
  </div>
  @if (error()) { <div class="msg err">{{ error() }}</div> }
  <div class="pos-grid">
    <div style="display:grid;gap:14px;min-width:0">
      <section class="pos-card">
        <h2>Customer and appointment</h2>
        <div class="pos-fields">
          <div style="grid-column:1/-1">
            <label>Find customer</label>
            <input [ngModel]="customerQuery" (ngModelChange)="searchCustomers($event)" placeholder="Search by customer name or phone number">
            <select [ngModel]="customerId" (ngModelChange)="chooseCustomer($event)">
              <option [ngValue]="null">Walk-in customer</option>
              @for (c of filteredCustomers(); track c.id) { <option [ngValue]="c.id">{{ c.name }} · {{ c.phone }}</option> }
              @empty { <option disabled [ngValue]="null">No matching customers</option> }
            </select>
            <small>{{ customerQuery.trim() ? filteredCustomers().length + ' matching customers' : 'Showing first 5 customers. Search to find others.' }}</small>
          </div>
          @if (customerId) {
            <div style="grid-column:1/-1">
              <label>Appointment to check out (optional)</label>
              <select [ngModel]="appointmentId" (ngModelChange)="chooseAppointment($event)">
                <option [ngValue]="null">No appointment on this invoice</option>
                @for (a of appointments(); track a.id) {
                  <option [ngValue]="a.id">#{{ a.id }} · {{ a.service }} · {{ when(a.start_at) }} · Due ₹{{ a.balance_due | number:'1.0-2' }} · {{ a.status }}</option>
                }
              </select>
              <small>Appointments already invoiced are excluded.</small>
            </div>
          }
        </div>
      </section>

      <section class="pos-card">
        <div class="section-head"><h2>Retail products</h2><span class="badge mute">{{ filteredProducts().length }} shown · {{ products().length }} active</span></div>
        <div class="pos-fields" style="margin-bottom:12px">
          <div><label>Search products</label><input [(ngModel)]="productQuery" placeholder="Name, SKU or category"></div>
          <div><label>Category</label><select [(ngModel)]="productCategory"><option value="all">All categories</option>@for (category of productCategories(); track category) { <option [value]="category">{{ category }}</option> }</select></div>
        </div>
        @if (filteredProducts().length) {
          <div class="catalog">
            @for (p of filteredProducts(); track p.id) {
              <div class="catalog-item">
                <b>{{ p.name }}</b>
                <small>{{ p.category || p.sku || 'Retail product' }}</small>
                <strong>₹{{ p.price | number:'1.2-2' }}</strong>
                <small [class.stock-low]="p.low_stock || p.stock_qty <= p.low_stock_qty">{{ p.stock_qty | number:'1.0-3' }} in stock</small>
                <button class="s" [disabled]="p.stock_qty <= 0" (click)="addProduct(p)">Add to invoice</button>
              </div>
            }
          </div>
        } @else { <div class="empty">{{ products().length ? 'No products match these filters.' : 'No active retail products yet. Admins can add products below.' }}</div> }
      </section>

      <section class="pos-card">
        <div class="section-head"><h2>Membership packages</h2><span class="badge mute">{{ packages().length }} active</span></div>
        @if (!customerId) { <p class="hint">Select a customer before adding a membership.</p> }
        @if (packages().length) {
          <div class="catalog">
            @for (p of packages(); track p.id) {
              <div class="catalog-item">
                <b>{{ p.name }}</b>
                <small>{{ p.plan_type === 'hours' ? (p.amount | number:'1.0-2') + ' hours' : '₹' + (p.amount | number:'1.0-2') + ' wallet' }}</small>
                <strong>₹{{ p.price | number:'1.2-2' }}</strong>
                <small>{{ p.validity_days ? p.validity_days + ' days validity' : 'No expiry' }}</small>
                <button class="s" [disabled]="!customerId" (click)="addPackage(p)">Add membership</button>
              </div>
            }
          </div>
        } @else { <div class="empty">No active membership packages. Configure them in Membership Plans.</div> }
      </section>

    </div>

    <div style="display:grid;gap:14px;min-width:0">
      <section class="pos-card">
        <div class="section-head"><h2>Invoice items</h2><button class="s" (click)="clearCart()" [disabled]="!cart.length">Clear cart</button></div>
        @if (cart.length) {
          <div class="wrap">
            <table class="cart-table">
              <tr><th>Item</th><th>Qty</th><th class="num">Rate</th><th class="num">Amount</th><th></th></tr>
              @for (line of cart; track line.key) {
                <tr>
                  <td><b>{{ line.label }}</b><br><small>{{ line.type === 'appointment' ? 'Appointment' : line.type === 'membership' ? 'Membership' : 'Retail' }}</small></td>
                  <td>
                    @if (line.type === 'product') {
                      <input class="qty" type="number" min="0.001" step="0.001" [ngModel]="line.quantity" (ngModelChange)="setQuantity(line, $event)">
                    } @else { {{ line.quantity }} }
                  </td>
                  <td class="num">₹{{ line.unitPrice | number:'1.2-2' }}</td>
                  <td class="num"><b>₹{{ line.unitPrice * line.quantity | number:'1.2-2' }}</b></td>
                  <td><button class="s" title="Remove item" (click)="removeLine(line)">×</button></td>
                </tr>
              }
            </table>
          </div>
        } @else { <div class="empty">Add an appointment, retail product or membership to start an invoice.</div> }

        <h3>Discount and tax</h3>
        <div class="pos-fields">
          <div><label>Discount type</label><select [(ngModel)]="discountType" (ngModelChange)="syncSingleTender()"><option value="none">No discount</option><option value="amount">Amount off (₹)</option><option value="percent">Percentage off</option></select></div>
          @if (discountType !== 'none') { <div><label>{{ discountType === 'percent' ? 'Discount %' : 'Discount ₹' }}</label><input type="number" min="0" [max]="discountType === 'percent' ? 100 : subtotal()" step="0.01" [(ngModel)]="discountValue" (ngModelChange)="syncSingleTender()"></div> }
          <div><label>Tax rate (%)</label><input type="number" min="0" max="28" step="0.01" [(ngModel)]="taxRate" (ngModelChange)="syncSingleTender()"></div>
          <div><label>Tip / gratuity (₹)</label><input type="number" min="0" step="0.01" [(ngModel)]="tipAmount" (ngModelChange)="syncSingleTender()"></div>
          <div style="grid-column:1/-1"><label>Invoice note (optional)</label><input [(ngModel)]="notes" placeholder="Additional checkout note"></div>
        </div>
        @if (discountError()) { <div class="message err">{{ discountError() }}</div> }
        <div class="totals">
          <div class="total-row"><span>Subtotal</span><b>₹{{ subtotal() | number:'1.2-2' }}</b></div>
          <div class="total-row"><span>Discount</span><b>− ₹{{ discountAmount() | number:'1.2-2' }}</b></div>
          <div class="total-row"><span>Tax · {{ taxRate | number:'1.0-2' }}%</span><b>₹{{ taxAmount() | number:'1.2-2' }}</b></div>
          <div class="total-row"><span>Tip</span><b>₹{{ money(tipAmount) | number:'1.2-2' }}</b></div>
          <div class="total-row grand"><span>Total due</span><span>₹{{ total() | number:'1.2-2' }}</span></div>
        </div>
      </section>

      <section class="pos-card">
        <div class="section-head"><h2>Payment method and split</h2><button class="s" (click)="addTender()" [disabled]="tenders.length >= 5">+ Split payment</button></div>
        @for (tender of tenders; track $index; let i = $index) {
          <div class="tender">
            <div><label>Method {{ i + 1 }}</label><select [(ngModel)]="tender.method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></div>
            <div><label>Amount (₹)</label><input type="number" min="0" step="0.01" [(ngModel)]="tender.amount"></div>
            <div><label>Reference</label><input [(ngModel)]="tender.reference" placeholder="Optional"></div>
            <button class="s" title="Remove payment row" (click)="removeTender(i)" [disabled]="tenders.length === 1">×</button>
          </div>
        }
        <div class="total-row"><span>Payment split</span><b>₹{{ tenderTotal() | number:'1.2-2' }} / ₹{{ total() | number:'1.2-2' }}</b></div>
        @if (cart.length && tenderError()) { <div class="message err">{{ tenderError() }}</div> }
        <button class="p" style="width:100%;margin-top:12px" [disabled]="!canCheckout()" (click)="checkout()">
          {{ checkingOut() ? 'Processing checkout…' : 'Confirm & complete checkout · ₹' + total().toFixed(2) }}
        </button>
        @if (success(); as done) {
          <div class="message">
            <b>{{ done.invoice_number }}</b> · ₹{{ done.total | number:'1.2-2' }} collected.
            <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:8px">
              <button class="s" (click)="invoice(done.id)">Download invoice PDF</button>
              <button class="s" (click)="invoice(done.id, true)">Share PDF</button>
              @if (receipt()) { <button class="s" (click)="receiptOpen.set(true)">Show details</button> }
              <button class="s" (click)="newSale()">New sale</button>
            </div>
          </div>
        }
      </section>
    </div>
  </div>

  <section class="pos-card" style="margin-top:14px">
    <div class="section-head"><div><h2>Invoice history</h2><small>Search invoices by number or customer across a date range</small></div><button class="s" (click)="resetSalesFilters()">Reset filters</button></div>
    <div class="pos-fields" style="margin-bottom:12px">
      <div><label>Search invoice / customer</label><input [(ngModel)]="salesQuery" (keyup.enter)="loadSales()" placeholder="Invoice number or customer name"></div>
      <div><label>From date</label><input type="date" [(ngModel)]="salesFrom"></div>
      <div><label>To date</label><input type="date" [(ngModel)]="salesTo"></div>
      <div style="display:flex;align-items:end"><button class="p" style="width:100%" (click)="loadSales()">Search invoices</button></div>
    </div>
    <div class="wrap"><table><tr><th>Invoice</th><th>Date / time</th><th>Customer</th><th class="num">Items</th><th class="num">Total</th><th></th></tr>
      @for (sale of sales().slice((salesPage() - 1) * salesPageSize(), salesPage() * salesPageSize()); track sale.id) {
        <tr><td><b>{{ sale.invoice_number }}</b></td><td>{{ when(sale.created_at) }}</td>
          <td>{{ sale.customer || 'Walk-in customer' }}</td><td class="num">{{ sale.item_count }}</td><td class="num">₹{{ sale.total | number:'1.2-2' }}</td>
          <td><button class="s" (click)="invoice(sale.id)">Invoice PDF</button></td></tr>
      } @empty { <tr><td colspan="6">No invoices recorded today.</td></tr> }
    </table></div>
    <app-pagination [total]="sales().length" [page]="salesPage()" [pageSize]="salesPageSize()" (pageChange)="salesPage.set($event)" (sizeChange)="salesPageSize.set($event); salesPage.set(1)" />
  </section>
  @if (receipt(); as r) { @if (receiptOpen()) {
    <div class="scrim" (click)="closeReceipt()">
      <div class="sale-done" role="dialog" aria-modal="true" aria-labelledby="sale-done-title" (click)="$event.stopPropagation()">
        <header>
          <div class="tick" aria-hidden="true">&#10003;</div>
          <h3 id="sale-done-title">Sale complete · {{ r.invoice_number }}</h3>
          <small>{{ r.at.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) }}</small>
          <div style="font-size:26px;font-weight:800;margin-top:6px">₹{{ r.total | number:'1.2-2' }}</div>
          <small>collected</small>
        </header>
        <div class="body">
          <div class="meta">
            <span>Customer<br><b>{{ r.customer }}</b>@if (r.phone) { <br>{{ r.phone }} }</span>
            <span>Invoice<br><b>{{ r.invoice_number }}</b>@if (r.appointment) { <br>{{ r.appointment }} }</span>
          </div>
          <table>
            <tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>
            @for (l of r.lines; track $index) {
              <tr><td>{{ l.label }}<br><small style="color:var(--mut)">{{ l.kind }}</small></td><td class="r">{{ l.qty }}</td>
                <td class="r">{{ l.unit | number:'1.2-2' }}</td><td class="r">{{ l.amount | number:'1.2-2' }}</td></tr>
            }
          </table>
          <table class="sum" style="margin-top:8px;border-top:1px solid var(--line)">
            <tr><td>Subtotal</td><td class="r">₹{{ r.subtotal | number:'1.2-2' }}</td></tr>
            @if (r.discount) { <tr><td>Discount</td><td class="r">− ₹{{ r.discount | number:'1.2-2' }}</td></tr> }
            @if (r.tax) { <tr><td>Tax ({{ r.taxRate }}%)</td><td class="r">₹{{ r.tax | number:'1.2-2' }}</td></tr> }
            @if (r.tip) { <tr><td>Tip</td><td class="r">₹{{ r.tip | number:'1.2-2' }}</td></tr> }
            <tr class="grand-row"><td>Total</td><td class="r">₹{{ r.total | number:'1.2-2' }}</td></tr>
          </table>
          <h3 style="font-size:12px;margin:14px 0 4px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em">Paid by</h3>
          <table class="sum">
            @for (pay of r.payments; track $index) {
              <tr><td>{{ methodLabel(pay.method) }}@if (pay.reference) { <small style="color:var(--mut)"> · ref {{ pay.reference }}</small> }</td><td class="r">₹{{ pay.amount | number:'1.2-2' }}</td></tr>
            } @empty { <tr><td>No payment entered</td><td class="r">—</td></tr> }
          </table>
          @if (r.memberships) { <p class="hint" style="margin:10px 0 0">{{ r.memberships }} membership{{ r.memberships > 1 ? 's' : '' }} created for this customer.</p> }
          @if (r.notes) { <p class="hint" style="margin:6px 0 0">Note: {{ r.notes }}</p> }
        </div>
        <div class="acts">
          <button class="p" (click)="printInvoice(r.id)" [disabled]="printing()">{{ printing() ? 'Preparing…' : 'Print invoice (A4/A5 PDF)' }}</button>
          <button class="s" (click)="printSlip(r)">Print receipt slip</button>
          <button class="s" (click)="invoice(r.id)">Download PDF</button>
          <button class="s" (click)="previewInvoice(r.id)">Preview PDF</button>
          <button class="s" (click)="invoice(r.id, true)">Share</button>
          <button class="s" (click)="closeReceipt()">Close</button>
          <button class="p" style="background:var(--acc)" (click)="newSale(); closeReceipt()">New sale</button>
        </div>
      </div>
    </div>
  } }
  `,
})
export class Pos implements OnInit {
  private api = inject(Api);
  private confirm = inject(Confirm);
  todayLabel = today();
  loading = signal(false);
  customerLoading = signal(false);
  checkingOut = signal(false);
  error = signal('');
  success = signal<{ id: number; invoice_number: string; total: number } | null>(null);
  receipt = signal<SaleReceipt | null>(null);
  receiptOpen = signal(false);
  printing = signal(false);
  private static METHODS: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank_transfer: 'Bank transfer', other: 'Other' };
  methodLabel(m: string) { return Pos.METHODS[m] ?? m; }
  @HostListener('document:keydown.escape') onEscape() { if (this.receiptOpen()) this.closeReceipt(); }
  closeReceipt() { this.receiptOpen.set(false); }

  customerQuery = '';
  customerId: number | null = null;
  appointmentId: number | null = null;
  customers = signal<Customer[]>([]);
  appointments = signal<PosAppointment[]>([]);
  products = signal<Product[]>([]);
  packages = signal<PlanPackage[]>([]);
  sales = signal<PosSale[]>([]); salesPage = signal(1); salesPageSize = signal(10);
  productQuery = '';
  productCategory = 'all';
  salesQuery = '';
  salesFrom = today();
  salesTo = today();
  cart: CartLine[] = [];
  tenders: Tender[] = [this.blankTender()];
  discountType: 'none' | 'amount' | 'percent' = 'none';
  discountValue = 0;
  taxRate = 0;
  tipAmount = 0;
  notes = '';

  blankTender(): Tender { return { method: 'cash', amount: 0, reference: '', note: '' }; }
  productCategories(): string[] {
    return [...new Set(this.products().map(p => (p.category || 'Uncategorised').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }
  filteredProducts(): Product[] {
    const q = this.productQuery.trim().toLowerCase();
    return this.products().filter(p => {
      const category = (p.category || 'Uncategorised').trim();
      const matchesCategory = this.productCategory === 'all' || category === this.productCategory;
      const matchesQuery = !q || [p.name, p.sku || '', category].some(v => v.toLowerCase().includes(q));
      return matchesCategory && matchesQuery;
    });
  }
  async ngOnInit() { await Promise.all([this.loadAll(), this.searchCustomers('')]); }

  async loadAll() {
    this.loading.set(true);
    try {
      const [products, packages] = await Promise.all([
        this.api.get<Product[]>('/products'),
        this.api.get<PlanPackage[]>('/plan-packages')
      ]);
      this.products.set(products.filter(p => p.is_active));
      this.packages.set(packages.filter(p => p.is_active));
      await this.loadSales();
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.loading.set(false); }
  }

  private customerSearchSequence = 0;

  async searchCustomers(value = this.customerQuery) {
    this.customerQuery = value;
    const sequence = ++this.customerSearchSequence;
    this.customerLoading.set(true);
    try {
      const matches = await this.api.get<Customer[]>('/customers', { q: value.trim() });
      if (sequence !== this.customerSearchSequence) return;
      this.customers.set(matches);
      // Match the appointment picker: a unique result is selected automatically.
      if (value.trim() && matches.length === 1) await this.chooseCustomer(matches[0].id, false);
      else if (this.customerId && !matches.some(c => c.id === this.customerId)) {
        this.customerId = null;
        this.appointmentId = null;
        this.appointments.set([]);
        this.cart = this.cart.filter(x => x.type !== 'appointment' && x.type !== 'membership');
        this.syncSingleTender();
      }
      this.error.set('');
    } catch (e) {
      if (sequence === this.customerSearchSequence) {
        this.customers.set([]);
        this.error.set(errorText(e));
      }
    } finally {
      if (sequence === this.customerSearchSequence) this.customerLoading.set(false);
    }
  }

  filteredCustomers(): Customer[] {
    const all = this.customers();
    if (this.customerQuery.trim()) return all;
    const firstFive = all.slice(0, 5);
    const selected = all.find(c => c.id === this.customerId);
    return selected && !firstFive.some(c => c.id === selected.id)
      ? [selected, ...firstFive.slice(0, 4)] : firstFive;
  }

  async chooseCustomer(id: number | null, fill = true) {
    this.customerId = id == null ? null : Number(id);
    if (fill) this.customerQuery = this.customerId
      ? this.customers().find(c => c.id === this.customerId)?.name ?? ''
      : '';
    this.appointmentId = null;
    this.appointments.set([]);
    this.cart = this.cart.filter(x => x.type !== 'appointment' && x.type !== 'membership');
    this.success.set(null);
    if (!this.customerId) { this.syncSingleTender(); return; }
    try {
      this.appointments.set(await this.api.get<PosAppointment[]>('/pos/appointments', { customer_id: this.customerId }));
    } catch (e) { this.error.set(errorText(e)); }
    this.syncSingleTender();
  }

  chooseAppointment(id: number | null) {
    this.appointmentId = id == null ? null : Number(id);
    this.cart = this.cart.filter(x => x.type !== 'appointment');
    const found = this.appointments().find(a => a.id === this.appointmentId);
    if (found) this.cart.unshift({
      key: 'appointment-' + found.id, type: 'appointment', label: found.service + ' · ' + found.therapist,
      quantity: 1, unitPrice: Number(found.balance_due), appointmentId: found.id
    });
    this.success.set(null);
    this.syncSingleTender();
  }

  addProduct(p: Product) {
    const found = this.cart.find(x => x.type === 'product' && x.productId === p.id);
    if (found) {
      if (found.quantity + 1 > p.stock_qty) { this.error.set('Only ' + p.stock_qty + ' units of ' + p.name + ' are in stock.'); return; }
      found.quantity += 1;
    } else this.cart.push({ key: 'product-' + p.id, type: 'product', label: p.name, quantity: 1, unitPrice: Number(p.price), productId: p.id });
    this.error.set('');
    this.success.set(null);
    this.syncSingleTender();
  }

  addPackage(p: PlanPackage) {
    if (!this.customerId) { this.error.set('Choose a customer before selling a membership.'); return; }
    const key = 'membership-' + p.id;
    const found = this.cart.find(x => x.key === key);
    if (found) found.quantity += 1;
    else this.cart.push({ key, type: 'membership', label: p.name + (p.plan_type === 'hours' ? ' · ' + p.amount + ' hrs' : ' · ₹' + p.amount + ' wallet'),
      quantity: 1, unitPrice: Number(p.price), packageId: p.id });
    this.error.set('');
    this.success.set(null);
    this.syncSingleTender();
  }

  setQuantity(line: CartLine, value: number) {
    const qty = Number(value);
    const product = this.products().find(p => p.id === line.productId);
    if (!Number.isFinite(qty) || qty <= 0) { this.error.set('Quantity must be greater than zero.'); return; }
    if (product && qty > product.stock_qty) { this.error.set('Only ' + product.stock_qty + ' units of ' + product.name + ' are in stock.'); return; }
    line.quantity = Math.round(qty * 1000) / 1000;
    this.error.set('');
    this.syncSingleTender();
  }

  removeLine(line: CartLine) {
    this.cart = this.cart.filter(x => x.key !== line.key);
    if (line.type === 'appointment') this.appointmentId = null;
    this.syncSingleTender();
  }

  clearCart() {
    this.cart = [];
    this.appointmentId = null;
    this.discountType = 'none';
    this.discountValue = 0;
    this.taxRate = 0;
    this.tipAmount = 0;
    this.notes = '';
    this.tenders = [this.blankTender()];
    this.success.set(null);
    this.receipt.set(null);
    this.receiptOpen.set(false);
  }

  subtotal() { return this.money(this.cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)); }
  discountAmount() {
    const v = Math.max(0, Number(this.discountValue) || 0);
    if (this.discountType === 'percent') return this.money(this.subtotal() * Math.min(v, 100) / 100);
    if (this.discountType === 'amount') return this.money(Math.min(v, this.subtotal()));
    return 0;
  }
  taxAmount() { return this.money(Math.max(0, this.subtotal() - this.discountAmount()) * Math.max(0, Number(this.taxRate) || 0) / 100); }
  total() { return this.money(Math.max(0, this.subtotal() - this.discountAmount()) + this.taxAmount() + this.money(this.tipAmount)); }
  money(v: number) { return Math.round((Number(v) + Number.EPSILON) * 100) / 100; }
  discountError() {
    if (!Number.isFinite(Number(this.discountValue)) || Number(this.discountValue) < 0) return 'Enter a valid discount.';
    if (this.discountType === 'percent' && this.discountValue > 100) return 'Discount cannot exceed 100%.';
    if (this.discountType === 'amount' && this.discountValue > this.subtotal()) return 'Discount cannot exceed the subtotal.';
    if (!Number.isFinite(Number(this.taxRate)) || this.taxRate < 0 || this.taxRate > 28) return 'Tax rate must be between 0% and 28%.';
    if (!Number.isFinite(Number(this.tipAmount)) || this.tipAmount < 0) return 'Tip cannot be negative.';
    return '';
  }
  tenderTotal() { return this.money(this.tenders.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)); }
  tenderError() {
    // The cart is deliberately cleared after a successful checkout; do not show a validation error beside its success receipt.
    if (!this.cart.length) return '';
    if (this.discountError()) return this.discountError();
    if (this.total() > 0 && Math.abs(this.tenderTotal() - this.total()) > 0.01)
      return 'Split payment must equal ₹' + this.total().toFixed(2) + '.';
    if (this.tenders.some(x => Number(x.amount) < 0)) return 'Payment amounts cannot be negative.';
    return '';
  }
  canCheckout() { return !!this.cart.length && !this.discountError() && !this.tenderError() && !this.checkingOut(); }
  syncSingleTender() {
    if (this.tenders.length === 1) this.tenders[0].amount = this.total();
  }
  addTender() {
    if (this.tenders.length >= 5) return;
    this.tenders.push(this.blankTender());
  }
  removeTender(index: number) {
    if (this.tenders.length <= 1) return;
    this.tenders.splice(index, 1);
    this.syncSingleTender();
  }

  async checkout() {
    this.error.set('');
    if (!this.canCheckout()) { this.error.set(this.tenderError() || 'Check the invoice and payment values.'); return; }
    if (this.cart.some(x => x.type === 'membership') && !this.customerId) {
      this.error.set('Choose a customer before selling a membership.'); return;
    }
    const summary = this.cart.map(x => x.quantity + ' × ' + x.label).join(', ');
    const split = this.tenders.filter(x => Number(x.amount) > 0)
      .map(x => x.method.toUpperCase() + ' ₹' + this.money(Number(x.amount)).toFixed(2)).join(' + ');
    if (!(await this.confirm.ask('Confirm POS sale?', summary + '. Total ₹' + this.total().toFixed(2) +
      '. Payment: ' + (split || 'not entered') + '. Stock, membership and payment records will be committed together.',
      'Confirm sale', false))) return;
    this.checkingOut.set(true);
    try {
      const payments = this.tenders.filter(x => Number(x.amount) > 0).map(x => ({
        amount: this.money(Number(x.amount)), method: x.method,
        reference: x.reference.trim() || null, note: x.note.trim() || null
      }));
      const body = {
        customer_id: this.customerId,
        appointment_id: this.appointmentId,
        products: this.cart.filter(x => x.type === 'product').map(x => ({ product_id: x.productId, quantity: x.quantity })),
        packages: this.cart.filter(x => x.type === 'membership').map(x => ({ package_id: x.packageId, quantity: x.quantity })),
        discount_type: this.discountType,
        discount_value: this.money(this.discountValue),
        tax_rate: this.money(this.taxRate),
        tip_amount: this.money(this.tipAmount),
        payments,
        notes: this.notes.trim() || null
      };
      type CheckoutResult = { id: number; invoice_number: string; subtotal: number; discount: number; tax_amount: number; tip_amount: number; total: number; membership_ids?: number[] };
      const result = await this.api.post<CheckoutResult>('/pos/checkout', body);
      this.success.set(result);
      this.receipt.set(this.snapshot(result, payments));  // before the cart and form are cleared
      this.receiptOpen.set(true);
      this.cart = [];
      this.discountType = 'none'; this.discountValue = 0; this.taxRate = 0; this.tipAmount = 0; this.notes = '';
      this.tenders = [this.blankTender()];
      this.appointmentId = null;
      await this.loadAll();
      if (this.customerId) {
        this.appointments.set(await this.api.get<PosAppointment[]>('/pos/appointments', { customer_id: this.customerId }));
      }
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.checkingOut.set(false); }
  }

  when(value: string) {
    return new Date(value.replace('T', ' ') + (value.length === 16 ? ':00' : '')).toLocaleString('en-IN',
      { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' });
  }

  async invoice(id: number, share = false) {
    try {
      const res = await this.api.download('/pos/sales/' + id + '/invoice');
      const fileName = res.name || 'invoice_INV-' + id.toString().padStart(6, '0') + '.pdf';
      if (share) {
        const file = new File([res.blob], fileName, { type: 'application/pdf' });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({ files: [file], title: 'Invoice', text: 'Your invoice ' + fileName });
          return;
        }
      }
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a'); a.href = url; a.download = fileName; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      if (share) window.open('https://wa.me/?text=' + encodeURIComponent('Invoice ' + fileName + ' downloaded. Please attach the PDF to this chat.'), '_blank', 'noopener');
    } catch (e) { this.error.set(errorText(e)); }
  }

  /** What was sold, to whom and how it was paid, taken from the form just before it is cleared. */
  private snapshot(r: { id: number; invoice_number: string; subtotal: number; discount: number; tax_amount: number; tip_amount: number; total: number; membership_ids?: number[] },
                   payments: { amount: number; method: string; reference: string | null }[]): SaleReceipt {
    const c = this.customers().find(x => x.id === this.customerId);
    const appt = this.appointments().find(a => a.id === this.appointmentId);
    const kind = { appointment: 'Service', product: 'Retail', membership: 'Membership' };
    return {
      id: r.id, invoice_number: r.invoice_number, at: new Date(),
      customer: c?.name ?? 'Walk-in customer', phone: c?.phone ?? '',
      appointment: appt ? `${appt.service} · ${this.when(appt.start_at)}` : '',
      lines: this.cart.map(l => ({ label: l.label, kind: kind[l.type], qty: l.quantity, unit: l.unitPrice, amount: this.money(l.unitPrice * l.quantity) })),
      subtotal: r.subtotal, discount: r.discount, taxRate: Number(this.taxRate) || 0, tax: r.tax_amount, tip: r.tip_amount, total: r.total,
      payments: payments.map(p => ({ method: p.method, amount: Number(p.amount), reference: p.reference ?? '' })),
      notes: this.notes.trim(), memberships: r.membership_ids?.length ?? 0,
    };
  }

  /** Prints the real invoice PDF: loads it into a hidden frame and opens the browser's print dialog. */
  async printInvoice(id: number) {
    this.printing.set(true);
    try {
      const res = await this.api.download('/pos/sales/' + id + '/invoice');
      const url = URL.createObjectURL(res.blob);
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      frame.onload = () => {
        try { frame.contentWindow?.focus(); frame.contentWindow?.print(); }
        catch { window.open(url, '_blank', 'noopener'); }  // some browsers will not print a PDF in a frame: open it instead
        setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
      };
      frame.src = url;
      document.body.appendChild(frame);
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.printing.set(false); }
  }

  async previewInvoice(id: number) {
    try {
      const res = await this.api.download('/pos/sales/' + id + '/invoice');
      const url = URL.createObjectURL(res.blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) { this.error.set(errorText(e)); }
  }

  /** A narrow (80 mm) receipt slip for a thermal printer, printed from its own small window. */
  printSlip(r: SaleReceipt) {
    const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
    const m = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const row = (a: string, b: string, bold = false) => `<tr${bold ? ' class="b"' : ''}><td>${a}</td><td class="r">${b}</td></tr>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.invoice_number)}</title><style>
      @page{size:80mm auto;margin:4mm}body{font:12px/1.35 system-ui,Arial,sans-serif;width:72mm;margin:0;color:#000}
      h1{font-size:15px;text-align:center;margin:0 0 2px}.c{text-align:center}.mut{color:#444;font-size:11px}
      table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}.b td{font-weight:700;border-top:1px dashed #000;padding-top:4px}
      hr{border:0;border-top:1px dashed #000;margin:6px 0}</style></head><body>
      <h1>${esc(r.invoice_number)}</h1><div class="c mut">${esc(r.at.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}</div>
      <div class="c">${esc(r.customer)}${r.phone ? '<br><span class="mut">' + esc(r.phone) + '</span>' : ''}</div><hr>
      <table>${r.lines.map(l => `<tr><td>${esc(l.label)}<br><span class="mut">${l.qty} × ${esc(m(l.unit))}</span></td><td class="r">${esc(m(l.amount))}</td></tr>`).join('')}</table><hr>
      <table>${row('Subtotal', esc(m(r.subtotal)))}${r.discount ? row('Discount', '− ' + esc(m(r.discount))) : ''}${r.tax ? row(`Tax (${esc(r.taxRate)}%)`, esc(m(r.tax))) : ''}${r.tip ? row('Tip', esc(m(r.tip))) : ''}${row('TOTAL', esc(m(r.total)), true)}</table><hr>
      <table>${r.payments.map(p => row(esc(this.methodLabel(p.method)) + (p.reference ? ' <span class="mut">ref ' + esc(p.reference) + '</span>' : ''), esc(m(p.amount)))).join('')}</table>
      <p class="c mut" style="margin-top:10px">Thank you. Please visit again.</p></body></html>`;
    const w = window.open('', '_blank', 'width=380,height=640');
    if (!w) { this.error.set('Allow pop-ups to print the receipt slip, or use "Print invoice".'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    w.onload = () => { w.focus(); w.print(); };
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* already printed or closed */ } }, 600);
  }

  newSale() { this.clearCart(); this.success.set(null); this.receipt.set(null); this.receiptOpen.set(false); }
  async loadSales() {
    if (this.salesFrom && this.salesTo && this.salesFrom > this.salesTo) {
      this.error.set('The invoice date range is invalid: From date must be on or before To date.');
      return;
    }
    try {
      this.sales.set(await this.api.get<PosSale[]>('/pos/sales', {
        from_date: this.salesFrom || undefined,
        to_date: this.salesTo || undefined,
        q: this.salesQuery.trim() || undefined
      }));
      this.salesPage.set(1);
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); }
  }
  resetSalesFilters() {
    this.salesQuery = '';
    this.salesFrom = today();
    this.salesTo = today();
    void this.loadSales();
  }


}
