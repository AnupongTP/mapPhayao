BEGIN;

CREATE TABLE IF NOT EXISTS app.parcel_create_requests (
  owner_user_id uuid NOT NULL REFERENCES app.users(id),
  client_request_id uuid NOT NULL,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  parcel_id uuid REFERENCES app.parcels(id) ON DELETE SET NULL,
  mirror_completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_user_id, client_request_id)
);

CREATE INDEX IF NOT EXISTS parcel_create_requests_parcel_id_idx
  ON app.parcel_create_requests (parcel_id) WHERE parcel_id IS NOT NULL;

DROP TRIGGER IF EXISTS parcel_create_requests_set_updated_at ON app.parcel_create_requests;
CREATE TRIGGER parcel_create_requests_set_updated_at
BEFORE UPDATE ON app.parcel_create_requests
FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

-- A NULL parcel_id in a committed row is a permanent deletion tombstone.
-- Claims are completed in the parcel transaction; never expire/reuse keys.
COMMIT;
