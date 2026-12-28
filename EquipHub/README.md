# EquipHub — Smart University Lab Equipment Booking

React/Vite frontend, Express API, PostgreSQL (Supabase) and Firebase Google authentication.

## Run the desktop app from VS Code

From the `EquipHub` directory, run:

```powershell
npm ci --legacy-peer-deps
npm run dev:electron
```

The first command is needed only for a fresh checkout or changed frontend dependencies. The second builds the React UI, stages it in `desktop/web`, installs missing or outdated desktop dependencies and opens Electron using the existing Supabase API. No Vercel deployment, local database connection string or GitHub token is needed. Close Electron and rerun the command after editing the frontend. Actual installer updates are enabled only in the packaged Windows app.

## Run locally (web)

Use Node.js 24 LTS. From the `EquipHub` directory:

1. Run `npm ci --legacy-peer-deps`.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL` to the Supabase **session pooler** connection string (server-only). For a local PostgreSQL test database use `?sslmode=disable`.
3. Run `npm run db:migrate` (also applied on the first API request).
4. Run `npm run dev`, then open http://localhost:3000.
5. Use `npm run lint`, `npm test`, and `npm run build`.

The migration is transactional, versioned and guarded against concurrent execution. It refuses to silently delete existing conflicting bookings. Demo seeding is opt-in via `SEED_DEMO_DATA=true`; never enable it in production.

## Vercel deployment

Keep Vercel's root directory set to `EquipHub`. Its Vite build serves the SPA and the `api/index.ts` serverless function handles the Express API. Set the server-only `DATABASE_URL` in the Vercel project's Production environment, and redeploy. The optional `SESSION_SECRET` overrides the persistent random key created privately in the database. Add your deployed domain to Firebase Authentication's authorized domains for Google sign-in.

Check `/api/health` for JSON with `ok: true`. A 503 indicates a missing/unreachable database or migration error; inspect the Vercel function logs. Never embed database passwords or service credentials in the desktop installer or a `VITE_*` variable.

The initial administrator must use the verified Google account specified by `INITIAL_ADMIN_EMAIL` (existing owner email is the default). Email/password registration cannot claim that address. Sessions are saved in an HTTPS-only, HttpOnly cookie (90-day rolling inactivity expiration) and revoked at logout. One-time password reset codes are issued by an authenticated admin after identity verification. Uploaded equipment images are stored in PostgreSQL so serverless restarts do not erase them.

## Windows installer and updates

See [Desktop notes](../desktop/README.md) and [GitHub Releases](https://github.com/kokiladilshan00-bit/EquipHub-University-Lab-Equipment-Booking-system/releases/latest).

## Windows desktop (Supabase, no Vercel)

The desktop application bundles the frontend and proxies only EquipHub API requests to the Supabase Edge Function `equiphub-api`. It uses the automatically provisioned `SUPABASE_DB_URL` inside the Edge Runtime. The database password, server signing key, and service-role credentials must never be placed in the desktop or GitHub repository.

To prepare the deployment, run `node scripts/build-edge.mjs` after installing dependencies. Deploy the following to the existing project as function `equiphub-api`, using the Supabase dashboard/CLI or an authorized Supabase connector:

- `supabase/edge-index.ts` as `index.ts`
- `generated/edge/server.mjs` as `server.mjs`
- `supabase/deno.json` as `deno.json`

Keep JWT verification enabled. The legacy **public anonymous** key is used only to pass the gateway; the API independently checks the server-managed EquipHub cookie on protected routes. Never substitute a service-role key. The same existing PostgreSQL data is preserved, and migrations are idempotent. Password-based sign-in is rate-limited. The Windows app's session is encrypted with Electron safeStorage.

The previous Vercel/Google web flow is retained as optional legacy web support, but neither is required by the Windows release. Existing Google-only accounts should use administrator-issued password reset codes to set up email/password access.
