import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { rootCertificates } from 'node:tls';
import * as schema from './schema.ts';

declare const __EQUIPHUB_DATABASE_CA__: string | undefined;
function connectionOptions() {
  const value = process.env.DATABASE_URL;
  if (!value) return { connectionString: 'postgresql://localhost/equiphub?connect_timeout=1' };
  const url = new URL(value);
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  // The pg connection URL's sslmode otherwise overrides explicit TLS options.
  const disable = local && url.searchParams.get('sslmode') === 'disable';
  for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(key);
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
    configurationError = new Error('Invalid database URL or TLS configuration.');
    return { connectionString: 'postgresql://localhost/equiphub?connect_timeout=1' };
  }
}
export function assertDatabaseConfiguration() {
  if (configurationError) throw configurationError;
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL missing from the server environment.');
}

declare global { var _postgresPool: Pool | undefined; }
export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({ ...safeConnectionOptions(), max: 5, connectionTimeoutMillis: 15000 });
    global._postgresPool.on('error', (err) => console.error('Unexpected idle SQL pool error:', err.message));
  }
  return global._postgresPool;
};
const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
