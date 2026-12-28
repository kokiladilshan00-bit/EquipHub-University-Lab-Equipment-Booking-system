import { randomBytes, createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { pool } from '../db/index.ts';

const DAYS = 90;
const maxAge = DAYS * 24 * 60 * 60 * 1000;
const production = Boolean(process.env.VERCEL || process.env.EQUIPHUB_EDGE === 'true' || process.env.NODE_ENV === 'production');
const cookieName = production ? '__Host-equiphub_session' : 'equiphub_session';
const cookieOptions = { httpOnly: true, secure: production, sameSite: 'strict' as const, path: '/' };
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

function getCookie(req: Request) {
  const part = req.headers.cookie?.split(';').map(x => x.trim()).find(x => x.startsWith(cookieName + '='));
  const token = part?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export async function issuePersistentSession(req: Request, res: Response, profileId: string) {
  const previous = getCookie(req);
  const token = randomBytes(32).toString('hex');
  await pool.query('DELETE FROM equiphub_sessions WHERE expires_at <= NOW() OR token_hash = $1', [previous ? digest(previous) : '']);
  await pool.query('INSERT INTO equiphub_sessions(token_hash,profile_id,expires_at) VALUES ($1,$2,$3)', [digest(token),profileId,new Date(Date.now() + maxAge)]);
  res.cookie(cookieName, token, { ...cookieOptions, maxAge });
  res.set('Cache-Control', 'no-store');
}

export async function resolvePersistentSession(req: Request, res: Response): Promise<string | null> {
  const token = getCookie(req);
  if (!token) return null;
  const hash = digest(token);
  const result = await pool.query('SELECT profile_id, expires_at FROM equiphub_sessions WHERE token_hash = $1 AND expires_at > NOW()', [hash]);
  const row = result.rows[0];
  if (!row) { res.clearCookie(cookieName, cookieOptions); return null; }
  if (new Date(row.expires_at).getTime() < Date.now() + maxAge - 24 * 60 * 60 * 1000) {
    await pool.query('UPDATE equiphub_sessions SET expires_at=$2 WHERE token_hash=$1 AND expires_at>NOW()', [hash,new Date(Date.now()+maxAge)]);
    res.cookie(cookieName, token, { ...cookieOptions, maxAge });
  }
  return row.profile_id;
}

export async function removePersistentSession(req: Request, res: Response) {
  const token = getCookie(req);
  if (token) await pool.query('DELETE FROM equiphub_sessions WHERE token_hash=$1',[digest(token)]);
  res.clearCookie(cookieName, cookieOptions);
  res.set('Cache-Control', 'no-store');
}
