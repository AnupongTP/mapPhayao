// Who gets a LINE warning, and what was already sent.
function createLineAlertStore(database) {
  // Only people who chose LINE themselves and have a growing or planned season.
  async function recipients(day) {
    const { rows } = await database.query(`SELECT u.id, u.line_user_id FROM app.users AS u
      JOIN app.user_planning AS s ON s.user_id = u.id
      WHERE s.settings->>'sendTo' = 'line' AND u.line_user_id <> ''
        AND EXISTS (SELECT 1 FROM app.crop_cycles AS c JOIN app.parcels AS p ON p.id = c.parcel_id AND p.owner_user_id = c.owner_user_id
          WHERE c.owner_user_id = u.id AND c.status IN ('planned','planted'))
        AND NOT EXISTS (SELECT 1 FROM app.line_alert_messages AS m WHERE m.user_id = u.id AND m.sent_on = $1::date)
      -- Whoever waited longest goes first, so a small daily total does not always serve the same people.
      ORDER BY (SELECT max(m.sent_on) FROM app.line_alert_messages AS m WHERE m.user_id = u.id) NULLS FIRST, u.id`, [day]);
    return rows.map((row) => ({ id: row.id, lineUserId: row.line_user_id }));
  }

  async function previousItems(userId) {
    const { rows } = await database.query(`SELECT unnest(items) AS key, to_char(sent_on, 'YYYY-MM-DD') AS day
      FROM app.line_alert_messages WHERE user_id = $1 AND status <> 'failed'`, [userId]);
    return rows;
  }

  // Asks again whether the person still wants LINE: the weather may have taken a while.
  async function claim(userId, day, items, total) {
    const { rowCount } = await database.query(`INSERT INTO app.line_alert_messages (user_id, sent_on, items)
      SELECT $1, $2::date, $3::text[] WHERE (SELECT count(*) FROM app.line_alert_messages WHERE sent_on = $2::date) < $4
        AND EXISTS (SELECT 1 FROM app.user_planning WHERE user_id = $1 AND settings->>'sendTo' = 'line')
      ON CONFLICT (user_id, sent_on) DO NOTHING`, [userId, day, items, total]);
    return rowCount === 1;
  }

  async function finish(userId, day, status) {
    await database.query("UPDATE app.line_alert_messages SET status = $3 WHERE user_id = $1 AND sent_on = $2::date", [userId, day, status]);
  }

  return { recipients, previousItems, claim, finish };
}

module.exports = { createLineAlertStore };
