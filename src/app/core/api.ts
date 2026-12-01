import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { config } from './config';

/** Backend base URL comes from config.json (default /api; in dev `ng serve` proxies it to :8080, see proxy.conf.json). */

export function errorText(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    const d = e.error?.detail;
    if (typeof d === 'string') return d;
    if (Array.isArray(d)) return d.map((x) => `${x.loc?.slice(-1)}: ${x.msg}`).join('; ');
    if (e.status === 0) return 'Cannot reach the server: the network, a CORS rule or the HTTPS certificate is blocking the call';
    if ([502, 503, 504].includes(e.status)) {
      return `The API is not responding (${e.status}). If it was idle it may be waking up, so retry in a minute; otherwise the server or its database is down.`;
    }
    // an HTML page came back instead of JSON: the request never reached the API
    if (e.status === 404 || e.status === 200) return `The API was not found at ${config.apiBase}. Check apiBase in config.json or the /api rewrite in vercel.json.`;
    return `Error ${e.status}`;
  }
  return e instanceof Error ? e.message : String(e);
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private pending = 0;
  // Keep the same key after a network failure so a retry can replay a committed financial mutation.
  private readonly idempotencyKeys = new Map<string, string>();
  private canonical(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map((item) => this.canonical(item)).join(',')}]`;
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${this.canonical(record[key])}`).join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
  }
  /** While a save is in flight: a top progress bar, and buttons can't be pressed twice. */
  private track<T>(p: Promise<T>): Promise<T> {
    document.body.classList.toggle('busy', ++this.pending > 0);
    return p.finally(() => document.body.classList.toggle('busy', --this.pending > 0));
  }

  get<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p = p.set(k, String(v));
    return firstValueFrom(this.http.get<T>(config.apiBase + path, { params: p }));
  }
  post<T>(path: string, body: unknown): Promise<T> {
    const signature = path + ':' + this.canonical(body);
    const key = this.idempotencyKeys.get(signature) ?? crypto.randomUUID();
    this.idempotencyKeys.set(signature, key);
    return this.track(firstValueFrom(this.http.post<T>(config.apiBase + path, body, {
      headers: { 'Idempotency-Key': key }
    }))).then((result) => {
      if (this.idempotencyKeys.get(signature) === key) this.idempotencyKeys.delete(signature);
      return result;
    });
  }
  put<T>(path: string, body: unknown): Promise<T> {
    return this.track(firstValueFrom(this.http.put<T>(config.apiBase + path, body)));
  }
  patch<T>(path: string, body: unknown): Promise<T> {
    return this.track(firstValueFrom(this.http.patch<T>(config.apiBase + path, body)));
  }
  delete(path: string): Promise<unknown> {
    return this.track(firstValueFrom(this.http.delete(config.apiBase + path)));
  }
  /** POST a body and get a file back (server-made PDF / Excel). */
  async postBlob(path: string, body: unknown): Promise<{ blob: Blob; name: string | null }> {
    const r = await firstValueFrom(this.http.post(config.apiBase + path, body, { responseType: 'blob', observe: 'response' }));
    const m = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '');
    return { blob: r.body!, name: m ? m[1] : null };
  }
  /** A file download, with the server's standard file name from Content-Disposition. */
  async download(path: string): Promise<{ blob: Blob; name: string | null }> {
    const r = await firstValueFrom(this.http.get(config.apiBase + path, { responseType: 'blob', observe: 'response' }));
    const m = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '');
    return { blob: r.body!, name: m ? m[1] : null };
  }
  blob(path: string): Promise<Blob> {
    return firstValueFrom(this.http.get(config.apiBase + path, { responseType: 'blob' }));
  }
}
