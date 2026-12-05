import { Injectable, inject, signal } from '@angular/core';
import { Api } from './api';

@Injectable({ providedIn: 'root' })
export class AiStore {
  private api = inject(Api);
  readonly enabled = signal(false);

  async load(): Promise<void> {
    try { this.enabled.set((await this.api.get<{ enabled: boolean }>('/ai/status')).enabled); }
    catch { this.enabled.set(false); }
  }

  async saveKey(key: string): Promise<void> {
    const result = await this.api.put<{ enabled: boolean }>('/ai/settings', { gemini_api_key: key });
    this.enabled.set(result.enabled);
  }

  async removeKey(): Promise<void> {
    await this.api.put('/ai/settings', { gemini_api_key: null });
    this.enabled.set(false);
  }
}
