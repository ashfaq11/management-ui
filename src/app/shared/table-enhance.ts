/**
 * Makes every data table in the app sortable, searchable and paged, without touching each page.
 * Click a column header to sort (again to reverse); a search box filters rows; 25 rows per page.
 * Tables with fewer than 8 rows get sorting only. Add class "plain" to a table to opt out.
 * Page size, sort, filter and hidden columns persist per screen (route path) in sessionStorage,
 * and a "Columns" menu lets users hide columns. Headers are sticky inside the scrolling .wrap.
 */
export const PAGE_SIZES = [10, 25, 50, 100];
const DEFAULT_SIZE = 25;
const PREFIX = 'sd.table:';

/** Persisted per-table preferences. `sig` is the header signature, so a changed layout never reuses stale prefs. */
export interface TablePrefs { sig: string; sortCol: number; dir: 1 | -1; q: string; size: number; hidden: number[] }
type Store = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStore(): Store | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
}
/** Storage key for the nth enhanced table on a screen, keyed by the route path. */
export function tableKey(path: string, index: number): string {
  return `${PREFIX}${path.replace(/\/+$/, '') || '/'}#${index}`;
}
export function pageSizeKey(path: string): string {
  return `${PREFIX}${path.replace(/\/+$/, '') || '/'}#size`;
}
/** Reads and sanitises stored prefs; returns null when absent, corrupt or for a different column layout. */
export function loadPrefs(key: string, sig: string, colCount: number, store: Store | null = defaultStore()): TablePrefs | null {
  try {
    const raw = store?.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<TablePrefs>;
    if (!p || typeof p !== 'object' || p.sig !== sig) return null;
    const sortCol = Number.isInteger(p.sortCol) && (p.sortCol as number) >= 0 && (p.sortCol as number) < colCount ? (p.sortCol as number) : -1;
    const hidden = Array.isArray(p.hidden)
      ? [...new Set(p.hidden.filter((n) => Number.isInteger(n) && n >= 0 && n < colCount))].sort((a, b) => a - b)
      : [];
    return {
      sig,
      sortCol,
      dir: p.dir === -1 ? -1 : 1,
      q: typeof p.q === 'string' ? p.q.slice(0, 200) : '',
      size: PAGE_SIZES.includes(p.size as number) ? (p.size as number) : DEFAULT_SIZE,
      // never let a stale value hide every column
      hidden: hidden.length >= colCount ? [] : hidden,
    };
  } catch { return null; }
}
export function savePrefs(key: string, prefs: TablePrefs, store: Store | null = defaultStore()): void {
  try { store?.setItem(key, JSON.stringify(prefs)); } catch { /* storage full or blocked: preferences are optional */ }
}
/** Page size shared by the Angular-owned pager of a screen. Returns null unless it is one of `allowed`. */
export function loadPageSize(path: string, allowed: number[], store: Store | null = defaultStore()): number | null {
  try {
    const n = Number(store?.getItem(pageSizeKey(path)));
    return allowed.includes(n) ? n : null;
  } catch { return null; }
}
export function savePageSize(path: string, size: number, store: Store | null = defaultStore()): void {
  try { store?.setItem(pageSizeKey(path), String(size)); } catch { /* optional */ }
}

interface State {
  sortCol: number; dir: 1 | -1; q: string; page: number; size: number; hidden: number[];
  bar?: HTMLElement; key: string; sig: string; full: boolean; cols: number;
}
const states = new WeakMap<HTMLTableElement, State>();

function cellVal(tr: HTMLTableRowElement, i: number): string | number {
  const cell = tr.cells[i];
  const raw = (cell?.getAttribute('data-sort') ?? cell?.innerText ?? '').trim();
  if (!raw || /^(?:—|–|-|n\/?a)$/i.test(raw)) return '';
  // A raw ISO value supplied by a page is more reliable than its localized display.
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3], +(iso[4] ?? 0), +(iso[5] ?? 0), +(iso[6] ?? 0)).getTime();
  // Sort clock values numerically (e.g. 9:05 AM before 10:00 AM).
  const clock = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (clock) {
    let hour = +clock[1];
    const meridiem = (clock[4] ?? '').toUpperCase();
    if (meridiem === 'AM' && hour === 12) hour = 0;
    if (meridiem === 'PM' && hour !== 12) hour += 12;
    return hour * 3600 + +clock[2] * 60 + +(clock[3] ?? 0);
  }
  // Indian-style numeric dates are day/month/year.
  const localDate = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (localDate) {
    let year = +localDate[3];
    if (year < 100) year += year < 50 ? 2000 : 1900;
    return new Date(year, +localDate[2] - 1, +localDate[1]).getTime();
  }
  const normalized = raw.replace(/[₹$€£,%\s]|Rs\.?|AED|SAR|hrs?|mins?/gi, '').replace(/,/g, '');
  if (/^-?\d+(?:\.\d+)?$/.test(normalized)) return Number(normalized);
  const date = Date.parse(raw);
  if (/\d/.test(raw) && !Number.isNaN(date) && /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/i.test(raw)) return date;
  return raw.toLocaleLowerCase();
}

