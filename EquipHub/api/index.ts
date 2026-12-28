import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const route = url.searchParams.get('__equip_path');
  if (route !== null) {
    url.searchParams.delete('__equip_path');
    const suffix = url.searchParams.toString();
    req.url = '/api/' + route.replace(/^\/+/, '') + (suffix ? '?' + suffix : '');
  }
  return app(req, res);
}
