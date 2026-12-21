const path = require("node:path");

function parseArguments(args) {
  const confirm = args.find((value) => value.startsWith("--confirm-database="));
  return {
    confirmedDatabase: confirm ? confirm.slice("--confirm-database=".length) : "",
    removeOwner: args.includes("--remove-owner"),
  };
}

async function run({ args = process.argv.slice(2), env = process.env, database, log = console.log } = {}) {
  const { confirmedDatabase, removeOwner } = parseArguments(args);
  const actualDatabase = typeof env.DB_NAME === "string" ? env.DB_NAME.trim() : "";
  if (!actualDatabase || !confirmedDatabase || confirmedDatabase !== actualDatabase) {
    throw new Error("Refusing to issue an admin code unless --confirm-database matches DB_NAME");
  }

  const db = database || require("../src/config/database");
  const auth = require("../src/services/adminAuthService");
  if (removeOwner) {
    await db.query("DELETE FROM app.admins WHERE is_owner = true;");
  }
  const code = await auth.issueBootstrapCode(db);
  log(`Bootstrap code: ${code}`);
  return code;
}

async function main() {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
  try {
    await run();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { parseArguments, run };
