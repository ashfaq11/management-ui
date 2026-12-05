import { Component, OnInit, inject, signal } from '@angular/core';
import { Api, errorText } from '../../core/api';
import { Auth } from '../../core/auth';

type Turn = { role: 'user' | 'model'; text: string };

const PROMPTS = [
  'How is my business performing this month?',
  'Show today’s appointment summary',
  'How much money was collected this month?',
  'Which services generated the most revenue?',
  'Summarise my team performance',
  'Do I have any low-stock products?',
  'How many new customers joined this month?',
  'Summarise refunds and expenses this month?',
];

@Component({
  selector: 'app-ask-ai',
  template: `
    @if (enabled()) {
      @if (!open()) {
        <button class="ai-launch" type="button" (click)="open.set(true)" aria-label="Open Ask AI" title="Ask AI">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 14.2 9l6.5 2.2-6.5 2.2L12 20l-2.2-6.6L3.3 11.2 9.8 9 12 2.5Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/></svg>
          <span>Ask AI</span>
        </button>
      } @else {
        <section class="ai-panel" role="dialog" aria-label="StudioDesk AI Assistant">
          <header>
            <span class="ai-mark">✦</span>
            <div><strong>StudioDesk AI</strong><small>Business assistant</small></div>
            <button class="close" type="button" (click)="open.set(false)" aria-label="Close Ask AI">×</button>
          </header>
          <div class="log" #log aria-live="polite">
            @if (!turns().length) {
              <div class="welcome"><b>How can I help?</b><p>Ask about appointments, collections, customers, services, team performance, expenses or inventory.</p></div>
            }
            @for (turn of turns(); track $index) {
              <p class="bubble" [class.mine]="turn.role === 'user'">{{ turn.text }}</p>
            }
            @if (busy()) { <p class="bubble thinking">Thinking…</p> }
            @if (error()) { <p class="bubble error" role="alert">{{ error() }}</p> }
          </div>
          @if (!turns().length) {
            <div class="prompts">
              @for (prompt of visiblePrompts(); track prompt) {
                <button type="button" class="prompt" [disabled]="busy()" (click)="send(prompt)">{{ prompt }}</button>
              }
              <button type="button" class="more" (click)="morePrompts()">More suggestions</button>
            </div>
          }
          <form (submit)="$event.preventDefault(); send(draft())">
            <input type="text" maxlength="500" autocomplete="off" [value]="draft()"
              (input)="draft.set($any($event.target).value)" placeholder="Ask about your business…"
              aria-label="Ask about your business">
            <button class="send" type="submit" [disabled]="busy() || !draft().trim()" aria-label="Send question">➤</button>
          </form>
          <p class="note">AI answers use your business summary. Verify important financial decisions against reports.</p>
        </section>
      }
    }
  `,
  styles: [`
    :host { position: relative; z-index: 80; }
    .ai-launch { position:fixed;right:20px;bottom:20px;z-index:80;display:flex;align-items:center;gap:9px;
      border:0;border-radius:999px;padding:12px 17px;background:linear-gradient(135deg,#176f69,#2456a6);
      color:#fff;font:700 14px system-ui,sans-serif;box-shadow:0 8px 28px #102c3c38;cursor:pointer }
    .ai-launch svg { width:20px;height:20px;fill:currentColor }
    .ai-panel { position:fixed;right:18px;bottom:18px;z-index:90;width:min(390px,calc(100vw - 24px));
      height:min(590px,calc(100dvh - 90px));display:flex;flex-direction:column;gap:10px;padding:0 14px 12px;
      box-sizing:border-box;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--ink);
      box-shadow:0 18px 55px #071b2b38 }
    header { display:flex;align-items:center;gap:10px;padding:13px 0 11px;border-bottom:1px solid var(--line) }
    header strong,header small { display:block } header strong { font-size:14px } header small { margin-top:2px;color:var(--mut);font-size:11px }
    .ai-mark { display:grid;place-items:center;width:34px;height:34px;border-radius:11px;background:var(--acc-soft);color:var(--acc);font-size:20px }
    .close { margin-left:auto;border:0;background:transparent;color:var(--mut);font-size:25px;cursor:pointer }
    .log { flex:1;min-height:80px;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:4px 2px }
    .welcome { margin:auto 0;text-align:center;padding:12px 10px }.welcome b{font-size:17px}.welcome p{font-size:13px;line-height:1.5;color:var(--mut)}
    .bubble { max-width:88%;align-self:flex-start;margin:0;padding:9px 12px;border-radius:13px;background:var(--bg);font-size:13px;line-height:1.5;white-space:pre-wrap }
    .bubble.mine { align-self:flex-end;background:var(--acc);color:#fff }.bubble.thinking{color:var(--mut);font-style:italic}
    .bubble.error{background:var(--bad-soft);color:var(--bad)}
    .prompts { display:flex;flex-wrap:wrap;gap:6px;max-height:150px;overflow:auto }
    .prompt,.more { border:1px solid var(--line);border-radius:999px;padding:6px 9px;background:transparent;color:var(--ink);font-size:11px;text-align:left;cursor:pointer }
    .prompt:hover,.more:hover{border-color:var(--acc);color:var(--acc)}.more{color:var(--acc);font-weight:700}
    form { display:flex;gap:7px;align-items:center } input { flex:1;min-width:0;padding:11px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);font:inherit;font-size:13px }
    .send { width:40px;height:40px;border:0;border-radius:12px;background:var(--acc);color:#fff;font-size:18px;cursor:pointer }
    .send:disabled,.prompt:disabled{opacity:.45;cursor:not-allowed}.note{margin:0;text-align:center;color:var(--mut);font-size:10px}
    @media(max-width:600px){.ai-launch{right:14px;bottom:14px}.ai-panel{left:8px;right:8px;bottom:8px;width:auto;height:min(620px,calc(100dvh - 78px));padding-inline:12px}}
  `],
})
export class AskAi implements OnInit {
  private api = inject(Api);
  private auth = inject(Auth);
  enabled = signal(false);
  open = signal(false);
  turns = signal<Turn[]>([]);
  draft = signal('');
  busy = signal(false);
  error = signal('');
  private promptOffset = signal(0);

  visiblePrompts(): string[] {
    const offset = this.promptOffset();
    return Array.from({ length: 4 }, (_, i) => PROMPTS[(offset + i) % PROMPTS.length]);
  }
  morePrompts() { this.promptOffset.update((n) => (n + 4) % PROMPTS.length); }

  async ngOnInit() {
    if (!this.auth.hasSpa()) return;
    try { this.enabled.set((await this.api.get<{ enabled: boolean }>('/ai/status')).enabled); }
    catch { this.enabled.set(false); }
  }

  async send(value: string) {
    const question = value.trim();
    if (!question || this.busy()) return;
    const history = this.turns().slice(-10);
    this.turns.update((items) => [...items, { role: 'user', text: question }]);
    this.draft.set('');
    this.error.set('');
    this.busy.set(true);
    this.scroll();
    try {
      const result = await this.api.post<{ answer: string }>('/ai/ask', { question, history });
      this.turns.update((items) => [...items, { role: 'model', text: result.answer }]);
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.busy.set(false); this.scroll(); }
  }

  private scroll() {
    setTimeout(() => {
      const log = document.querySelector<HTMLElement>('app-ask-ai .log');
      if (log) log.scrollTop = log.scrollHeight;
    });
  }
}
