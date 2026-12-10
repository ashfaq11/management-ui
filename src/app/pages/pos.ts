import { RouterLink } from '@angular/router';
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
  imports: [PaginationComponent, FormsModule, DecimalPipe, RouterLink],
  styleUrl: './pos.css',
  templateUrl: './pos.html',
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
