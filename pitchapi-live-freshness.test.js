"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { isPitchLiveDataFresh } = require("./pitchapi-live-freshness");

test("PitchAPI freshness requires a finite non-negative age no greater than 60 seconds", () => {
  for (const age of [0, 1, 60, "0", "12.5", "60"]) assert.equal(isPitchLiveDataFresh(age), true, String(age));
  for (const age of [undefined, null, "", " ", "NaN", "old", NaN, Infinity, -Infinity, -1, "-1", 60.01, "61", {}, []]) {
    assert.equal(isPitchLiveDataFresh(age), false, String(age));
  }
});