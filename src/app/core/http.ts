import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { retry, tap, throwError, timer } from 'rxjs';
import { Toast } from '../shared/toast';
import { Auth } from './auth';

/** A GET that failed because the network dropped or the server was briefly unavailable is worth another try. */
export const RETRYABLE = [0, 502, 503, 504];
export const RETRY_DELAYS_MS = [400, 1200];
export const isRetryable = (req: { method: string }, e: unknown) =>
  req.method === 'GET' && e instanceof HttpErrorResponse && RETRYABLE.includes(e.status);

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const toast = inject(Toast);
  const t = auth.token();
  const headers: Record<string, string> = {};
  if (t) headers['Authorization'] = `Bearer ${t}`;
  const pick = auth.pick();
  if (pick) headers['X-Management-Id'] = String(pick.id);
  const r = Object.keys(headers).length ? req.clone({ setHeaders: headers }) : req;
  return next(r).pipe(
    // Only reads are retried: repeating a write could double-charge (writes are protected by Idempotency-Key instead).
    retry({
      count: RETRY_DELAYS_MS.length,
      delay: (e, n) => (isRetryable(req, e) ? timer(RETRY_DELAYS_MS[n - 1]) : throwError(() => e)),
    }),
    tap({
      error: (e) => {
        if (e.status === 401 && !req.url.endsWith('/auth/login')) {
          // say why the user is suddenly on the login page: an idle timeout or a sign-in elsewhere
          if (t) toast.err('You were signed out (your session ended or was idle for too long). Please sign in again.');
          auth.clear(); router.navigateByUrl('/login');
        }
        if (e.status === 402) router.navigateByUrl('/renew');
        if (e.status === 0 && typeof navigator !== 'undefined' && navigator.onLine === false) {
          toast.err('You appear to be offline. Changes cannot be saved until the connection is back.');
        }
      },
    }),
  );
};

// inject() only works synchronously, so resolve dependencies before the first await.
export const authGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!(await auth.restore())) return router.parseUrl('/login');
  const m = auth.me();
  return m?.management_expired && m.role !== 'superadmin' ? router.parseUrl('/renew') : true;
};

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  return ((await auth.restore()) && auth.isAdmin()) || router.parseUrl('/appointments');
};

/** Management pages need a management: a superadmin who has not opened one goes to the Managements page. */
export const managementGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!(await auth.restore())) return router.parseUrl('/login');
  return auth.hasManagement() || router.parseUrl('/managements');
};

export const superGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  return ((await auth.restore()) && auth.isSuper()) || router.parseUrl('/appointments');
};
