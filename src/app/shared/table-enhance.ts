/**
 * Makes every data table in the app sortable, searchable and paged, without touching each page.
 * Click a column header to sort (again to reverse); a search box filters rows; 25 rows per page.
 * Tables with fewer than 8 rows get sorting only. Add class "plain" to a table to opt out.
 */
const PAGE_SIZES = [10, 25, 50, 100];
interface State { sortCol: number; dir: 1 | -1; q: string; page: number; size: number; bar?: HTMLElement }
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
  const normalized = raw.replace(/[₹,$,%\s]|Rs\.?|hrs?|mins?/gi, '').replace(/,/g, '');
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
  const q = st.q.toLowerCase();
  const shown = rows.filter((r) => !q || r.innerText.toLowerCase().includes(q));
  const paged = data.length >= 8 && !!st.bar;
  const pages = Math.max(1, Math.ceil(shown.length / st.size));
  st.page = Math.min(st.page, pages);
  const from = (st.page - 1) * st.size;
  for (const r of rows) {
    const i = shown.indexOf(r);
    r.style.display = i < 0 || (paged && (i < from || i >= from + st.size)) ? 'none' : '';
  }
  if (!st.bar) return;
  st.bar.style.display = paged ? '' : 'none';
  const info = st.bar.querySelector<HTMLElement>('.tinfo')!;
  info.textContent = shown.length ? `${from + 1}–${Math.min(from + st.size, shown.length)} of ${shown.length}` : 'No matches';
  (st.bar.querySelector('.tprev') as HTMLButtonElement).disabled = st.page <= 1;
  (st.bar.querySelector('.tnext') as HTMLButtonElement).disabled = st.page >= pages;
}

function enhance(table: HTMLTableElement) {
  if (table.classList.contains('plain') || table.closest('.no-enh')) return;
  const host = table.closest('.wrap, .table-wrap');
  // Angular-owned pagers already slice/filter the full data set. Never inject a
  // second pager/search toolbar beside them; keep header sorting for rendered rows.
  const angularPager = host?.nextElementSibling?.tagName.toLowerCase() === 'app-pagination';
  let st = states.get(table);
  if (!st) {
    const { head } = parts(table);
    if (!head) return;
    st = { sortCol: -1, dir: 1, q: '', page: 1, size: 25 };
    states.set(table, st);
    head.querySelectorAll('th').forEach((th, i) => {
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
        st!.dir = st!.sortCol === i ? (st!.dir === 1 ? -1 : 1) : 1; st!.sortCol = i; apply(table);
      });
    });
    if (!angularPager) {
    const bar = document.createElement('div');
    bar.className = 'tbar';
    // Built with the DOM API (not innerHTML) so nothing here can ever become an injection point.
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}, text = '') => {
      const e = document.createElement(tag); e.className = cls; e.textContent = text;
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      return e;
    };
    const search = el('input', 'tsearch', { type: 'search', placeholder: 'Filter rows…', 'aria-label': 'Filter rows' });
    const size = el('select', 'tsize', { 'aria-label': 'Rows per page' });
    for (const n of PAGE_SIZES) { const o = document.createElement('option'); o.textContent = String(n); o.selected = n === 25; size.appendChild(o); }
    const prev = el('button', 's tprev', { type: 'button', 'aria-label': 'Previous page' }, '‹');
    const next = el('button', 's tnext', { type: 'button', 'aria-label': 'Next page' }, '›');
    bar.append(search, el('span', 'tsp'), size, el('span', 'tinfo'), prev, next);
    const host = table.closest('.wrap, .table-wrap') ?? table;
    host.parentElement?.insertBefore(bar, host);
    bar.querySelector('.tsearch')!.addEventListener('input', (e) => { st!.q = (e.target as HTMLInputElement).value; st!.page = 1; apply(table); });
    bar.querySelector('.tsize')!.addEventListener('change', (e) => { st!.size = +(e.target as HTMLSelectElement).value; st!.page = 1; apply(table); });
    bar.querySelector('.tprev')!.addEventListener('click', () => { st!.page--; apply(table); });
    bar.querySelector('.tnext')!.addEventListener('click', () => { st!.page++; apply(table); });
    st.bar = bar;
    }
  } else if (angularPager && st.bar) {
    st.bar.remove();
    st.bar = undefined;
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
    root.querySelectorAll<HTMLTableElement>('.wrap > table, .table-wrap > table, table.enh').forEach(enhance);
    root.querySelectorAll<HTMLTableElement>('.wrap > table, .table-wrap > table').forEach(label);
    // the bar of a table Angular removed goes with it
    root.querySelectorAll<HTMLElement>('.tbar').forEach((b) => { if (!b.nextElementSibling?.querySelector?.('table') && b.nextElementSibling?.tagName !== 'TABLE') b.remove(); });
    setTimeout(() => (busy = false));
  };
  new MutationObserver(() => { if (busy) return; clearTimeout(timer); timer = setTimeout(run, 60); })
    .observe(root, { childList: true, subtree: true, characterData: true });
  run();
}
