import { Component, computed, input, output, signal } from '@angular/core';
import { DtPipe } from './dt.pipe';

/** The few appointment fields the grid needs. */
export interface CalAppt {
  id: number; start_at: string; duration_min: number; status: string;
  customer?: string; service?: string; therapist?: string; therapist_id: number;
}
export interface CalShift { therapist_id: number; day_of_week: number; start_time: string; end_time: string; shift_is_active: boolean; }
export interface CalMove { id: number; therapist_id: number; start_at: string; }
/** A click on an empty time: the column's therapist (null in the week grid) and the snapped start. */
export interface CalBook { therapist_id: number | null; start_at: string; }

export const DEFAULT_OPEN = 9 * 60;
export const DEFAULT_CLOSE = 21 * 60;
export const SNAP = 15;
/** One minute is one pixel, so an hour is 60px. */
export const PX_PER_MIN = 1;
export const HEAD_PX = 40;

/** Minutes since midnight of an "YYYY-MM-DDTHH:MM" string. */
export function minutesOf(iso: string): number {
  return Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
}
export function snapMinutes(m: number, step = SNAP): number { return Math.round(m / step) * step; }
export function pad2(n: number): string { return String(n).padStart(2, '0'); }
/** "2026-12-09" + 570 -> "2026-12-09T09:30" */
export function toIso(date: string, minutes: number): string {
  return `${date}T${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}
/** Monday = 0 ... Sunday = 6, the roster's day_of_week convention. */
export function weekdayOf(date: string): number { return (new Date(date + 'T12:00:00').getDay() + 6) % 7; }

/**
 * The visible hour range: the shifts rostered for these weekdays (or 09:00-21:00 when nothing is rostered),
 * widened so every appointment fits. Always whole hours.
 */
export function gridBounds(appts: CalAppt[], shifts: CalShift[], dates: string[]): { open: number; close: number } {
  const days = new Set(dates.map(weekdayOf));
  const rel = shifts.filter((s) => s.shift_is_active && days.has(s.day_of_week));
  let open = rel.length ? Math.min(...rel.map((s) => minutesOf('0000-00-00T' + s.start_time))) : DEFAULT_OPEN;
  let close = rel.length ? Math.max(...rel.map((s) => minutesOf('0000-00-00T' + s.end_time))) : DEFAULT_CLOSE;
  for (const a of appts) {
    open = Math.min(open, minutesOf(a.start_at));
    close = Math.max(close, minutesOf(a.start_at) + Number(a.duration_min));
  }
  open = Math.max(0, Math.floor(open / 60) * 60);
  close = Math.min(24 * 60, Math.ceil(close / 60) * 60);
  if (close <= open) close = Math.min(24 * 60, open + 60);
  return { open, close };
}

/** Side-by-side lanes for overlapping bookings: each gets a lane and the lane count of its overlap cluster. */
export function layoutLanes<T extends { start: number; end: number }>(items: T[]): (T & { lane: number; lanes: number })[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: (T & { lane: number; lanes: number })[] = [];
  let cluster: (T & { lane: number; lanes: number })[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => { for (const c of cluster) c.lanes = laneEnds.length; out.push(...cluster); cluster = []; laneEnds = []; };
  for (const it of sorted) {
    if (cluster.length && it.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((e) => e <= it.start);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(it.end); } else laneEnds[lane] = it.end;
    cluster.push({ ...it, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, it.end);
  }
  flush();
  return out;
}

/** The pixel offset inside a column body -> a snapped start time in minutes, kept inside the grid. */
export function minutesFromOffset(px: number, open: number, close: number, duration: number, step = SNAP): number {
  const m = snapMinutes(open + px / PX_PER_MIN, step);
  return Math.max(open, Math.min(m, Math.max(open, close - Math.min(duration, close - open))));
}

/** Other live bookings of the same therapist that overlap [start, start+duration). */
export function findConflicts(all: CalAppt[], moving: { id: number; therapist_id: number; date: string; start: number; duration: number }): CalAppt[] {
  const end = moving.start + moving.duration;
  return all.filter((o) => o.id !== moving.id && o.therapist_id === moving.therapist_id
    && (o.status === 'booked' || o.status === 'completed')
    && o.start_at.slice(0, 10) === moving.date
    && moving.start < minutesOf(o.start_at) + Number(o.duration_min) && minutesOf(o.start_at) < end);
}

export interface CalCol { key: string; label: string; sub: string; date: string; therapistId: number | null; items: CalPlaced[]; }
export interface CalPlaced { a: CalAppt; top: number; height: number; lane: number; lanes: number; conflict: boolean; }

/** Build the columns: one per therapist for a single day, one per date for a week. */
export function buildColumns(appts: CalAppt[], dates: string[], therapists: { id: number; name: string }[],
                             mode: 'day' | 'week', open: number, close: number): CalCol[] {
  const place = (list: CalAppt[]): CalPlaced[] => {
    const lane = layoutLanes(list.map((a) => ({ a, start: minutesOf(a.start_at), end: minutesOf(a.start_at) + Number(a.duration_min) })));
    return lane.map((l) => ({
      a: l.a, lane: l.lane, lanes: l.lanes,
      top: (Math.max(open, l.start) - open) * PX_PER_MIN,
      height: Math.max(22, (Math.min(close, l.end) - Math.max(open, l.start)) * PX_PER_MIN),
      conflict: (l.a.status === 'booked' || l.a.status === 'completed')
        && findConflicts(appts, { id: l.a.id, therapist_id: l.a.therapist_id, date: l.a.start_at.slice(0, 10), start: l.start, duration: l.end - l.start }).length > 0,
    }));
  };
  if (mode === 'week') {
    return dates.map((d) => ({
      key: d, date: d, therapistId: null,
      label: new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short' }), sub: String(Number(d.slice(8, 10))),
      items: place(appts.filter((a) => a.start_at.slice(0, 10) === d)),
    }));
  }
  const d = dates[0];
  return therapists.map((t) => ({
    key: 't' + t.id, date: d, therapistId: t.id, label: t.name, sub: '',
    items: place(appts.filter((a) => a.therapist_id === t.id && a.start_at.slice(0, 10) === d)),
  }));
}

/** Day or week time grid. Drag a booked appointment to move it, or use its Reschedule button (keyboard friendly). */
@Component({
  selector: 'app-calendar-grid', imports: [DtPipe],
  styles: [`
    :host{display:block}
    .legend{display:flex;gap:10px;flex-wrap:wrap;font-size:11.5px;color:var(--mut);margin:0 0 8px}
    .legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px;border:1px solid transparent}
    .grid{display:grid;overflow:auto;max-height:78vh;border:1px solid var(--line);border-radius:12px;background:var(--card)}
    .hours{position:sticky;left:0;z-index:5;background:var(--card)}
    .hours .h{height:60px;box-sizing:border-box;font-size:11px;color:var(--mut);text-align:right;padding:2px 6px 0 0;border-top:1px dashed var(--line)}
    .head{position:sticky;top:0;z-index:6;height:40px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;
      font-weight:650;font-size:13px;background:var(--bg);border-bottom:1px solid var(--line);line-height:1.15}
    .head small{font-weight:500;color:var(--mut)}.head.today{color:var(--acc)}
    .col{position:relative;border-left:1px solid var(--line);min-width:132px}
    .body{position:relative;cursor:pointer}
    .slot{height:60px;box-sizing:border-box;border-top:1px dashed var(--line)}
    .col.over .body{background:var(--acc-soft)}
    .ghost{position:absolute;left:2px;right:2px;border:2px dashed var(--acc);border-radius:8px;background:color-mix(in srgb,var(--acc) 14%,transparent);pointer-events:none;z-index:3}
    .ev{position:absolute;box-sizing:border-box;border-radius:8px;border-left:3px solid var(--acc);background:var(--acc-soft);color:var(--ink);
      overflow:hidden;z-index:2;font-size:11.5px;line-height:1.25}
    .ev.completed{background:var(--ok-soft);border-color:var(--ok)}
    .ev.cancelled{background:var(--bad-soft);border-color:var(--bad);opacity:.65}
    .ev.no_show{background:var(--gold-soft);border-color:var(--gold);opacity:.8}
    .ev.conflict{outline:1px solid var(--bad);outline-offset:-1px}
    .ev.dragging{opacity:.4}
    .ev:hover,.ev:focus-within{z-index:7;overflow:visible;min-height:fit-content}
    .ev .main{all:unset;display:block;box-sizing:border-box;width:100%;padding:4px 6px 2px;cursor:pointer}
    .ev[draggable=true] .main{cursor:grab}
    .ev .main:focus-visible{outline:2px solid var(--acc);outline-offset:-2px;border-radius:8px}
    .ev b{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-size:12px}
    .ev .meta{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;color:var(--mut)}
    .ev .mv{all:unset;box-sizing:border-box;margin:0 6px 4px;padding:1px 6px;font-size:10.5px;font-weight:650;border-radius:5px;cursor:pointer;
      background:var(--card);color:var(--acc);border:1px solid var(--line)}
    .ev .mv:focus-visible{outline:2px solid var(--acc)}
    .flag{color:var(--bad);font-weight:750}
    @media(max-width:700px){.col{min-width:120px}.grid{max-height:70vh}}`],
  template: `
  <div class="legend" aria-hidden="true">
    <span><i style="background:var(--acc-soft);border-color:var(--acc)"></i>Booked</span>
    <span><i style="background:var(--ok-soft);border-color:var(--ok)"></i>Completed</span>
    <span><i style="background:var(--gold-soft);border-color:var(--gold)"></i>No-show</span>
    <span><i style="background:var(--bad-soft);border-color:var(--bad)"></i>Cancelled</span>
    <span>Drag a booked appointment to move it, or press its Reschedule button.</span>
  </div>
  <div class="grid" [style.grid-template-columns]="'48px repeat(' + cols().length + ', minmax(132px, 1fr))'" role="group" [attr.aria-label]="mode() === 'week' ? 'Week calendar' : 'Day calendar by therapist'">
    <div class="hours"><div class="head"></div>@for (h of hours(); track h) { <div class="h">{{ h }}:00</div> }</div>
    @for (c of cols(); track c.key) {
      <div class="col" [class.over]="over() === c.key">
        <div class="head" [class.today]="c.date === todayStr() && mode() === 'week'">{{ c.label }}@if (c.sub) { <small>{{ c.sub }}</small> }</div>
        <div class="body" [style.height.px]="span()" [attr.title]="'Click an empty time to book'" (click)="onBodyClick($event, c)"
          (dragover)="onOver($event, c)" (dragleave)="over.set('')" (drop)="onDrop($event, c)">
          @for (h of hours(); track h) { <div class="slot"></div> }
          @if (ghost(); as g) { @if (g.key === c.key) { <div class="ghost" [style.top.px]="g.top" [style.height.px]="g.height"></div> } }
          @for (p of c.items; track p.a.id) {
            <div class="ev" [class]="'ev ' + p.a.status" [class.conflict]="p.conflict" [class.dragging]="dragId === p.a.id"
              [attr.draggable]="p.a.status === 'booked'" (dragstart)="onStart($event, p.a)" (dragend)="onEnd()"
              [style.top.px]="p.top" [style.height.px]="p.height"
              [style.left]="'calc(' + (p.lane * 100 / p.lanes) + '% + 2px)'" [style.width]="'calc(' + (100 / p.lanes) + '% - 4px)'">
              <button type="button" class="main" (click)="pick.emit(p.a.id)"
                [title]="p.a.customer + ' · ' + p.a.service + ' · ' + p.a.status.replace('_', ' ')"
                [attr.aria-label]="'Edit appointment: ' + p.a.customer + ', ' + p.a.service + ', ' + (p.a.start_at | dt: 't') + ', ' + p.a.status.replace('_', ' ') + (p.conflict ? ', time conflict' : '')">
                <b>{{ p.a.start_at | dt: 't' }} · {{ p.a.customer }}</b>
                <span class="meta">{{ p.a.service }}@if (mode() === 'week') { · {{ p.a.therapist }} }</span>
                @if (p.conflict) { <span class="flag">Time conflict</span> }
              </button>
              @if (p.a.status === 'booked') {
                <button type="button" class="mv" (click)="reschedule.emit(p.a.id)" [attr.aria-label]="'Reschedule ' + p.a.customer">Reschedule</button>
              }
            </div>
          }
        </div>
      </div>
    } @empty { <p style="padding:12px;grid-column:2">No therapists.</p> }
  </div>`,
})
export class CalendarGrid {
  appointments = input<CalAppt[]>([]);
  therapists = input<{ id: number; name: string; is_active?: boolean }[]>([]);
  shifts = input<CalShift[]>([]);
  dates = input<string[]>([]);
  mode = input<'day' | 'week'>('day');
  todayStr = input('');
  pick = output<number>();
  reschedule = output<number>();
  move = output<CalMove>();
  book = output<CalBook>();

  over = signal('');
  ghost = signal<{ key: string; top: number; height: number } | null>(null);
  dragId: number | null = null;

  bounds = computed(() => gridBounds(this.appointments(), this.shifts(), this.dates()));
  hours = computed(() => { const b = this.bounds(); return Array.from({ length: (b.close - b.open) / 60 }, (_, i) => b.open / 60 + i); });
  span = computed(() => (this.bounds().close - this.bounds().open) * PX_PER_MIN);
  cols = computed(() => {
    const b = this.bounds();
    return buildColumns(this.appointments(), this.dates(), this.therapists().filter((t) => t.is_active !== false), this.mode(), b.open, b.close);
  });

  private target(e: DragEvent, c: CalCol) {
    const a = this.appointments().find((x) => x.id === this.dragId);
    if (!a) return null;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const b = this.bounds();
    const start = minutesFromOffset(e.clientY - rect.top, b.open, b.close, Number(a.duration_min));
    return { a, start, therapist_id: c.therapistId ?? a.therapist_id, date: c.date, top: (start - b.open) * PX_PER_MIN };
  }
  onBodyClick(e: MouseEvent, c: CalCol) {
    if ((e.target as HTMLElement).closest('.ev')) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const b = this.bounds();
    const start = minutesFromOffset(e.clientY - rect.top, b.open, b.close, 30, 30);
    this.book.emit({ therapist_id: c.therapistId, start_at: toIso(c.date, start) });
  }
  onStart(e: DragEvent, a: CalAppt) {
    if (a.status !== 'booked') { e.preventDefault(); return; }
    this.dragId = a.id;
    e.dataTransfer?.setData('text/plain', String(a.id));
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }
  onEnd() { this.dragId = null; this.over.set(''); this.ghost.set(null); }
  onOver(e: DragEvent, c: CalCol) {
    const t = this.target(e, c);
    if (!t) return;
    e.preventDefault();
    this.over.set(c.key);
    this.ghost.set({ key: c.key, top: t.top, height: Number(t.a.duration_min) * PX_PER_MIN });
  }
  onDrop(e: DragEvent, c: CalCol) {
    e.preventDefault();
    const t = this.target(e, c);
    this.onEnd();
    if (!t) return;
    const next = toIso(t.date, t.start);
    if (next === t.a.start_at.slice(0, 16) && t.therapist_id === t.a.therapist_id) return;
    this.move.emit({ id: t.a.id, therapist_id: t.therapist_id, start_at: next });
  }
}
