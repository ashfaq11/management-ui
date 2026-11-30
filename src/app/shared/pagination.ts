import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-pagination',
  standalone: true,
  styles: [`
    .pager{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--mut);font-size:12px}
    .controls{display:flex;align-items:center;gap:7px}
    .controls button{margin:0}
    select{width:auto;min-width:72px;padding:6px 8px;font-size:12px}
  `],
  template: `
    <div class="pager" aria-label="Table pagination">
      <span>Showing {{ total ? (page - 1) * pageSize + 1 : 0 }}–{{ Math.min(page * pageSize, total) }} of {{ total }}</span>
      <div class="controls">
        <label for="page-size">Rows</label>
        <select id="page-size" [value]="pageSize" (change)="sizeChange.emit(+$any($event.target).value)">
          <option [value]="10">10</option><option [value]="25">25</option><option [value]="50">50</option>
        </select>
        <button class="s" [disabled]="page <= 1" (click)="pageChange.emit(page - 1)">Previous</button>
        <span>Page {{ page }} of {{ pages() }}</span>
        <button class="s" [disabled]="page >= pages()" (click)="pageChange.emit(page + 1)">Next</button>
      </div>
    </div>
  `,
})
export class PaginationComponent {
  @Input() total = 0;
  @Input() page = 1;
  @Input() pageSize = 10;
  @Output() pageChange = new EventEmitter<number>();
  @Output() sizeChange = new EventEmitter<number>();
  Math = Math;
  pages() { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
}
