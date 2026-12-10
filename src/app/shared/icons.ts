import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** One consistent stroke icon set (24x24 grid, 1.8 stroke, currentColor). Each icon is a list of path data strings. */
export const ICONS: Record<string, string[]> = {
  businesses: ['M4 20V7l8-3 8 3v13', 'M9 20v-5h6v5', 'M9 10h.01M15 10h.01'],
  dashboard: ['M4 4h7v8H4z', 'M13 4h7v5h-7z', 'M13 11h7v9h-7z', 'M4 14h7v6H4z'],
  calendar: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4M16 3v4'],
  userplus: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21a7 7 0 0 1 14 0', 'M19 8v6M16 11h6'],
  cart: ['M3 4h2l2.5 11h10L20 7H6', 'M9 20h.01M17 20h.01'],
  rupee: ['M7 5h10M7 9h10', 'M7 5c6 0 6 8 0 8h-1l8 7'],
  user: ['M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  users: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M2 20a7 7 0 0 1 14 0', 'M16 4.5a3.5 3.5 0 0 1 0 6.5', 'M18 14a6 6 0 0 1 4 6'],
  card: ['M3 6h18v12H3z', 'M3 10h18', 'M7 15h4'],
  check: ['M4 12.5l5 5L20 6.5'],
  wallet: ['M3 7h16a2 2 0 0 1 2 2v9H5a2 2 0 0 1-2-2z', 'M3 7l2-3h12', 'M16 13h.01'],
  box: ['M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z', 'M3 7.5L12 12l9-4.5', 'M12 12v9'],
  sparkle: ['M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'],
  clipboard: ['M8 4h8v3H8z', 'M6 5.5H5v15h14v-15h-1', 'M9 12h6M9 16h4'],
  chart: ['M4 20V4', 'M4 20h16', 'M8 16v-5M12 16V8M16 16v-3'],
  key: ['M8 15a4 4 0 1 1 3.9-5H21v3h-2v2h-3v-2h-4.1A4 4 0 0 1 8 15z'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  chat: ['M4 5h16v11H9l-5 4z'],
  settings: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'],
  logout: ['M10 4H4v16h6', 'M15 8l4 4-4 4', 'M19 12H9'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  more: ['M5 12h.01M12 12h.01M19 12h.01'],
  tag: ['M3 12V3h9l9 9-9 9z', 'M7.5 7.5h.01'],
  chevron: ['M6 9l6 6 6-6'],
  plus: ['M12 5v14', 'M5 12h14'],
  list: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
};

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`:host{display:inline-flex;line-height:0}svg{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}`],
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">@for (d of paths(); track $index) { <path [attr.d]="d" /> }</svg>`,
})
export class Icon {
  name = input.required<string>();
  paths = computed(() => ICONS[this.name()] ?? []);
}
