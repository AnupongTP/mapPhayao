BEGIN;

-- At most one warning message per person per day. The primary key is what stops a second server from sending again.
CREATE TABLE IF NOT EXISTS app.line_alert_messages (
  user_id uuid NOT NULL REFERENCES app.users(id),
  sent_on date NOT NULL,
  -- "<cycle id>:<alert id>" of everything the message showed.
  items text[] NOT NULL CHECK (cardinality(items) BETWEEN 1 AND 10),
  -- 'sending' and 'unknown' may have arrived, so they count as sent.
  status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','failed','unknown')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, sent_on)
);
CREATE INDEX IF NOT EXISTS line_alert_messages_day_idx ON app.line_alert_messages (sent_on);

ALTER TABLE app.line_alert_messages ENABLE ROW LEVEL SECURITY;

COMMIT;
