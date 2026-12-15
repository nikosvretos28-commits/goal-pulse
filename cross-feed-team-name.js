"use strict";

function normalizeCrossFeedTeamName(value) {
  return String(value || "").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^\s*\d+\.?\s+/, "")
    .replace(/\b(women|woman|ladies|female)\b/g, " women ")
    .replace(/\b(fc|cf|sc|afc|fk|kf|club|football|soccer|the)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

module.exports = { normalizeCrossFeedTeamName };
