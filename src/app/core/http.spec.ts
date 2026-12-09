import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Toast } from '../shared/toast';
import { Auth } from './auth';
import { authInterceptor, RETRY_DELAYS_MS } from './http';

describe('authInterceptor', () => {
  let http: HttpClient, ctl: HttpTestingController, toast: Toast;
  const auth = { token: vi.fn(() => 'tok-123'), pick: vi.fn(() => null as { id: number; name: string } | null), clear: vi.fn() };
  const router = { navigateByUrl: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    auth.token.mockReturnValue('tok-123'); auth.pick.mockReturnValue(null); auth.clear.mockClear(); router.navigateByUrl.mockClear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: Auth, useValue: auth }, { provide: Router, useValue: router }],
    });
    http = TestBed.inject(HttpClient); ctl = TestBed.inject(HttpTestingController); toast = TestBed.inject(Toast);
  });
  afterEach(() => { ctl.verify(); vi.useRealTimers(); });

  it('sends the bearer token, and the chosen management for a superadmin', () => {
    auth.pick.mockReturnValue({ id: 7, name: 'Lotus' });
    http.get('/api/x').subscribe();
    const r = ctl.expectOne('/api/x');
    expect(r.request.headers.get('Authorization')).toBe('Bearer tok-123');
    expect(r.request.headers.get('X-Management-Id')).toBe('7');
    r.flush({});
  });

  it('adds no auth headers when signed out', () => {
    auth.token.mockReturnValue(null as never);
    http.get('/api/public').subscribe();
    const r = ctl.expectOne('/api/public');
    expect(r.request.headers.has('Authorization')).toBe(false);
    r.flush({});
  });

  it('signs out, explains why and goes to /login on 401', () => {
    http.get('/api/x').subscribe({ error: () => undefined });
    ctl.expectOne('/api/x').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.clear).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
    expect(toast.notes()[0].text).toMatch(/signed out/i);
  });

  it('a wrong password at the login form is not a session expiry', () => {
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    ctl.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.clear).not.toHaveBeenCalled();
    expect(toast.notes()).toHaveLength(0);
  });

  it('sends an ended subscription (402) to /renew', () => {
    http.get('/api/x').subscribe({ error: () => undefined });
    ctl.expectOne('/api/x').flush({}, { status: 402, statusText: 'Payment Required' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/renew');
  });

  it('retries a GET that hits a brief 503 and then succeeds', async () => {
    let got: unknown;
    http.get('/api/x').subscribe((v) => (got = v));
    ctl.expectOne('/api/x').flush({}, { status: 503, statusText: 'Unavailable' });
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    ctl.expectOne('/api/x').flush({ ok: 1 });
    expect(got).toEqual({ ok: 1 });
  });

  it('gives up after the configured retries and reports the error', async () => {
    let status = 0;
    http.get('/api/x').subscribe({ error: (e) => (status = e.status) });
    ctl.expectOne('/api/x').flush({}, { status: 502, statusText: 'Bad Gateway' });
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    ctl.expectOne('/api/x').flush({}, { status: 502, statusText: 'Bad Gateway' });
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]);
    ctl.expectOne('/api/x').flush({}, { status: 502, statusText: 'Bad Gateway' });
    expect(status).toBe(502);
  });

  it('never retries a write: repeating it could charge twice', () => {
    let status = 0;
    http.post('/api/payments', {}).subscribe({ error: (e) => (status = e.status) });
    ctl.expectOne('/api/payments').flush({}, { status: 503, statusText: 'Unavailable' });
    expect(status).toBe(503);  // verify() in afterEach proves no second request was made
  });

  it('does not retry client errors', () => {
    http.get('/api/x').subscribe({ error: () => undefined });
    ctl.expectOne('/api/x').flush({}, { status: 404, statusText: 'Not Found' });
  });
});
