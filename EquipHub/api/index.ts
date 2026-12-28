import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const loaded = await import('../generated/server.cjs');
    const app = typeof loaded.default === 'function' ? loaded.default : loaded.default.default;
    if (typeof app !== 'function') throw new Error('Compiled Express handler was not found.');
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = url.searchParams.get('__equip_path');
    if (route !== null) {
      url.searchParams.delete('__equip_path');
      const suffix = url.searchParams.toString();
      req.url = '/api/' + route.replace(/^\/+/, '') + (suffix ? '?' + suffix : '');
    }
    return app(req, res);
  } catch (error) {
    console.error('EquipHub API startup failed:', error instanceof Error ? error.message : 'Unknown startup error');
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    const code = (error as { code?: unknown })?.code;
    const safeCode = typeof code === 'string' && /^[A-Z0-9_]{1,50}$/.test(code) ? code : 'STARTUP_ERROR';
    res.end(JSON.stringify({ ok: false, error: 'API startup failed. Check the Vercel function logs.', code: safeCode }));
  }
}
