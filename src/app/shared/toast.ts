import { Component, Injectable, inject, signal } from '@angular/core';

interface Note { id: number; text: string; kind: 'ok' | 'err'; }

/** App-wide short notice in the corner: `toast.ok('Therapist saved')`, `toast.err(errorText(e))`.
 *  Visible wherever the page is scrolled; success notices fade after a few seconds, errors stay until closed. */
@Injectable({ providedIn: 'root' })
export class Toast {
  readonly notes = signal<Note[]>([]);
  private seq = 0;
  ok(text: string) { this.push(text, 'ok', 4000); }
  err(text: string) { this.push(text, 'err', 0); }
  dismiss(id: number) { this.notes.update((n) => n.filter((x) => x.id !== id)); }
  private push(text: string, kind: Note['kind'], ms: number) {
    const id = ++this.seq;
    this.notes.update((n) => [...n.slice(-3), { id, text, kind }]);
    if (ms) setTimeout(() => this.dismiss(id), ms);
  }
}

@Component({
  selector: 'app-toast-host',
  styles: [`
    .stack{position:fixed;right:16px;bottom:16px;z-index:110;display:grid;gap:8px;width:min(380px,calc(100vw - 32px))}
    .note{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);
      background:var(--card);color:var(--ink);box-shadow:0 10px 30px rgba(0,0,0,.18);font-size:14px;animation:rise .15s ease-out}
    .note.ok{border-left:4px solid var(--ok)}.note.err{border-left:4px solid var(--bad)}
    .note span{flex:1;white-space:pre-line}
    .note button{border:0;background:transparent;color:var(--mut);font-size:18px;line-height:1;padding:0 2px;min-height:auto;cursor:pointer}`],
  template: `
  <div class="stack" aria-live="polite">
    @for (n of t.notes(); track n.id) {
      <div class="note" [class.ok]="n.kind === 'ok'" [class.err]="n.kind === 'err'" [attr.role]="n.kind === 'err' ? 'alert' : 'status'">
        <span>{{ n.text }}</span><button type="button" aria-label="Dismiss" (click)="t.dismiss(n.id)">×</button>
      </div>
    }
  </div>`,
})
export class ToastHost { t = inject(Toast); }
