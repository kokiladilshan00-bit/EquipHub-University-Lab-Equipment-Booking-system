import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { rootCertificates } from 'node:tls';
import * as schema from './schema.ts';

declare const __EQUIPHUB_DATABASE_CA__: string | undefined;
function databaseConnectionString() {
  if (process.env.EQUIPHUB_EDGE === 'true') return process.env.SUPABASE_DB_URL;
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.SUPABASE_DB_URL;
}
function connectionOptions() {
  const value = databaseConnectionString();
  // Supabase Edge Runtime provides its own database URL and trusted TLS configuration.
  if (process.env.EQUIPHUB_EDGE === 'true' && value) return { connectionString: value };
  if (!value) return { connectionString: 'postgresql://localhost/equiphub?connect_timeout=1' };
  const url = new URL(value);
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  // The pg connection URL's sslmode otherwise overrides explicit TLS options.
  const disable = local && url.searchParams.get('sslmode') === 'disable';
  for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'pgbouncer', 'workaround']) url.searchParams.delete(key);
  const supabase = url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.com');
  const localCa = path.resolve(process.cwd(), 'src/db/prod-ca-2021.crt');
  const caPath = existsSync(localCa) ? localCa : new URL('./prod-ca-2021.crt', import.meta.url);
  return {
    connectionString: url.toString(),
    ssl: disable ? false : {
      rejectUnauthorized: true,
      ...(supabase ? { ca: [...rootCertificates, (typeof __EQUIPHUB_DATABASE_CA__ !== 'undefined' ? __EQUIPHUB_DATABASE_CA__ : readFileSync(caPath, 'utf8'))] } : {}),
    },
  };
}

let configurationError: Error | undefined;
function safeConnectionOptions() {
  try { return connectionOptions(); }
  catch {
    configurationError = Object.assign(new Error('Invalid database URL or TLS configuration.'), { code: 'DB_CONFIG_INVALID' });
    return { connectionString: 'postgresql://localhost/equiphub?connect_timeout=1' };
  }
}
export function assertDatabaseConfiguration() {
  if (configurationError) throw configurationError;
  if (!databaseConnectionString()) throw Object.assign(new Error('Database connection URL missing from the server environment.'), { code: 'DB_CONFIG_MISSING' });
}

declare global { var _postgresPool: Pool | undefined; }
export const createPool = () => {
  if (!globalThis._postgresPool) {
    globalThis._postgresPool = new Pool({ ...safeConnectionOptions(), max: process.env.EQUIPHUB_EDGE === 'true' ? 1 : 5, connectionTimeoutMillis: 15000 });
    globalThis._postgresPool.on('error', (err) => console.error('Unexpected idle SQL pool error:', err.message));
  }
  return globalThis._postgresPool;
};
const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
