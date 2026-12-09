import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from './api';
import { Me } from './models';

const KEY = 'management.token';
const PICK = 'management.pick';

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  private router = inject(Router);
  readonly token = signal<string | null>(this.read());
  readonly me = signal<Me | null>(null);
  readonly managementLogo = signal<string | null>(null);
  readonly isSuper = computed(() => this.me()?.role === 'superadmin');
  readonly isAdmin = computed(() => this.me()?.role === 'admin' || this.isSuper());
  /** The management a superadmin is working in (sent as X-Management-Id); admins and staff always work in their own. */
  readonly pick = signal<{ id: number; name: string } | null>(this.readPick());
  readonly managementName = computed(() => (this.isSuper() ? this.pick()?.name : this.me()?.management_name) ?? null);
  readonly hasManagement = computed(() => !this.isSuper() || !!this.pick());

  private readPick() {
    try { return JSON.parse(sessionStorage.getItem(PICK) ?? 'null'); } catch { return null; }
  }
  choose(management: { id: number; name: string } | null) {
    this.pick.set(management);
    try { if (management) sessionStorage.setItem(PICK, JSON.stringify(management)); else sessionStorage.removeItem(PICK); } catch { /* ignore */ }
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
    this.me.set(await this.api.get<Me>('/auth/me'));
  }

  /** Restore the user after a page reload. Returns false when the token is no longer valid. */
  async restore(): Promise<boolean> {
    if (this.me()) return true;
    if (!this.token()) return false;
    try { this.me.set(await this.api.get<Me>('/auth/me')); return true; } catch { this.clear(); return false; }
  }

  async logout() {
    try { if (this.token()) await this.api.post('/auth/logout', {}); } catch { /* already invalid */ }
    this.clear();
    await this.router.navigateByUrl('/login');
  }

  clear() {
    this.token.set(null); this.me.set(null); this.pick.set(null);
    try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(PICK); } catch { /* ignore */ }
  }
}
