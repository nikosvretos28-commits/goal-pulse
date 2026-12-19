"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");

async function shadowLedgerCatalogSnapshot(pool) {
  const result = await pool.query(
    "SELECT n.nspname, c.relname, c.relkind " +
    "FROM pg_namespace n LEFT JOIN pg_class c ON c.relnamespace = n.oid " +
    "WHERE n.nspname = 'shadow_ledger' ORDER BY c.relname NULLS FIRST"
  );
  return result.rows;
}

test("isolated server boot has no startup timers, DB activity, egress, or Shadow Ledger DDL", { skip: process.env.PREGAMES_260_BOOT_ISOLATION_CI !== "1" }, async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  assert.ok(connectionString, "TEST_DATABASE_URL must point to the ephemeral CI PostgreSQL service");
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString, max: 1 });
  try {
    const before = await shadowLedgerCatalogSnapshot(pool);
    execFileSync(process.execPath, [path.join("scripts", "pregames-260-isolated-boot-probe.js")], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "test",
        PREGAMES_260_TEST_MODE: "1",
        PREGAMES_260_SHADOW_LEDGER_PG: "off",
        DATABASE_URL: connectionString,
        PORT: "0"
      },
      stdio: "pipe",
      timeout: 30000
    });
    const after = await shadowLedgerCatalogSnapshot(pool);
    assert.deepEqual(after, before, "isolated boot and OFF routes must not create or alter Shadow Ledger schema objects");
  } finally {
    await pool.end();
  }
});
