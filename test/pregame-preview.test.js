"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Pregame preview embeds syntactically valid browser scripts and real API wiring", () => {
  const file = path.join(__dirname, "..", "preview", "pregame", "index.html");
  const html = fs.readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)];
  assert.ok(scripts.length > 0, "expected an embedded preview script");
  for (const [, source] of scripts) assert.doesNotThrow(() => new Function(source));
  assert.match(html, /https:\\/\\/goalmatrix-live\\.onrender\\.com/);
  assert.match(html, /\\/api\\/scoreboard\\?date=/);
  assert.match(html, /\\/api\\/competition-history\\?league=/);
  for (const market of ["Over 1.5", "Over 2.5", "Over 0.5 · 1ο ημίχρονο", "Goal-Goal"]) {
    assert.ok(html.includes(market), "missing allowed market: " + market);
  }
  assert.match(html, /0 ενεργές προτάσεις/);
});
