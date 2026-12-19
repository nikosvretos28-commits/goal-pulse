"use strict";

const CACHE_TTL_MS = 60_000;
const TIME_TOLERANCE_MS = 5 * 60_000;
const MAX_REQ_PER_MIN = 10;
const cache = new Map();
const rateWindow = [];

function normalize(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
}

function rateOk(now = Date.now()) {
  while (rateWindow.length && now - rateWindow[0] >= 60_000) rateWindow.shift();
  if (rateWindow.length >= MAX_REQ_PER_MIN) return false;
  rateWindow.push(now);
  return true;
}

function matchFixture(central, fixtures) {
  if (!central || !Array.isArray(fixtures)) return null;
  const kickoff = Number(central.kickoff);
  if (!Number.isFinite(kickoff)) return null;
  const home = normalize(central.home), away = normalize(central.away), league = normalize(central.league);
  if (!home || !away || !league) return null;
  const candidates = fixtures.filter(fixture => {
    const fixtureKickoff = Date.parse(fixture.startTime);
    return normalize(fixture.home) === home &&
      normalize(fixture.away) === away &&
      normalize(fixture.league) === league &&
      Number.isFinite(fixtureKickoff) &&
      Math.abs(fixtureKickoff - kickoff) <= TIME_TOLERANCE_MS;
  });
  return candidates.length === 1 ? candidates[0] : null;
}

async function getOddsForMatch(central, fixtures, fetchOdds) {
  const fixture = matchFixture(central, fixtures);
  if (!fixture || typeof fetchOdds !== "function" || !fixture.fixtureId) return null;

  const key = String(fixture.fixtureId);
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.odds;
  if (!rateOk(now)) return null;

  try {
    const odds = await fetchOdds(key);
    // OddsPapi returns quote arrays, not home/draw/away scalar fields.
    // Only cache an explicitly available, timestamped, real bookmaker response.
    if (!odds || odds.available !== true || odds.source !== "OddsPapi" ||
        !Array.isArray(odds.quotes) || odds.quotes.length === 0 ||
        !(odds.updatedAt || odds.quotes.some(q => q.changedAt || q.bookmakerChangedAt)) ||
        !odds.quotes.some(q => q.bookmaker && Number.isFinite(Number(q.price)) && Number(q.price) > 1)) return null;
    cache.set(key, { odds, at: now });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return odds;
  } catch {
    return null;
  }
}

module.exports = { matchFixture, getOddsForMatch, normalize };
