"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeCrossFeedTeamName } = require("./cross-feed-team-name");

test("normalizes numbered FC prefixes for ESPN and SportScore cross-feed matching", () => {
  assert.equal(normalizeCrossFeedTeamName("1. FC Magdeburg"), "magdeburg");
  assert.equal(normalizeCrossFeedTeamName("1. FC Nürnberg"), "nurnberg");
});

test("keeps ordinary club identity and accent normalization", () => {
  assert.equal(normalizeCrossFeedTeamName("Çorum FK"), "corum");
  assert.equal(normalizeCrossFeedTeamName("Amed FC"), "amed");
});


test("keeps women's team identity distinct for ESPN and SportScore cross-feed matching", () => {
  assert.notEqual(normalizeCrossFeedTeamName("Arsenal Women"), normalizeCrossFeedTeamName("Arsenal"));
  assert.equal(normalizeCrossFeedTeamName("Arsenal Ladies"), normalizeCrossFeedTeamName("Arsenal Women"));
});
