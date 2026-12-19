"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");

const CHILD_BOOT_CHECK = String.raw`
"use strict";
const assert = require("node:assert/strict");
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const tls = require("node:tls");
const dns = require("node:dns");
const childProcess = require("node:child_process");
const pg = require("pg");

let timerRegistrations = 0;
let databaseCalls = 0;
const blockedEgress = [];
const originalTimeout = global.setTimeout;
const originalInterval = global.setInterval;
global.setTimeout = (...args) => { timerRegistrations += 1; return originalTimeout(...args); };
global.setInterval = (...args) => { timerRegistrations += 1; return originalInterval(...args); };

const originalQuery = pg.Pool.prototype.query;
const originalConnect = pg.Pool.prototype.connect;
pg.Pool.prototype.query = function(...args) { databaseCalls += 1; throw new Error("Unexpected DB query during isolated boot: " + String(args[0]).slice(0, 100)); };
pg.Pool.prototype.connect = function(...args) { databaseCalls += 1; throw new Error("Unexpected DB connect during isolated boot"); };

function block(target, key, label) {
  const original = target[key];
  if (typeof original !== "function") return;
  target[key] = function(...args) {
    blockedEgress.push(label);
    throw new Error("Unexpected outbound operation during isolated boot: " + label);
  };
}
block(http, "request", "http.request");
block(https, "request", "https.request");
block(tls, "connect", "tls.connect");
block(dns, "lookup", "dns.lookup");
for (const name of ["spawn", "exec", "execFile", "fork"]) block(childProcess, name, "child_process." + name);
const originalNetConnect = net.connect;
net.connect = function(...args) {
  const first = args[0];
  const host = first && typeof first === "object" ? (first.host || first.hostname) : args[1];
  if (host === "127.0.0.1" || host === "::1" || host === "localhost") return originalNetConnect.apply(this, args);
  blockedEgress.push("net.connect:" + String(host));
  throw new Error("Unexpected non-loopback network connection during isolated boot");
};
const originalFetch = global.fetch;
global.fetch = async (input, init) => {
  const target = new URL(typeof input === "string" ? input : input.url);
  if (target.hostname !== "127.0.0.1" && target.hostname !== "::1" && target.hostname !== "localhost") {
    blockedEgress.push("fetch:" + target.hostname);
    throw new Error("Unexpected non-loopback fetch during isolated boot");
  }
  return originalFetch(input, init);
};

(async () => {
  const { server, analyticsPool, cloudAlertPool } = require("./server");
  assert.equal(server.listening, false, "isolated boot must not listen automatically");
  assert.equal(timerRegistrations, 0, "isolated boot must not register startup timers");
  assert.equal(databaseCalls, 0, "isolated boot must not query or connect to PostgreSQL");
  assert.deepEqual(blockedEgress, [], "isolated boot must not attempt outbound network/process activity");

  // Start only the exported HTTP router for deterministic local route checks.
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const healthResponse = await fetch("http://127.0.0.1:" + port + "/api/pregames-260/health");
  assert.equal(healthResponse.status, 200);
  const health = await healthResponse.json();
  assert.equal(health.mode, "OFF");
  assert.equal(health.enabled, false);
  assert.equal(health.publicAlertsEnabled, false);

  const ledgerResponse = await fetch("http://127.0.0.1:" + port + "/api/pregames-260/ledger/probe");
  assert.equal(ledgerResponse.status, 503);
  const ledgerBody = await ledgerResponse.json();
  assert.equal(ledgerBody.mode, "OFF");

  const legacyResponse = await fetch("http://127.0.0.1:" + port + "/api/pregames-260/shadow-ledger");
  assert.equal(legacyResponse.status, 401, "legacy JSONL route remains independently auth-gated, not PG-flag gated");

  assert.equal(databaseCalls, 0, "OFF health and ledger routes must not touch PostgreSQL");
  assert.deepEqual(blockedEgress, [], "isolated route checks must not attempt external egress");
  server.closeAllConnections?.();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  await analyticsPool?.end();
  await cloudAlertPool?.end();
  global.setTimeout = originalTimeout;
  global.setInterval = originalInterval;
  pg.Pool.prototype.query = originalQuery;
  pg.Pool.prototype.connect = originalConnect;
})().catch(error => {
  process.stderr.write((error.stack || String(error)) + "\\n");
  process.exit(1);
});
`;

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
  const { Pool } = require("pg");
  assert.ok(connectionString, "TEST_DATABASE_URL must point to the ephemeral CI PostgreSQL service");
  const pool = new Pool({ connectionString, max: 1 });
  try {
    const before = await shadowLedgerCatalogSnapshot(pool);
    execFileSync(process.execPath, ["-e", CHILD_BOOT_CHECK], {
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