function parts(table: HTMLTableElement) {
  const rows = Array.from(table.rows);
  const head = rows.find((r) => r.querySelector('th') && !r.querySelector('td'));
  const data = rows.filter((r) => r !== head && r.querySelector('td') && !r.querySelector('th') && r.cells.length > 1);
  return { head, data };
}

function apply(table: HTMLTableElement) {
  const st = states.get(table)!;
  const { head, data } = parts(table);
  if (!head) return;
  head.querySelectorAll('th').forEach((th, i) => {
    const active = st.sortCol === i;
    th.classList.toggle('sort-asc', active && st.dir === 1);
    th.classList.toggle('sort-desc', active && st.dir === -1);
    th.setAttribute('aria-sort', active ? (st.dir === 1 ? 'ascending' : 'descending') : 'none');
  });
  let rows = data;
  if (st.sortCol >= 0) {
    rows = [...data].sort((a, b) => {
      const x = cellVal(a, st.sortCol), y = cellVal(b, st.sortCol);
      // Keep empty values at the bottom in both sort directions.
      if (x === '' && y !== '') return 1;
      if (y === '' && x !== '') return -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * st.dir;
      return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * st.dir;
    });
    const parent = data[0]?.parentElement;
    const anchor = data[data.length - 1]?.nextSibling ?? null;
    if (parent && rows.some((r, i) => r !== data[i])) rows.forEach((r) => parent.insertBefore(r, anchor));
  }
  const paged = data.length >= 8 && !!st.bar && st.full;
  // the filter box is only visible on paged tables, so a stored filter must not hide rows elsewhere
  const q = paged ? st.q.toLowerCase() : '';
  const shown = rows.filter((r) => !q || r.innerText.toLowerCase().includes(q));
  const hide = new Set(st.hidden);
  for (const tr of [head, ...data]) {
    if (tr.cells.length !== st.cols) continue;
    Array.from(tr.cells).forEach((c, i) => { const d = hide.has(i) ? 'none' : ''; if (c.style.display !== d) c.style.display = d; });
  }
  const pages = Math.max(1, Math.ceil(shown.length / st.size));
  st.page = Math.min(st.page, pages);
  const from = (st.page - 1) * st.size;
  for (const r of rows) {
    const i = shown.indexOf(r);
    r.style.display = i < 0 || (paged && (i < from || i >= from + st.size)) ? 'none' : '';
  }
  if (!st.bar) return;
  st.bar.classList.toggle('compact', !paged);
  st.bar.style.display = paged || st.cols >= 4 ? '' : 'none';
  const info = st.bar.querySelector<HTMLElement>('.tinfo')!;
  info.textContent = shown.length ? `${from + 1}–${Math.min(from + st.size, shown.length)} of ${shown.length}` : 'No matches';
  (st.bar.querySelector('.tprev') as HTMLButtonElement).disabled = st.page <= 1;
  (st.bar.querySelector('.tnext') as HTMLButtonElement).disabled = st.page >= pages;
}

function persist(st: State) {
  savePrefs(st.key, { sig: st.sig, sortCol: st.sortCol, dir: st.dir, q: st.q, size: st.size, hidden: st.hidden });
}

