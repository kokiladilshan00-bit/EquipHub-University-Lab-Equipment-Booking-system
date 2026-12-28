import { build } from 'esbuild';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const names = ['001_equip_hub_schema.sql', '002_auth_and_uploads.sql', '003_desktop_auth.sql', '004_session_secret.sql', '005_persistent_sessions.sql', '006_login_attempts.sql'];
const migrations = Object.fromEntries(await Promise.all(names.map(async name => [name, await readFile(path.join(root, 'sql/migrations', name), 'utf8')])));
const certificate = await readFile(path.join(root, 'src/db/prod-ca-2021.crt'), 'utf8');
await mkdir(path.join(root, 'generated'), { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ['server.ts'],
  outfile: 'generated/server.cjs',
  bundle: true,
  packages: 'external',
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  minifySyntax: true,
  legalComments: 'none',
  banner: { js: 'var __equiphub_bundle_url__ = require("node:url").pathToFileURL(__filename).href;' },
  define: {
    'import.meta.url': '__equiphub_bundle_url__',
    'process.env.VERCEL': '"1"',
    '__EQUIPHUB_MIGRATIONS__': JSON.stringify(migrations),
    '__EQUIPHUB_DATABASE_CA__': JSON.stringify(certificate),
  },
});
console.log('Compiled a serverless JavaScript bundle with migrations and database CA.');
