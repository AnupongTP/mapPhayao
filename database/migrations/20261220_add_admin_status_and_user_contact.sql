BEGIN;

ALTER TABLE app.users
  ADD COLUMN IF NOT EXISTS address_moo smallint,
  ADD COLUMN IF NOT EXISTS address_village text,
  ADD COLUMN IF NOT EXISTS address_subdistrict text,
  ADD COLUMN IF NOT EXISTS address_district text,
  ADD COLUMN IF NOT EXISTS phone text;

ALTER TABLE app.users
  ADD CONSTRAINT users_address_moo_check
    CHECK (address_moo IS NULL OR address_moo BETWEEN 1 AND 99),
  ADD CONSTRAINT users_address_text_check
    CHECK (
      (address_village IS NULL OR char_length(btrim(address_village)) BETWEEN 1 AND 120)
      AND (address_subdistrict IS NULL OR char_length(btrim(address_subdistrict)) BETWEEN 1 AND 120)
      AND (address_district IS NULL OR char_length(btrim(address_district)) BETWEEN 1 AND 120)
    ),
  ADD CONSTRAINT users_phone_check
    CHECK (phone IS NULL OR phone ~ '^0[0-9]{8,9}$');

ALTER TABLE app.activity_log
  DROP CONSTRAINT activity_log_action_check;
ALTER TABLE app.activity_log
  ADD CONSTRAINT activity_log_action_check
    CHECK (action IN (
      'parcel.create', 'parcel.update', 'parcel.photos_add', 'parcel.photos_remove',
      'parcel.delete', 'parcel.restore', 'parcel.revert', 'photo.restore',
      'admin.invite_create', 'admin.invite_revoke', 'admin.claim', 'admin.remove',
      'job.retry', 'user.update'
    ));

COMMIT;
