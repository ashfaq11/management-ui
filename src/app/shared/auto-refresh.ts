import { DestroyRef, inject } from '@angular/core';

/** True while someone is busy on the page: a dialog is open or they are typing, so a refresh must not move things under them. */
export function busy(doc: Document = document): boolean {
  if (doc.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return true;
  const a = doc.activeElement as HTMLElement | null;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable === true);
}

/**
 * Re-runs `load` every `everyMs` while the tab is visible, and as soon as the tab comes back into view, so two
 * devices at the front desk show the same bookings without a manual reload. Skipped while a dialog is open or a
 * field has focus, and never overlapping. Call it from a field initialiser or constructor (it needs injection).
 */
export function autoRefresh(load: () => unknown, everyMs = 60_000, minGapMs = 15_000): void {
  if (typeof document === 'undefined') return;
  let running = false; let last = Date.now();
  const run = async () => {
    if (running || document.visibilityState !== 'visible' || busy()) return;
    running = true;
    try { await load(); } catch { /* a silent refresh keeps what is on screen */ } finally { running = false; last = Date.now(); }
  };
  const timer = setInterval(() => void run(), everyMs);
  const onShow = () => { if (document.visibilityState === 'visible' && Date.now() - last >= minGapMs) void run(); };
  document.addEventListener('visibilitychange', onShow);
  inject(DestroyRef).onDestroy(() => { clearInterval(timer); document.removeEventListener('visibilitychange', onShow); });
}
