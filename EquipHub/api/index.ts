import type { IncomingMessage, ServerResponse } from 'node:http';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const { default: app } = await import('../server.ts');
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
    res.end(JSON.stringify({ ok: false, error: 'API startup failed. Check the Vercel function logs.' }));
  }
}
