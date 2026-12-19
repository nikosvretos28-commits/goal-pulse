"use strict";

const CACHE_TTL_MS = 60_000;
const ERROR_RETRY_MS = 15_000;
const TIME_TOLERANCE_MS = 5 * 60_000;

function normalize(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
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

function isRealOdds(odds) {
  return Boolean(odds && odds.available === true && odds.source === "OddsPapi" &&
    Array.isArray(odds.quotes) && odds.quotes.length > 0 &&
    (odds.updatedAt || odds.quotes.some(q => q.changedAt || q.bookmakerChangedAt)) &&
    odds.quotes.some(q => q.bookmaker && Number.isFinite(Number(q.price)) && Number(q.price) > 1));
}

function createOddsMatcher({
  clock = () => Date.now(),
  cacheTtlMs = CACHE_TTL_MS,
  errorRetryMs = ERROR_RETRY_MS
} = {}) {
  const cache = new Map();
  const pending = new Map();
  const queue = [];
  const idleWaiters = [];
  let workerRunning = false;

  function notifyIdle() {
    if (workerRunning || queue.length) return;
    for (const resolve of idleWaiters.splice(0)) resolve();
  }

  async function drainQueue() {
    if (workerRunning) return;
    workerRunning = true;
    try {
      while (queue.length) {
        const job = queue.shift();
        try {
          const odds = await job.fetchOdds(job.fixtureId);
          const value = isRealOdds(odds)
            ? { status: "available", fixtureId: job.fixtureId, odds }
            : { status: "unavailable", fixtureId: job.fixtureId, reason: odds?.reason || "no_active_bookmaker_quotes" };
          cache.set(job.fixtureId, { at: clock(), expiresAt: clock() + cacheTtlMs, value });
        } catch (error) {
          const retryAfterMs = Number(error?.retryAfterMs);
          const retryMs = Number.isFinite(retryAfterMs) && retryAfterMs > 0
            ? Math.min(60 * 60 * 1000, retryAfterMs)
            : errorRetryMs;
          const value = {
            status: "error",
            fixtureId: job.fixtureId,
            reason: error?.code || (error?.status ? "provider_http_error" : "network_error"),
            retryAt: new Date(clock() + retryMs).toISOString()
          };
          cache.set(job.fixtureId, { at: clock(), expiresAt: clock() + retryMs, value });
        } finally {
          pending.delete(job.fixtureId);
        }
      }
    } finally {
      workerRunning = false;
      notifyIdle();
      if (queue.length) void drainQueue();
    }
  }

  function getStatus(central, fixtures, fetchOdds) {
    const fixture = matchFixture(central, fixtures);
    if (!fixture || !fixture.fixtureId || typeof fetchOdds !== "function") {
      return { status: "unavailable", reason: "fixture_not_matched" };
    }
    const key = String(fixture.fixtureId);
    const cached = cache.get(key);
    if (cached && clock() < cached.expiresAt) return cached.value;
    if (cached) cache.delete(key);
    if (pending.has(key)) return { status: "pending", fixtureId: key, reason: "queued" };

    pending.set(key, true);
    queue.push({ fixtureId: key, fetchOdds });
    if (!workerRunning) void drainQueue();
    return { status: "pending", fixtureId: key, reason: "queued" };
  }

  function waitForIdle() {
    if (!workerRunning && !queue.length) return Promise.resolve();
    return new Promise(resolve => idleWaiters.push(resolve));
  }

  return Object.freeze({
    getStatus,
    waitForIdle,
    get queueSize() { return queue.length; },
    get pendingCount() { return pending.size; }
  });
}

let legacyMatcher;
async function getOddsForMatch(central, fixtures, fetchOdds) {
  if (!legacyMatcher) legacyMatcher = createOddsMatcher();
  const state = legacyMatcher.getStatus(central, fixtures, fetchOdds);
  if (state.status !== "pending") return state.status === "available" ? state.odds : null;
  await legacyMatcher.waitForIdle();
  const settled = legacyMatcher.getStatus(central, fixtures, fetchOdds);
  return settled.status === "available" ? settled.odds : null;
}

module.exports = { createOddsMatcher, matchFixture, normalize, isRealOdds, getOddsForMatch };
