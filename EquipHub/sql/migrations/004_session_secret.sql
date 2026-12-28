-- A persistent signing key shared by serverless instances. A configured
-- SESSION_SECRET takes precedence; the secret never leaves the server.
CREATE TABLE IF NOT EXISTS equiphub_server_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
ALTER TABLE equiphub_server_secrets ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON equiphub_server_secrets FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON equiphub_server_secrets FROM authenticated; END IF;
END $$;
