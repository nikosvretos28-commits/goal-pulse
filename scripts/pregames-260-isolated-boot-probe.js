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
pg.Pool.prototype.query = function(...args) {
  databaseCalls += 1;
  throw new Error("Unexpected DB query during isolated boot: " + String(args[0]).slice(0, 100));
};
pg.Pool.prototype.connect = function() {
  databaseCalls += 1;
  throw new Error("Unexpected DB connect during isolated boot");
};

const restore = [];
function block(target, key, label) {
  const original = target[key];
  if (typeof original !== "function") return;
  restore.push(() => { target[key] = original; });
  target[key] = function() {
    blockedEgress.push(label);
    throw new Error("Unexpected outbound operation during isolated boot: " + label);
  };
}
block(http, "request", "http.request");
block(https, "request", "https.request");
block(tls, "connect", "tls.connect");
const originalDnsLookup = dns.lookup;
restore.push(() => { dns.lookup = originalDnsLookup; });
dns.lookup = function(hostname, ...args) {
  if (hostname === "127.0.0.1" || hostname === "::1" || hostname === "localhost") {
    return originalDnsLookup.call(this, hostname, ...args);
  }
  blockedEgress.push("dns.lookup:" + String(hostname));
  throw new Error("Unexpected external DNS lookup during isolated boot");
};
for (const name of ["spawn", "exec", "execFile", "fork"]) block(childProcess, name, "child_process." + name);

const originalNetConnect = net.connect;
restore.push(() => { net.connect = originalNetConnect; });
net.connect = function(...args) {
  const first = args[0];
  const host = first && typeof first === "object" ? (first.host || first.hostname) : args[1];
  if (host === "127.0.0.1" || host === "::1" || host === "localhost") {
    return originalNetConnect.apply(this, args);
  }
  blockedEgress.push("net.connect:" + String(host));
  throw new Error("Unexpected non-loopback network connection during isolated boot");
};

const originalFetch = global.fetch;
restore.push(() => { global.fetch = originalFetch; });
global.fetch = async (input, init) => {
  const target = new URL(typeof input === "string" ? input : input.url);
  if (target.hostname !== "127.0.0.1" && target.hostname !== "::1" && target.hostname !== "localhost") {
    blockedEgress.push("fetch:" + target.hostname);
    throw new Error("Unexpected non-loopback fetch during isolated boot");
  }
  return originalFetch(input, init);
};

async function main() {
  let server;
  let analyticsPool;
  let cloudAlertPool;
  try {
    ({ server, analyticsPool, cloudAlertPool } = require("../server"));
    assert.equal(server.listening, false, "isolated boot must not listen automatically");
    assert.equal(timerRegistrations, 0, "isolated boot must not register startup timers");
    assert.equal(databaseCalls, 0, "isolated boot must not query or connect to PostgreSQL");
    assert.deepEqual(blockedEgress, [], "isolated boot must not attempt outbound network/process activity");

    global.setTimeout = originalTimeout;
    global.setInterval = originalInterval;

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

    process.env.PREGAMES_260_ADMIN_TOKEN = "isolated-test-token";
    const legacyResponse = await fetch("http://127.0.0.1:" + port + "/api/pregames-260/shadow-ledger", {
      headers: { Authorization: "Bearer isolated-test-token" }
    });
    assert.equal(legacyResponse.status, 200, "legacy JSONL route remains available while the PG feature flag is OFF");
    const legacyBody = await legacyResponse.json();
    assert.equal(legacyBody.mode, "SHADOW");
    assert.ok(Array.isArray(legacyBody.rows));

    assert.equal(databaseCalls, 0, "OFF health and ledger routes must not touch PostgreSQL");
    assert.deepEqual(blockedEgress, [], "isolated route checks must not attempt external egress");
    process.stdout.write("Isolated boot: no startup timers, DB calls, or outbound API/process calls; OFF routes verified.\n");
  } finally {
    if (server?.listening) {
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(() => resolve()));
    }
    await analyticsPool?.end();
    await cloudAlertPool?.end();
    global.setTimeout = originalTimeout;
    global.setInterval = originalInterval;
    pg.Pool.prototype.query = originalQuery;
    pg.Pool.prototype.connect = originalConnect;
    for (const restoreOne of restore.reverse()) restoreOne();
  }
}

main().catch(error => {
  process.stderr.write((error.stack || String(error)) + "\n");
  process.exit(1);
});
