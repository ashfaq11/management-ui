import { Component, computed, input } from '@angular/core';

/** Loading placeholder rows; reuses the global .skeleton shimmer class. */
@Component({
  selector: 'app-skeleton',
  styles: [`:host{display:grid;gap:8px}.skeleton{min-height:0}`],
  template: `@for (r of items(); track r) { <div class="skeleton" [style.height.px]="height()" aria-hidden="true"></div> }
    <span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)" role="status">Loading…</span>`,
})
export class Skeleton {
  rows = input(3);
  height = input(40);
  items = computed(() => Array.from({ length: Math.max(0, this.rows()) }, (_, i) => i));
}
