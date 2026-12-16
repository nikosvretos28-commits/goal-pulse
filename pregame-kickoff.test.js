"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const domainSource = fs.readFileSync(path.join(__dirname, "preview", "pregame", "pregame-domain.js"), "utf8");

function loadEvaluator() {
  const sandbox = { window: {}, module: { exports: {} } };
  sandbox.self = sandbox.window;
  vm.runInNewContext(domainSource, sandbox);
  return sandbox.window.GoalMatrixPregame || sandbox.module.exports;
}

test("the evaluator rejects a display date such as 16/12 as a kickoff", () => {
  const { evaluateFixture } = loadEvaluator();
  const result = evaluateFixture({ home: "A", away: "B", kickoffAt: "16/12", history: [], historyMeta: {} });
  assert.equal(result.reason, "invalid_fixture_identity_or_kickoff");
});

test("the evaluator accepts the ISO kickoff built from kickoffAt", () => {
  const { evaluateFixture } = loadEvaluator();
  const iso = new Date(Date.UTC(2026, 11, 16, 20, 0)).toISOString();
  const result = evaluateFixture({ home: "A", away: "B", kickoffAt: iso, history: [], historyMeta: {} });
  assert.notEqual(result.reason, "invalid_fixture_identity_or_kickoff");
});

test("the Pregame loader passes the real kickoff and never the display date or an invented time", () => {
  assert.ok(html.includes("new Date(kickoffMs).toISOString()"));
  assert.ok(!html.includes("match.date||dateText+'T23:59:59Z'"));
  assert.ok(/evaluateFixture\(\{home:match\.home\.name,away:match\.away\.name,kickoffAt:kickoff,/.test(html));
});
