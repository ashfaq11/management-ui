import { Confirm } from '../shared/confirm';
import { Wa, WA_DEFAULTS, WA_KEYS, WA_LABELS } from '../shared/wa';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { CUR, CURRENCIES, setSettings } from '../shared/money';
import { AiStore } from '../core/ai-store';

import { SpaProfile, SpaProfileForm, blankProfile, profileBody, profileMissing } from '../shared/spa-profile-form';
@Component({
  selector: 'app-account', imports: [SpaProfileForm, FormsModule],
  template: `
  @if (auth.isAdmin() && auth.hasSpa()) {
    <section class="card" [class.pop]="!profileOk()" style="margin-bottom:16px">
      <h2>Business profile</h2>
      <p class="hint">Details kept for audits. Fields marked * are required.{{ profileOk() ? '' : ' Please complete your business profile.' }}</p>
      <app-spa-profile-form [(profile)]="prof" />
      <button class="p" (click)="saveProfile()">Save business profile</button>
      @if (pmsg()) { <div class="msg" [class.err]="perr()">{{ pmsg() }}</div> }
    </section>
  }
  @if (auth.isAdmin() && auth.hasSpa()) {
    <section class="card" style="margin-bottom:16px">
      <h2>WhatsApp messages</h2>
      <p class="hint">Texts used by the WhatsApp buttons. Placeholders: {{ '{' }}name{{ '}' }}, {{ '{' }}service{{ '}' }}, {{ '{' }}when{{ '}' }}, {{ '{' }}date{{ '}' }}, {{ '{' }}time{{ '}' }}, {{ '{' }}therapist{{ '}' }}, {{ '{' }}business{{ '}' }}, {{ '{' }}plan{{ '}' }}, {{ '{' }}left{{ '}' }}, {{ '{' }}used{{ '}' }}, {{ '{' }}due{{ '}' }}. Leave blank for the default.</p>
      @for (k of waKeys; track k) {
        <label for="account-f1">{{ waLabels[k] }}</label><textarea id="account-f1" rows="2" [(ngModel)]="tpl[k]" [placeholder]="waDefaults[k]"></textarea>
      }
      <button class="p" (click)="saveTpl()">Save messages</button>
      @if (tmsg()) { <div class="msg" [class.err]="terr()">{{ tmsg() }}</div> }
    </section>
  }
  @if (auth.isAdmin() && auth.hasSpa()) {
    <section class="card" style="max-width:620px;margin-bottom:16px">
      <h2>Business settings</h2>
      <p style="margin:0 0 12px;color:var(--mut)">Used on every screen, receipt, report and WhatsApp message. Amounts are never converted. Language stays English.</p>
      <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
        <div><label for="set-cur">Currency</label>
          <select id="set-cur" name="currency" [(ngModel)]="st.currency">
            @for (c of currencyCodes; track c) { <option [value]="c">{{ currencies[c].name }}</option> }
          </select></div>
        <div><label for="set-tz">Time zone</label>
          <select id="set-tz" name="timezone" [(ngModel)]="st.timezone">
            @for (z of zones; track z) { <option [value]="z">{{ z }}</option> }
          </select></div>
        <div><label for="set-pc">WhatsApp country code</label>
          <input id="set-pc" name="phone_code" [(ngModel)]="st.phone_code" inputmode="numeric" maxlength="4" placeholder="91"></div>
        <div><label for="set-date">Date format</label>
          <select id="set-date" name="date_format" [(ngModel)]="st.date_format">
            <option value="d MMM yyyy">27 Nov 2026</option><option value="dd/MM/yyyy">27/11/2026</option>
            <option value="MM/dd/yyyy">11/27/2026</option><option value="yyyy-MM-dd">2026-11-27</option>
          </select></div>
        <div><label for="set-tl">Tax name</label>
          <input id="set-tl" name="tax_label" [(ngModel)]="st.tax_label" maxlength="20" placeholder="GST, VAT or Tax"></div>
        <div><label for="set-tr">Default tax rate (%)</label>
          <input id="set-tr" name="default_tax_rate" type="number" min="0" max="28" step="0.01" [(ngModel)]="st.default_tax_rate"></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:10px">
        <button class="p" type="button" (click)="saveSettings()" [disabled]="currencyBusy()">Save settings</button>
        @if (currencyMsg()) { <small [style.color]="currencyErr() ? 'var(--danger)' : 'var(--mut)'">{{ currencyMsg() }}</small> }
      </div>
    </section>
  }
  @if (auth.isAdmin() && auth.hasSpa()) {
    <section class="card" style="max-width:520px;margin-bottom:16px">
      <h2>Receipt address</h2>
      <p style="margin:0 0 12px;color:var(--mut)">Enter the business address to print beneath your logo on customer receipts.</p>
      <label for="spa-receipt-address">Business address</label>
      <textarea id="spa-receipt-address" name="receiptAddress" rows="3" maxlength="500"
        [(ngModel)]="receiptAddress" (ngModelChange)="addressDirty.set(true)"
        placeholder="Street, area, city, state, PIN code"></textarea>
      <div style="display:flex;gap:8px;align-items:center;margin-top:10px">
        <button class="p" type="button" (click)="saveReceiptAddress()" [disabled]="addressBusy() || !addressDirty()">Save address</button>
        @if (addressMsg()) { <small [style.color]="addressErr() ? 'var(--danger)' : 'var(--mut)'">{{ addressMsg() }}</small> }
      </div>
    </section>
    <section class="card" style="max-width:520px;margin-bottom:16px">
      <h2>Business logo</h2>
      <p style="margin:0 0 12px;color:var(--mut)">Choose a logo for {{ auth.spaName() }}. It appears in the app header and is saved only for this spa.</p>
      <div style="display:flex;align-items:center;gap:14px;margin-bottom:12px">
        <div style="width:112px;height:64px;border:1px dashed var(--line);border-radius:10px;display:grid;place-items:center;overflow:hidden;background:var(--bg)">
          @if (logoPreview()) { <img [src]="logoPreview()!" alt="Logo preview" style="max-width:100%;max-height:100%;object-fit:contain"> }
          @else { <span style="font-size:12px;color:var(--mut)">No logo</span> }
        </div>
        <div style="display:grid;gap:6px">
          <label for="spa-logo">Browse image</label>
          <input id="spa-logo" type="file" accept="image/png,image/jpeg,image/webp" (change)="chooseLogo($event)">
          <small style="color:var(--mut)">PNG, JPG or WebP. Automatically fitted to 512 × 256 px.</small>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="p" type="button" (click)="saveLogo()" [disabled]="logoBusy() || !logoDirty()">Save logo</button>
        <button class="s" type="button" (click)="removeLogo()" [disabled]="logoBusy() || !logoPreview()">Remove logo</button>
      </div>
      @if (logoMsg()) { <div class="msg" [class.err]="logoErr()">{{ logoMsg() }}</div> }
    </section>
  }
  @if (auth.isAdmin() && auth.hasSpa()) {
    <section class="card" style="max-width:560px;margin-bottom:16px">
      <h2>Ask AI</h2>
      <p style="margin:0 0 12px;color:var(--mut)">Enable the business assistant by adding the same Gemini API key used by GPS. The key is saved on the server and is never returned to the browser.</p>
      <p style="font-size:13px;color:var(--mut)">{{ aiStore.enabled() ? 'Ask AI is enabled for this business.' : 'Ask AI is not configured yet.' }}</p>
      <label for="gemini-api-key">Gemini API key</label>
      <input id="gemini-api-key" type="password" name="geminiApiKey" autocomplete="new-password"
        [(ngModel)]="aiKey" placeholder="Paste your Gemini API key">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="p" type="button" (click)="saveAiKey()" [disabled]="aiBusy() || !aiKey.trim()">Save Gemini key</button>
        <button class="s" type="button" (click)="removeAiKey()" [disabled]="aiBusy() || !aiStore.enabled()">Remove key</button>
      </div>
      @if (aiMessage()) { <div class="msg" [class.err]="aiError()">{{ aiMessage() }}</div> }
    </section>
  }
  <form class="card" style="max-width:380px" (ngSubmit)="save()">
    <h2>Change my password</h2>
    <p style="margin:0;color:var(--mut)">Signed in as {{ auth.me()?.username }}</p>
    <label for="account-f2">Current password</label><input id="account-f2" type="password" name="c" autocomplete="current-password" [(ngModel)]="cur">
    <label for="account-f3">New password (8+ characters, letters and numbers)</label><input id="account-f3" type="password" name="n" autocomplete="new-password" [(ngModel)]="next">
    <label for="account-f4">Repeat new password</label><input id="account-f4" type="password" name="r" autocomplete="new-password" [(ngModel)]="again">
    <button class="p">Change password</button>
    @if (msg()) { <div class="msg" [class.err]="isErr()">{{ msg() }}</div> }
    <p style="font-size:12px;color:var(--mut)">Your other signed-in devices are signed out; this one stays signed in.</p>
  </form>`,
})
export class Account implements OnInit {
  readonly currencies = CURRENCIES; readonly currencyCodes = Object.keys(CURRENCIES);
  readonly zones = (() => { try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone'); } catch { return ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'Australia/Sydney']; } })();
  st = { currency: CUR.code, timezone: CUR.timezone, phone_code: CUR.phoneCode, tax_label: CUR.taxLabel, default_tax_rate: CUR.taxRate as number | null, date_format: CUR.dateFormat };
  currencyBusy = signal(false); currencyMsg = signal(''); currencyErr = signal(false);
  async saveSettings() {
    const rate = Number(this.st.default_tax_rate);
    if (!/^[0-9]{1,4}$/.test(String(this.st.phone_code ?? '').replace(/^\+/, ''))) { this.currencyErr.set(true); this.currencyMsg.set('Country code must be 1 to 4 digits, e.g. 91.'); return; }
    if (!(rate >= 0 && rate <= 28)) { this.currencyErr.set(true); this.currencyMsg.set('Default tax rate must be between 0% and 28%.'); return; }
    if (!(await this.confirm.ask('Save business settings?', `Amounts will show in ${CURRENCIES[this.st.currency].name}. Amounts are not converted.`, 'Save', false))) return;
    this.currencyBusy.set(true); this.currencyErr.set(false); this.currencyMsg.set('');
    try {
      const r = await this.api.put<Parameters<typeof setSettings>[0]>('/spa/settings', { ...this.st,
        phone_code: String(this.st.phone_code).replace(/^\+/, ''), tax_label: (this.st.tax_label || 'Tax').trim(), default_tax_rate: rate });
      setSettings(r);
      this.currencyMsg.set('Saved. Reloading to apply everywhere…');
      setTimeout(() => location.reload(), 800);
    } catch (e) { this.currencyErr.set(true); this.currencyMsg.set(errorText(e)); }
    finally { this.currencyBusy.set(false); }
  }
  private api = inject(Api);
  auth = inject(Auth);
  cur = ''; next = ''; again = ''; msg = signal(''); isErr = signal(false);
  aiKey = ''; aiBusy = signal(false); aiMessage = signal(''); aiError = signal(false);
  aiStore = inject(AiStore);
  private wa = inject(Wa); private confirm = inject(Confirm);
  waKeys = WA_KEYS; waLabels = WA_LABELS; waDefaults = WA_DEFAULTS;
  tpl: Record<string, string> = {}; tmsg = signal(''); terr = signal(false);
  async saveTpl() {
    if (!(await this.confirm.ask('Save the WhatsApp messages?', '', 'Save'))) return;
    try { const r = await this.api.put<Record<string, string>>('/spa/templates', this.tpl); this.wa.saved.set(r); this.terr.set(false); this.tmsg.set('Messages saved.'); }
    catch (e) { this.terr.set(true); this.tmsg.set(errorText(e)); }
  }
  prof = blankProfile(); profileOk = signal(true); pmsg = signal(''); perr = signal(false);
  async loadProfile() {
    const r = await this.api.get<Record<string, unknown> & { complete: boolean }>('/spa/profile');
    const b = blankProfile() as unknown as Record<string, unknown>;
    for (const k of Object.keys(b)) if (r[k] !== null && r[k] !== undefined) b[k] = r[k];
    this.prof = b as unknown as SpaProfile; this.profileOk.set(r.complete);
  }
  async saveProfile() {
    const miss = profileMissing(this.prof);
    if (miss.length) { this.perr.set(true); this.pmsg.set('Please fill: ' + miss.join(', ')); return; }
    try { await this.api.put('/spa/profile', profileBody(this.prof)); this.perr.set(false); this.pmsg.set('Business profile saved.'); this.profileOk.set(true); }
    catch (e) { this.perr.set(true); this.pmsg.set(errorText(e)); }
  }
  logoPreview = signal<string | null>(null);
  logoDirty = signal(false); logoBusy = signal(false);
  logoMsg = signal(''); logoErr = signal(false);
  receiptAddress = '';
  addressDirty = signal(false); addressBusy = signal(false);
  addressMsg = signal(''); addressErr = signal(false);
  private logoValue: string | null = null;

  async loadAiSettings() { await this.aiStore.load(); }
  async saveAiKey() {
    const key = this.aiKey.trim();
    if (!key || this.aiBusy()) return;
    this.aiBusy.set(true); this.aiMessage.set('');
    try {
      await this.aiStore.saveKey(key);
      this.aiKey = ''; this.aiError.set(false);
      this.aiMessage.set('Gemini key saved. Ask AI is enabled.');
    } catch (e) { this.aiError.set(true); this.aiMessage.set(errorText(e)); }
    finally { this.aiBusy.set(false); }
  }
  async removeAiKey() {
    if (this.aiBusy()) return;
    this.aiBusy.set(true); this.aiMessage.set('');
    try {
      await this.aiStore.removeKey();
      this.aiKey = ''; this.aiError.set(false);
      this.aiMessage.set('Gemini key removed. Ask AI is disabled.');
    } catch (e) { this.aiError.set(true); this.aiMessage.set(errorText(e)); }
    finally { this.aiBusy.set(false); }
  }

  async ngOnInit() {
    if (!this.auth.isAdmin() || !this.auth.hasSpa()) return;
    void this.loadAiSettings();
    this.api.get<Record<string, string>>('/spa/templates').then((t) => (this.tpl = { ...t })).catch(() => undefined);
    void this.loadProfile().catch(() => undefined);
    this.api.get<Parameters<typeof setSettings>[0] & { default_tax_rate: number }>('/spa/settings').then((r) => { setSettings(r);
      this.st = { currency: CUR.code, timezone: CUR.timezone, phone_code: CUR.phoneCode, tax_label: CUR.taxLabel, default_tax_rate: CUR.taxRate, date_format: CUR.dateFormat }; }).catch(() => undefined);
    try {
      const [logo, details] = await Promise.all([
        this.api.get<{ logo_data_url: string | null }>('/spa/logo'),
        this.api.get<{ address: string | null }>('/spa/receipt-details'),
      ]);
      this.logoValue = logo.logo_data_url;
      this.logoPreview.set(this.logoValue);
      this.receiptAddress = details.address ?? '';
    } catch (e) { this.logoMsg.set(errorText(e)); this.logoErr.set(true); }
  }

  async chooseLogo(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.logoMsg.set('Choose a PNG, JPEG or WebP image'); this.logoErr.set(true); return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.logoMsg.set('Image must be smaller than 5 MB'); this.logoErr.set(true); return;
    }
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.readAsDataURL(file);
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Invalid image file'));
        img.src = source;
      });
      const scale = Math.min(1, 512 / image.width, 256 / image.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image resizing is not supported in this browser');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const resized = canvas.toDataURL('image/png');
      if (resized.length > 1_500_000) throw new Error('Resized logo is too large; choose a simpler image');
      this.logoValue = resized;
      this.logoPreview.set(resized);
      this.logoDirty.set(true);
      this.logoMsg.set('Preview ready. Save to apply this logo.'); this.logoErr.set(false);
    } catch (e) { this.logoMsg.set(errorText(e)); this.logoErr.set(true); }
  }

  async saveReceiptAddress() {
    this.addressBusy.set(true);
    try {
      const result = await this.api.put<{ address: string | null }>('/spa/receipt-details', {
        address: this.receiptAddress.trim() || null,
      });
      this.receiptAddress = result.address ?? '';
      this.addressDirty.set(false);
      this.addressMsg.set('Receipt address saved'); this.addressErr.set(false);
    } catch (e) { this.addressMsg.set(errorText(e)); this.addressErr.set(true); }
    finally { this.addressBusy.set(false); }
  }

  async saveLogo() {
    this.logoBusy.set(true);
    try {
      await this.api.put('/spa/logo', { logo_data_url: this.logoValue });
      this.auth.spaLogo.set(this.logoValue);
      this.logoDirty.set(false);
      this.logoMsg.set('Business logo saved'); this.logoErr.set(false);
    } catch (e) { this.logoMsg.set(errorText(e)); this.logoErr.set(true); }
    finally { this.logoBusy.set(false); }
  }

  removeLogo() {
    this.logoValue = null; this.logoPreview.set(null); this.logoDirty.set(true);
    this.logoMsg.set('Logo removal is ready. Save to apply it.'); this.logoErr.set(false);
  }

  async save() {
    try {
      if (this.next !== this.again) throw new Error('The new passwords do not match');
      await this.api.post('/auth/password', { current_password: this.cur, new_password: this.next });
      this.msg.set('Password changed'); this.isErr.set(false); this.cur = this.next = this.again = '';
    } catch (e) { this.msg.set(errorText(e)); this.isErr.set(true); }
  }
}