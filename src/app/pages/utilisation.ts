import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api';
import { today } from '../core/util';
import {
  DOW_LABELS, UtilCell, busiest, cellColor, cellIndex, cellInk, cellLabel, fmtHour, fmtHours, fmtPct, hourRange, isOver, quietest,
} from '../shared/heatmap';

interface TherapistRow { therapist_id: number; therapist: string; rostered_min: number; booked_min: number; utilisation: number | null; }
interface UtilReport {
  date_from: string; date_to: string; first_hour: number; last_hour: number;
  cells: UtilCell[]; therapists: TherapistRow[];
  totals: { rostered_min: number; booked_min: number; utilisation: number | null };
}
const MAX_DAYS = 92;

function shift(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-utilisation', imports: [FormsModule],
  styles: [`
    .presets{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end}
    .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px}
    .kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
    .kpi small{display:block}.kpi b{font-size:22px}.kpi span{display:block;font-size:12px;color:var(--mut)}
    .scroll{overflow-x:auto;padding-bottom:6px}
    .grid{display:grid;gap:3px;min-width:max-content}
    .grid [role=columnheader],.grid [role=rowheader]{font-size:12px;color:var(--mut);display:flex;align-items:center;justify-content:center;font-weight:600}
    .grid [role=rowheader]{justify-content:flex-start;padding-right:6px;position:sticky;left:0;background:var(--card);z-index:1}
    .cell{min-width:46px;height:38px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;
      border:1px solid transparent;cursor:default;position:relative}
    .cell:focus-visible{outline:2px solid var(--ink);outline-offset:1px;z-index:2}
    .none{background:repeating-linear-gradient(45deg,var(--bg),var(--bg) 4px,var(--line) 4px,var(--line) 5px)!important;color:var(--mut)}
    .cell.over{border:2px solid var(--bad)}.cell.over::after{content:'!';position:absolute;top:-2px;right:3px;font-size:10px;color:var(--bad);font-weight:800}
    .legend{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px;font-size:12px;color:var(--mut)}
    .ramp{width:140px;height:12px;border-radius:6px;border:1px solid var(--line);
      background:linear-gradient(90deg,color-mix(in srgb,var(--acc) 6%,var(--card)),color-mix(in srgb,var(--acc) 91%,var(--card)))}
    .sw{width:16px;height:16px;border-radius:4px;display:inline-block;vertical-align:middle;margin-right:4px;border:1px solid var(--line)}
    .bar{height:8px;background:var(--bg);border-radius:4px;min-width:90px;overflow:hidden}.bar i{display:block;height:100%;background:var(--acc)}
    .sk{height:120px;border-radius:12px;background:linear-gradient(90deg,var(--bg),var(--line),var(--bg));background-size:200% 100%;animation:skl 1.2s infinite}
    @keyframes skl{to{background-position:-200% 0}}
    ol.quiet{margin:0;padding-left:20px}ol.quiet li{margin:4px 0}
  `],
  template: `
  <div class="page-head"><div><h1>Utilisation</h1><p>How much of the rostered time is booked, by weekday and hour.</p></div></div>
  <div class="card">
    <div class="presets">
      <div style="flex:0 0 160px"><label for="uf">From</label><input id="uf" type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" [max]="to()"></div>
      <div style="flex:0 0 160px"><label for="ut">To</label><input id="ut" type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" [min]="from()"></div>
      <button class="p" (click)="load()" [disabled]="!!rangeError()">Apply</button>
      <button class="s" (click)="preset(7)">Last 7 days</button>
      <button class="s" (click)="preset(28)">Last 28 days</button>
      <button class="s" (click)="preset(90)">Last 90 days</button>
    </div>
    <p class="hint">Ranges are limited to {{ maxDays }} days.</p>
    @if (rangeError()) { <div class="msg err">{{ rangeError() }}</div> }
  </div>

  @if (error()) { <div class="msg err" role="alert">{{ error() }}</div> }
  @if (loading()) {
    <div class="sk" aria-busy="true" aria-label="Loading utilisation"></div>
  } @else if (data(); as d) {
    @if (!d.cells.length || !d.totals.rostered_min) {
      <div class="card"><p>No rostered time in this period. Add weekly shifts under Team &amp; shifts to see utilisation.</p></div>
    } @else {
      <div class="kpis">
        <div class="kpi"><small>Overall utilisation</small><b>{{ pct(d.totals.utilisation) }}</b></div>
        <div class="kpi"><small>Booked hours</small><b>{{ hrs(d.totals.booked_min) }}</b></div>
        <div class="kpi"><small>Rostered hours</small><b>{{ hrs(d.totals.rostered_min) }}</b></div>
        <div class="kpi"><small>Quietest slot</small><b>{{ slot(quiet5()[0]) }}</b><span>{{ pct(quiet5()[0]?.utilisation) }} booked</span></div>
        <div class="kpi"><small>Busiest slot</small><b>{{ slot(busy()) }}</b><span>{{ pct(busy()?.utilisation) }} booked</span></div>
      </div>

      <div class="card">
        <h2>Weekday by hour</h2>
        <div class="scroll">
          <div class="grid" role="grid" aria-label="Utilisation by weekday and hour" [style.grid-template-columns]="'44px repeat(' + hours().length + ', minmax(46px, 1fr))'">
            <div role="row" style="display:contents">
              <span role="columnheader"></span>
              @for (h of hours(); track h) { <span role="columnheader">{{ hourLabel(h) }}</span> }
            </div>
            @for (day of days; track day; let r = $index) {
              <div role="row" style="display:contents">
                <span role="rowheader">{{ day }}</span>
                @for (h of hours(); track h; let ci = $index) {
                  @let c = cellAt(r, h);
                  <div role="gridcell" class="cell" tabindex="0" [attr.data-r]="r" [attr.data-c]="ci"
                    [class.none]="!c || c.utilisation == null" [class.over]="isOver(c?.utilisation ?? null)"
                    [style.background]="color(c?.utilisation ?? null)" [style.color]="ink(c?.utilisation ?? null)"
                    [title]="label(r, h)" [attr.aria-label]="label(r, h)" (keydown)="key($event, r, ci)">
                    {{ c && c.utilisation != null ? pct(c.utilisation) : '' }}
                  </div>
                }
              </div>
            }
          </div>
        </div>
        <div class="legend">
          <span>0%</span><span class="ramp" aria-hidden="true"></span><span>100% booked</span>
          <span><i class="sw none"></i>Not rostered</span>
          <span><i class="sw" style="border:2px solid var(--bad)"></i>Over 100%</span>
        </div>
      </div>

      <div class="card">
        <h2>Quiet slots</h2>
        <p class="hint">The five least-booked rostered weekday and hour slots.</p>
        <ol class="quiet">
          @for (c of quiet5(); track $index) { <li><b>{{ slot(c) }}</b> · {{ pct(c.utilisation) }} booked ({{ hrs(c.booked_min) }} of {{ hrs(c.rostered_min) }} h)</li> }
        </ol>
      </div>

      <div class="card">
        <h2>By therapist</h2>
        <div class="wrap"><table><tr><th>Therapist</th><th class="num">Rostered h</th><th class="num">Booked h</th><th>Utilisation</th></tr>
          @for (t of d.therapists; track t.therapist_id) {
            <tr><td><b>{{ t.therapist }}</b></td><td class="num">{{ hrs(t.rostered_min) }}</td><td class="num">{{ hrs(t.booked_min) }}</td>
              <td><div style="display:flex;gap:8px;align-items:center"><div class="bar" role="img" [attr.aria-label]="pct(t.utilisation)"><i [style.width.%]="barW(t.utilisation)"></i></div><span>{{ pct(t.utilisation) }}</span></div></td></tr>
          } @empty { <tr><td colspan="4">No therapists.</td></tr> }
        </table></div>
      </div>
    }
  }`,
})
export class Utilisation implements OnInit {
  private api = inject(Api);
  readonly maxDays = MAX_DAYS;
  readonly days = DOW_LABELS;
  to = signal(today());
  from = signal(shift(today(), -27));
  data = signal<UtilReport | null>(null);
  loading = signal(false);
  error = signal('');

