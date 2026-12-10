import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, HostListener, Injectable, effect, inject, signal, viewChild } from '@angular/core';
import { errorText } from '../core/api';
import { printPdf, previewPdf, savePdf, sharePdf } from './pdf-actions';
import { Toast } from './toast';

import { CUR } from './money';
export interface DoneSpec {
  title: string;
  subtitle?: string;
  /** Big figure under the title, e.g. the amount collected. */
  amount?: number | null;
  amountLabel?: string;
  /** Label / value pairs: customer, service, method, balance left... */
  rows?: { k: string; v: string }[];
  /** Fetches the PDF (receipt/invoice); enables Print, Preview, Download and Share. */
  pdf?: () => Promise<{ blob: Blob; name: string | null }>;
  fileName?: string;
  /** An extra link button, e.g. the WhatsApp message to the customer. */
  link?: { label: string; href: string };
}

/** App-wide "done" popup after a money transaction: `done.show({ title: 'Payment recorded', amount: 500, rows: [...], pdf })`. */
@Injectable({ providedIn: 'root' })
export class Done {
  readonly current = signal<DoneSpec | null>(null);
  show(spec: DoneSpec) { this.current.set(spec); }
  close() { this.current.set(null); }
}

@Component({
  selector: 'app-done-host',
  imports: [DecimalPipe],
  styles: [`
    .scrim{position:fixed;inset:0;z-index:95;background:rgba(10,17,26,.55);display:grid;place-items:center;padding:14px;overflow:auto}
    .box{background:var(--card);border-radius:18px;max-width:480px;width:100%;max-height:calc(100vh - 28px);overflow:auto;box-shadow:0 24px 70px rgba(0,0,0,.35);animation:rise .15s ease-out}
    header{padding:20px 22px 12px;text-align:center;border-bottom:1px dashed var(--line)}
    .tick{width:46px;height:46px;border-radius:50%;background:var(--ok-soft);color:var(--ok);display:grid;place-items:center;font-size:24px;margin:0 auto 8px}
    h3{margin:0;font-size:18px}header small{color:var(--mut)}.amt{font-size:26px;font-weight:800;margin-top:6px}
    dl{margin:0;padding:12px 22px;display:grid;grid-template-columns:auto 1fr;gap:6px 16px;font-size:13px}
    dt{color:var(--mut)}dd{margin:0;text-align:right;font-weight:600;overflow-wrap:anywhere}
    .acts{display:flex;gap:8px;flex-wrap:wrap;padding:12px 22px 20px;border-top:1px dashed var(--line)}
    .acts button,.acts a button{margin:0;flex:1 1 130px}.acts a{flex:1 1 130px;display:flex;text-decoration:none}.acts a button{width:100%}`],
  template: `
  @if (d.current(); as s) {
    <div class="scrim" (click)="d.close()">
      <div #box class="box" role="dialog" aria-modal="true" aria-labelledby="done-title" (click)="$event.stopPropagation()">
        <header>
          <div class="tick" aria-hidden="true">&#10003;</div>
          <h3 id="done-title">{{ s.title }}</h3>
          @if (s.subtitle) { <small>{{ s.subtitle }}</small> }
          @if (s.amount != null) { <div class="amt">{{ C.sym }}{{ s.amount | number:'1.2-2' }}</div>@if (s.amountLabel) { <small>{{ s.amountLabel }}</small> } }
        </header>
        @if (s.rows?.length) { <dl>@for (r of s.rows!; track $index) { <dt>{{ r.k }}</dt><dd>{{ r.v }}</dd> }</dl> }
        <div class="acts">
          @if (s.pdf) {
            <button #first type="button" class="p" [disabled]="busy()" (click)="run('print')">{{ busy() ? 'Preparing…' : 'Print receipt' }}</button>
            <button type="button" class="s" [disabled]="busy()" (click)="run('preview')">Preview PDF</button>
            <button type="button" class="s" [disabled]="busy()" (click)="run('download')">Download PDF</button>
            <button type="button" class="s" [disabled]="busy()" (click)="run('share')">Share</button>
          }
          @if (s.link) { <a [href]="s.link.href" target="_blank" rel="noopener"><button type="button" class="s">{{ s.link.label }}</button></a> }
          <button #closeBtn type="button" [class]="s.pdf ? 's' : 'p'" (click)="d.close()">Close</button>
        </div>
      </div>
    </div>
  }`,
})
export class DoneHost {
  protected readonly C = CUR;
  d = inject(Done);
  private toast = inject(Toast);
  busy = signal(false);
  private first = viewChild<ElementRef<HTMLButtonElement>>('first');
  private closeBtn = viewChild<ElementRef<HTMLButtonElement>>('closeBtn');
  private opener: HTMLElement | null = null;

  constructor() {
    // focus moves into the dialog and returns to whatever opened it
    effect(() => {
      const open = !!this.d.current(); const target = this.first() ?? this.closeBtn();
      if (open && target) {
        if (!this.opener) this.opener = document.activeElement as HTMLElement | null;
        queueMicrotask(() => target.nativeElement.focus());
      } else if (!open && this.opener) { this.opener.focus?.(); this.opener = null; }
    });
  }

  @HostListener('document:keydown.escape') onEscape() { if (this.d.current()) this.d.close(); }

  async run(action: 'print' | 'preview' | 'download' | 'share') {
    const s = this.d.current(); if (!s?.pdf || this.busy()) return;
    this.busy.set(true);
    try {
      const res = await s.pdf();
      const name = res.name || s.fileName || 'receipt.pdf';
      if (action === 'print') printPdf(res.blob);
      else if (action === 'preview') previewPdf(res.blob);
      else if (action === 'download') savePdf(res.blob, name);
      else await sharePdf(res.blob, name, 'Receipt');
    } catch (e) { this.toast.err(errorText(e)); }
    finally { this.busy.set(false); }
  }
}
