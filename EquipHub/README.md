# EquipHub — Smart University Lab Equipment Booking

React/Vite frontend, Express API, PostgreSQL (Supabase) and Firebase Google authentication.

## Run locally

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
