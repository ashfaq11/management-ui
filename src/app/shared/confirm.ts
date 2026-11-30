import { Component, ElementRef, HostListener, Injectable, effect, inject, signal, viewChild } from '@angular/core';

interface Ask { title: string; detail?: string; ok: string; danger: boolean; resolve: (v: boolean) => void; }

/** App-wide "Are you sure?" popup: `if (!(await confirm.ask('Cancel this appointment?'))) return;` */
@Injectable({ providedIn: 'root' })
export class Confirm {
  current = signal<Ask | null>(null);
  ask(title: string, detail = '', ok = 'Yes, continue', danger = false): Promise<boolean> {
    this.current()?.resolve(false); // a newer question replaces an unanswered one
    return new Promise((resolve) => this.current.set({ title, detail, ok, danger, resolve }));
  }
  close(v: boolean) { this.current()?.resolve(v); this.current.set(null); }
}

@Component({
  selector: 'app-confirm-host',
  styles: [`
    .scrim{position:fixed;inset:0;z-index:100;background:rgba(10,17,26,.5);display:grid;place-items:center;padding:16px}
    .box{background:var(--card);border-radius:16px;max-width:420px;width:100%;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.3);animation:rise .15s ease-out}
    h3{margin:0 0 6px;font-size:17px}p{margin:0 0 16px;color:var(--mut);white-space:pre-line;font-size:14px}
    .acts{display:flex;gap:8px;justify-content:flex-end}.acts .p{margin:0}.danger{background:var(--bad)!important}`],
  template: `
  @if (c.current(); as a) {
    <div class="scrim" (click)="c.close(false)">
      <div #box class="box" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title"
           [attr.aria-describedby]="a.detail ? 'confirm-detail' : null" (click)="$event.stopPropagation()">
        <h3 id="confirm-title">{{ a.title }}</h3>@if (a.detail) { <p id="confirm-detail">{{ a.detail }}</p> }
        <div class="acts"><button type="button" class="s" (click)="c.close(false)">Cancel</button>
          <button #okBtn type="button" class="p" [class.danger]="a.danger" (click)="c.close(true)">{{ a.ok }}</button></div>
      </div>
    </div>
  }`,
})
export class ConfirmHost {
  c = inject(Confirm);
  private box = viewChild<ElementRef<HTMLElement>>('box');
  private okBtn = viewChild<ElementRef<HTMLButtonElement>>('okBtn');
  private opener: HTMLElement | null = null;

  constructor() {
    // Move focus into the dialog when it opens (`autofocus` does not work on elements Angular adds later),
    // and give it back to whatever opened it when it closes.
    effect(() => {
      const open = !!this.c.current();
      const ok = this.okBtn();
      if (open && ok) {
        if (!this.opener) this.opener = document.activeElement as HTMLElement | null;
        queueMicrotask(() => ok.nativeElement.focus());
      } else if (!open && this.opener) {
        const back = this.opener; this.opener = null;
        queueMicrotask(() => back.isConnected && back.focus());
      }
    });
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if (!this.c.current()) return;
    if (e.key === 'Escape') { e.preventDefault(); this.c.close(false); return; }
    if (e.key !== 'Tab') return;
    // keep Tab inside the dialog
    const items = Array.from(this.box()?.nativeElement.querySelectorAll<HTMLElement>('button') ?? []);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    const inside = items.includes(document.activeElement as HTMLElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  }
}
