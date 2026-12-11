import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from './api';
import { Me } from './models';
import { setCurrency } from '../shared/money';

const KEY = 'spa.token';
const PICK = 'spa.pick';
/**
 * The sign-in is kept in localStorage so a receipt or customer opened in a new tab stays signed in. The server still
 * ends idle sessions, and signing out in one tab signs out every tab. The business a superadmin is working in is kept
 * per tab (sessionStorage) and copied to localStorage, so a new tab opens in the business last picked.
 */
const store = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
const tab = (): Storage | null => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } };

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  private router = inject(Router);
  readonly token = signal<string | null>(this.read());
  readonly me = signal<Me | null>(null);
  readonly spaLogo = signal<string | null>(null);
  readonly isSuper = computed(() => this.me()?.role === 'superadmin');
  readonly isAdmin = computed(() => this.me()?.role === 'admin' || this.isSuper());
  /** The spa a superadmin is working in (sent as X-Spa-Id); admins and staff always work in their own. */
  readonly pick = signal<{ id: number; name: string } | null>(this.readPick());
  readonly spaName = computed(() => (this.isSuper() ? this.pick()?.name : this.me()?.spa_name) ?? null);
  readonly hasSpa = computed(() => !this.isSuper() || !!this.pick());

  private readPick() {
    try { return JSON.parse(tab()?.getItem(PICK) ?? store()?.getItem(PICK) ?? 'null'); } catch { return null; }
  }
  /** Keep the money format in step with the business being worked in. */
  private setMe(m: Me | null) { setCurrency(m?.currency); this.me.set(m); }
  choose(spa: { id: number; name: string } | null) {
    this.pick.set(spa);
    if (spa) this.api.get<{ currency: string }>('/spa/currency').then((r) => setCurrency(r.currency)).catch(() => undefined);
    else setCurrency(this.me()?.currency);
    try {
      for (const s of [tab(), store()]) { if (spa) s?.setItem(PICK, JSON.stringify(spa)); else s?.removeItem(PICK); }
    } catch { /* ignore */ }
  }

  private read(): string | null {
    // sessionStorage: sign-ins made before tabs shared them
    try { return store()?.getItem(KEY) ?? tab()?.getItem(KEY) ?? null; } catch { return null; }
  }

  async login(username: string, password: string) { await this.useToken((await this.api.post<{ token: string }>('/auth/login', { username, password })).token); }

  /** Sign-up returns a token like login does. */
  async register(body: Record<string, unknown>) { await this.useToken((await this.api.post<{ token: string }>('/auth/register', body)).token); }

  private async useToken(token: string) {
    const r = { token };
    this.token.set(r.token);
    try { store()?.setItem(KEY, r.token); tab()?.removeItem(KEY); } catch { /* storage blocked: stay in memory */ }
    this.setMe(await this.api.get<Me>('/auth/me'));
  }

  /** Restore the user after a page reload. Returns false when the token is no longer valid. */
  async restore(): Promise<boolean> {
    if (this.me()) return true;
    if (!this.token()) return false;
    try { this.setMe(await this.api.get<Me>('/auth/me')); return true; } catch { this.clear(); return false; }
  }

  async logout() {
    try { if (this.token()) await this.api.post('/auth/logout', {}); } catch { /* already invalid */ }
    this.clear();
    await this.router.navigateByUrl('/login');
  }

  clear() {
    this.token.set(null); this.setMe(null); this.pick.set(null);
    try { for (const s of [store(), tab()]) { s?.removeItem(KEY); s?.removeItem(PICK); } } catch { /* ignore */ }
  }

  /** Another tab signed out (or in as someone else): follow it, so no tab keeps working on a stale sign-in. */
  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('storage', (e) => {
      if (e.key !== KEY || e.newValue === this.token()) return;
      if (!e.newValue) { this.token.set(null); this.setMe(null); void this.router.navigateByUrl('/login'); }
      else { this.token.set(e.newValue); this.setMe(null); void this.restore().then(() => this.router.navigateByUrl('/')); }
    });
  }
}
