import { build } from 'esbuild';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const names=['001_equip_hub_schema.sql','002_auth_and_uploads.sql','003_desktop_auth.sql','004_session_secret.sql','005_persistent_sessions.sql','006_login_attempts.sql'];
const migrations=Object.fromEntries(await Promise.all(names.map(async name=>[name,await readFile(path.join(root,'sql/migrations',name),'utf8')])));
const ca=await readFile(path.join(root,'src/db/prod-ca-2021.crt'),'utf8');
await mkdir(path.join(root,'generated/edge'),{recursive:true});
await build({
  absWorkingDir:root,entryPoints:['server.ts'],outfile:'generated/edge/server.mjs',bundle:true,packages:'external',
  platform:'node',format:'esm',target:'es2022',minifySyntax:true,legalComments:'none',
  banner:{js:"import process from 'node:process'; import { Buffer } from 'node:buffer';"},
  define:{'process.env.EQUIPHUB_EDGE':'"true"','process.env.EQUIPHUB_NO_LISTEN':'"true"','process.env.NODE_ENV':'"production"','__EQUIPHUB_MIGRATIONS__':JSON.stringify(migrations),'__EQUIPHUB_DATABASE_CA__':JSON.stringify(ca)},
});
