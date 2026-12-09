import { config, loadConfig } from './config';

function serve(body: unknown, ok = true) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => { if (typeof body === 'string') throw new Error('not json'); return body; } })));
}

describe('loadConfig', () => {
  beforeEach(() => { config.apiBase = '/api'; });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['/api', '/api'],
    ['/backend/api/', '/backend/api'],
    ['https://api.example.com/api', 'https://api.example.com/api'],
    ['http://localhost:8080/api', 'http://localhost:8080/api'],
    ['http://127.0.0.1:8080/api', 'http://127.0.0.1:8080/api'],
  ])('accepts %s', async (given, expected) => {
    serve({ apiBase: given });
    await loadConfig();
    expect(config.apiBase).toBe(expected);
  });

  it.each(['http://api.example.com/api', 'ftp://x/api', 'javascript:alert(1)', 'api', '//evil.example.com/api'])(
    'never sends logins over %s', async (given) => {
      serve({ apiBase: given });
      await loadConfig();
      expect(config.apiBase).toBe('/api');
    });

  it('keeps the default when the file is missing, not JSON, or empty', async () => {
    serve({}, false); await loadConfig(); expect(config.apiBase).toBe('/api');
    serve('<html>management fallback</html>'); await loadConfig(); expect(config.apiBase).toBe('/api');
    serve({ apiBase: '' }); await loadConfig(); expect(config.apiBase).toBe('/api');
  });
});
