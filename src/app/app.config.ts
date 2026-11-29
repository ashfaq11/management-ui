import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, ErrorHandler, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { loadConfig } from './core/config';
import { authInterceptor } from './core/http';


const CHUNK_RELOAD_KEY = 'studiodesk:chunk-reload-at';
const CHUNK_LOAD_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError/i;

function isChunkLoadError(value: unknown): boolean {
  let current: unknown = value;
  for (let depth = 0; depth < 4 && current != null; depth++) {
    if (typeof current === 'string' && CHUNK_LOAD_ERROR.test(current)) return true;
    if (current instanceof Error && CHUNK_LOAD_ERROR.test(current.message)) return true;
    if (typeof current !== 'object') break;
    const nested = current as { message?: unknown; rejection?: unknown; cause?: unknown; originalError?: unknown };
    if (typeof nested.message === 'string' && CHUNK_LOAD_ERROR.test(nested.message)) return true;
    current = nested.rejection ?? nested.cause ?? nested.originalError;
  }
  return false;
}

/** Reload once when a stale tab requests a lazy chunk removed by a newer deployment. */
let chunkReloadAttemptedInMemory = false;

function reloadForChunkLoad(error: unknown): boolean {
  if (!isChunkLoadError(error) || typeof window === 'undefined') return false;
  try {
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (lastReload && Date.now() - lastReload <= 30_000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage can be unavailable in private or restricted browsing modes.
    if (chunkReloadAttemptedInMemory) return false;
    chunkReloadAttemptedInMemory = true;
  }
  window.location.reload();
  return true;
}

class ChunkLoadRecoveryHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    if (reloadForChunkLoad(error)) return;
    super.handleError(error);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), { provide: ErrorHandler, useClass: ChunkLoadRecoveryHandler }, provideRouter(routes, withNavigationErrorHandler((navigationError) => reloadForChunkLoad(navigationError.error))),
    provideAppInitializer(loadConfig), provideHttpClient(withInterceptors([authInterceptor]))],
};
