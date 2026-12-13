// ไฟล์นี้สร้าง PostgreSQL Pool และใช้ร่วมกันทุก service ของ backend
const { Pool } = require("pg");

const useSsl = String(process.env.DB_SSL || "").toLowerCase() === "true";

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: useSsl
    ? {
        rejectUnauthorized: false,
      }
    : false,
});

// pg removes failed idle clients before emitting this event. Handle it so a
// disconnected idle socket cannot crash the server; never replay a query here.
pool.on("error", (error) => {
  const code = ["ECONNRESET", "ETIMEDOUT", "EPIPE", "57P01", "57P02", "57P03", "57P05"]
    .includes(error?.code) ? error.code : "CONNECTION_LOST";
  // Do not log the error/client: pg attaches connection details to the error.
  console.error("database-pool-idle-error", { code });
});

async function checkConnection() {
  // ใช้ query เล็ก ๆ เพื่อเช็กว่า backend ติดต่อฐานข้อมูลได้จริง
  const result = await pool.query(
    `SELECT NOW() AS current_time,
      current_database() AS database_name;`,
  );

  return result.rows[0];
}

module.exports = {
  query: function (text, params) {
    return pool.query(text, params);
  },
  checkConnection,
  pool,
};
