"use strict";

(function attachTopTrendsDedupe(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.GoalMatrixTopTrendsDedupe = api;
})(typeof globalThis === "object" ? globalThis : this, function createTopTrendsDedupe() {
  const STATE_PRIORITY = { in: 3, pre: 2, post: 1 };
  const MAX_KICKOFF_DIFFERENCE_MS = 6 * 60 * 60 * 1000;

  function normalizeLabel(value) {
    return String(value || "").normalize("NFD").replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/\b(women|woman|ladies|female)\b/g, " women ")
      .replace(/\b(?:esporte clube|club deportivo|deportivo|football club|fc|cf|sc|afc|ec|club|football|soccer)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }

  function fixtureDate(match, fallbackDate) {
    const date = String(match?.dateISO || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const kickoff = Number(match?.kickoffAt);
    if (Number.isFinite(kickoff) && kickoff > 0) return new Date(kickoff).toISOString().slice(0, 10);
    return String(fallbackDate || "");
  }

  function kickoffTime(match) {
    const value = Number(match?.kickoffAt);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function quality(match) {
    return [
      STATE_PRIORITY[String(match?.state || "")] || 0,
      match?.id ? 1 : 0,
      kickoffTime(match) !== null ? 1 : 0,
      Number(match?.sourceObservedAt) || 0,
      match?.leagueCode ? 1 : 0,
      match?.source && match.source !== "unknown" ? 1 : 0
    ];
  }

  function isBetter(candidate, current) {
    const a = quality(candidate), b = quality(current);
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  }

  function canRepresentSameFixture(a, b) {
    const ak = kickoffTime(a), bk = kickoffTime(b);
    // Without both kick-off timestamps, collapse only an identical provider fixture ID.
    // Different IDs with missing times are ambiguous and must remain visible.
    if (ak === null || bk === null) {
      return Boolean(a?.id && b?.id && String(a.id) === String(b.id));
    }
    return Math.abs(ak - bk) <= MAX_KICKOFF_DIFFERENCE_MS;
  }

  function dedupeTopTrendFixtures(matches, fallbackDate) {
    const output = [];
    const buckets = new Map();

    for (const match of Array.isArray(matches) ? matches : []) {
      const home = normalizeLabel(match?.home?.name);
      const away = normalizeLabel(match?.away?.name);
      const league = normalizeLabel(match?.league || match?.leagueCode);
      const date = fixtureDate(match, fallbackDate);

      // Incomplete identities are retained; guessing could hide a real fixture.
      if (!home || !away || !league || !date) {
        output.push(match);
        continue;
      }

      // Direction is intentional: reversing home/away is a different fixture identity.
      const key = [date, league, home, away].join("::");
      const indexes = buckets.get(key) || [];
      let duplicateIndex = -1;

      for (const index of indexes) {
        if (canRepresentSameFixture(match, output[index])) {
          duplicateIndex = index;
          break;
        }
      }

      if (duplicateIndex < 0) {
        output.push(match);
        indexes.push(output.length - 1);
        buckets.set(key, indexes);
      } else if (isBetter(match, output[duplicateIndex])) {
        output[duplicateIndex] = match;
      }
    }

    return output;
  }

  return { normalizeLabel, dedupeTopTrendFixtures };
});
