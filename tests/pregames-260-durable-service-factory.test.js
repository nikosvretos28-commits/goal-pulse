"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {
  SCHEMA_READINESS_SQL,
  createPregames260DurableServiceFactory
} = require("../pregames-260-durable-service-factory");

function dependencies({ mode = "SHADOW", rows = [{ ledger: "ledger", events: "events", exports: "exports" }] } = {}) {
  const calls = { queries: [], ledger: 0, audit: 0, service: 0 };
  const pool = {
    async query(sql) {
      calls.queries.push(sql);
      return { rows };
    }
  };
  const expectedService = { marker: "service" };
  const factory = createPregames260DurableServiceFactory({
    getMode: () => mode,
    pool,
    createLedger: suppliedPool => {
      assert.equal(suppliedPool, pool);
      calls.ledger += 1;
      return { marker: "ledger" };
    },
    createAuditWriter: async ({ ledger, rootDir }) => {
      assert.equal(ledger.marker, "ledger");
      assert.equal(rootDir, "/isolated/test-audit");
      calls.audit += 1;
      return { marker: "audit" };
    },
    createService: ({ ledger, auditWriter }) => {
      assert.equal(ledger.marker, "ledger");
      assert.equal(auditWriter.marker, "audit");
      calls.service += 1;
      return expectedService;
    },
    rootDir: "/isolated/test-audit"
  });
  return { calls, pool, factory, expectedService };
}

test("OFF mode fails before touching PostgreSQL or constructing the ledger", async () => {
  const { calls, factory } = dependencies({ mode: "OFF" });
  await assert.rejects(factory.getPregames260DurableService(), error => {
    assert.equal(error.status, 503);
    assert.equal(error.code, "SHADOW_LEDGER_OFF");
    return true;
  });
  assert.deepEqual(calls, { queries: [], ledger: 0, audit: 0, service: 0 });
});

test("ON mode fails closed until decision-pipeline integration is implemented", async () => {
  const { calls, factory } = dependencies({ mode: "ON" });
  await assert.rejects(factory.getPregames260DurableService(), error => {
    assert.equal(error.status, 503);
    assert.equal(error.code, "SHADOW_LEDGER_ON_NOT_IMPLEMENTED");
    return true;
  });
  assert.deepEqual(calls, { queries: [], ledger: 0, audit: 0, service: 0 });
});

test("SHADOW mode performs only a read-only schema check and fails when schema is missing", async () => {
  const { calls, factory } = dependencies({ rows: [{ ledger: null, events: "events", exports: null }] });
  await assert.rejects(factory.getPregames260DurableService(), error => {
    assert.equal(error.status, 503);
    assert.equal(error.code, "SHADOW_LEDGER_SCHEMA_MISSING");
    return true;
  });
  assert.equal(calls.queries.length, 1);
  assert.equal(calls.queries[0], SCHEMA_READINESS_SQL);
  assert.match(calls.queries[0], /^SELECT to_regclass/);
  assert.doesNotMatch(calls.queries[0], /CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|TRUNCATE/i);
  assert.equal(calls.ledger, 0);
  assert.equal(calls.audit, 0);
  assert.equal(calls.service, 0);
});

test("SHADOW mode constructs and memoizes the service after read-only readiness succeeds", async () => {
  const { calls, factory, expectedService } = dependencies();
  const first = await factory.getPregames260DurableService();
  const second = await factory.getPregames260DurableService();
  assert.equal(first, expectedService);
  assert.equal(second, expectedService);
  assert.equal(calls.queries.length, 1);
  assert.equal(calls.ledger, 1);
  assert.equal(calls.audit, 1);
  assert.equal(calls.service, 1);
});

test("failed readiness can be retried without retaining a rejected promise", async () => {
  let attempts = 0;
  const pool = {
    async query() {
      attempts += 1;
      return { rows: attempts === 1 ? [{ ledger: null, events: null, exports: null }] : [{ ledger: "l", events: "e", exports: "x" }] };
    }
  };
  const factory = createPregames260DurableServiceFactory({
    getMode: () => "SHADOW",
    pool,
    createLedger: () => ({}),
    createAuditWriter: async () => ({}),
    createService: () => ({ ready: true }),
    rootDir: "/isolated"
  });
  await assert.rejects(factory.getPregames260DurableService(), { code: "SHADOW_LEDGER_SCHEMA_MISSING" });
  assert.deepEqual(await factory.getPregames260DurableService(), { ready: true });
  assert.equal(attempts, 2);
});

test("server wires the fail-closed factory and keeps the legacy JSONL route independent", async () => {
  const source = await fs.readFile(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(source, /createPregames260DurableServiceFactory/);
  assert.match(source, /enabled: mode === "SHADOW"/);
  const legacyStart = source.indexOf('if (url.pathname === "/api/pregames-260/shadow-ledger"');
  const nextRoute = source.indexOf('if (url.pathname.startsWith("/api/"))', legacyStart);
  assert.notEqual(legacyStart, -1);
  assert.notEqual(nextRoute, -1);
  const legacyRoute = source.slice(legacyStart, nextRoute);
  assert.doesNotMatch(legacyRoute, /getPregames260Mode|getPregames260DurableService|PREGAMES_260_SHADOW_LEDGER_PG/);
});
