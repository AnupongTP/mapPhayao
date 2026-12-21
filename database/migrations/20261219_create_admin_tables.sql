BEGIN;

CREATE TABLE IF NOT EXISTS app.admins (
  user_id uuid PRIMARY KEY REFERENCES app.users(id),
  is_owner boolean NOT NULL DEFAULT false,
  added_by uuid NULL REFERENCES app.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS admins_single_owner_idx
  ON app.admins (is_owner) WHERE is_owner;

CREATE TABLE IF NOT EXISTS app.admin_codes (
  code_hash text PRIMARY KEY CHECK (code_hash ~ '^[a-f0-9]{64}$'),
  kind text NOT NULL CHECK (kind IN ('bootstrap', 'invite')),
  created_by uuid NULL REFERENCES app.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  used_by uuid NULL REFERENCES app.users(id),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS admin_codes_pending_expiry_idx
  ON app.admin_codes (expires_at) WHERE used_at IS NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS app.admin_claim_attempts (
  user_id uuid NOT NULL REFERENCES app.users(id),
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  PRIMARY KEY (user_id, window_start)
);

ALTER TABLE app.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.admin_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.admin_claim_attempts ENABLE ROW LEVEL SECURITY;

COMMIT;
