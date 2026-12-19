"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

async function main() {
  if (process.env.SHADOW_LEDGER_MIGRATE !== "confirm") {
    throw new Error("Refusing migration: set SHADOW_LEDGER_MIGRATE=confirm explicitly.");
  }
  if (process.env.SHADOW_LEDGER_TARGET !== "staging") {
    throw new Error("Refusing migration: SHADOW_LEDGER_TARGET=staging is required. Production migration is not supported by this script.");
  }
  const connectionString = process.env.SHADOW_LEDGER_STAGING_DATABASE_URL;
  if (!connectionString) throw new Error("SHADOW_LEDGER_STAGING_DATABASE_URL is required; generic DATABASE_URL is deliberately not accepted.");
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10000 });
  const client = await pool.connect();
  try {
    const migrationPath = path.join(__dirname, "..", "db", "migrations", "pregames_260_shadow_ledger.sql");
    const sql = await fs.readFile(migrationPath, "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    const check = await client.query(
      "SELECT to_regclass('shadow_ledger.pregames_260_shadow_ledger') AS ledger, " +
      "to_regclass('shadow_ledger.pregames_260_shadow_events') AS events, " +
      "to_regclass('shadow_ledger.pregames_260_shadow_event_exports') AS exports"
    );
    const row = check.rows[0] || {};
    if (!row.ledger || !row.events || !row.exports) throw new Error("Migration verification failed: one or more Shadow Ledger tables are missing.");
    process.stdout.write("Shadow Ledger staging migration completed and verified.\\n");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(error => {
  process.stderr.write((error.stack || error.message) + "\n");
  process.exitCode = 1;
});