  rangeError = computed(() => {
    const f = this.from(), t = this.to();
    if (!f || !t) return 'Pick both dates.';
    if (f > t) return 'The start date must be before the end date.';
    const n = (Date.parse(t) - Date.parse(f)) / 86400000 + 1;
    return n > MAX_DAYS ? `Range is ${n} days; the maximum is ${MAX_DAYS}.` : '';
  });
  hours = computed(() => { const d = this.data(); return d ? hourRange(d.first_hour, d.last_hour) : []; });
  private idx = computed(() => cellIndex(this.data()?.cells ?? []));
  quiet5 = computed(() => quietest(this.data()?.cells ?? [], 5));
  busy = computed(() => busiest(this.data()?.cells ?? [], 1)[0]);

  ngOnInit() { this.load(); }
  preset(n: number) {
    const t = today();
    this.to.set(t); this.from.set(shift(t, -(Math.min(n, MAX_DAYS) - 1)));
    this.load();
  }
  async load() {
    if (this.rangeError()) return;
    this.loading.set(true); this.error.set('');
    try { this.data.set(await this.api.get<UtilReport>('/reports/utilisation', { date_from: this.from(), date_to: this.to() })); }
    catch (e) { this.error.set(errorText(e)); this.data.set(null); }
    finally { this.loading.set(false); }
  }
  cellAt(dow: number, hour: number) { return this.idx().get(dow * 100 + hour); }
  label(dow: number, hour: number) {
    const c = this.cellAt(dow, hour);
    return cellLabel(c ?? { dow, hour, rostered_min: 0, booked_min: 0, utilisation: null });
  }
  slot(c?: UtilCell) { return c ? `${DOW_LABELS[c.dow]} ${fmtHour(c.hour)}` : '—'; }
  hourLabel(h: number) { return String(h).padStart(2, '0'); }
  pct = fmtPct; hrs = fmtHours; color = cellColor; ink = cellInk; isOver = isOver;
  barW(u: number | null) { return u == null ? 0 : Math.min(100, u * 100); }

  /** Arrow-key navigation across the grid. */
  key(ev: KeyboardEvent, r: number, c: number) {
    const dr = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0;
    const dc = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (!dr && !dc) return;
    ev.preventDefault();
    const root = (ev.currentTarget as HTMLElement).closest('[role=grid]');
    root?.querySelector<HTMLElement>(`[data-r="${r + dr}"][data-c="${c + dc}"]`)?.focus();
  }
}
