import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Reusable empty state: icon, title, optional hint and an optional action (router link or button). */
@Component({
  selector: 'app-empty-state',
  imports: [RouterLink],
  styles: [`
    :host{display:block}
    .es{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:26px 14px;color:var(--mut)}
    .es-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:13px;background:var(--acc-soft);color:var(--acc);font-size:20px}
    .es-title{margin:4px 0 0;font-size:14px;font-weight:700;color:var(--ink)}
    .es-hint{margin:0;font-size:12.5px;max-width:42ch}
    .es-action{margin-top:6px;font-size:13px;font-weight:700;color:var(--acc);text-decoration:none;cursor:pointer;background:none;border:0;padding:4px 8px}
    .es-action:hover{text-decoration:underline}
  `],
  template: `
    <div class="es" role="status">
      <span class="es-icon" aria-hidden="true">{{ icon() }}</span>
      <p class="es-title">{{ title() }}</p>
      @if (hint()) { <p class="es-hint">{{ hint() }}</p> }
      @if (actionLabel() && actionLink()) { <a class="es-action" [routerLink]="actionLink()">{{ actionLabel() }}</a> }
      @else if (actionLabel()) { <button type="button" class="es-action" (click)="action()?.()">{{ actionLabel() }}</button> }
    </div>`,
})
export class EmptyState {
  icon = input('∅');
  title = input.required<string>();
  hint = input('');
  actionLabel = input('');
  /** Router link for the action; when omitted the action renders as a button calling `action`. */
  actionLink = input<string | any[] | null>(null);
  action = input<(() => void) | null>(null);
}
