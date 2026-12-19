"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { getPregames260Mode } = require("../pregames-260-runtime-gate");

test("runtime flag defaults OFF when missing or empty", () => {
  assert.equal(getPregames260Mode({}), "OFF");
  assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: "" }), "OFF");
  assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: "   " }), "OFF");
});

test("false, off and zero remain OFF", () => {
  for (const value of ["false", "FALSE", "off", "OFF", "0", "disabled", "no"]) {
    assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: value }), "OFF", value);
  }
});

test("shadow selects parallel-write mode and on/true select full mode", () => {
  assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: "shadow" }), "SHADOW");
  assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: "on" }), "ON");
  assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: "true" }), "ON");
});

test("unknown flag values fail closed", () => {
  assert.equal(getPregames260Mode({ PREGAMES_260_SHADOW_LEDGER_PG: "enabled-ish" }), "OFF");
});

test("canonical PostgreSQL flag is isolated from the legacy JSONL ledger", () => {
  const gateSource = fs.readFileSync(path.join(__dirname, "..", "pregames-260-runtime-gate.js"), "utf8");
  const serverSource = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(gateSource, /PREGAMES_260_SHADOW_LEDGER_PG/);
  assert.doesNotMatch(gateSource, /SHADOW_LEDGER_ENABLED/);
  const routeStart = serverSource.indexOf('if (url.pathname === "/api/pregames-260/shadow-ledger"');
  assert.notEqual(routeStart, -1);
  const legacyRouteHead = serverSource.slice(routeStart, routeStart + 500);
  assert.doesNotMatch(legacyRouteHead, /getPregames260Mode/);
});
test("server request path delegates to a read-only readiness factory; migration stays out of request handling", () => {
  const serverSource = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const factorySource = fs.readFileSync(path.join(__dirname, "..", "pregames-260-durable-service-factory.js"), "utf8");
  assert.doesNotMatch(serverSource, /readFileSync\([^\n]*pregames_260_shadow_ledger\.sql/);
  assert.doesNotMatch(serverSource, /query\(migrationSql\)/);
  assert.doesNotMatch(serverSource, /\.migrate\(/);
  assert.match(serverSource, /createPregames260DurableServiceFactory/);
  assert.match(factorySource, /SELECT to_regclass/);
  assert.doesNotMatch(factorySource, /CREATE\s+(SCHEMA|TABLE)|ALTER\s+TABLE|DROP\s+TABLE/i);
});

test("migration CLI requires explicit confirmation and staging target", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "scripts", "migrate-pregames-260-shadow-ledger.js"), "utf8");
  assert.match(source, /SHADOW_LEDGER_MIGRATE !== "confirm"/);
  assert.match(source, /SHADOW_LEDGER_TARGET !== "staging"/);
});
