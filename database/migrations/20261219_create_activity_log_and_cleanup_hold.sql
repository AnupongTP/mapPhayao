BEGIN;

ALTER TABLE app.cleanup_jobs
  ADD COLUMN IF NOT EXISTS hold_until timestamptz,
  ADD COLUMN IF NOT EXISTS archive_purged boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS archived_file_ids text[] NOT NULL DEFAULT '{}';

ALTER TABLE app.cleanup_jobs
  DROP CONSTRAINT IF EXISTS cleanup_jobs_status_check;
ALTER TABLE app.cleanup_jobs
  ADD CONSTRAINT cleanup_jobs_status_check
  CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled'));

CREATE TABLE IF NOT EXISTS app.activity_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_user_id uuid,
  actor_kind text NOT NULL CHECK (actor_kind IN ('farmer', 'admin', 'system')),
  action text NOT NULL CHECK (action IN (
    'parcel.create', 'parcel.update', 'parcel.photos_add', 'parcel.photos_remove',
    'parcel.delete', 'parcel.restore', 'parcel.revert', 'photo.restore',
    'admin.invite_create', 'admin.invite_revoke', 'admin.claim', 'admin.remove'
  )),
  parcel_id uuid,
  parcel_code varchar(30),
  parcel_name varchar(150),
  owner_user_id uuid,
  changes jsonb,
  snapshot jsonb,
  photo_count integer CHECK (photo_count IS NULL OR photo_count >= 0),
  target_user_id uuid
);

CREATE INDEX IF NOT EXISTS activity_log_at_desc_idx
  ON app.activity_log (at DESC);
CREATE INDEX IF NOT EXISTS activity_log_parcel_at_desc_idx
  ON app.activity_log (parcel_id, at DESC);
CREATE INDEX IF NOT EXISTS activity_log_actor_at_desc_idx
  ON app.activity_log (actor_user_id, at DESC);

ALTER TABLE app.activity_log ENABLE ROW LEVEL SECURITY;

COMMIT;
