import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Api, errorText } from '../core/api';
import { PosProduct } from '../core/models';
import { Confirm } from '../shared/confirm';
import { PaginationComponent } from '../shared/pagination';

import { CUR } from '../shared/money';
type StockFilter = 'all' | 'low' | 'out' | 'healthy';
type StatusFilter = 'all' | 'active' | 'inactive';
type StockMovement = {
  id: number; movement_type: 'opening' | 'sale' | 'adjustment'; quantity_delta: number;
  reference?: string | null; note?: string | null; created_at: string; created_by: string;
  balance_after: number; total_count: number;
};

@Component({
  selector: 'app-product-catalogue',
  imports: [FormsModule, DecimalPipe, PaginationComponent],
  styles: [`
    .intro{color:var(--mut);margin:-5px 0 17px;line-height:1.5}
    .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
    .stat{padding:14px 15px;background:var(--card);border:1px solid var(--line);border-radius:13px;min-width:0}
    .stat span{display:block;color:var(--mut);font-size:11px;font-weight:600}
    .stat strong{display:block;margin-top:5px;font-size:22px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
    .toolbar{display:grid;grid-template-columns:minmax(220px,1.8fr) repeat(3,minmax(130px,1fr));gap:9px;align-items:end}
    .panel{background:var(--card);border:1px solid var(--line);border-radius:15px;padding:16px;margin-bottom:14px;box-shadow:var(--shadow);min-width:0}
    .panel h2{font-size:15px;margin:0 0 12px}
    .form-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-items:end}
    .field-wide{grid-column:span 2}
    .checkbox{display:flex;align-items:center;gap:8px;min-height:38px}
    .checkbox input{width:auto;min-height:auto}
    .actions{display:flex;gap:7px;flex-wrap:wrap}
    .table-wrap{overflow:auto}
    table{width:100%;border-collapse:collapse;min-width:760px}
    th,td{padding:11px 9px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle;font-size:12px}
    th{font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);font-weight:700;white-space:nowrap}
    td small{display:block;color:var(--mut);font-size:11px;margin-top:3px}
    .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
    .product-name{font-weight:700;color:var(--ink)}
    .stock-low{color:var(--bad)!important;font-weight:700}
    .badge{display:inline-flex;align-items:center;padding:4px 8px;border-radius:99px;font-size:10px;font-weight:700;white-space:nowrap}
    .good{background:var(--acc-soft);color:var(--acc)}
    .warn{background:var(--bad-soft);color:var(--bad)}
    .muted{background:var(--bg);color:var(--mut)}
    .empty{padding:28px 14px;text-align:center;color:var(--mut);font-size:13px}
    .subhead{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:12px;flex-wrap:wrap}
    .subhead h2{margin:0}
    .stock-box{display:grid;grid-template-columns:minmax(180px,1.2fr) minmax(130px,.7fr) minmax(180px,1fr) auto;gap:9px;align-items:end}
    .hint{color:var(--mut);font-size:11px;line-height:1.45}
    @media(max-width:900px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.toolbar{grid-template-columns:repeat(2,minmax(0,1fr))}.form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.stock-box{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:520px){.panel{padding:12px}.stats{gap:7px}.stat{padding:11px}.stat strong{font-size:19px}.toolbar,.form-grid,.stock-box{grid-template-columns:1fr}.field-wide{grid-column:auto}.page-head{align-items:flex-start}}
  `],
  template: `
  <div class="page-head">
    <div><h1>Product catalogue</h1><p>Manage retail products, pricing and inventory for POS checkout.</p></div>
    <div class="actions">
      <button class="s" type="button" (click)="load()" [disabled]="loading()">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
      <button class="p" type="button" (click)="newProduct()">＋ Add product</button>
    </div>
  </div>
  @if (error()) { <div class="msg err" role="alert">{{ error() }}</div> }
  @if (notice()) { <div class="msg" role="status">{{ notice() }}</div> }

  <div class="stats">
    <div class="stat"><span>Products</span><strong>{{ products().length }}</strong></div>
    <div class="stat"><span>Active for sale</span><strong>{{ activeCount() }}</strong></div>
    <div class="stat"><span>Low / out of stock</span><strong>{{ lowCount() }}</strong></div>
    <div class="stat"><span>Stock cost value</span><strong>{{ C.sym }}{{ stockValue() | number:'1.0-2' }}</strong></div>
  </div>

  @if (formOpen()) {
    <section class="panel" aria-labelledby="product-form-title">
      <div class="subhead"><h2 id="product-form-title">{{ editingId() ? 'Edit product' : 'Add product' }}</h2><button class="s" type="button" (click)="closeForm()">Close</button></div>
      <div class="form-grid">
        <div class="field-wide"><label for="product-catalogue-f1">Product name *</label><input id="product-catalogue-f1" [(ngModel)]="form.name" maxlength="120" placeholder="e.g. Aroma massage oil"></div>
        <div><label for="product-catalogue-f2">SKU / Barcode</label><input id="product-catalogue-f2" [(ngModel)]="form.sku" maxlength="60" placeholder="Optional"></div>
        <div><label for="product-catalogue-f3">Category</label><input id="product-catalogue-f3" [(ngModel)]="form.category" maxlength="80" placeholder="Skincare"></div>
        <div><label for="product-catalogue-f4">Selling price ({{ C.sym }}) *</label><input id="product-catalogue-f4" type="number" min="0" step="0.01" [(ngModel)]="form.price"></div>
        <div><label for="product-catalogue-f5">Cost price ({{ C.sym }})</label><input id="product-catalogue-f5" type="number" min="0" step="0.01" [(ngModel)]="form.cost_price"></div>
        <div><label for="product-catalogue-f6">Opening / current stock</label><input id="product-catalogue-f6" type="number" min="0" step="0.001" [(ngModel)]="form.stock_qty"></div>
        <div><label for="product-catalogue-f7">Low-stock alert at</label><input id="product-catalogue-f7" type="number" min="0" step="0.001" [(ngModel)]="form.low_stock_qty"></div>
        <label class="checkbox"><input type="checkbox" [(ngModel)]="form.is_active"> Available for POS sale</label>
      </div>
      <p class="hint">Changing the stock here records an inventory adjustment. Use the stock adjustment form below for a reasoned stock movement.</p>
      <div class="actions">
        <button class="p" type="button" (click)="save()" [disabled]="saving()">{{ saving() ? 'Saving…' : editingId() ? 'Save changes' : 'Create product' }}</button>
        <button class="s" type="button" (click)="closeForm()">Cancel</button>
      </div>
    </section>
  }

  @if (stockTarget()) {
    <section class="panel" aria-labelledby="stock-title">
      <div class="subhead"><h2 id="stock-title">Adjust stock · {{ stockTarget()!.name }}</h2><button class="s" type="button" (click)="closeStock()">Close</button></div>
      <p class="hint">Current stock: {{ stockTarget()!.stock_qty | number:'1.0-3' }}. Enter a positive quantity to add stock or a negative quantity to record a reduction.</p>
      <div class="stock-box">
        <div><label for="product-catalogue-f8">Quantity change *</label><input id="product-catalogue-f8" type="number" step="0.001" [(ngModel)]="stockDelta" placeholder="e.g. 10 or -2"></div>
        <div><label for="product-catalogue-f9">New stock</label><input id="product-catalogue-f9" [value]="(stockTarget()!.stock_qty + (Number(stockDelta) || 0)) | number:'1.0-3'" disabled></div>
        <div><label for="product-catalogue-f10">Reason *</label><input id="product-catalogue-f10" [(ngModel)]="stockReason" maxlength="200" placeholder="Purchase, damage, count correction…"></div>
        <button class="p" type="button" (click)="adjustStock()" [disabled]="stockSaving()">{{ stockSaving() ? 'Saving…' : 'Save adjustment' }}</button>
      </div>
    </section>
  }

  @if (ledgerProduct()) {
    <section class="panel" aria-labelledby="ledger-title">
      <div class="subhead">
        <div><h2 id="ledger-title">Stock movement history · {{ ledgerProduct()!.name }}</h2>
          <p class="hint">Running stock balance includes all earlier movements, including those before the selected date range.</p></div>
        <button class="s" type="button" (click)="closeLedger()">Close</button>
      </div>
      <div class="toolbar" style="grid-template-columns:repeat(2,minmax(0,1fr));max-width:520px">
        <div><label for="product-catalogue-f11">From</label><input id="product-catalogue-f11" type="date" [(ngModel)]="ledgerFrom"></div>
        <div><label for="product-catalogue-f12">To</label><input id="product-catalogue-f12" type="date" [(ngModel)]="ledgerTo"></div>
      </div>
      <div class="actions" style="margin:10px 0">
        <button class="s" type="button" (click)="loadLedger()" [disabled]="ledgerLoading()">{{ ledgerLoading() ? 'Loading…' : 'Apply dates' }}</button>
        <button class="s" type="button" (click)="clearLedgerDates()">Clear dates</button>
      </div>
      @if (ledgerError()) { <div class="msg err" role="alert">{{ ledgerError() }}</div> }
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Movement</th><th class="num">Change</th><th class="num">Balance after</th><th>Reason / reference</th><th>Recorded by</th></tr></thead>
          <tbody>
            @for (m of ledgerRows(); track m.id) {
              <tr>
                <td>{{ m.created_at.replace('T',' ').slice(0,16) }}</td>
                <td>{{ m.movement_type.replace('_',' ') }}</td>
                <td class="num">{{ m.quantity_delta > 0 ? '+' : '' }}{{ m.quantity_delta | number:'1.0-3' }}</td>
                <td class="num"><b>{{ m.balance_after | number:'1.0-3' }}</b></td>
                <td>{{ m.note || '—' }}<small>{{ m.reference || '' }}</small></td>
                <td>{{ m.created_by || 'System' }}</td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">{{ ledgerLoading() ? 'Loading stock movements…' : 'No stock movements for this period.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
      @if (ledgerRows().length) { <p class="hint">Showing {{ ledgerRows().length }} of {{ ledgerRows()[0].total_count }} movements (latest first).</p> }
    </section>
  }

  <section class="panel">
    <div class="subhead"><h2>Inventory</h2><span class="hint">{{ filtered().length }} of {{ products().length }} products</span></div>
    <div class="toolbar">
      <div><label for="product-catalogue-f13">Search</label><input id="product-catalogue-f13" [ngModel]="query()" (ngModelChange)="query.set($event); page.set(1)" placeholder="Name, SKU or category"></div>
      <div><label for="product-catalogue-f14">Category</label><select id="product-catalogue-f14" [ngModel]="category()" (ngModelChange)="category.set($event); page.set(1)">
        <option value="all">All categories</option>
        @for (c of categories(); track c) { <option [value]="c">{{ c }}</option> }
      </select></div>
      <div><label for="product-catalogue-f15">Stock</label><select id="product-catalogue-f15" [ngModel]="stockFilter()" (ngModelChange)="stockFilter.set($event); page.set(1)">
        <option value="all">All stock</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="healthy">In stock</option>
      </select></div>
      <div><label for="product-catalogue-f16">Status</label><select id="product-catalogue-f16" [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event); page.set(1)">
        <option value="all">All products</option><option value="active">Active</option><option value="inactive">Inactive</option>
      </select></div>
    </div>
    <div class="table-wrap" style="margin-top:14px">
      <table>
        <thead><tr><th>Product</th><th>SKU</th><th>Category</th><th class="num">Cost</th><th class="num">Selling price</th><th class="num">Stock</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          @for (p of filtered().slice((page() - 1) * pageSize(), page() * pageSize()); track p.id) {
            <tr>
              <td><span class="product-name">{{ p.name }}</span><small>Margin {{ C.sym }}{{ (p.price - p.cost_price) | number:'1.0-2' }} / unit</small></td>
              <td>{{ p.sku || '—' }}</td><td>{{ p.category || '—' }}</td>
              <td class="num">{{ C.sym }}{{ p.cost_price | number:'1.2-2' }}</td>
              <td class="num">{{ C.sym }}{{ p.price | number:'1.2-2' }}</td>
              <td class="num"><b [class.stock-low]="p.low_stock">{{ p.stock_qty | number:'1.0-3' }}</b><small>Alert at {{ p.low_stock_qty | number:'1.0-3' }}</small></td>
              <td><span class="badge" [class.good]="p.is_active" [class.muted]="!p.is_active">{{ p.is_active ? 'Active' : 'Inactive' }}</span>
                @if (p.low_stock) { <span class="badge warn" style="margin-top:4px">Low stock</span> }</td>
              <td><div class="actions"><button class="s" type="button" (click)="edit(p)">Edit</button><button class="s" type="button" (click)="openStock(p)">Stock</button><button class="s" type="button" (click)="openLedger(p)">History</button><button class="s" type="button" (click)="toggleStatus(p)">{{ p.is_active ? 'Deactivate' : 'Activate' }}</button></div></td>
            </tr>
          } @empty {
            <tr><td colspan="8" class="empty">{{ loading() ? 'Loading products…' : query() || category() !== 'all' || stockFilter() !== 'all' || statusFilter() !== 'all' ? 'No products match these filters.' : 'No products yet. Add your first retail product.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
    <app-pagination [total]="filtered().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (sizeChange)="pageSize.set($event); page.set(1)" />
  </section>
  `,
})
export class ProductCatalogue implements OnInit {
  protected readonly C = CUR;
  private api = inject(Api);
  private confirm = inject(Confirm);

