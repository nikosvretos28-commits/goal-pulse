"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

function loadHelper() {
  const start = server.indexOf("function publicSeasonUsage(");
  assert.ok(start >= 0, "publicSeasonUsage must exist");
  const end = server.indexOf("\n}\n", start) + 3;
  return new Function(server.slice(start, end) + "; return publicSeasonUsage;")();
}

test("public proposals expose only validated per-season counts", () => {
  const publicSeasonUsage = loadHelper();
  assert.deepEqual(publicSeasonUsage({ seasonUsage: { current: 5, previous: 3 } }), { current: 5, previous: 3 });
  assert.deepEqual(publicSeasonUsage({ seasonUsage: { current: 12, previous: 0 } }), { current: 12, previous: 0 });
  assert.equal(publicSeasonUsage(null), null);
  assert.equal(publicSeasonUsage({}), null);
  assert.equal(publicSeasonUsage({ seasonUsage: { current: "x", previous: 1 } }), null);
  assert.equal(publicSeasonUsage({ seasonUsage: { current: -1, previous: 1 } }), null);
  assert.equal(publicSeasonUsage({ seasonUsage: { current: 1.5, previous: 1 } }), null);
  assert.ok(server.includes("season_usage: publicSeasonUsage(row.evidence)"), "API must include season_usage");
});

test("stored proposal card shows current and previous season result counts, no criteria changed", () => {
  assert.ok(html.includes("persistedProposal.season_usage"));
  assert.ok(html.includes("από την τρέχουσα σεζόν +"));
  assert.ok(html.includes("από την προηγούμενη"));
  const domain = require("../preview/pregame/pregame-domain");
  assert.equal(domain.MIN_SAMPLE, 6);
  assert.equal(domain.MIN_SUPPORT, 0.7);
});
