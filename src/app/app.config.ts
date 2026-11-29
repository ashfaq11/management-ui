import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, ErrorHandler, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { loadConfig } from './core/config';
import { authInterceptor } from './core/http';


const CHUNK_RELOAD_KEY = 'studiodesk:chunk-reload-at';
const CHUNK_LOAD_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk [\\w-]+ failed|ChunkLoadError/i;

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

/** Recover once from a stale-tab / deployment mismatch when a lazy route chunk no longer exists. */
class ChunkLoadRecoveryHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    if (isChunkLoadError(error) && typeof window !== 'undefined') {
      try {
        const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
        if (!lastReload || Date.now() - lastReload > 30_000) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        // Storage can be unavailable in private or restricted browsing modes.
      }
    }
    super.handleError(error);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), { provide: ErrorHandler, useClass: ChunkLoadRecoveryHandler }, provideRouter(routes),
    provideAppInitializer(loadConfig), provideHttpClient(withInterceptors([authInterceptor]))],
};
