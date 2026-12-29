// Expo capture only. Runs on a disposable CI database, never the deployed Supabase project.
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
if (!process.env.DATABASE_URL?.includes('127.0.0.1:5432/equiphub_expo')) throw new Error('Capture requires disposable loopback database.');
process.env.EQUIPHUB_NO_LISTEN = 'true';
process.env.SEED_DEMO_DATA = 'true';
process.env.NODE_ENV = 'production';
const { default: app } = await import('../server.ts');
const { pool } = await import('../src/db/index.ts');
const { hashPassword } = await import('../src/lib/auth-crypto.ts');
const server = app.listen(3001, '127.0.0.1'); await once(server, 'listening');
const health = await fetch('http://127.0.0.1:3001/api/health');
if (!health.ok) throw new Error('Failed to initialize demo data: '+await health.text());
const { ensureSeeded } = await import('../src/db/seed.ts');
await ensureSeeded();
const password = process.env.EXPO_CAPTURE_PASSWORD || randomBytes(18).toString('hex');
await pool.query("UPDATE profiles SET password_hash=$1 WHERE email IN ('demo-admin@example.test','demo-student-one@example.test')", [hashPassword(password)]);
console.log('Disposable Expo database initialized.');
