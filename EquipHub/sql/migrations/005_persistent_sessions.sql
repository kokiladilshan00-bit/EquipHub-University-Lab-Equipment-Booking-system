CREATE TABLE IF NOT EXISTS equiphub_sessions (
  token_hash TEXT PRIMARY KEY,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_equiphub_sessions_profile ON equiphub_sessions(profile_id);
CREATE INDEX IF NOT EXISTS idx_equiphub_sessions_expiry ON equiphub_sessions(expires_at);
ALTER TABLE equiphub_sessions ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON equiphub_sessions FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON equiphub_sessions FROM authenticated; END IF;
END $$;
