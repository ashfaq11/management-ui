import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from './api';
import { Me } from './models';
import { setCurrency } from '../shared/money';

const KEY = 'spa.token';
const PICK = 'spa.pick';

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
    try { return JSON.parse(sessionStorage.getItem(PICK) ?? 'null'); } catch { return null; }
  }
  /** Keep the money format in step with the business being worked in. */
  private setMe(m: Me | null) { setCurrency(m?.currency); this.me.set(m); }
  choose(spa: { id: number; name: string } | null) {
    this.pick.set(spa);
    if (spa) this.api.get<{ currency: string }>('/spa/currency').then((r) => setCurrency(r.currency)).catch(() => undefined);
    else setCurrency(this.me()?.currency);
    try { if (spa) sessionStorage.setItem(PICK, JSON.stringify(spa)); else sessionStorage.removeItem(PICK); } catch { /* ignore */ }
  }

  private read(): string | null {
    try { return sessionStorage.getItem(KEY); } catch { return null; }
  }

  async login(username: string, password: string) { await this.useToken((await this.api.post<{ token: string }>('/auth/login', { username, password })).token); }

  /** Sign-up returns a token like login does. */
  async register(body: Record<string, unknown>) { await this.useToken((await this.api.post<{ token: string }>('/auth/register', body)).token); }

  private async useToken(token: string) {
    const r = { token };
    this.token.set(r.token);
    try { sessionStorage.setItem(KEY, r.token); } catch { /* storage blocked: stay in memory */ }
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
    try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(PICK); } catch { /* ignore */ }
  }
}
