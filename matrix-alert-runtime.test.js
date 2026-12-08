"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createMatrixAlertRuntime } = require("./matrix-alert-runtime");

test("Matrix Alert push path is locked by default before touching database or push delivery", async () => {
  const runtime = createMatrixAlertRuntime({
    getPool() { throw new Error("database must not be accessed while activation is locked"); },
    async sendPush() { throw new Error("push delivery must never be called while activation is locked"); }
  });
  const result = await runtime.processCandidate({
    matchId: "fixture-1", period: "1H", triggers: ["EARLY_1H"],
    minute: 30, home: "Home", away: "Away", homeSot: 3, awaySot: 2,
    scoreHome: 0, scoreAway: 0
  });
  assert.deepEqual(result, { ok: true, pushed: false, reason: "matrix_alert_activation_locked" });
});

test("Matrix Alert TEST Push is a delivery-only route and does not invoke candidate or settlement processing", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
  const routeStart = server.indexOf('url.pathname === "/api/matrix-alert/test-push"');
  const routeEnd = server.indexOf('url.pathname === "/api/push/test"', routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = server.slice(routeStart, routeEnd);
  assert.ok(route.includes("pushRequestAllowed(req, res)"));
  assert.ok(route.includes("sendPushToSubscribers("));
  assert.ok(route.includes('channel: "matrix-alert"'));
  assert.ok(!route.includes("processCandidate"));
  assert.ok(!route.includes("recordShadowCandidate"));
  assert.ok(!route.includes("matrixAlertSettlement"));
  assert.ok(!route.includes("INSERT INTO"));
});

test("production server enables Matrix Alert push only for the exact true opt-in value", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
  const scanner = fs.readFileSync(path.join(__dirname, "matrix-alert-scanner.js"), "utf8");
  assert.ok(server.includes('MATRIX_ALERT_PUSH_ENABLED = process.env.MATRIX_ALERT_PUSH_ENABLED === "true"'));
  assert.ok(server.includes("pushEnabled: MATRIX_ALERT_PUSH_ENABLED"));
  assert.ok(scanner.includes("runtime.processCandidate(candidate)"));
  assert.ok(scanner.includes("runtime.recordShadowCandidate(candidate)"));
});

test("Matrix Alert runtime and settlement use an isolated PostgreSQL pool", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
  assert.match(server, /const matrixAlertPool = poolConnectionString && Pool \? new Pool\([\s\S]*?max: 1,[\s\S]*?connectionTimeoutMillis: 10000/);
  assert.ok(server.includes("createMatrixAlertRuntime({ getPool: () => matrixAlertPool"));
  assert.ok(server.includes("createCloudAlertSettlement({ getPool: () => matrixAlertPool"));
});
