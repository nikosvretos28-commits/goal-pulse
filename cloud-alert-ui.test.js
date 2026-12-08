"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("Matrix Alert dashboard script parses and includes its top button, history and settlement export UI", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const start = html.indexOf("function matrixAlertEscape");
  const end = html.indexOf("function alertHistoryKey", start);
  assert.ok(start >= 0, "Cloud Alert dashboard renderer must exist");
  assert.ok(end > start, "Cloud Alert dashboard renderer must have a bounded source block");
  const source = html.slice(start, end);
  assert.doesNotThrow(() => new vm.Script(source, { filename: "index.html:matrix-alert" }));
  assert.match(html, /id="matrixAlertSettlementHistory"/);
  assert.match(html, /\/api\/matrix-alert\/settlements\?limit=100/);
  assert.match(html, /\/api\/matrix-alert\/settlements\/export\.csv/);
  assert.match(html, /id="matrixAlertToggle"/);
  assert.match(html, /🧮 MATRIX ALERT/);
  assert.match(html, /MATRIX ALERT · LIVE SOT SIGNALS/);
  assert.match(html, /20 συνολικά SOT πριν από το 70ό λεπτό/);
  assert.match(html, /ΑΝΑΝΕΩΣΗ MATRIX ALERT/);
  assert.match(html, /id="cloudAlertToggle"/);
  assert.match(html, /GOALMATRIX · CLOUD ALERT/);
  assert.match(html, /EARLY 1H.*SUSTAINED 1H.*SUSTAINED-B 2H.*DUAL-A 2H/);
  assert.match(html, /shadow mode/);
});
