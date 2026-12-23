BEGIN;

CREATE TABLE IF NOT EXISTS app.crop_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- No foreign key on purpose: a deleted parcel hides its plans (reads join
  -- app.parcels) and an admin restore brings back the same parcel id.
  parcel_id uuid NOT NULL,
  owner_user_id uuid NOT NULL REFERENCES app.users(id),
  status text NOT NULL CHECK (status IN ('planning','planned','planted','harvested','closed')),
  crop_type text NOT NULL CHECK (crop_type IN ('rice','maize')),
  variety_name text NOT NULL DEFAULT '' CHECK (char_length(variety_name) <= 200),
  calc_variety text CHECK (calc_variety ~ '^[a-z0-9_]{1,40}$'),
  method text NOT NULL DEFAULT '' CHECK (char_length(method) <= 60),
  plan_a_date date,
  plan_b_date date,
  selected_plan text CHECK (selected_plan IN ('A','B')),
  planted_date date,
  planted_date_source text CHECK (planted_date_source IN ('parcel','plan')),
  expected_harvest_date date,
  estimate jsonb CHECK (estimate IS NULL OR jsonb_typeof(estimate) = 'object'),
  harvest jsonb CHECK (harvest IS NULL OR jsonb_typeof(harvest) = 'object'),
  water jsonb CHECK (water IS NULL OR jsonb_typeof(water) = 'object'),
  alerts jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(alerts) = 'object'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status NOT IN ('planted','harvested') OR planted_date IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS crop_cycles_one_open_idx
  ON app.crop_cycles (parcel_id, owner_user_id) WHERE status <> 'closed';
CREATE INDEX IF NOT EXISTS crop_cycles_owner_idx ON app.crop_cycles (owner_user_id, parcel_id);

CREATE TABLE IF NOT EXISTS app.crop_activities (
  id uuid PRIMARY KEY,
  cycle_id uuid NOT NULL REFERENCES app.crop_cycles(id) ON DELETE CASCADE,
  activity_date date NOT NULL,
  activity_type text NOT NULL CHECK (activity_type IN ('fertilizer','spray','water','weed','other')),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  cost_baht numeric(12,2) CHECK (cost_baht BETWEEN 0 AND 9999999999),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crop_activities_cycle_idx ON app.crop_activities (cycle_id, activity_date DESC);

CREATE TABLE IF NOT EXISTS app.user_planning (
  user_id uuid PRIMARY KEY REFERENCES app.users(id),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(settings) = 'object'),
  survey jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(survey) = 'object'),
  survey_submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS crop_cycles_set_updated_at ON app.crop_cycles;
CREATE TRIGGER crop_cycles_set_updated_at
BEFORE UPDATE ON app.crop_cycles
FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
ALTER TABLE app.crop_cycles ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS crop_activities_set_updated_at ON app.crop_activities;
CREATE TRIGGER crop_activities_set_updated_at
BEFORE UPDATE ON app.crop_activities
FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
ALTER TABLE app.crop_activities ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS user_planning_set_updated_at ON app.user_planning;
CREATE TRIGGER user_planning_set_updated_at
BEFORE UPDATE ON app.user_planning
FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();
ALTER TABLE app.user_planning ENABLE ROW LEVEL SECURITY;

COMMIT;
