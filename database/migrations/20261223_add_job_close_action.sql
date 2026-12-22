BEGIN;

ALTER TABLE app.activity_log
  DROP CONSTRAINT activity_log_action_check;
ALTER TABLE app.activity_log
  ADD CONSTRAINT activity_log_action_check
    CHECK (action IN (
      'parcel.create', 'parcel.update', 'parcel.photos_add', 'parcel.photos_remove',
      'parcel.delete', 'parcel.restore', 'parcel.revert', 'photo.restore',
      'admin.invite_create', 'admin.invite_revoke', 'admin.claim', 'admin.remove',
      'job.retry', 'job.close', 'user.update'
    ));

COMMIT;
