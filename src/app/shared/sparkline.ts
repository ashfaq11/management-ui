import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Inline SVG sparkline (line + soft area). Colours come from currentColor / CSS vars. */
@Component({
  selector: 'app-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host{display:block;color:var(--metric-color,var(--acc));line-height:0}
    svg{display:block;width:100%;height:var(--spark-h,32px);overflow:visible}
    .area{fill:currentColor;opacity:.14;stroke:none}
    .line{fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
    .flat{stroke:var(--line);stroke-width:1.5;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}
  `],
  template: `
    <svg role="img" [attr.aria-label]="summary()" viewBox="0 0 100 32" preserveAspectRatio="none">
      @if (geo(); as g) {
        <polygon class="area" [attr.points]="g.area" />
        <polyline class="line" [attr.points]="g.line" />
      } @else {
        <line class="flat" x1="0" y1="16" x2="100" y2="16" />
      }
    </svg>
  `,
})
export class Sparkline {
  values = input<number[] | null | undefined>([]);
  /** Short noun used in the accessible label, e.g. "Appointments". */
  label = input('Trend');
  /** Prefix for numbers in the label, e.g. "₹". */
  unit = input('');

  private clean = computed(() => (this.values() ?? []).map(v => { const n = Number(v); return Number.isFinite(n) ? n : 0; }));

  /** null when empty. Flat and single-point series draw a centred horizontal line. */
  geo = computed(() => {
    const v = this.clean();
    if (!v.length) return null;
    const min = Math.min(...v), max = Math.max(...v), range = max - min;
    const pad = 3, h = 32 - pad * 2;
    const x = (i: number) => (i / (v.length - 1)) * 100;
    const y = (n: number) => range === 0 ? 16 : pad + h - ((n - min) / range) * h;
    const line = v.length === 1
      ? `0,${y(v[0]).toFixed(2)} 100,${y(v[0]).toFixed(2)}`
      : v.map((n, i) => `${x(i).toFixed(2)},${y(n).toFixed(2)}`).join(' ');
    return { line, area: `0,32 ${line} 100,32` };
  });

  summary = computed(() => {
    const v = this.clean(), name = this.label(), u = this.unit();
    if (!v.length) return `${name}: no data`;
    const f = (n: number) => u + Math.round(n).toLocaleString('en-IN');
    const min = Math.min(...v), max = Math.max(...v);
    if (min === max) return `${name}, last ${v.length} days: steady at ${f(v[0])}`;
    const first = v[0], last = v[v.length - 1];
    const trend = last > first ? 'rising' : last < first ? 'falling' : 'level';
    return `${name}, last ${v.length} days: ${trend}, from ${f(first)} to ${f(last)}, low ${f(min)}, high ${f(max)}`;
  });
}
