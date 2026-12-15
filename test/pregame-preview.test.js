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

  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const allowlist = server.match(/const ALLOWED_ORIGINS = new Set\\(\\[([\\s\\S]*?)\\]\\);/);
  assert.ok(allowlist, "expected the trusted origin allowlist");
  assert.doesNotMatch(allowlist[1], /goalmatrix-pregame-preview\\.onrender\\.com/,
    "Pregame preview must not be trusted for arbitrary POST/admin requests");
  assert.match(server, /isPregamePreviewRead[\\s\\S]*?\\[\\"GET\\", \\"OPTIONS\\"\\][\\s\\S]*?\\[\\"\\/api\\/scoreboard\\", \\"\\/api\\/competition-history\\"\\]/,
    "Pregame preview must be limited to read-only scoreboard/history CORS");
});
