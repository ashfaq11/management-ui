import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon } from './icons';

/** Mobile (<=900px) bottom tab bar. "More" asks the shell to open its drawer. */
@Component({
  selector: 'app-bottom-nav',
  imports: [RouterLink, RouterLinkActive, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host{display:none}
    nav{position:fixed;left:0;right:0;bottom:0;z-index:20;display:grid;grid-template-columns:repeat(5,1fr);background:var(--card);
      border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom);box-shadow:0 -4px 18px rgba(0,0,0,.08)}
    a,button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:56px;padding:6px 2px;border:0;
      background:transparent;color:var(--mut);font:inherit;font-size:11px;font-weight:600;text-decoration:none;cursor:pointer}
    a app-icon,button app-icon{font-size:22px}
    a.on{color:var(--acc)}
    a:focus-visible,button:focus-visible{outline:2px solid var(--acc);outline-offset:-3px;border-radius:8px}
    @media(max-width:900px){:host{display:block}}`],
  template: `
  <nav aria-label="Quick navigation">
    <a routerLink="/dashboard" routerLinkActive="on" ariaCurrentWhenActive="page"><app-icon name="dashboard" />Dashboard</a>
    <a routerLink="/appointments" routerLinkActive="on" ariaCurrentWhenActive="page"><app-icon name="calendar" />Appointments</a>
    <a routerLink="/pos" routerLinkActive="on" ariaCurrentWhenActive="page"><app-icon name="cart" />POS</a>
    <a routerLink="/payments" routerLinkActive="on" ariaCurrentWhenActive="page"><app-icon name="rupee" />Payments</a>
    <button type="button" class="more" aria-haspopup="true" aria-controls="side-nav" [attr.aria-expanded]="expanded()" (click)="more.emit()"><app-icon name="more" />More</button>
  </nav>`,
})
export class BottomNav {
  expanded = input(false);
  more = output<void>();
}
