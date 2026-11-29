import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { Customer, PaymentMethod, PlanPackage } from '../core/models';
import { today } from '../core/util';
import { Confirm } from '../shared/confirm';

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
interface Tender { method: PaymentMethod; amount: number; reference: string; note: string; }

@Component({
  selector: 'app-pos',
  imports: [FormsModule, DecimalPipe],
  styles: [`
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
        <div class="section-head"><h2>Retail products</h2><span class="badge mute">{{ products().length }} active</span></div>
        @if (products().length) {
          <div class="catalog">
            @for (p of products(); track p.id) {
              <div class="catalog-item">
                <b>{{ p.name }}</b>
                <small>{{ p.category || p.sku || 'Retail product' }}</small>
                <strong>₹{{ p.price | number:'1.2-2' }}</strong>
                <small [class.stock-low]="p.low_stock || p.stock_qty <= p.low_stock_qty">{{ p.stock_qty | number:'1.0-3' }} in stock</small>
                <button class="s" [disabled]="p.stock_qty <= 0" (click)="addProduct(p)">Add to invoice</button>
              </div>
            }
          </div>
        } @else { <div class="empty">No active retail products yet. Admins can add products below.</div> }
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

      @if (auth.isAdmin()) {
        <section class="pos-card">
          <h2>{{ productEditId ? 'Edit retail product' : 'Product catalogue management' }}</h2>
          <div class="admin-form">
            <div><label>Product name *</label><input [(ngModel)]="productForm.name" placeholder="e.g. Aroma oil"></div>
            <div><label>SKU</label><input [(ngModel)]="productForm.sku" placeholder="Optional"></div>
            <div><label>Category</label><input [(ngModel)]="productForm.category" placeholder="Skincare"></div>
            <div><label>Selling price (₹) *</label><input type="number" min="0" step="0.01" [(ngModel)]="productForm.price"></div>
            <div><label>Cost price (₹)</label><input type="number" min="0" step="0.01" [(ngModel)]="productForm.cost_price"></div>
            <div><label>Stock quantity</label><input type="number" min="0" step="0.001" [(ngModel)]="productForm.stock_qty"></div>
            <div><label>Low-stock alert at</label><input type="number" min="0" step="0.001" [(ngModel)]="productForm.low_stock_qty"></div>
            <div style="display:flex;align-items:center;gap:7px;padding-top:18px"><input type="checkbox" style="width:auto" [(ngModel)]="productForm.is_active"><label style="margin:0">Active for sale</label></div>
          </div>
          <button class="p" style="margin-top:10px" (click)="saveProduct()" [disabled]="productSaving()">{{ productSaving() ? 'Saving…' : productEditId ? 'Save product' : 'Add product' }}</button>
          @if (productEditId) { <button class="s" style="margin-left:8px" (click)="resetProduct()">Cancel</button> }
          <div class="wrap" style="margin-top:12px">
            <table><tr><th>Product</th><th class="num">Price</th><th class="num">Stock</th><th>State</th><th></th></tr>
              @for (p of allProducts(); track p.id) {
                <tr><td><b>{{ p.name }}</b><br><small>{{ p.sku || p.category || '—' }}</small></td>
                  <td class="num">₹{{ p.price | number:'1.2-2' }}</td><td class="num" [class.stock-low]="p.low_stock">{{ p.stock_qty | number:'1.0-3' }}</td>
                  <td>{{ p.is_active ? 'Active' : 'Hidden' }}{{ p.low_stock ? ' · Low stock' : '' }}</td>
                  <td><button class="s" (click)="editProduct(p)">Edit</button></td></tr>
              } @empty { <tr><td colspan="5">No products in the catalogue.</td></tr> }
            </table>
          </div>
        </section>
      }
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
          {{ checkingOut() ? 'Processing checkout…' : 'Complete checkout · ₹' + total().toFixed(2) }}
        </button>
        @if (success(); as done) {
          <div class="message">
            <b>{{ done.invoice_number }}</b> · ₹{{ done.total | number:'1.2-2' }} collected.
            <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:8px">
              <button class="s" (click)="invoice(done.id)">Download invoice PDF</button>
              <button class="s" (click)="invoice(done.id, true)">Share PDF</button>
              <button class="s" (click)="newSale()">New sale</button>
            </div>
          </div>
        }
      </section>
    </div>
  </div>

  <section class="pos-card" style="margin-top:14px">
    <div class="section-head"><div><h2>Recent invoices</h2><small>Sales created today · {{ todayLabel }}</small></div><button class="s" (click)="loadSales()">Refresh</button></div>
    <div class="wrap"><table><tr><th>Invoice</th><th>Date / time</th><th>Customer</th><th class="num">Items</th><th class="num">Total</th><th></th></tr>
      @for (sale of sales(); track sale.id) {
        <tr><td><b>{{ sale.invoice_number }}</b></td><td>{{ when(sale.created_at) }}</td>
          <td>{{ sale.customer || 'Walk-in customer' }}</td><td class="num">{{ sale.item_count }}</td><td class="num">₹{{ sale.total | number:'1.2-2' }}</td>
          <td><button class="s" (click)="invoice(sale.id)">Invoice PDF</button></td></tr>
      } @empty { <tr><td colspan="6">No invoices recorded today.</td></tr> }
    </table></div>
  </section>
  `,
})
export class Pos implements OnInit {
  private api = inject(Api);
  private confirm = inject(Confirm);
  auth = inject(Auth);
  todayLabel = today();
  loading = signal(false);
  customerLoading = signal(false);
  productSaving = signal(false);
  checkingOut = signal(false);
  error = signal('');
  success = signal<{ id: number; invoice_number: string; total: number } | null>(null);

  customerQuery = '';
  customerId: number | null = null;
  appointmentId: number | null = null;
  customers = signal<Customer[]>([]);
  appointments = signal<PosAppointment[]>([]);
  products = signal<Product[]>([]);
  allProducts = signal<Product[]>([]);
  packages = signal<PlanPackage[]>([]);
  sales = signal<PosSale[]>([]);
  cart: CartLine[] = [];
  tenders: Tender[] = [this.blankTender()];
  discountType: 'none' | 'amount' | 'percent' = 'none';
  discountValue = 0;
  taxRate = 0;
  tipAmount = 0;
  notes = '';

  productEditId: number | null = null;
  productForm = this.blankProduct();

  blankTender(): Tender { return { method: 'cash', amount: 0, reference: '', note: '' }; }
  blankProduct() { return { name: '', sku: '', category: '', price: 0, cost_price: 0, stock_qty: 0, low_stock_qty: 0, is_active: true }; }

  async ngOnInit() { await Promise.all([this.loadAll(), this.searchCustomers('')]); }

  async loadAll() {
    this.loading.set(true);
    try {
      const [products, packages] = await Promise.all([
        this.api.get<Product[]>('/products'),
        this.api.get<PlanPackage[]>('/plan-packages')
      ]);
      this.products.set(products.filter(p => p.is_active));
      this.allProducts.set(this.auth.isAdmin() ? await this.api.get<Product[]>('/products', { include_inactive: 1 }) : products);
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
    if (!(await this.confirm.ask('Complete this POS invoice?', 'Total ₹' + this.total().toFixed(2) + ' · ' + this.cart.length + ' line(s). Stock and payments will be recorded together.', 'Complete sale', false))) return;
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
      const result = await this.api.post<{ id: number; invoice_number: string; total: number }>('/pos/checkout', body);
      this.success.set(result);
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
          await navigator.share({ files: [file], title: 'Spa invoice', text: 'Your spa invoice ' + fileName });
          return;
        }
      }
      const url = URL.createObjectURL(res.blob);
      const a = document.createElement('a'); a.href = url; a.download = fileName; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      if (share) window.open('https://wa.me/?text=' + encodeURIComponent('Invoice ' + fileName + ' downloaded. Please attach the PDF to this chat.'), '_blank', 'noopener');
    } catch (e) { this.error.set(errorText(e)); }
  }

  newSale() { this.clearCart(); this.success.set(null); }
  async loadSales() {
    try { this.sales.set(await this.api.get<PosSale[]>('/pos/sales', { received_on: today() })); }
    catch (e) { this.error.set(errorText(e)); }
  }

  editProduct(p: Product) {
    this.productEditId = p.id;
    this.productForm = { name: p.name, sku: p.sku ?? '', category: p.category ?? '', price: Number(p.price),
      cost_price: Number(p.cost_price), stock_qty: Number(p.stock_qty), low_stock_qty: Number(p.low_stock_qty), is_active: p.is_active };
  }
  resetProduct() { this.productEditId = null; this.productForm = this.blankProduct(); }
  async saveProduct() {
    const f = this.productForm;
    if (!f.name.trim() || Number(f.price) < 0 || Number(f.stock_qty) < 0) { this.error.set('Enter a product name, selling price and valid stock quantity.'); return; }
    this.productSaving.set(true);
    try {
      const body = { ...f, name: f.name.trim(), sku: f.sku.trim() || null, category: f.category.trim() || null,
        price: Number(f.price), cost_price: Number(f.cost_price), stock_qty: Number(f.stock_qty), low_stock_qty: Number(f.low_stock_qty) };
      if (this.productEditId) await this.api.put('/products/' + this.productEditId, body);
      else await this.api.post('/products', body);
      this.resetProduct();
      await this.loadAll();
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.productSaving.set(false); }
  }
}