function enhance(table: HTMLTableElement, index: number) {
  if (table.classList.contains('plain') || table.closest('.no-enh')) return;
  const host = table.closest('.wrap, .table-wrap');
  // Angular-owned pagers already slice/filter the full data set. Never inject a
  // second pager/search toolbar beside them; keep header sorting for rendered rows.
  const angularPager = host?.nextElementSibling?.tagName.toLowerCase() === 'app-pagination';
  let st = states.get(table);
  if (!st) {
    const { head } = parts(table);
    if (!head) return;
    const ths = head.querySelectorAll('th');
    const sig = Array.from(ths).map((th) => th.innerText.trim()).join('|');
    const key = tableKey(location.pathname, index);
    const saved = head.cells.length === ths.length ? loadPrefs(key, sig, ths.length) : null;
    st = { sortCol: saved?.sortCol ?? -1, dir: saved?.dir ?? 1, q: saved?.q ?? '', page: 1, size: saved?.size ?? DEFAULT_SIZE,
      hidden: saved?.hidden ?? [], key, sig, full: !angularPager, cols: head.cells.length };
    states.set(table, st);
    ths.forEach((th, i) => {
      if (!th.innerText.trim()) return;
      th.classList.add('sortable');
      th.setAttribute('tabindex', '0');
      th.setAttribute('role', 'columnheader');
      th.setAttribute('aria-label', 'Sort by ' + th.innerText.trim());
      th.addEventListener('keydown', (event) => {
        const key = (event as KeyboardEvent).key;
        if (key === 'Enter' || key === ' ') { event.preventDefault(); th.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
      });
      th.addEventListener('click', () => {
        st!.dir = st!.sortCol === i ? (st!.dir === 1 ? -1 : 1) : 1; st!.sortCol = i; persist(st!); apply(table);
      });
    });
    {
    const bar = document.createElement('div');
    bar.className = 'tbar';
    // Built with the DOM API (not innerHTML) so nothing here can ever become an injection point.
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}, text = '') => {
      const e = document.createElement(tag); e.className = cls; e.textContent = text;
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      return e;
    };
    const search = el('input', 'tsearch', { type: 'search', placeholder: 'Filter rows…', 'aria-label': 'Filter rows' });
    search.value = st.q;
    const size = el('select', 'tsize', { 'aria-label': 'Rows per page' });
    for (const n of PAGE_SIZES) { const o = document.createElement('option'); o.textContent = String(n); o.selected = n === st.size; size.appendChild(o); }
    // Column show/hide menu (native <details>: keyboard and screen-reader friendly).
    const cols = el('details', 'tcols');
    cols.appendChild(el('summary', '', {}, 'Columns'));
    const menu = el('div', 'tcols-menu', { role: 'group', 'aria-label': 'Visible columns' });
    ths.forEach((th, i) => {
      const name = th.innerText.replace(/[⇅▲▼]/g, '').trim();
      if (!name) return;
      const lab = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox'; box.checked = !st!.hidden.includes(i);
      box.addEventListener('change', () => {
        const next = box.checked ? st!.hidden.filter((h) => h !== i) : [...st!.hidden, i];
        if (next.length >= st!.cols) { box.checked = true; return; } // keep at least one column
        st!.hidden = next.sort((a, b) => a - b); persist(st!); apply(table);
      });
      lab.append(box, document.createTextNode(name));
      menu.appendChild(lab);
    });
    cols.appendChild(menu);
    const prev = el('button', 's tprev', { type: 'button', 'aria-label': 'Previous page' }, '‹');
    const next = el('button', 's tnext', { type: 'button', 'aria-label': 'Next page' }, '›');
    bar.append(search, el('span', 'tsp'), size, el('span', 'tinfo'), prev, next, cols);
    const host = table.closest('.wrap, .table-wrap') ?? table;
    host.parentElement?.insertBefore(bar, host);
    bar.querySelector('.tsearch')!.addEventListener('input', (e) => { st!.q = (e.target as HTMLInputElement).value; st!.page = 1; persist(st!); apply(table); });
    bar.querySelector('.tsize')!.addEventListener('change', (e) => { st!.size = +(e.target as HTMLSelectElement).value; st!.page = 1; persist(st!); apply(table); });
    bar.querySelector('.tprev')!.addEventListener('click', () => { st!.page--; apply(table); });
    bar.querySelector('.tnext')!.addEventListener('click', () => { st!.page++; apply(table); });
    st.bar = bar;
    }
  } else if (st.full === angularPager) {
    st.full = !angularPager; // the page gained or lost its own pager
    st.page = 1;
  }
  apply(table);
}

/** Phone card view: each cell carries its column name, shown by CSS on small screens. */
function label(table: HTMLTableElement) {
  const { head } = parts(table);
  if (!head) return;
  const names = Array.from(head.cells).map((c) => c.innerText.replace(/[⇅▲▼]/g, '').trim());
  table.classList.add('cardable');
  for (const r of Array.from(table.rows)) {
    if (r === head) continue;
    let col = 0;
    for (const c of Array.from(r.cells)) {
      const n = names[col] ?? '';
      if (c.getAttribute('data-label') !== n) c.setAttribute('data-label', n);
      col += c.colSpan || 1;
    }
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;
export function startTableEnhancer(root: HTMLElement = document.body) {
  const run = () => {
    busy = true;
    root.querySelectorAll<HTMLTableElement>('.wrap > table, .table-wrap > table, table.enh').forEach((t, i) => enhance(t, i));
    root.querySelectorAll<HTMLTableElement>('.wrap > table, .table-wrap > table').forEach(label);
    // the bar of a table Angular removed goes with it
    root.querySelectorAll<HTMLElement>('.tbar').forEach((b) => { if (!b.nextElementSibling?.querySelector?.('table') && b.nextElementSibling?.tagName !== 'TABLE') b.remove(); });
    setTimeout(() => (busy = false));
  };
  new MutationObserver(() => { if (busy) return; clearTimeout(timer); timer = setTimeout(run, 60); })
    .observe(root, { childList: true, subtree: true, characterData: true });
  run();
}