  products = signal<PosProduct[]>([]);
  loading = signal(false);
  saving = signal(false);
  stockSaving = signal(false);
  error = signal('');
  notice = signal('');
  formOpen = signal(false);
  editingId = signal<number | null>(null);
  stockTarget = signal<PosProduct | null>(null);
  ledgerProduct = signal<PosProduct | null>(null);
  ledgerRows = signal<StockMovement[]>([]);
  ledgerLoading = signal(false);
  ledgerError = signal('');
  ledgerFrom = '';
  ledgerTo = '';

  page = signal(1); pageSize = signal(10);
  query = signal('');
  category = signal('all');
  stockFilter = signal<StockFilter>('all');
  statusFilter = signal<StatusFilter>('all');
  stockDelta: number | null = null;
  stockReason = '';
  form = this.blankForm();

  categories = computed(() => [...new Set(this.products().map(p => (p.category || '').trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b)));
  filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.products().filter(p => {
      const matchesQuery = !q || [p.name, p.sku || '', p.category || ''].some(v => v.toLowerCase().includes(q));
      const matchesCategory = this.category() === 'all' || p.category === this.category();
      const matchesStatus = this.statusFilter() === 'all' || (this.statusFilter() === 'active' ? p.is_active : !p.is_active);
      const matchesStock = this.stockFilter() === 'all'
        || (this.stockFilter() === 'out' ? Number(p.stock_qty) <= 0
          : this.stockFilter() === 'low' ? Number(p.stock_qty) > 0 && Number(p.stock_qty) <= Number(p.low_stock_qty)
            : this.stockFilter() === 'healthy' ? Number(p.stock_qty) > Number(p.low_stock_qty) : false);
      return matchesQuery && matchesCategory && matchesStatus && matchesStock;
    }).sort((a, b) => Number(a.is_active === false) - Number(b.is_active === false) || a.name.localeCompare(b.name));
  });
  activeCount = computed(() => this.products().filter(p => p.is_active).length);
  lowCount = computed(() => this.products().filter(p => Number(p.stock_qty) <= Number(p.low_stock_qty)).length);
  stockValue = computed(() => this.products().reduce((sum, p) => sum + Number(p.cost_price || 0) * Number(p.stock_qty || 0), 0));

  Number = Number;
  blankForm() {
    return { name: '', sku: '', category: '', price: 0, cost_price: 0, stock_qty: 0, low_stock_qty: 0, is_active: true };
  }

  private route = inject(ActivatedRoute);
  async ngOnInit() {
    const st = this.route.snapshot.queryParamMap.get('stock');
    if (st === 'low' || st === 'healthy') this.stockFilter.set(st);
    await this.load();
  }

  async load() {
    this.loading.set(true);
    try {
      this.products.set(await this.api.get<PosProduct[]>('/products', { include_inactive: 1 }));
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.loading.set(false); }
  }

  newProduct() {
    this.editingId.set(null);
    this.form = this.blankForm();
    this.formOpen.set(true);
    this.notice.set('');
  }

  edit(p: PosProduct) {
    this.editingId.set(p.id);
    this.form = { name: p.name, sku: p.sku || '', category: p.category || '', price: Number(p.price),
      cost_price: Number(p.cost_price), stock_qty: Number(p.stock_qty), low_stock_qty: Number(p.low_stock_qty), is_active: p.is_active };
    this.formOpen.set(true);
    this.notice.set('');
  }

  closeForm() { this.formOpen.set(false); this.editingId.set(null); this.form = this.blankForm(); }

  async save() {
    const f = this.form;
    const numeric = [f.price, f.cost_price, f.stock_qty, f.low_stock_qty].map(Number);
    if (!f.name.trim() || numeric.some(v => !Number.isFinite(v) || v < 0)) {
      this.error.set('Enter a product name and valid non-negative price, cost and stock values.');
      this.notice.set('');
      return;
    }
    this.saving.set(true);
    try {
      const body = { ...f, name: f.name.trim(), sku: f.sku.trim() || null, category: f.category.trim() || null,
        price: Number(f.price), cost_price: Number(f.cost_price), stock_qty: Number(f.stock_qty), low_stock_qty: Number(f.low_stock_qty) };
      const id = this.editingId();
      if (id) await this.api.put('/products/' + id, body);
      else await this.api.post('/products', body);
      this.closeForm();
      await this.load();
      this.notice.set(id ? 'Product updated.' : 'Product created.');
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); this.notice.set(''); }
    finally { this.saving.set(false); }
  }

  openStock(p: PosProduct) {
    this.stockTarget.set(p);
    this.stockDelta = null;
    this.stockReason = '';
    this.notice.set('');
  }

  closeStock() { this.stockTarget.set(null); this.stockDelta = null; this.stockReason = ''; }

  async adjustStock() {
    const p = this.stockTarget();
    const delta = Number(this.stockDelta);
    if (!p || !Number.isFinite(delta) || delta === 0 || !this.stockReason.trim()) {
      this.error.set('Enter a non-zero quantity change and a reason for the stock adjustment.');
      this.notice.set('');
      return;
    }
    const after = +(Number(p.stock_qty) + delta).toFixed(3);
    if (!(await this.confirm.ask(`${delta > 0 ? 'Add' : 'Remove'} ${Math.abs(delta)} ${p.name}?`,
      `Stock ${Number(p.stock_qty)} → ${after}\nReason: ${this.stockReason.trim()}`, delta > 0 ? 'Add stock' : 'Remove stock', delta < 0))) return;
    this.stockSaving.set(true);
    try {
      await this.api.post('/products/' + p.id + '/stock', { quantity_delta: delta, reason: this.stockReason.trim() });
      this.closeStock();
      await this.load();
      this.notice.set('Stock updated.');
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); this.notice.set(''); }
    finally { this.stockSaving.set(false); }
  }

  async openLedger(p: PosProduct) {
    this.ledgerProduct.set(p);
    this.ledgerFrom = '';
    this.ledgerTo = '';
    await this.loadLedger();
  }

  closeLedger() {
    this.ledgerProduct.set(null);
    this.ledgerRows.set([]);
    this.ledgerError.set('');
  }

  clearLedgerDates() {
    this.ledgerFrom = '';
    this.ledgerTo = '';
    void this.loadLedger();
  }

  async loadLedger() {
    const p = this.ledgerProduct();
    if (!p) return;
    if (this.ledgerFrom && this.ledgerTo && this.ledgerFrom > this.ledgerTo) {
      this.ledgerError.set('From date must be on or before to date.');
      return;
    }
    this.ledgerLoading.set(true);
    this.ledgerError.set('');
    try {
      const rows = await this.api.get<StockMovement[]>('/products/' + p.id + '/stock-movements', {
        from: this.ledgerFrom || undefined, to: this.ledgerTo || undefined, limit: 100, offset: 0
      });
      this.ledgerRows.set(rows);
    } catch (e) {
      this.ledgerError.set(errorText(e));
      this.ledgerRows.set([]);
    } finally {
      this.ledgerLoading.set(false);
    }
  }

  async toggleStatus(p: PosProduct) {
    if (!(await this.confirm.ask(`${p.is_active ? 'Deactivate' : 'Activate'} ${p.name}?`, 'Inactive products remain in your catalogue but cannot be added to POS invoices.', 'Continue', false))) return;
    try {
      await this.api.put('/products/' + p.id, { name: p.name, sku: p.sku, category: p.category, price: p.price,
        cost_price: p.cost_price, stock_qty: p.stock_qty, low_stock_qty: p.low_stock_qty, is_active: !p.is_active });
      await this.load();
      this.notice.set(p.is_active ? 'Product deactivated.' : 'Product activated.');
      this.error.set('');
    } catch (e) { this.error.set(errorText(e)); this.notice.set(''); }
  }
}
