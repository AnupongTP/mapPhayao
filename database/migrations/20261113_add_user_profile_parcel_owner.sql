BEGIN;
ALTER TABLE app.users
  ADD COLUMN first_name text,
  ADD COLUMN last_name text,
  ADD CONSTRAINT users_real_name_check CHECK (
    (first_name IS NULL AND last_name IS NULL) OR
    (first_name IS NOT NULL AND last_name IS NOT NULL AND
     char_length(btrim(first_name)) BETWEEN 1 AND 120 AND
     char_length(btrim(last_name)) BETWEEN 1 AND 120));
ALTER TABLE app.parcels
  ADD COLUMN recorder_role text,
  ADD COLUMN landowner_first_name text,
  ADD COLUMN landowner_last_name text,
  ADD CONSTRAINT parcels_landowner_check CHECK (
    (recorder_role IS NULL AND landowner_first_name IS NULL AND landowner_last_name IS NULL) OR
    (recorder_role IS NOT NULL AND recorder_role IN ('owner', 'officer') AND
     landowner_first_name IS NOT NULL AND landowner_last_name IS NOT NULL AND
     char_length(btrim(landowner_first_name)) BETWEEN 1 AND 120 AND
     char_length(btrim(landowner_last_name)) BETWEEN 1 AND 120));
COMMIT;
