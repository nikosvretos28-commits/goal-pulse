"use strict";

// The historical result lookup is limited to one provider request per scan.
// This planner decides which (date, team) key gets that request, so that every
// pending alert is eventually checked against both teams and adjacent dates.

const DATE_OFFSETS = [0, -1, 1];

function shiftDate(isoDate, offset) {
  const time = Date.parse(isoDate + "T00:00:00Z");
  return Number.isFinite(time) ? new Date(time + offset * 86400000).toISOString().slice(0, 10) : "";
}

function lookupKeys(needs, today) {
  const keys = [];
  const seen = new Set();
  for (const offset of DATE_OFFSETS) {
    for (const need of needs) {
      const date = shiftDate(need.date, offset);
      if (!date || date > today) continue;
      for (const slug of need.teamSlugs) {
        const key = date + "|" + slug;
        if (!slug || seen.has(key)) continue;
        seen.add(key);
        keys.push(key);
      }
    }
  }
  return keys;
}

// needs: [{ date: "YYYY-MM-DD", teamSlugs: [home, away] }] in priority order.
// attempts: Map of key -> last request time, owned by the caller across scans.
// Never-attempted keys go first, then the one attempted longest ago.
function pickSettlementLookup({ needs, today, attempts, isCached = () => false }) {
  const keys = lookupKeys(Array.isArray(needs) ? needs : [], today);
  const wanted = new Set(keys);
  for (const key of attempts.keys()) if (!wanted.has(key)) attempts.delete(key);
  let picked = null;
  for (const key of keys) {
    if (isCached(key)) continue;
    const at = attempts.get(key) || 0;
    if (!picked || at < picked.at) picked = { key, at };
    if (at === 0) break;
  }
  return picked ? picked.key : null;
}

module.exports = { pickSettlementLookup };
