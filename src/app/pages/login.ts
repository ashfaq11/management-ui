import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorText } from '../core/api';
import { Auth } from '../core/auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  styles: [`
    :host{display:block;min-height:100dvh}
    .login-page{min-height:100dvh;display:grid;grid-template-columns:minmax(0,1.08fr) minmax(390px,.92fr);background:var(--bg)}
    .story{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;min-height:100dvh;padding:clamp(28px,5vw,68px);color:#fff;background:radial-gradient(ellipse at 18% 82%,rgba(79,190,165,.24),transparent 35%),radial-gradient(ellipse at 88% 14%,rgba(255,255,255,.12),transparent 28%),linear-gradient(145deg,#102b31 0%,#123f43 52%,#17665c 100%)}
    .story:before,.story:after{content:"";position:absolute;z-index:-1;border:1px solid rgba(255,255,255,.12);border-radius:50%;pointer-events:none}
    .story:before{width:560px;height:560px;right:-210px;bottom:-210px;box-shadow:0 0 0 42px rgba(255,255,255,.025),0 0 0 86px rgba(255,255,255,.02)}
    .story:after{width:280px;height:280px;right:8%;top:16%;box-shadow:0 0 0 24px rgba(255,255,255,.025)}
    .brand{display:flex;align-items:center;gap:12px;font-weight:800;letter-spacing:-.03em;font-size:19px}
    .brand-mark{width:42px;height:42px;display:grid;place-items:center;border-radius:14px;background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.2);font-size:19px}
    .story-copy{max-width:590px;margin:70px 0;position:relative}
    .eyebrow{display:inline-flex;align-items:center;gap:8px;color:#a9e1d2;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.15em}
    .eyebrow:before{content:"";width:22px;height:1px;background:#a9e1d2}
    .story h1{font-size:clamp(38px,5vw,64px);line-height:1.03;letter-spacing:-.055em;margin:18px 0 18px;max-width:560px}
    .story-copy>p{max-width:470px;color:rgba(255,255,255,.76);font-size:16px;line-height:1.75;margin:0}
    .feature-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:34px;max-width:500px}
    .feature{display:flex;align-items:center;gap:10px;color:rgba(255,255,255,.9);font-size:12px;font-weight:650}
    .feature-icon{width:30px;height:30px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:rgba(255,255,255,.08);color:#b7eadb}
    .story-foot{font-size:11px;color:rgba(255,255,255,.55);letter-spacing:.02em}
    .form-side{display:grid;place-items:center;padding:36px 28px}
    .login-card{width:min(100%,420px);padding:clamp(25px,4vw,42px);border:1px solid var(--line);border-radius:24px;background:var(--card);box-shadow:0 20px 65px rgba(17,42,47,.09)}
    .mobile-brand{display:none;align-items:center;gap:10px;margin-bottom:32px;color:var(--ink);font-weight:800;font-size:18px}
    .mobile-brand .brand-mark{background:var(--acc-soft);border:0;color:var(--acc)}
    .form-eyebrow{font-size:11px;color:var(--acc);font-weight:800;letter-spacing:.13em;text-transform:uppercase}
    .login-card h2{font-size:29px;line-height:1.15;letter-spacing:-.045em;margin:9px 0 8px;color:var(--ink)}
    .intro{font-size:13px;color:var(--mut);line-height:1.6;margin:0 0 27px}
    .field{margin-top:17px}
    .field label{display:flex;align-items:center;justify-content:space-between;margin:0 0 7px;color:var(--ink);font-size:12px;font-weight:700}
    .field input{height:49px;border-radius:12px;padding:0 14px;background:var(--bg);border-color:var(--line);font-size:14px}
    .field input:focus{background:var(--card)}
    .password-wrap{position:relative}
    .password-wrap input{padding-right:76px}
    .reveal{position:absolute;right:9px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:var(--acc);font-size:11px;font-weight:800;padding:8px;cursor:pointer}
    .submit{width:100%;min-height:49px;display:flex;align-items:center;justify-content:center;gap:10px;margin-top:24px;border:0;border-radius:12px;background:var(--acc);color:var(--on-acc);font-size:13px;font-weight:800;box-shadow:0 7px 18px rgba(14,110,106,.2);transition:transform .15s,background .15s}
    .submit:hover:not(:disabled){background:var(--acc-2);transform:translateY(-1px)}
    .submit:disabled{opacity:.62;cursor:wait}
    .spinner{width:15px;height:15px;border:2px solid rgba(255,255,255,.4);border-top-color:var(--on-acc);border-radius:50%;animation:spin .7s linear infinite}
    @keyframes spin{to{transform:rotate(360deg)}}
    .secure-note{display:flex;align-items:center;justify-content:center;gap:7px;margin:18px 0 0;color:var(--mut);font-size:10px}
    .secure-note span{color:var(--ok);font-size:13px}
    .error-box{display:flex;gap:9px;align-items:flex-start;padding:11px 12px;margin-top:15px;border:1px solid color-mix(in srgb,var(--bad) 35%,transparent);border-radius:11px;background:var(--bad-soft);color:var(--bad);font-size:12px;line-height:1.5}
    .signup{margin:25px 0 0;text-align:center;color:var(--mut);font-size:12px}
    .signup a{font-weight:800;text-decoration:none}
    .signup a:hover{text-decoration:underline}
    .legal{margin:24px 0 0;padding-top:17px;border-top:1px solid var(--line);text-align:center;color:var(--mut);font-size:10px}
    .legal a{color:inherit;text-decoration:none}.legal a:hover{color:var(--acc);text-decoration:underline}
    @media(max-width:850px){.login-page{grid-template-columns:1fr}.story{display:none}.form-side{min-height:100dvh;padding:24px 18px}.login-card{max-width:440px}.mobile-brand{display:flex}}
    @media(max-width:420px){.form-side{padding:16px 12px}.login-card{padding:24px 20px;border-radius:20px}.login-card h2{font-size:26px}}
    @media(prefers-reduced-motion:reduce){.spinner{animation:none}.submit{transition:none}}
  `],
  template: `
    <main class="login-page">
      <aside class="story" aria-label="StudioDesk introduction">
        <div class="brand"><span class="brand-mark">✦</span><span>StudioDesk</span></div>
        <div class="story-copy">
          <span class="eyebrow">The business of wellbeing</span>
          <h1>More care.<br>Less admin.</h1>
          <p>One calm workspace for your business operations. Keep appointments, customers, payments and your team moving together.</p>
          <div class="feature-list">
            <div class="feature"><span class="feature-icon">▦</span>Appointment management</div>
            <div class="feature"><span class="feature-icon">♙</span>Customer relationships</div>
            <div class="feature"><span class="feature-icon">₹</span>Payments &amp; point of sale</div>
            <div class="feature"><span class="feature-icon">↗</span>Business insights</div>
          </div>
        </div>
        <div class="story-foot">A clearer view of your day, from the first booking to close.</div>
      </aside>

      <section class="form-side">
        <form class="login-card" (ngSubmit)="go()" aria-labelledby="login-title">
          <div class="mobile-brand"><span class="brand-mark">✦</span><span>StudioDesk</span></div>
          <div class="form-eyebrow">Welcome back</div>
          <h2 id="login-title">Sign in to your workspace</h2>
          <p class="intro">Enter your account details to continue to your dashboard.</p>

          <div class="field">
            <label for="login-username">Username</label>
            <input id="login-username" name="username" [(ngModel)]="username" autocomplete="username"
              autocapitalize="none" spellcheck="false" required placeholder="Enter your username">
          </div>
          <div class="field">
            <label for="login-password">Password</label>
            <div class="password-wrap">
              <input id="login-password" name="password" [(ngModel)]="password"
                [type]="showPassword() ? 'text' : 'password'" autocomplete="current-password"
                required placeholder="Enter your password">
              <button class="reveal" type="button" (click)="togglePassword()"
                [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'">
                {{ showPassword() ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>

          @if (error()) {
            <div class="error-box" role="alert"><span aria-hidden="true">!</span><span>{{ error() }}</span></div>
          }

          <button class="submit" type="submit" [disabled]="busy() || !username.trim() || !password">
            @if (busy()) { <span class="spinner" aria-hidden="true"></span><span>Signing in…</span> }
            @else { <span>Sign in securely</span><span aria-hidden="true">→</span> }
          </button>
          <p class="secure-note"><span aria-hidden="true">✓</span> Your session is private to this browser tab.</p>
          <p class="signup">New to StudioDesk? <a routerLink="/signup">Start your free trial</a></p>
          <p class="legal"><a routerLink="/legal">Terms</a> &nbsp;·&nbsp; <a routerLink="/legal">Privacy</a> &nbsp;·&nbsp; <a routerLink="/legal">Acceptable Use</a></p>
        </form>
      </section>
    </main>
  `,
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);
  username = '';
  password = '';
  busy = signal(false);
  error = signal('');
  showPassword = signal(false);

  togglePassword() {
    this.showPassword.update(visible => !visible);
  }

  async go() {
    if (!this.username.trim() || !this.password) {
      this.error.set('Enter your username and password to continue.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.username, this.password);
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.error.set(errorText(e));
    } finally {
      this.busy.set(false);
    }
  }
}
