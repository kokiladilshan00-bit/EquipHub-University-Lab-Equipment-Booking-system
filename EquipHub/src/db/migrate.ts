import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { setDatabaseSigningSecret } from '../lib/auth-crypto.ts';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pool, assertDatabaseConfiguration } from './index.ts';

declare const __EQUIPHUB_MIGRATIONS__: Record<string, string> | undefined;
const files = ['001_equip_hub_schema.sql', '002_auth_and_uploads.sql', '003_desktop_auth.sql', '004_session_secret.sql', '005_persistent_sessions.sql', '006_login_attempts.sql'];
let ready: Promise<void> | undefined;

async function migrate(): Promise<void> {
  assertDatabaseConfiguration();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize cold starts and concurrent deployments.
    await client.query('SELECT pg_advisory_xact_lock(73214918)');
    await client.query('CREATE TABLE IF NOT EXISTS equiphub_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
    for (const name of files) {
      const { rowCount } = await client.query('SELECT 1 FROM equiphub_migrations WHERE name = $1', [name]);
      if (!rowCount) {
        const rootFile = path.resolve(process.cwd(), 'sql/migrations', name);
        const sql = typeof __EQUIPHUB_MIGRATIONS__ !== 'undefined' ? __EQUIPHUB_MIGRATIONS__[name] : readFileSync(existsSync(rootFile) ? rootFile : new URL('../../sql/migrations/' + name, import.meta.url), 'utf8');
        if (!sql) throw new Error('Missing migration: ' + name);
        await client.query(sql);
        await client.query('INSERT INTO equiphub_migrations(name) VALUES ($1)', [name]);
      }
    }
    await client.query('ALTER TABLE equiphub_migrations ENABLE ROW LEVEL SECURITY');
    await client.query('INSERT INTO equiphub_server_secrets(name, value) VALUES ($1, $2) ON CONFLICT DO NOTHING', ['session_signing', randomBytes(32).toString('hex')]);
    const secret = await client.query('SELECT value FROM equiphub_server_secrets WHERE name = $1', ['session_signing']);
    await client.query('COMMIT');
    setDatabaseSigningSecret(secret.rows[0].value);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export function ensureSchema() {
  ready ??= migrate().catch((error) => { ready = undefined; throw error; });
  return ready;
}
