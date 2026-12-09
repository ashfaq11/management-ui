import { startTableEnhancer } from '../shared/table-enhance';
import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Management } from '../core/models';

import { ConfirmHost } from '../shared/confirm';
import { DoneHost } from '../shared/done-dialog';
import { ToastHost } from '../shared/toast';
import { AskAi } from '../shared/ask-ai';
@Component({
  selector: 'app-shell', imports: [ConfirmHost, DoneHost, ToastHost, AskAi, RouterOutlet, RouterLink, RouterLinkActive],
  styles: [`
    /* Pro shell refinements */
    .top{gap:12px;padding-inline:clamp(12px,2vw,24px)}
    .brand{letter-spacing:-.02em}
    .layout{min-width:0}
    .side{scrollbar-width:thin;overscroll-behavior:contain}
    .grp{border-radius:12px}
    .grp a{border-radius:9px;transition:background .15s,color .15s,transform .15s}
    .grp a:hover{transform:translateX(2px)}
    .grp a.on{font-weight:700}
    aside a i,.side-footer a i,.side-footer button i{display:grid;place-items:center;width:30px;height:30px;flex:0 0 30px;
      border-radius:9px;background:var(--bg);color:var(--mut);font-size:14px;opacity:1;transition:background .15s,color .15s}
    aside a.on i{background:var(--card);color:var(--acc)}
    aside a:hover i,.side-footer a:hover i,.side-footer button:hover i{background:var(--acc-soft);color:var(--acc)}
    aside .grp{padding:0 10px}
    .side-identity{padding:8px 10px 14px}
    .side-avatar{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--acc) 16%,transparent)}
    .side-footer a,.side-footer button{min-height:40px}
    aside{scroll-padding-block:16px}
    .burger{min-width:42px;min-height:42px}
    .scrim{backdrop-filter:blur(3px)}
    @media(max-width:760px){.top{min-height:56px}.brand small{display:none}.me span{display:none}}

    header{position:sticky;top:0;z-index:10;background:linear-gradient(120deg,var(--hdr1) 0%,var(--hdr2) 55%,var(--hdr3) 100%);color:#fff;
      box-shadow:0 4px 18px rgba(0,0,0,.16)}
    .top{display:flex;align-items:center;gap:10px;padding:10px 16px;min-height:58px;box-sizing:border-box}
    .brand{font-weight:700;font-size:17px;letter-spacing:.01em;display:flex;align-items:center;gap:9px;color:#fff;text-decoration:none}
    .brand i{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:10px;background:rgba(255,255,255,.16);
      font-style:normal;font-size:16px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}
    .brand img{width:38px;height:38px;object-fit:contain;border-radius:8px;background:rgba(255,255,255,.12);padding:3px}
    .brand small{display:block;font-size:11px;font-weight:500;opacity:.75;color:#fff;letter-spacing:.04em;text-transform:uppercase}
    .sp{flex:1}
    select.management{width:auto;min-height:34px;max-width:200px;padding:5px 30px 5px 10px;border-radius:9px;font-size:13px;
      background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.3)}
    select.management option{color:#0f1c2e}
    .me{display:flex;align-items:center;gap:8px;color:#fff;text-decoration:none;font-size:13px;padding:4px 10px 4px 4px;border-radius:99px}
    .me:hover{background:rgba(255,255,255,.12)}
    .me b{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#fff;color:#0e6e6a;font-size:13px}
    .me span{line-height:1.15}.me em{display:block;font-style:normal;font-size:11px;opacity:.75;text-transform:capitalize}
    .out{background:transparent;color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:9px;padding:6px 12px;font-size:13px}
    .out:hover{background:rgba(255,255,255,.12)}
    .tour-launch{background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.38);border-radius:9px;padding:7px 11px;font-size:12px;font-weight:700;white-space:nowrap}
    .tour-launch:hover{background:rgba(255,255,255,.25)}
    .tour-target{outline:2px solid #7de2d0!important;outline-offset:3px;border-radius:12px}
    .tour-card{position:relative;width:min(760px,100%);margin:0 auto 18px;box-sizing:border-box;padding:18px 20px;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;box-shadow:0 8px 26px rgba(0,0,0,.12)}
    .tour-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .tour-kicker{font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--acc)}
    .tour-count{font-size:11px;color:var(--mut);font-weight:700}
    .tour-progress{height:5px;background:var(--bg);border-radius:99px;overflow:hidden;margin:12px 0 16px}
    .tour-progress span{display:block;height:100%;background:var(--acc);transition:width .2s}
    .tour-card h2{font-size:19px;margin:0 0 7px;letter-spacing:-.02em}
    .tour-card p{font-size:13px;line-height:1.55;color:var(--mut);margin:0}
    .tour-tip{font-size:11px!important;margin-top:10px!important;padding:9px 10px;border-radius:9px;background:var(--bg);color:var(--ink)!important}.tour-do{font-size:12px!important;color:var(--acc)!important;font-weight:700!important;margin-top:12px!important}
    .tour-actions{display:flex;align-items:center;gap:8px;margin-top:17px}
    .tour-actions .spacer{flex:1}
    .tour-actions button{border:1px solid var(--line);border-radius:9px;padding:8px 12px;background:var(--card);color:var(--ink);font-size:12px;font-weight:700}
    .tour-actions button.primary{background:var(--acc);color:#fff;border-color:var(--acc)}
    .tour-actions button:disabled{opacity:.4}
    @media(max-width:620px){.tour-card{width:100%;margin:22px auto 8px;padding:14px}.tour-launch{padding:6px 8px;font-size:11px}.tour-card h2{font-size:17px}.tour-actions{flex-wrap:wrap}}
    nav{display:flex;gap:4px;overflow-x:auto;max-width:1120px;margin:0 auto;padding:6px 12px 10px;scrollbar-width:none}
    nav::-webkit-scrollbar{display:none}
    nav a{color:#fff;opacity:.82;text-decoration:none;padding:8px 14px;border-radius:99px;white-space:nowrap;font-size:14px;
      transition:background .15s,opacity .15s}
    nav a:hover{opacity:1;background:rgba(255,255,255,.1)}
    nav a.on{opacity:1;background:#fff;color:#0e6e6a;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.12)}
    .sep{width:1px;background:rgba(255,255,255,.25);margin:6px 4px}
    .layout{display:grid;grid-template-columns:232px minmax(0,1fr);min-height:calc(100vh - 58px)}
    aside{position:sticky;top:58px;align-self:start;height:calc(100vh - 58px);overflow-y:auto;padding:12px 10px 24px;
      display:flex;flex-direction:column;background:var(--card);border-right:1px solid var(--line)}
    .side-footer{margin-top:auto;padding-top:12px;border-top:1px solid var(--line);display:grid;gap:3px}
    .side-identity{display:flex;align-items:center;gap:10px;padding:4px 10px 12px;min-width:0}
    .side-avatar{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;
      background:var(--acc-soft);color:var(--acc);font-size:13px;font-weight:800}
    .side-identity span{display:block;min-width:0}
    .side-identity strong,.side-identity small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .side-identity strong{font-size:13px;font-weight:700}
    .side-identity small{font-size:11px;color:var(--mut);margin-top:2px;text-transform:capitalize}
    .side-footer a,.side-footer button{width:100%;display:flex;align-items:center;gap:10px;padding:8px 10px;border:0;border-radius:9px;
      background:transparent;color:var(--ink);font:inherit;font-size:14px;text-align:left;text-decoration:none;cursor:pointer}
    .side-footer a i,.side-footer button i{font-style:normal;width:20px;text-align:center;opacity:.75;font-size:14px}
    .side-footer a:hover,.side-footer button:hover{background:var(--bg)}
    .side-footer button.logout{color:var(--bad)}
    .side-footer button.logout:hover{background:var(--bad-soft)}
    aside .grp{margin:14px 10px 4px;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--mut)}
    aside .grp:first-child{margin-top:4px}
    aside a{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;color:var(--ink);text-decoration:none;
      font-size:14px;transition:background .12s}
    aside a i{font-style:normal;width:20px;text-align:center;opacity:.75;font-size:14px}
    aside a:hover{background:var(--bg)}
    aside a.on{background:var(--acc-soft);color:var(--acc);font-weight:600}
    aside a.on i{opacity:1}
    .burger{display:none;background:transparent;border:0;color:#fff;font-size:22px;padding:2px 6px;min-height:auto;cursor:pointer}
    .scrim{display:none}
    main{width:100%;max-width:1180px;margin:0 auto;padding:20px 20px 48px;animation:rise .25s ease-out;min-width:0}
    @media(max-width:900px){
      .layout{grid-template-columns:1fr}
      .burger{display:block}
      aside{position:fixed;z-index:30;left:0;top:0;height:100vh;width:260px;transform:translateX(-100%);transition:transform .2s;
        box-shadow:0 10px 40px rgba(0,0,0,.25);padding-top:18px}
      aside.open{transform:none}
      .scrim{display:block;position:fixed;inset:0;z-index:25;background:rgba(10,17,26,.45)}
      main{padding:16px 16px 40px}
    }
    @media(max-width:620px){.me span,.brand small{display:none}}`],
  template: `
  <header>
    <div class="top">
      <button class="burger" aria-label="Menu" (click)="menu.set(!menu())">&#9776;</button>
      <a class="brand" routerLink="/">@if (auth.managementLogo()) { <img [src]="auth.managementLogo()" alt="Business logo"> } @else { <i>&#10047;</i> }<span>{{ auth.managementName() || 'StudioDesk' }}
        @if (auth.isSuper()) { <small>Super admin</small> }</span></a>
      <span class="sp"></span>
      @if (auth.isSuper() && managements().length) {
        <select class="management" aria-label="Working in business" (change)="pick($any($event.target).value)">
          <option value="">All businesses…</option>
          @for (s of managements(); track s.id) { @if (s.is_active) { <option [value]="s.id" [selected]="auth.pick()?.id === s.id">{{ s.name }}</option> } }
        </select>
      }
      @if (auth.isAdmin() && auth.hasManagement()) { <button class="tour-launch" type="button" (click)="startTour()">✦ Setup tour</button> }
      <button class="out" title="Theme" (click)="cycleTheme()">{{ theme() === 'dark' ? '☾' : theme() === 'light' ? '☀' : '◐' }}</button>
      <button class="out" title="Text size" (click)="cycleSize()">{{ size() === 'normal' ? 'A' : size() === 'large' ? 'A+' : 'A++' }}</button>

    </div>
  </header>
  <div class="layout">
  <aside [class.open]="menu()">
    @if (auth.isSuper()) { <p class="grp">Owner</p><a routerLink="/managements" routerLinkActive="on" (click)="menu.set(false)"><i>&#9638;</i>Businesses</a> }
    @if (auth.hasManagement()) {
      <p class="grp">Daily</p>
      <a routerLink="/dashboard" routerLinkActive="on" (click)="menu.set(false)" data-tour="dashboard"><i>&#9673;</i>Dashboard</a><a routerLink="/appointments" routerLinkActive="on" (click)="menu.set(false)" data-tour="appointments"><i>&#128197;</i>Appointments</a><a routerLink="/onboarding" routerLinkActive="on" (click)="menu.set(false)"><i>&#43;</i>New customer</a><a routerLink="/pos" routerLinkActive="on" (click)="menu.set(false)"><i>&#128722;</i>POS checkout</a><a routerLink="/payments" routerLinkActive="on" (click)="menu.set(false)"><i>&#8377;</i>Payments</a>
      <p class="grp">Customers</p>
      <a routerLink="/customers" routerLinkActive="on" (click)="menu.set(false)"><i>&#128100;</i>Customers</a>
      @if (auth.isAdmin()) { <a routerLink="/members" routerLinkActive="on" (click)="menu.set(false)"><i>&#128101;</i>Customer Memberships</a> }
      @if (auth.isAdmin()) { <a routerLink="/plans" routerLinkActive="on" (click)="menu.set(false)" data-tour="plans"><i>&#127915;</i>Membership Plans</a> }
      @if (auth.isAdmin()) {
        <p class="grp">Team</p>
        <a routerLink="/staff" routerLinkActive="on" (click)="menu.set(false)" data-tour="team"><i>&#128101;</i>Team &amp; shifts</a><a routerLink="/attendance" routerLinkActive="on" (click)="menu.set(false)"><i>&#10003;</i>Attendance</a><a routerLink="/payroll" routerLinkActive="on" (click)="menu.set(false)"><i>&#128176;</i>Payroll</a>
        <p class="grp">Business</p>
        <a routerLink="/products" routerLinkActive="on" (click)="menu.set(false)"><i>&#128230;</i>Product catalogue</a><a routerLink="/services" routerLinkActive="on" (click)="menu.set(false)" data-tour="services"><i>&#10047;</i>Services</a><a routerLink="/expenses" routerLinkActive="on" (click)="menu.set(false)"><i>&#128203;</i>Expenses</a><a routerLink="/reports" routerLinkActive="on" (click)="menu.set(false)"><i>&#128202;</i>Reports</a>
      }
    }
    @if (auth.isAdmin()) {
      <p class="grp">Admin</p>
      <a routerLink="/users" routerLinkActive="on" (click)="menu.set(false)" data-tour="users"><i>&#128273;</i>Users</a>
      @if (auth.hasManagement()) { <a routerLink="/audit" routerLinkActive="on" (click)="menu.set(false)"><i>&#128270;</i>Audit log</a> }
    }
    @if (auth.isSuper() || auth.hasManagement()) {
      <p class="grp">Help &amp; support</p>
      <a routerLink="/support" routerLinkActive="on" (click)="menu.set(false)"><i>&#128172;</i>Support tickets</a>
    }
    <div class="side-footer">
      <div class="side-identity">
        <b class="side-avatar">{{ initial() }}</b>
        <span><strong>{{ auth.me()?.username }}</strong><small>{{ auth.me()?.role }}</small></span>
      </div>
      <a routerLink="/account" routerLinkActive="on" (click)="menu.set(false)"><i>&#9881;</i>Account settings</a>
      <a routerLink="/legal" (click)="menu.set(false)"><i>&#9878;</i>Legal &amp; Privacy</a>
      <button class="logout" type="button" (click)="menu.set(false); auth.logout()"><i>&#10162;</i>Log out</button>
    </div>
  </aside>
  @if (menu()) { <div class="scrim" (click)="menu.set(false)"></div> }
  <main>
    @if (tourOpen()) {
      <section class="tour-card" role="region" aria-labelledby="setup-tour-title">
        <div class="tour-top"><span class="tour-kicker">Your setup guide</span><span class="tour-count">Step {{ tourIndex() + 1 }} of {{ tourSteps.length }}</span></div>
        <div class="tour-progress"><span [style.width.%]="((tourIndex() + 1) / tourSteps.length) * 100"></span></div>
        <h2 id="setup-tour-title">{{ tourSteps[tourIndex()].title }}</h2>
        <p>{{ tourSteps[tourIndex()].description }}</p>
        <p class="tour-tip">{{ tourSteps[tourIndex()].tip }}</p><p class="tour-do">Complete this page first. Save your changes, then use Next. You can skip any step.</p>
        <div class="tour-actions">
          <button type="button" (click)="previousTour()" [disabled]="tourIndex() === 0">Back</button>
          <button type="button" (click)="skipTour()">Skip step</button>
          <span class="spacer"></span>
          @if (tourIndex() < tourSteps.length - 1) { <button class="primary" type="button" (click)="nextTour()">Next</button> }
          @else { <button class="primary" type="button" (click)="finishTour()">Finish setup</button> }
        </div>
      </section>
    }
    <router-outlet />
  </main>
  <app-confirm-host />
  <app-done-host />
  <app-toast-host />
  <app-ask-ai />
  </div>`,
})
export class Shell implements OnInit {
  auth = inject(Auth); private api = inject(Api); private router = inject(Router);
  managements = signal<Management[]>([]);
  menu = signal(false);
  tourOpen = signal(false);
  tourIndex = signal(0);
  readonly tourSteps = [
    { id: 'settings', route: '/account', title: '1. Set up your business profile', description: 'Add your business name, contact details and required profile information. You can also upload your logo and set the receipt address.', tip: 'Start here: a complete profile keeps receipts and business records consistent.' },
    { id: 'services', route: '/services', title: '2. Add your services', description: 'Create the treatments you offer, including duration and price. These become the services your team can book for customers.', tip: 'Add your most frequently booked services first. You can edit or deactivate them later.' },
    { id: 'team', route: '/staff', title: '3. Add your team and shifts', description: 'Create therapist profiles, assign their working schedules and make sure the right team members are available for appointments.', tip: 'Check each therapist’s active status and shift timings before taking bookings.' },
    { id: 'plans', route: '/plans', title: '4. Configure membership plans', description: 'Set up hour-based or value-based packages, their price, included amount and validity. You can skip this step if you do not sell memberships.', tip: 'Only create plans you actually intend to sell; existing sold plans retain their original terms.' },
    { id: 'users', route: '/users', title: '5. Set up staff access', description: 'Create login accounts for staff and assign the appropriate role. Give admin access only to people who need to manage business settings.', tip: 'Use the least-privilege role that lets each person do their job.' },
    { id: 'appointments', route: '/appointments', title: '6. You are ready to take bookings', description: 'Create your first appointment by choosing a customer, service, therapist and available time. You can add customers from the booking screen too.', tip: 'You can reopen this guide anytime using “Setup tour” in the top bar.' },
  ];
  /** Theme (auto follows the device) and text size, remembered on this device. */
  theme = signal(this.pref('sd.theme', 'auto')); size = signal(this.pref('sd.size', 'normal'));
  private pref(k: string, d: string) { try { return localStorage.getItem(k) || d; } catch { return d; } }
  private apply() {
    const r = document.documentElement;
    if (this.theme() === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', this.theme());
    r.setAttribute('data-size', this.size());
    try { localStorage.setItem('sd.theme', this.theme()); localStorage.setItem('sd.size', this.size()); } catch { /* private mode */ }
  }
  cycleTheme() { this.theme.set(({ auto: 'light', light: 'dark', dark: 'auto' } as Record<string, string>)[this.theme()]); this.apply(); }
  cycleSize() { this.size.set(({ normal: 'large', large: 'xl', xl: 'normal' } as Record<string, string>)[this.size()]); this.apply(); }
  initial = computed(() => (this.auth.me()?.username ?? '?').charAt(0).toUpperCase());

  constructor() {
    this.apply();
    // a superadmin lands on Managements until one is opened
    effect(() => { if (this.auth.isSuper() && !this.auth.pick() && (this.router.url === '/appointments' || this.router.url === '/dashboard')) this.router.navigateByUrl('/managements'); });
  }
  private tourKey() { return 'sd.setup-tour.v1.' + (this.auth.managementName() ?? 'management') + '.' + (this.auth.me()?.username ?? 'user'); }
  private clearTourTarget() { document.querySelectorAll('.tour-target').forEach((el) => el.classList.remove('tour-target')); }
  private applyTourTarget() {
    this.clearTourTarget();
    if (!this.tourOpen()) return;
    const main = document.querySelector<HTMLElement>('main');
    const target = Array.from(main?.children ?? []).find((el) =>
      el.tagName !== 'ROUTER-OUTLET' && !el.classList.contains('tour-card')
    ) as HTMLElement | undefined;
    target?.classList.add('tour-target');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
  }
  private async goToTourStep(index: number) {
    const step = this.tourSteps[index];
    this.tourIndex.set(index);
    this.tourOpen.set(true);
    const navigated = await this.router.navigateByUrl(step.route);
    if (!navigated && this.router.url !== step.route) {
      console.error('Setup tour navigation was cancelled:', step.route);
      return;
    }
    // Wait until the routed component has rendered before highlighting it.
    setTimeout(() => this.applyTourTarget(), 0);
  }
  startTour() {
    void this.goToTourStep(0);
  }
  nextTour() {
    if (this.tourIndex() >= this.tourSteps.length - 1) return;
    void this.goToTourStep(this.tourIndex() + 1);
  }
  skipTour() {
    if (this.tourIndex() >= this.tourSteps.length - 1) { this.finishTour(); return; }
    this.nextTour();
  }
  previousTour() {
    if (this.tourIndex() <= 0) return;
    void this.goToTourStep(this.tourIndex() - 1);
  }
  closeTour() { this.tourOpen.set(false); this.clearTourTarget(); try { localStorage.setItem(this.tourKey(), 'skipped'); } catch { /* storage may be unavailable */ } }
  finishTour() { this.tourOpen.set(false); this.clearTourTarget(); try { localStorage.setItem(this.tourKey(), 'completed'); } catch { /* storage may be unavailable */ } }

  /**
   * A management is considered unconfigured only when every core business collection
   * is empty. Include inactive products so archived catalogue data also counts.
   * If any request fails, do not guess that the management is empty or consume the
   * first-login prompt; a later login can safely retry the check.
   */
  private async isManagementEmpty(): Promise<boolean> {
    const [customers, appointments, therapists, services, plans, products] = await Promise.all([
      this.api.get<unknown[]>('/customers'),
      this.api.get<unknown[]>('/appointments'),
      this.api.get<unknown[]>('/therapists'),
      this.api.get<unknown[]>('/services'),
      this.api.get<unknown[]>('/plan-packages'),
      this.api.get<unknown[]>('/products', { include_inactive: 'true' }),
    ]);
    return [customers, appointments, therapists, services, plans, products]
      .every((records) => Array.isArray(records) && records.length === 0);
  }

  async ngOnInit() {
    startTableEnhancer();
    if (this.auth.isSuper()) this.managements.set(await this.api.get<Management[]>('/managements'));
    if (this.auth.hasManagement()) {
      try { this.auth.managementLogo.set((await this.api.get<{ logo_data_url: string | null }>('/management/logo')).logo_data_url); }
      catch { this.auth.managementLogo.set(null); }
    }
    if (this.auth.isAdmin() && this.auth.hasManagement()) {
      let tourState = '';
      try { tourState = localStorage.getItem(this.tourKey()) ?? ''; } catch { /* storage may be unavailable */ }
      if (!tourState) {
        try {
          if (await this.isManagementEmpty()) {
            // Consume the automatic prompt before opening it so refreshes or
            // navigation cannot cause the tour to reopen unexpectedly.
            try { localStorage.setItem(this.tourKey(), 'shown'); } catch { /* storage may be unavailable */ }
            this.startTour();
          } else {
            // Existing business data means setup is already underway or done.
            // The guide remains available manually from the top bar.
            try { localStorage.setItem(this.tourKey(), 'not-needed'); } catch { /* storage may be unavailable */ }
          }
        } catch (error) {
          // Fail closed: never show a setup tour merely because the data check failed.
          console.warn('Could not verify management setup data; automatic setup tour deferred.', error);
        }
      }
    }
  }
  pick(v: string) {
    const s = this.managements().find((x) => x.id === +v);
    this.auth.choose(s ? { id: s.id, name: s.name } : null);
    this.router.navigateByUrl(s ? '/appointments' : '/managements').then(() => { if (s) location.reload(); });
  }
}
