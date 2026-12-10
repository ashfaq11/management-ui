export interface UtilCell { dow: number; hour: number; rostered_min: number; booked_min: number; utilisation: number | null; }

export const DOW_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Hours as "3.0" style text from minutes. */
export function fmtHours(min: number): string {
  return (Math.round((min / 60) * 10) / 10).toFixed(1);
}

export function fmtPct(u: number | null | undefined): string {
  return u == null ? '—' : `${Math.round(u * 100)}%`;
}

export function fmtHour(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

/** Single-hue ramp from the accent colour; null = no roster (neutral). Values above 1 are clamped (flagged separately). */
export function cellColor(u: number | null): string {
  if (u == null) return 'var(--bg)';
  const pct = Math.round(Math.min(Math.max(u, 0), 1) * 85) + 6;
  return `color-mix(in srgb, var(--acc) ${pct}%, var(--card))`;
}

/** Text colour that stays readable on the ramp. */
export function cellInk(u: number | null): string {
  return u != null && u > 0.55 ? '#fff' : 'var(--ink)';
}

export function isOver(u: number | null): boolean {
  return u != null && u > 1;
}

export function cellLabel(c: UtilCell): string {
  const slot = `${DOW_LABELS[c.dow] ?? c.dow} ${fmtHour(c.hour)}`;
  if (!c.rostered_min || c.utilisation == null) return `${slot}, no one rostered`;
  const over = isOver(c.utilisation) ? ', over capacity' : '';
  return `${slot}, ${fmtPct(c.utilisation)} booked, ${fmtHours(c.booked_min)} of ${fmtHours(c.rostered_min)} rostered hours${over}`;
}

function rostered(cells: UtilCell[]): UtilCell[] {
  return cells.filter((c) => c.rostered_min > 0 && c.utilisation != null);
}

/** n lowest-utilisation rostered cells (ties: more rostered time first, then calendar order). */
export function quietest(cells: UtilCell[], n = 1): UtilCell[] {
  return [...rostered(cells)].sort((a, b) =>
    (a.utilisation! - b.utilisation!) || (b.rostered_min - a.rostered_min) || (a.dow - b.dow) || (a.hour - b.hour)).slice(0, n);
}

export function busiest(cells: UtilCell[], n = 1): UtilCell[] {
  return [...rostered(cells)].sort((a, b) =>
    (b.utilisation! - a.utilisation!) || (b.rostered_min - a.rostered_min) || (a.dow - b.dow) || (a.hour - b.hour)).slice(0, n);
}

/** Lookup keyed by dow*100+hour. */
export function cellIndex(cells: UtilCell[]): Map<number, UtilCell> {
  return new Map(cells.map((c) => [c.dow * 100 + c.hour, c]));
}

export function hourRange(first: number, last: number): number[] {
  return last < first ? [] : Array.from({ length: last - first + 1 }, (_, i) => first + i);
}
