"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { getPregames260Mode } = require("../pregames-260-runtime-gate");

test("runtime flag defaults OFF when missing or empty", () => {
  assert.equal(getPregames260Mode({}), "OFF");
  assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: "" }), "OFF");
  assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: "   " }), "OFF");
});

test("false, off and zero remain OFF", () => {
  for (const value of ["false", "FALSE", "off", "OFF", "0", "disabled", "no"]) {
    assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: value }), "OFF", value);
  }
});

test("shadow selects parallel-write mode and on/true select full mode", () => {
  assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: "shadow" }), "SHADOW");
  assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: "on" }), "ON");
  assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: "true" }), "ON");
});

test("unknown flag values fail closed", () => {
  assert.equal(getPregames260Mode({ SHADOW_LEDGER_ENABLED: "enabled-ish" }), "OFF");
});

test("server request path contains no migration DDL or migration invocation", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.doesNotMatch(source, /readFileSync\([^\n]*pregames_260_shadow_ledger\.sql/);
  assert.doesNotMatch(source, /query\(migrationSql\)/);
  assert.doesNotMatch(source, /\.migrate\(/);
  assert.match(source, /getPregames260Mode\(\)/);
  assert.match(source, /to_regclass\('shadow_ledger\.pregames_260_shadow_ledger'\)/);
});

test("migration CLI requires explicit confirmation and staging target", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "scripts", "migrate-pregames-260-shadow-ledger.js"), "utf8");
  assert.match(source, /SHADOW_LEDGER_MIGRATE !== "confirm"/);
  assert.match(source, /SHADOW_LEDGER_TARGET !== "staging"/);
});
