import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { readFileSync } from 'node:fs';
import * as schema from './schema.ts';

function connectionOptions() {
  const value = process.env.DATABASE_URL;
  if (!value) return { connectionString: 'postgresql://localhost/equiphub?connect_timeout=1' };
  const url = new URL(value);
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  // The pg connection URL's sslmode otherwise overrides explicit TLS options.
  const disable = local && url.searchParams.get('sslmode') === 'disable';
  for (const key of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) url.searchParams.delete(key);
  const supabase = url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.supabase.com');
  return {
    connectionString: url.toString(),
    ssl: disable ? false : {
      rejectUnauthorized: true,
      ...(supabase ? { ca: readFileSync(new URL('./prod-ca-2021.crt', import.meta.url), 'utf8') } : {}),
    },
  };
}

declare global { var _postgresPool: Pool | undefined; }
export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({ ...connectionOptions(), max: 5, connectionTimeoutMillis: 15000 });
    global._postgresPool.on('error', (err) => console.error('Unexpected idle SQL pool error:', err.message));
  }
  return global._postgresPool;
};
const pool = createPool();
export const db = drizzle(pool, { schema });
export { pool };
