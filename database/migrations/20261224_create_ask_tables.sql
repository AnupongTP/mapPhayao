BEGIN;

-- One row is one question and its answer.
CREATE TABLE IF NOT EXISTS app.ask_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES app.users(id),
  -- No foreign key on purpose, like app.crop_cycles: a deleted parcel hides its
  -- thread (reads check app.parcels) and a restore brings back the same id.
  -- NULL is the general thread.
  parcel_id uuid,
  client_message_id uuid NOT NULL,
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 1000),
  image_count smallint NOT NULL DEFAULT 0 CHECK (image_count BETWEEN 0 AND 3),
  status text NOT NULL CHECK (status IN ('queued','running','answered','failed')),
  answer text,
  basis text CHECK (basis IN ('department','ai','none')),
  sources jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sources) = 'array'),
  error_code text,
  -- What the person thought of the answer.
  rating text CHECK (rating IN ('good','bad')),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  usage_day date,
  created_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  answered_at timestamptz,
  UNIQUE (owner_user_id, client_message_id),
  CHECK (status <> 'answered' OR (answer IS NOT NULL AND basis IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ask_messages_one_active_idx
  ON app.ask_messages (owner_user_id) WHERE status IN ('queued','running');
CREATE INDEX IF NOT EXISTS ask_messages_thread_idx
  ON app.ask_messages (owner_user_id, parcel_id, created_at DESC);

-- Photos sent with a question. The files are in Google Drive; this is not parcel-photo metadata.
-- No foreign key on purpose: a row whose message is gone tells the cleaner which file to delete.
CREATE TABLE IF NOT EXISTS app.ask_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 2),
  file_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, position)
);

-- Kept apart from the messages so that clearing a thread never resets the quota.
CREATE TABLE IF NOT EXISTS app.ask_daily_usage (
  user_id uuid NOT NULL REFERENCES app.users(id),
  usage_day date NOT NULL,
  count integer NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (user_id, usage_day)
);
CREATE INDEX IF NOT EXISTS ask_daily_usage_day_idx ON app.ask_daily_usage (usage_day);

CREATE TABLE IF NOT EXISTS app.ask_articles (
  id text PRIMARY KEY,
  title text NOT NULL,
  agency text NOT NULL,
  -- Government and university sites only.
  source_url text NOT NULL CHECK (source_url ~* '^https?://([a-z0-9-]+\.)+(go|ac)\.th/'),
  text text NOT NULL
);

ALTER TABLE app.ask_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.ask_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.ask_daily_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.ask_articles ENABLE ROW LEVEL SECURITY;

COMMIT;
