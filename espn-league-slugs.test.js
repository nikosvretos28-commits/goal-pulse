"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ESPN_LEAGUE_SLUGS, espnLeagueSlug, isRealYyyymmdd } = require("./espn-league-slugs");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");

test("maps only the verified codes and leaves every other code unchanged", () => {
  assert.deepEqual(Object.keys(ESPN_LEAGUE_SLUGS).sort(), [
    "concacaf.nations", "conmebol.copa_america", "sau.1", "uefa.w.champions", "usa.2"
  ]);
  assert.equal(espnLeagueSlug("sau.1"), "ksa.1");
  assert.equal(espnLeagueSlug("eng.1"), "eng.1");
  assert.equal(espnLeagueSlug("kor.1"), "kor.1");
  assert.equal(espnLeagueSlug("__proto__"), "__proto__");
});

test("every mapped code is still a configured competition", () => {
  const list = server.slice(server.indexOf("const SCOREBOARD_LEAGUES"));
  const configured = list.slice(0, list.indexOf("];"));
  for (const code of Object.keys(ESPN_LEAGUE_SLUGS)) assert.ok(configured.includes('"' + code + '"'), code);
});

test("every ESPN URL in server.js goes through the slug map", () => {
  const raw = server.match(/sports\/soccer\/" \+ (?!espnLeagueSlug\(|encodeURIComponent\(espnLeagueSlug\()[^\n]*/g);
  assert.equal(raw, null);
  // URLs that continue on the next line.
  for (const match of server.matchAll(/sports\/soccer\/" \+\r?\n\s*([^\n]*)/g)) {
    assert.match(match[1], /^encodeURIComponent\(espnLeagueSlug\(/);
  }
});

test("impossible dates are rejected before they can disable ESPN leagues", () => {
  assert.equal(isRealYyyymmdd("20261213"), true);
  assert.equal(isRealYyyymmdd("20280229"), true);
  for (const value of ["20261399", "20260230", "20260229", "00000000", "2026121", "abcdefgh", ""]) {
    assert.equal(isRealYyyymmdd(value), false, value);
  }
  assert.equal((server.match(/if \(!isRealYyyymmdd\(date\)\)/g) || []).length, 2);
});
