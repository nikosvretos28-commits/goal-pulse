"use strict";

function normalizeCrossFeedTeamName(value) {
  return String(value || "").normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase()
    .replace(/\\b(fc|cf|sc|afc|club|football|soccer|the)\\b/g, " ")
    .replace(/^\\d+\\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

module.exports = { normalizeCrossFeedTeamName };
