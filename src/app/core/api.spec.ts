import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Api, errorText } from './api';

const err = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

describe('errorText', () => {
  it('prefers the server\'s own message', () => expect(errorText(err(409, { detail: 'Username taken' }))).toBe('Username taken'));
  it('joins validation errors with their field', () =>
    expect(errorText(err(422, { detail: [{ loc: ['body', 'phone'], msg: 'too short' }, { loc: ['body', 'name'], msg: 'required' }] })))
      .toBe('phone: too short; name: required'));
  it('explains an unreachable server', () => expect(errorText(err(0))).toMatch(/Cannot reach the server/));
  it('explains a sleeping or down API', () => expect(errorText(err(503))).toMatch(/not responding \(503\)/));
  it('explains a wrong apiBase', () => expect(errorText(err(404))).toMatch(/not found at/));
  it('shows a rate-limit message from the API as it is', () =>
    expect(errorText(err(429, { detail: 'Too many failed attempts. Try again in 15 minute(s).' }))).toMatch(/Try again in 15/));
  it('handles plain errors and strings', () => { expect(errorText(new Error('boom'))).toBe('boom'); expect(errorText('x')).toBe('x'); });
});

describe('Api.post idempotency', () => {
  let api: Api, ctl: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(Api); ctl = TestBed.inject(HttpClient) && TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctl.verify());

  const keyOf = (r: { request: { headers: { get(n: string): string | null } } }) => r.request.headers.get('Idempotency-Key');

  it('replays the same key after a failed attempt, so a committed payment is not duplicated', async () => {
    const first = api.post('/payments', { amount: 100, method: 'cash' }).catch(() => undefined);
    const r1 = ctl.expectOne((r) => r.url.endsWith('/payments')); const k1 = keyOf(r1);
    r1.flush({}, { status: 0, statusText: 'network' }); await first;
    const second = api.post('/payments', { method: 'cash', amount: 100 });  // same body, keys in another order
    const r2 = ctl.expectOne((r) => r.url.endsWith('/payments'));
    expect(keyOf(r2)).toBe(k1);
    r2.flush({ id: 1 }); await second;
  });

  it('uses a fresh key once the request succeeded, and for a different body', async () => {
    const a = api.post('/payments', { amount: 100 }); const ra = ctl.expectOne((r) => r.url.endsWith('/payments')); const ka = keyOf(ra); ra.flush({}); await a;
    const b = api.post('/payments', { amount: 100 }); const rb = ctl.expectOne((r) => r.url.endsWith('/payments')); expect(keyOf(rb)).not.toBe(ka); rb.flush({}); await b;
    const c = api.post('/payments', { amount: 250 }); const rc = ctl.expectOne((r) => r.url.endsWith('/payments')); expect(keyOf(rc)).not.toBe(ka); rc.flush({}); await c;
  });
});
