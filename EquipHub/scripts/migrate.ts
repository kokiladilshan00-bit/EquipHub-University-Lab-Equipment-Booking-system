import 'dotenv/config';
import { ensureSchema } from '../src/db/migrate.ts';
import { pool } from '../src/db/index.ts';
try {
  await ensureSchema();
  console.log('EquipHub database migrations complete.');
} finally { await pool.end(); }
