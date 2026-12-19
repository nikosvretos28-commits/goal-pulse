const http = require("node:http");
const webpush = require("web-push");
const { createCloudAlertScanner } = require("./cloud-alert-scanner");
const { createMatrixAlertScanner } = require("./matrix-alert-scanner");
const { buildMatrixAlertTestPushPayload } = require("./matrix-alert-test-push");
const { createCloudAlertRuntime } = require("./cloud-alert-runtime");
const { createMatrixAlertRuntime } = require("./matrix-alert-runtime");
const { createCloudAlertSettlement } = require("./cloud-alert-settlement");
const { createMatrixAlertSettlement } = require("./matrix-alert-settlement");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");
const { PENDING_OUTCOME_SQL_VALUES } = require("./settlement-status");
const { getPeriodSettlementScore, extractEspnSummarySettlement, extractSportScoreSummarySettlement, parseOverLine, gradeOverMarket, canSettleOverWithoutStartScore, normalizeFixtureName, getProviderFixtureId, findUniqueCompletedFixture, rotateSettlementRows, prioritizeSettlementRows } = require("./settlement");
const { REPAIR: MANUAL_SETTLEMENT_REPAIR, buildManualFirstHalfSettlement } = require("./manual-settlement");
const { normalizeLiveMinute, getLiveMinuteNumber } = require("./live-minute");
const { isLiveEvent } = require("./live-state");
const { extractSoccerDataLiveStats, applySoccerDataLiveStats, normalizeSoccerDataTeamName, hasMissingSoccerDataStats, shouldRefreshSoccerDataStatsCache, selectNextSoccerDataFixture } = require("./soccer-data-live-stats");
const { createDailyRequestBudget } = require("./daily-request-budget");
const { validateRollingSot, confirmSotSignal, readExactSotStat } = require("./sot-integrity");
const { parseSportScoreSot, getSportScoreSotPriority, getSportScoreSotRefreshIntervalMs, getSportScoreAdaptiveRefreshScale, getSportScoreAdaptiveRefreshIntervalMs, sortSportScoreRefreshCandidates, shouldRefreshSportScoreDetail, getSportScore429CooldownMs, getSportScore429Diagnostic, normalizeSportScoreTeam } = require("./sportscore-sot");
const { createFairRequestScheduler } = require("./sportscore-request-scheduler");
const { normalizeCrossFeedTeamName } = require("./cross-feed-team-name");
const { findUniqueEspnLiveCandidate } = require("./espn-live-match");
const { findPitchApiFixtureCandidates, normalizePitchApiTeamName, getPitchApiFixtureOrientation, findPitchApiLeagueCandidates, findPitchApiLeaguesByCountry } = require("./pitchapi-fixture-match");
const { extractSportScoreCompetitionMetadata } = require("./sportscore-live-match");
const { isAiMinuteEligible, isCumulativeSotMinute, isFirstHalfSotMinute, isFirstHalfEightSotMinute } = require("./ai-minute-window");
const { createLimiter, isHistoryLeagueSupported, fetchCompetitionHistoryWindow, formatEspnMonth, fetchPitchLeagueDirectoryForCode, findPitchLeagueByDynamicCode, formatDynamicPitchLeagueCode } = require("./competition-history");
const { createCompetitionHistoryStore } = require("./competition-history-store");
const { buildPreMatchMatchupContext, seasonBoundsForLeague, seasonEventFilterForLeague, scorePreMatchMatchupContext } = require("./pre-match-intelligence");
const { createPregameStore } = require("./pregame-store");
const { createPregameRuntime, summarizeEvaluations } = require("./pregame-runtime");
const { gateDecision } = require("./pregames-260-gatekeeper");
const { evaluateFamily } = require("./pregames-260-evaluators");
const { createLedger } = require("./pregames-260-ledger");
const { createPregames260LedgerPg } = require("./pregames-260-ledger-pg");
const { createAuditWriter } = require("./pregames-260-audit-jsonl");
const { createShadowLedgerService } = require("./pregames-260-ledger-service");
const { getPregames260Mode } = require("./pregames-260-runtime-gate");
const { createPregames260DurableServiceFactory } = require("./pregames-260-durable-service-factory");
const { getMarketPolicy, VERSION: PREGAMES_260_VERSION } = require("./pregames-260-registry");
const { createPregameOddsPapiClient } = require("./pregames-260-oddspapi");
const { calculatePowerRankingScore, calculateAutonomousPowerRankingScore, confirmAutonomousPowerRankingObservation, isPowerRankingMinuteEligible, shouldEmitAutonomousPowerRankingAlert } = require("./power-ranking-trigger");
const { evaluatePressureHunter } = require("./pressure-hunter");
const { evaluateGptGoalIntelligence } = require("./gpt-goal-intelligence");
const { createPreScanTracker } = require("./pre-scan-intelligence");
const { settlePressureHunterRecord } = require("./pressure-hunter-settlement");
const { buildUniversalSettlementQueue } = require("./universal-settlement-queue");
const { pickSettlementLookup } = require("./settlement-lookup-planner");
const { validateTriggerAudit, buildTriggerAuditReversal } = require("./trigger-activation-audit");
const { validateLedgerEvent, validateLedgerTransition, reduceLedgerEvents } = require("./universal-settlement-ledger");
const { validateEvidence, resolveAlertSettlement, resolveGoalAfterSignal } = require("./universal-settlement");
const { buildSettledAlertPayloadPatch } = require("./settlement-history-sync");
const { isVerifiedSecondHalfMieRecord } = require("./mie-alert-verification");
const { buildIndependentAiTriggers, sotTriggerConfirmationKey } = require("./ai-trigger-isolation");
const { summarizeEliteDataAudit } = require("./elite-data-audit");
const { buildFiveBotDailyReport } = require("./elite-five-bots");
const { addRollingTrends } = require("./rolling-trend-history");
const { buildLiveIntelligenceAnalysis, buildShotDerivedMinuteWindow, sumAvailableTeamMetric } = require("./live-intelligence");
const { createLiveIntelligenceRuntime } = require("./live-intelligence-runtime");
const { createSharedLiveMetricsCoordinator } = require("./shared-live-metrics-coordinator");
const { extractGoalApiLiveFixtures, extractGoalApiFixtureStats, describeGoalApiFixtureStatsPayload, matchGoalApiFixture, isGoalApiStatsCacheFresh, setGoalApiStatsCacheEntry, countGoalApiStatsCached, applyGoalApiFixtureStats, getGoalApiRetryDelayMs } = require("./goal-api-live-stats");
const { matchSportApiFixture, extractSportApiFixtureStats, applySportApiFixtureStats, isSportApiStatsCacheFresh, isSportApiStatsCacheEntryFresh } = require("./sportapi-live-stats");
const { getScoreboardCacheTtl } = require("./scoreboard-cache-policy");
const { parsePitchLiveStat, fillPitchLiveStatIfMissing } = require("./pitchapi-live-stat-parser");
const { isPitchLivePayloadFresh } = require("./pitchapi-live-freshness");
const { espnLeagueSlug, isRealYyyymmdd } = require("./espn-league-slugs");
let Pool = null;
try { ({ Pool } = require("pg")); } catch {}

const PORT = Number(process.env.PORT || 3000);
const ISOLATED_TEST_BOOT = process.env.NODE_ENV === "test" && process.env.PREGAMES_260_TEST_MODE === "1";
// One-time, bounded ESPN stat-shape diagnostic; logs labels/values only, never full payloads.
let espnRawStatsShapeLogged = false;
const ROOT = __dirname;
const API_BASE = "https://api.pitchapi.dev";
// Keep SportScore-to-PitchAPI live fallback calls comfortably below PitchAPI live endpoint limits.
const pitchApiSportScoreFallbackRequestTimes = [];
const PRE_MATCH_OVER_LINES = Object.freeze(["0.5","1.5","2.5","3.5","4.5","5.5","6.5"]);
const PREGAMES_260_LEDGER_PATH = path.join(ROOT, "data", "pregames-260-shadow-ledger.jsonl");
const pregames260Store = {
  async append(row) {
    const rows = await this.list({ limit: 5000 });
    if (row.decisionId && rows.some(item => item.decisionId === row.decisionId)) {
      const error = new Error("Duplicate PRE-GAMES 2.60+ decision");
      error.code = "duplicate_decision";
      throw error;
    }
    await fs.promises.mkdir(path.dirname(PREGAMES_260_LEDGER_PATH), { recursive: true });
    await fs.promises.appendFile(PREGAMES_260_LEDGER_PATH, JSON.stringify(row) + "\n", { encoding: "utf8", mode: 0o600 });
    return row;
  },
  async list({ limit = 100 } = {}) {
    let raw = "";
    try { raw = await fs.promises.readFile(PREGAMES_260_LEDGER_PATH, "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    return raw.split("\n").filter(Boolean).map(line => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean).slice(-Math.max(1, Math.min(5000, Number(limit) || 100)));
  }
};
const pregames260Ledger = createLedger({ store: pregames260Store });


// SportAPI is a strictly supplemental, budget-capped canary for cumulative live stats.
// Free-plan guardrail: one fixture-list request per 10 minutes and at most one
// per-fixture stats request globally every 5 minutes (~432 requests/day at most).
const SPORTAPI_API_KEY = process.env.SPORTAPI_API_KEY || "";
// Soccer Data free-tier canary: 40/day hard cap. Refresh the live-only
// catalogue every two hours (12/day), leaving up to 28 stats calls/day.
const SOCCER_DATA_DAILY_REQUEST_LIMIT = 40;
const GOAL_API_DAILY_REQUEST_LIMIT = 300;
const GOAL_API_CATALOG_REFRESH_MS = 60 * 60 * 1000;
const GOAL_API_EMPTY_CATALOG_RETRY_MS = 15 * 60 * 1000;
const GOAL_API_STATS_CACHE_MS = 3 * 60 * 1000;
const GOAL_API_STATS_REQUEST_GAP_MS = 3 * 60 * 1000;
let goalApiLiveCatalog = { at: 0, rows: [] };
let goalApiLastDateFallbackAt = 0;
const goalApiLiveStatsCache = new Map();
let goalApiLastStatsRequestAt = 0;
let goalApiLastStatsFixtureId = "";
let goalApiBackoffUntil = 0;
let goalApiConsecutiveFailures = 0;

const SOCCER_DATA_CATALOG_REFRESH_MS = 2 * 60 * 60 * 1000;
const SOCCER_DATA_CATALOG_EMPTY_RETRY_MS = 15 * 60 * 1000;
const SOCCER_DATA_STATS_REQUEST_GAP_MS = 20 * 60 * 1000;
const SOCCER_DATA_STATS_CACHE_MS = 10 * 60 * 1000;
let soccerDataLastStatsFixtureId = "";
let soccerDataFixtureCatalog = { at: 0, date: "", rows: [] };
const soccerDataFixtureStatsCache = new Map();
let soccerDataLastStatsRequestAt = 0;
let soccerDataBudget = { day: "", requests: 0 };
const sportApiDateFixturesCache = new Map();
const sportApiFixtureStatsCache = new Map();
const sportApiIsraelLeagueFixturesCache = new Map();
const SPORTAPI_ISRAEL_LEAGUE_CACHE_MS = 60 * 60 * 1000;
let sportApiLastStatsRequestAt = 0;
const SPORTAPI_FIXTURE_CACHE_MS = 10 * 60 * 1000;
const SPORTAPI_STATS_REFRESH_MS = 5 * 60 * 1000;
const SPORTAPI_STATS_REQUEST_GAP_MS = 5 * 60 * 1000;

// Normalize common football API response envelopes. Several providers wrap the
// fixture array in data.matches/data.fixtures rather than returning data as an array.
function extractFixtureArray(body) {
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== "object") return [];
  const direct = [body.matches, body.fixtures, body.events, body.results, body.items, body.data];
  for (const value of direct) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") {
      for (const key of ["matches", "fixtures", "events", "results", "items", "data"]) {
        if (Array.isArray(value[key])) return value[key];
      }
    }
  }
  return [];
}

// Reuse one verified SportScore live catalogue across scoreboard and live-metrics.
// The fixtures endpoint can return an empty live list while the documented widget
// matches endpoint still exposes live fixtures. Fall back only when fixtures is empty.
const sportScoreLiveFixtureCatalogCache = { at: 0, date: "", result: null };
// Concurrent AI/VIP, HI Activity, and push scans for the same date share one
// upstream catalogue request instead of racing past the 45-second result cache.
const sportScoreLiveFixtureCatalogInflight = new Map();
async function fetchSportScoreLiveFixtureCatalog(isoDate) {
  const cacheKey = String(isoDate || "");
  const now = Date.now();
  const cached = sportScoreLiveFixtureCatalogCache.result;
  if (cached && sportScoreLiveFixtureCatalogCache.date === cacheKey &&
      now - sportScoreLiveFixtureCatalogCache.at < 60000) return cached;
  if (sportScoreLiveFixtureCatalogInflight.has(cacheKey)) {
    return sportScoreLiveFixtureCatalogInflight.get(cacheKey);
  }

  const request = (async () => {
  let primaryResult = { ok: false, status: 0, payload: null, source: "fixtures", count: 0 };
  let primaryRows = [];
  const primaryStartedAt = Date.now();
  try {
    const response = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" +
      encodeURIComponent(isoDate) + "&status=live&limit=200&src=goalmatrix", {
      headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(9000)
    });
    if (response.ok) {
      const payload = await response.json();
      primaryRows = extractFixtureArray(payload);
      primaryResult = { ok: true, status: response.status, payload, source: "fixtures", count: primaryRows.length, durationMs: Date.now() - primaryStartedAt };
    } else {
      primaryResult = { ok: false, status: response.status, payload: null, source: "fixtures", count: 0, durationMs: Date.now() - primaryStartedAt };
    }
  } catch (error) {
    const message = error.message || "request failed";
    primaryResult = { ok: false, status: 0, payload: null, source: "fixtures", count: 0, durationMs: Date.now() - primaryStartedAt, error: message, errorName: error.name || "Error", timedOut: error.name === "TimeoutError" || /timeout|abort/i.test(message) };
  }

  let fallbackResult = { ok: false, status: 0, payload: null, source: "widget-matches", count: 0 };
  let fallbackRows = [];
  const fallbackStartedAt = Date.now();
  try {
    // Query the secondary feed even when the primary feed is non-empty:
    // either endpoint may return only a partial live catalogue.
    const response = await fetch("https://sportscore.com/api/widget/matches/?sport=football&limit=50&src=goalmatrix", {
      headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(9000)
    });
    if (response.ok) {
      const payload = await response.json();
      fallbackRows = extractFixtureArray(payload);
      fallbackResult = { ok: true, status: response.status, payload, source: "widget-matches", count: fallbackRows.length, durationMs: Date.now() - fallbackStartedAt };
    } else {
      fallbackResult = { ok: false, status: response.status, payload: null, source: "widget-matches", count: 0, durationMs: Date.now() - fallbackStartedAt };
    }
  } catch (error) {
    const message = error.message || "request failed";
    fallbackResult = { ok: false, status: 0, payload: null, source: "widget-matches", count: 0, durationMs: Date.now() - fallbackStartedAt, error: message, errorName: error.name || "Error", timedOut: error.name === "TimeoutError" || /timeout|abort/i.test(message) };
  }

  const normalizeTeam = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
  const fixtureKey = fixture => {
    const id = fixture?.id ?? fixture?.fixture_id ?? fixture?.event_id ?? fixture?.slug ?? fixture?.match_slug;
    if (id != null && String(id).trim()) return "id:" + String(id).trim().toLowerCase();
    const home = fixture?.home?.name || fixture?.home_team?.name || fixture?.home_name ||
      (typeof fixture?.home === "string" ? fixture.home : "");
    const away = fixture?.away?.name || fixture?.away_team?.name || fixture?.away_name ||
      (typeof fixture?.away === "string" ? fixture.away : "");
    const pair = normalizeTeam(home) + "||" + normalizeTeam(away);
    return pair === "||" ? "" : "teams:" + pair;
  };
  const mergedRows = [];
  const seen = new Set();
  for (const fixture of [...primaryRows, ...fallbackRows]) {
    const key = fixtureKey(fixture);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    mergedRows.push(fixture);
  }

  const result = {
    ok: primaryResult.ok || fallbackResult.ok,
    status: primaryResult.ok ? primaryResult.status : fallbackResult.status,
    payload: { matches: mergedRows },
    source: "fixtures+widget-matches",
    count: mergedRows.length,
    sources: {
      fixtures: { ok: primaryResult.ok, status: primaryResult.status, count: primaryRows.length, durationMs: primaryResult.durationMs, ...(primaryResult.error ? { error: primaryResult.error, errorName: primaryResult.errorName, timedOut: primaryResult.timedOut } : {}) },
      widgetMatches: { ok: fallbackResult.ok, status: fallbackResult.status, count: fallbackRows.length, durationMs: fallbackResult.durationMs, ...(fallbackResult.error ? { error: fallbackResult.error, errorName: fallbackResult.errorName, timedOut: fallbackResult.timedOut } : {}) }
    }
  };
  sportScoreLiveFixtureCatalogCache.at = Date.now();
  sportScoreLiveFixtureCatalogCache.date = cacheKey;
  sportScoreLiveFixtureCatalogCache.result = result;
  console.log("SportScore combined live fixture catalog:", JSON.stringify({
    fixtures: primaryRows.length, widgetMatches: fallbackRows.length,
    merged: mergedRows.length, ok: result.ok,
    sources: result.sources
  }));
  if (!result.ok) console.warn("SportScore live fixture sources both failed:", JSON.stringify({
    primary: result.sources.fixtures,
    fallback: result.sources.widgetMatches
  }));
  return result;
  })();
  sportScoreLiveFixtureCatalogInflight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    if (sportScoreLiveFixtureCatalogInflight.get(cacheKey) === request) {
      sportScoreLiveFixtureCatalogInflight.delete(cacheKey);
    }
  }
}

const competitionHistoryLimiter = createLimiter(4);

const ESPN_HEADERS = {
  "Accept": "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Referer": "https://www.espn.com/soccer/",
  "Origin": "https://www.espn.com"
};

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "";
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "mailto:nikosvretos28@gmail.com";
const pushSubscriptions = new Map();
const pushRateLimit = new Map();
const PUSH_SCAN_TOKEN = process.env.PUSH_SCAN_TOKEN || require("node:crypto").randomBytes(32).toString("hex");
let pushScanInFlight = false;
const POWER_GAMES_ADMIN_PIN = process.env.POWER_GAMES_ADMIN_PIN || "";
// Temporary preview switch. Disabled by default; when enabled, private read-only panels are accessible without PIN.
const GOALMATRIX_PREVIEW_UNLOCK = process.env.GOALMATRIX_PREVIEW_UNLOCK === "true";
const powerGamesAuthAttempts = new Map();
async function authorizePrivateAdminRequest(req) {
  let body;
  try { body = await readJsonBody(req, 4096); }
  catch { return { ok: false, status: 400, error: "Invalid admin request" }; }
  if (GOALMATRIX_PREVIEW_UNLOCK) return { ok: true, body };
  if (!POWER_GAMES_ADMIN_PIN) return { ok: false, status: 503, error: "Private access is not configured" };
  const ip = String(req.socket?.remoteAddress || "unknown").slice(0, 100);
  const now = Date.now();
  const attempt = powerGamesAuthAttempts.get(ip) || { count: 0, since: now, blockedUntil: 0 };
  if (attempt.blockedUntil > now) return { ok: false, status: 429, error: "Too many attempts" };
  if (now - attempt.since > 10 * 60 * 1000) { attempt.count = 0; attempt.since = now; attempt.blockedUntil = 0; }
  if (String(body.pin || "") !== POWER_GAMES_ADMIN_PIN) {
    attempt.count += 1;
    if (attempt.count >= 8) attempt.blockedUntil = now + 10 * 60 * 1000;
    powerGamesAuthAttempts.set(ip, attempt);
    return { ok: false, status: attempt.blockedUntil > now ? 429 : 401, error: "Invalid admin PIN" };
  }
  powerGamesAuthAttempts.delete(ip);
  return { ok: true, body };
}
const pushScanSnapshots = new Map();
// Each SOT-based AI trigger keeps its own two-sample confirmation state.
const pushScanSotConfirmations = new Map();
const pushScanRedCardSince = new Map();
const historicalTeamResultCache = new Map();
const espnSettlementSummaryCache = new Map();
const espnSettlementSummaryLookupTimes = [];
const ESPN_SETTLEMENT_SUMMARY_RATE_WINDOW_MS = 60 * 1000;
const ESPN_SETTLEMENT_SUMMARY_MAX_REQUESTS_PER_WINDOW = 5;
const ESPN_SETTLEMENT_SUMMARY_CACHE_MS = 24 * 60 * 60 * 1000;

async function fetchEspnSettlementResult(fixture, expected = {}) {
  const leagueCode = String(fixture?.settlementLeagueCode || expected.leagueCode || "").trim();
  const eventId = String(fixture?.settlementFixtureId || expected.eventId || "").trim();
  if (!/^[a-z0-9_-]+(?:\.[a-z0-9_-]+)+$/i.test(leagueCode) || !/^\d+$/.test(eventId)) return null;

  const key = leagueCode + "|" + eventId;
  const now = Date.now();
  const cached = espnSettlementSummaryCache.get(key);
  let summaryResult = cached && now - cached.at < cached.ttlMs ? cached.summary : undefined;

  if (summaryResult === undefined) {
    while (espnSettlementSummaryLookupTimes.length &&
        now - espnSettlementSummaryLookupTimes[0] >= ESPN_SETTLEMENT_SUMMARY_RATE_WINDOW_MS) {
      espnSettlementSummaryLookupTimes.shift();
    }
    if (espnSettlementSummaryLookupTimes.length >= ESPN_SETTLEMENT_SUMMARY_MAX_REQUESTS_PER_WINDOW) return null;
    espnSettlementSummaryLookupTimes.push(now);

    let status = 0;
    try {
      const url = "https://site.api.espn.com/apis/site/v2/sports/soccer/" +
        encodeURIComponent(espnLeagueSlug(leagueCode)) + "/summary?event=" + encodeURIComponent(eventId);
      let response = await fetch(url, {
        headers: ESPN_HEADERS,
        signal: AbortSignal.timeout(9000)
      });
      // Match the scoreboard's existing regional fallback: some Render regions
      // receive HTTP 403 from site.api while the equivalent site.web host works.
      if (response.status === 403 || response.status === 429 || response.status >= 500) {
        const fallbackUrl = "https://site.web.api.espn.com/apis/site/v2/sports/soccer/" +
          encodeURIComponent(espnLeagueSlug(leagueCode)) + "/summary?event=" + encodeURIComponent(eventId);
        response = await fetch(fallbackUrl, {
          headers: ESPN_HEADERS,
          signal: AbortSignal.timeout(9000)
        });
      }
      status = response.status;
      if (!response.ok) throw new Error("ESPN summary HTTP " + response.status);
      const summary = await response.json();
      summaryResult = extractEspnSummarySettlement(summary);
      espnSettlementSummaryCache.set(key, {
        at: Date.now(), summary: summaryResult,
        ttlMs: summaryResult ? ESPN_SETTLEMENT_SUMMARY_CACHE_MS : 15 * 60 * 1000
      });
      if (espnSettlementSummaryCache.size > 2000) {
        espnSettlementSummaryCache.delete(espnSettlementSummaryCache.keys().next().value);
      }
      if (!summaryResult) {
        console.info("[settlement] ESPN summary has no verified completed half-time result:", JSON.stringify({
          leagueCode, eventId, headerAvailable: Boolean(summary?.header),
          competitionCount: Array.isArray(summary?.header?.competitions) ? summary.header.competitions.length : 0
        }));
        return null;
      }
    } catch (error) {
      espnSettlementSummaryCache.set(key, {
        at: Date.now(), summary: null,
        ttlMs: status === 404 ? 60 * 60 * 1000 : 2 * 60 * 1000
      });
      console.warn("[settlement] ESPN historical summary lookup deferred:", JSON.stringify({
        leagueCode, eventId, status: status || null, error: String(error.message || error).slice(0, 140)
      }));
      return null;
    }
  }

  if (!summaryResult) return null;
  const expectedHome = normalizeFixtureName(expected.home);
  const expectedAway = normalizeFixtureName(expected.away);
  if (!expectedHome || !expectedAway ||
      normalizeFixtureName(summaryResult.home) !== expectedHome ||
      normalizeFixtureName(summaryResult.away) !== expectedAway) {
    console.warn("[settlement] ESPN summary rejected because fixture identity did not match:", JSON.stringify({
      leagueCode, eventId, expectedHome: expected.home || null, expectedAway: expected.away || null,
      summaryHome: summaryResult.home, summaryAway: summaryResult.away
    }));
    return null;
  }

  const expectedDate = String(expected.date || "").slice(0, 10);
  const summaryDate = String(summaryResult.date || "").slice(0, 10);
  if (expectedDate && summaryDate) {
    const expectedDay = Date.parse(expectedDate + "T00:00:00Z");
    const summaryDay = Date.parse(summaryDate + "T00:00:00Z");
    if (Number.isFinite(expectedDay) && Number.isFinite(summaryDay) &&
        Math.abs(expectedDay - summaryDay) > 86400000) {
      console.warn("[settlement] ESPN summary rejected because fixture date did not match:", JSON.stringify({
        leagueCode, eventId, expectedDate, summaryDate
      }));
      return null;
    }
  }

  const result = {
    status: "post", statusText: "finished",
    homeScore: summaryResult.homeScore, awayScore: summaryResult.awayScore,
    homeHtScore: summaryResult.homeHtScore, awayHtScore: summaryResult.awayHtScore,
    settlementProvider: "ESPN", settlementFixtureId: eventId,
    settlementFixtureDate: summaryDate || expectedDate,
    settlementLeague: summaryResult.league || leagueCode,
    settlementLeagueCode: leagueCode
  };
  console.info("[settlement] ESPN historical summary supplied verified half-time result:", JSON.stringify({
    leagueCode, eventId, home: summaryResult.home, away: summaryResult.away,
    date: result.settlementFixtureDate, homeHtScore: result.homeHtScore, awayHtScore: result.awayHtScore
  }));
  return result;
}
const sportScoreHistoricalSettlementCache = new Map();
const SPORT_SCORE_HISTORICAL_SETTLEMENT_CACHE_MS = 24 * 60 * 60 * 1000;

async function fetchSportScoreHistoricalSettlement(eventId, expected = {}) {
  const matchId = String(eventId || "").replace(/^sportscore:/i, "").trim();
  if (!/^[a-z0-9]+$/i.test(matchId)) return null;
  const now = Date.now();
  const cached = sportScoreHistoricalSettlementCache.get(matchId);
  let parsed = cached && now - cached.at < cached.ttlMs ? cached.result : undefined;

  if (parsed === undefined) {
    const detail = await fetchSportScoreMatchDetail(matchId, null, "settlement", true);
    if (!detail.ok) {
      if (detail.status === 429) {
        console.info("[settlement] SportScore exact-match lookup deferred by shared 12/60 budget or cooldown:", JSON.stringify({ eventId: matchId, rateLimited: Boolean(detail.rateLimited), cooldown: Boolean(detail.cooldown) }));
      } else {
        console.warn("[settlement] SportScore exact-match detail request failed:", JSON.stringify({ eventId: matchId, status: detail.status || null }));
      }
      if (detail.status === 404) {
        sportScoreHistoricalSettlementCache.set(matchId, { at: Date.now(), result: null, ttlMs: 60 * 60 * 1000 });
      } else if (detail.status !== 429) {
        sportScoreHistoricalSettlementCache.set(matchId, { at: Date.now(), result: null, ttlMs: 2 * 60 * 1000 });
      }
      return null;
    }
    parsed = extractSportScoreSummarySettlement(detail.payload, { requireHalfTime: false });
    sportScoreHistoricalSettlementCache.set(matchId, {
      at: Date.now(), result: parsed,
      ttlMs: parsed && parsed.homeHtScore != null && parsed.awayHtScore != null ? SPORT_SCORE_HISTORICAL_SETTLEMENT_CACHE_MS : 15 * 60 * 1000
    });
    if (sportScoreHistoricalSettlementCache.size > 2000) {
      sportScoreHistoricalSettlementCache.delete(sportScoreHistoricalSettlementCache.keys().next().value);
    }
    if (!parsed) {
      console.info("[settlement] SportScore exact-match detail has no verified completed half-time result:", JSON.stringify({
        eventId: matchId, status: detail.status,
        payloadKeys: detail.payload && typeof detail.payload === "object" ? Object.keys(detail.payload).slice(0, 20) : []
      }));
      return null;
    }
  }

  if (!parsed) return null;
  const requireHalfTime = expected.requireHalfTime !== false;
  if (requireHalfTime && (parsed.homeHtScore == null || parsed.awayHtScore == null)) {
    console.info("[settlement] SportScore exact-match result has no verified half-time score required by this alert:", JSON.stringify({
      eventId: matchId, home: parsed.home, away: parsed.away
    }));
    return null;
  }
  const expectedHome = normalizeFixtureName(expected.home);
  const expectedAway = normalizeFixtureName(expected.away);
  if (!expectedHome || !expectedAway ||
      normalizeFixtureName(parsed.home) !== expectedHome ||
      normalizeFixtureName(parsed.away) !== expectedAway) {
    console.warn("[settlement] SportScore exact-match detail rejected because fixture identity did not match:", JSON.stringify({
      eventId: matchId, expectedHome: expected.home || null, expectedAway: expected.away || null,
      summaryHome: parsed.home, summaryAway: parsed.away
    }));
    return null;
  }

  const expectedDate = String(expected.date || "").slice(0, 10);
  const summaryDate = String(parsed.date || "").slice(0, 10);
  if (expectedDate && summaryDate) {
    const expectedDay = Date.parse(expectedDate + "T00:00:00Z");
    const summaryDay = Date.parse(summaryDate + "T00:00:00Z");
    if (Number.isFinite(expectedDay) && Number.isFinite(summaryDay) &&
        Math.abs(expectedDay - summaryDay) > 86400000) {
      console.warn("[settlement] SportScore exact-match detail rejected because fixture date did not match:", JSON.stringify({
        eventId: matchId, expectedDate, summaryDate
      }));
      return null;
    }
  }

  const result = {
    status: "post", statusText: "finished",
    homeScore: parsed.homeScore, awayScore: parsed.awayScore,
    homeHtScore: parsed.homeHtScore, awayHtScore: parsed.awayHtScore,
    settlementProvider: "SportScore", settlementFixtureId: matchId,
    settlementFixtureDate: summaryDate || expectedDate,
    settlementLeague: parsed.league || ""
  };
  console.info("[settlement] SportScore exact-match detail supplied verified half-time result:", JSON.stringify({
    eventId: matchId, home: parsed.home, away: parsed.away, date: result.settlementFixtureDate,
    homeHtScore: result.homeHtScore, awayHtScore: result.awayHtScore
  }));
  return result;
}

const SPORT_SCORE_SETTLEMENT_PREFETCH_MAX = 2;

async function prefetchPendingSportScoreSettlementDetails() {
  if (!analyticsPool) return;
  let attempted = 0;
  let resolved = 0;
  let cachedSkipped = 0;
  try {
    const pending = await analyticsPool.query(
      "SELECT alert_id,payload,created_at FROM alert_history WHERE (lower(trim(COALESCE(payload->>'outcome',''))) IN " + PENDING_OUTCOME_SQL_VALUES + " OR lower(trim(COALESCE(payload->>'betOutcome',''))) IN " + PENDING_OUTCOME_SQL_VALUES + ") AND COALESCE(payload->>'level','AI')='AI' AND COALESCE(payload->>'eventId','') LIKE 'sportscore:%' AND COALESCE(payload->>'market','') ILIKE '%over%' AND COALESCE(payload->>'market','') NOT ILIKE '%asian%' AND COALESCE(payload->>'market','') NOT ILIKE '%corner%' ORDER BY created_at ASC LIMIT 50"
    );
    for (const row of pending.rows || []) {
      if (attempted >= SPORT_SCORE_SETTLEMENT_PREFETCH_MAX) break;
      const alert = typeof row.payload === "string" ? JSON.parse(row.payload) : (row.payload || {});
      const eventId = String(alert.eventId || "").trim();
      const matchId = eventId.replace(/^sportscore:/i, "");
      if (!/^[a-z0-9]+$/i.test(matchId)) continue;
      const cached = sportScoreHistoricalSettlementCache.get(matchId);
      if (cached && Date.now() - cached.at < cached.ttlMs) {
        cachedSkipped++;
        continue;
      }
      const minuteMatch = String(alert.minuteNumber ?? alert.minute ?? "").match(/(\d{1,3})/);
      const signalMinute = Number(alert.minuteNumber ?? (minuteMatch ? minuteMatch[1] : NaN));
      const explicitPeriod = String(alert.periodAtSignal || "").toLowerCase();
      const firstHalf = explicitPeriod
        ? explicitPeriod === "first_half"
        : Number.isFinite(signalMinute) && signalMinute <= 45;
      const secondHalf = explicitPeriod
        ? explicitPeriod === "second_half" || explicitPeriod === "halftime"
        : !firstHalf && Number.isFinite(signalMinute) && signalMinute > 45;
      if (!firstHalf && !secondHalf) continue;
      const home = alert.home || (Array.isArray(alert.teams) ? alert.teams[0] : "");
      const away = alert.away || (Array.isArray(alert.teams) ? alert.teams[1] : "");
      if (!home || !away) continue;
      const date = String(alert.kickoffAt || alert.matchDate || alert.fixtureDate || "").slice(0, 10) ||
        (row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : "");
      attempted++;
      console.info("[settlement] Early exact-ID prefetch attempting:", JSON.stringify({
        eventId, home, away, date, period: firstHalf ? "first_half" : "second_half"
      }));
      const result = await fetchSportScoreHistoricalSettlement(eventId, {
        home, away, date, requireHalfTime: firstHalf
      });
      if (result) resolved++;
    }
    console.info("[settlement] Early exact-ID prefetch completed:", JSON.stringify({
      pendingRows: pending.rows?.length || 0, attempted, resolved, cachedSkipped,
      maxPerScan: SPORT_SCORE_SETTLEMENT_PREFETCH_MAX
    }));
  } catch (error) {
    console.warn("[settlement] Early exact-ID prefetch skipped:", String(error.message || error).slice(0, 180));
  }
}

// Keep historical settlement lookups from competing with the live-stat detail feed.
let lastSportScoreSettlementLookupAt = 0;
const SPORT_SCORE_SETTLEMENT_LOOKUP_GAP_MS = 60 * 1000;
// Last provider request per historical (date, team) key, so each scan moves on to a new one.
const settlementLookupAttempts = new Map();
// Advance the first pending AI alert checked on each scan to prevent starvation.
let aiSettlementScanCursor = 0;
const pushScanLastAlert = new Map();
// Existing AI Power Ranking 59+ trigger: keep its deduplication and behavior unchanged.
const pushScanPowerRankingAlerts = new Set();
const pushScanPressureHunterAlerts = new Set();
// GPT Goal Intelligence owns independent snapshots, confirmations and delivery dedupe.
const pushScanGptGoalSnapshots = new Map();
const pushScanGptGoalPending = new Map();
const pushScanGptGoalLastAlert = new Map();
const preScanTracker = createPreScanTracker({ maxAgeMs: 36 * 60 * 60 * 1000, maxMatches: 5000 });
const preScanHydratedEvents = new Set();
const preScanCandidateCache = new Map();
let preScanDbInit = null;
async function ensurePreScanDb() {
  if (!analyticsPool) return false;
  if (!preScanDbInit) preScanDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS pre_scan_live_matches (
      event_id TEXT PRIMARY KEY,
      home TEXT NOT NULL DEFAULT '',
      away TEXT NOT NULL DEFAULT '',
      league TEXT NOT NULL DEFAULT '',
      first_seen_at TIMESTAMPTZ NOT NULL,
      last_seen_at TIMESTAMPTZ NOT NULL,
      observation_count INTEGER NOT NULL DEFAULT 0,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pre_scan_live_matches_last_seen_idx
      ON pre_scan_live_matches(last_seen_at DESC);
    CREATE TABLE IF NOT EXISTS pre_scan_candidates (
      event_id TEXT PRIMARY KEY, league_code TEXT NOT NULL DEFAULT '',
      home TEXT NOT NULL, away TEXT NOT NULL, home_key TEXT NOT NULL, away_key TEXT NOT NULL,
      kickoff_at TIMESTAMPTZ NOT NULL, candidate_score NUMERIC NOT NULL DEFAULT 0,
      payload JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS pre_scan_candidates_matchup_idx ON pre_scan_candidates(home_key,away_key,kickoff_at DESC);
    CREATE INDEX IF NOT EXISTS pre_scan_candidates_kickoff_idx ON pre_scan_candidates(kickoff_at);
  `).then(() => true).catch(error => {
    preScanDbInit = null;
    console.warn("[Pre-Scan] persistent history unavailable:", error.message);
    return false;
  });
  return preScanDbInit;
}
async function findPreScanCandidate(match) {
  const homeKey = preMatchNormalizeTeam(match?.home || match?.homeTeam || "");
  const awayKey = preMatchNormalizeTeam(match?.away || match?.awayTeam || "");
  if (!homeKey || !awayKey) return null;
  const key = homeKey + "||" + awayKey;
  const cachedCandidate = preScanCandidateCache.get(key);
  if (cachedCandidate && Date.parse(cachedCandidate.kickoffAt || "") >= Date.now() - 36 * 60 * 60 * 1000) return cachedCandidate;
  if (cachedCandidate) preScanCandidateCache.delete(key);
  if (!await ensurePreScanDb()) return null;
  try {
    const result = await analyticsPool.query("SELECT payload FROM pre_scan_candidates WHERE home_key=$1 AND away_key=$2 AND kickoff_at >= NOW() - make_interval(hours => 36) AND kickoff_at <= NOW() + make_interval(hours => 36) ORDER BY kickoff_at DESC LIMIT 1", [homeKey, awayKey]);
    const candidate = result.rows?.[0]?.payload || null;
    if (candidate) preScanCandidateCache.set(key, candidate);
    return candidate;
  } catch (error) { console.warn("[Pre-Scan] candidate context lookup failed:", error.message); return null; }
}
async function collectPreScanCandidates(events) {
  const now = Date.now(), candidates = [];
  for (const event of Array.isArray(events) ? events : []) {
    const kickoffAt = Date.parse(event?.date || "");
    if (!event?.id || !Number.isFinite(kickoffAt) || kickoffAt <= now) continue;
    const competition = Array.isArray(event.competitions) ? event.competitions[0] : null;
    const status = competition?.status?.type || event.status?.type || {};
    if (status.completed === true || /post|final|finished|cancelled|abandoned/i.test(String(status.state || status.name || ""))) continue;
    const competitors = Array.isArray(competition?.competitors) ? competition.competitors : [];
    const home = competitors.find(side => String(side.homeAway || "").toLowerCase() === "home") || competitors[0];
    const away = competitors.find(side => String(side.homeAway || "").toLowerCase() === "away") || competitors.find(side => side !== home);
    const homeName = String(home?.team?.displayName || home?.team?.name || "");
    const awayName = String(away?.team?.displayName || away?.team?.name || "");
    const leagueCode = String(event.__goalPulseLeagueCode || "");
    if (!homeName || !awayName || !leagueCode) continue;
    const [homeProfile, awayProfile] = await Promise.all([getPreMatchSeasonProfile(leagueCode, homeName), getPreMatchSeasonProfile(leagueCode, awayName)]);
    const matchup = buildPreMatchMatchupContext(homeProfile, awayProfile, homeName, awayName);
    const ranking = scorePreMatchMatchupContext(matchup);
    const candidate = {eventId:String(event.id),leagueCode,league:String(competition?.name || ""),home:homeName,away:awayName,
      kickoffAt:new Date(kickoffAt).toISOString(),season:matchup?.season || null,score:ranking.score,reasons:ranking.reasons,
      sample:{home:Number(homeProfile?.matches || 0),away:Number(awayProfile?.matches || 0)},context:matchup,
      source:"ESPN pre-match fixture scan",scannedAt:new Date(now).toISOString()};
    const homeKey = preMatchNormalizeTeam(homeName), awayKey = preMatchNormalizeTeam(awayName);
    preScanCandidateCache.set(homeKey + "||" + awayKey, candidate);
    candidates.push({eventId:String(event.id),leagueCode,home:homeName,away:awayName,homeKey,awayKey,kickoffAt,score:ranking.score,payload:candidate});
  }
  let persisted = false;
  if (candidates.length && await ensurePreScanDb()) {
    for (const item of candidates) await analyticsPool.query(
      "INSERT INTO pre_scan_candidates (event_id,league_code,home,away,home_key,away_key,kickoff_at,candidate_score,payload,updated_at) VALUES ($1,$2,$3,$4,$5,$6,to_timestamp($7/1000.0),$8,$9::jsonb,NOW()) ON CONFLICT(event_id) DO UPDATE SET league_code=EXCLUDED.league_code,home=EXCLUDED.home,away=EXCLUDED.away,home_key=EXCLUDED.home_key,away_key=EXCLUDED.away_key,kickoff_at=EXCLUDED.kickoff_at,candidate_score=EXCLUDED.candidate_score,payload=EXCLUDED.payload,updated_at=NOW()",
      [item.eventId,item.leagueCode,item.home,item.away,item.homeKey,item.awayKey,item.kickoffAt,item.score,JSON.stringify(item.payload)]
    );
    persisted = true;
  }
  console.info("[Pre-Scan] upcoming fixture discovery completed:", JSON.stringify({scanned:Array.isArray(events)?events.length:0,candidates:candidates.length,persisted}));
  return {scanned:Array.isArray(events)?events.length:0,candidates:candidates.length,persisted};
}
async function capturePreScanObservation({ eventId, match, current, now }) {
  const id = String(eventId || "");
  if (!id || !current || !Array.isArray(current.sotByTeam)) return null;
  if (!preScanHydratedEvents.has(id)) {
    const dbReady = await ensurePreScanDb();
    if (dbReady) {
      try {
        const saved = await analyticsPool.query(
          "SELECT payload FROM pre_scan_live_matches WHERE event_id=$1",
          [id]
        );
        if (saved.rows?.[0]?.payload) preScanTracker.restore(id, saved.rows[0].payload);
        preScanHydratedEvents.add(id);
      } catch (error) {
        console.warn("[Pre-Scan] history restore failed; will retry next scan:", error.message);
      }
    } else if (!analyticsPool) {
      preScanHydratedEvents.add(id);
    }
  }
  const context = preScanTracker.observe({
    eventId: id, at: now, minute: current.minute,
    status: match.statusText || match.status || "",
    home: match.home || match.homeTeam || "",
    away: match.away || match.awayTeam || "",
    league: match.league || match.competition || "",
    teams: current.sotByTeam.map(side => ({ team: side.team, shotsOnTarget: side.value }))
  });
  if (!context) return null;
  const candidate = await findPreScanCandidate(match);
  if (candidate) context.preMatchCandidate = {eventId:candidate.eventId,leagueCode:candidate.leagueCode,kickoffAt:candidate.kickoffAt,season:candidate.season,score:candidate.score,reasons:candidate.reasons,sample:candidate.sample,matchup:candidate.context};
  const state = preScanTracker.getState(id);
  if (await ensurePreScanDb()) {
    try {
      await analyticsPool.query(
        `INSERT INTO pre_scan_live_matches
           (event_id,home,away,league,first_seen_at,last_seen_at,observation_count,payload,updated_at)
         VALUES ($1,$2,$3,$4,to_timestamp($5/1000.0),to_timestamp($6/1000.0),$7,$8::jsonb,NOW())
         ON CONFLICT(event_id) DO UPDATE SET
           home=EXCLUDED.home,away=EXCLUDED.away,league=EXCLUDED.league,
           last_seen_at=EXCLUDED.last_seen_at,observation_count=EXCLUDED.observation_count,
           payload=EXCLUDED.payload,updated_at=NOW()`,
        [id, state.home, state.away, state.league, state.firstSeenAt, state.lastSeenAt,
          state.observations.length, JSON.stringify(state)]
      );
    } catch (error) {
      console.warn("[Pre-Scan] live observation persistence failed:", error.message);
    }
  }
  if (context.observationCount === 1 || context.observationCount % 10 === 0) {
    console.info("[Pre-Scan] live match tracking:", JSON.stringify({
      eventId: id, minute: context.currentMinute, observations: context.observationCount,
      trackedMinutes: context.trackedMinutes, deltaSot: context.deltaSot
    }));
  }
  return context;
}

// Hunter-only 16-minute rolling snapshot buffer; never shared with other triggers.
const pushScanHunterSnapshots = new Map();
// Autonomous Power Ranking 65+ has a separate persistent alert ID and in-memory guard.
const pushScanAutonomousPowerRankingAlerts = new Set();
// Require two qualifying autonomous observations 30–90 seconds apart before alerting.
const pushScanAutonomousPowerRankingCandidates = new Map();
// Bounded temporary history for hosts without PostgreSQL. Lost on process restart.
const volatileAlertHistory = new Map();
const volatileHighActivityHistory = new Map();
const VOLATILE_HISTORY_LIMIT = 5000;
function saveVolatileRecord(store, key, payload, settledFields = []) {
  const id = String(key || "");
  if (!id || !payload || typeof payload !== "object") return;
  const previous = store.get(id);
  const next = { ...payload };
  if (previous) {
    for (const field of ["reason","triggerIds","supportSignalIds","statsAtSignal","odds","bookmaker","oddsVerifiedAt","scoreAtSignal","supportingCriteriaScore","evidenceKinds","points"]) if (next[field] == null && previous[field] != null) next[field] = previous[field];
    for (const field of settledFields) if (previous[field] != null && (next[field] == null || next[field] === "pending" || next[field] === "εκκρεμεί")) next[field] = previous[field];
  }
  store.set(id, next);
  if (store.size > VOLATILE_HISTORY_LIMIT) {
    const oldest = [...store.entries()].sort((a,b) => Number(a[1].createdAt || 0) - Number(b[1].createdAt || 0));
    for (let i=0; i<oldest.length-VOLATILE_HISTORY_LIMIT; i++) store.delete(oldest[i][0]);
  }
}
function volatileHistoryRows(store) { return [...store.values()].sort((a,b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)); }
// Public alert history deliberately excludes proprietary trigger attribution and signal evidence.
function publicAlertPayload(payload) {
  const { reason, triggerIds, supportSignalIds, statsAtSignal, scoreAtSignal, supportingCriteriaScore, evidenceKinds, points, ...publicFields } = payload || {};
  const storedOdds = payload?.odds ?? payload?.oddsAtSignal ?? null;
  return {
    ...publicFields,
    oddsAtSignal: storedOdds,
    bookmaker: payload?.bookmaker ?? null,
    oddsVerifiedAt: payload?.oddsVerifiedAt ?? null
  };
}
let pushDbInit = null;
let alertHistoryDbInit = null;
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}
async function ensurePushDb() {
  if (!analyticsPool) return false;
  if (!pushDbInit) pushDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      subscription JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `).then(() => true).catch(error => { pushDbInit = null; console.error("Push subscription database unavailable:", error.message); return false; });
  return pushDbInit;
}
let triggerActivationAuditDbInit = null;
async function ensureTriggerActivationAuditDb() {
  if (!analyticsPool) return false;
  if (!triggerActivationAuditDbInit) triggerActivationAuditDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS trigger_activation_audit (
      audit_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      category TEXT NOT NULL,
      source_record_id TEXT,
      alert_id TEXT,
      trigger_id TEXT NOT NULL,
      trigger_name TEXT NOT NULL,
      protocol_id TEXT NOT NULL,
      minute INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 150),
      period TEXT NOT NULL,
      snapshot JSONB NOT NULL,
      evidence_type TEXT NOT NULL,
      evidence_ref TEXT NOT NULL,
      entry_mode TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      actor TEXT NOT NULL,
      notes TEXT,
      idempotency_key TEXT UNIQUE,
      reverses_audit_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS trigger_activation_audit_event_idx ON trigger_activation_audit(event_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS trigger_activation_audit_alert_idx ON trigger_activation_audit(alert_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS trigger_activation_audit_category_idx ON trigger_activation_audit(category, created_at DESC);
  `).then(() => true).catch(error => {
    triggerActivationAuditDbInit = null;
    console.error("[trigger-audit] database unavailable:", error.message);
    return false;
  });
  return triggerActivationAuditDbInit;
}
let universalSettlementLedgerDbInit = null;
async function ensureUniversalSettlementLedgerDb() {
  if (!analyticsPool) return false;
  if (!universalSettlementLedgerDbInit) universalSettlementLedgerDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS universal_settlement_ledger (
      ledger_event_id TEXT PRIMARY KEY,
      settlement_id TEXT NOT NULL,
      source_category TEXT NOT NULL,
      source_record_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      action TEXT NOT NULL,
      status TEXT NOT NULL,
      actor TEXT NOT NULL,
      reason TEXT,
      evidence JSONB,
      evaluation JSONB,
      idempotency_key TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS universal_settlement_ledger_settlement_idx
      ON universal_settlement_ledger(settlement_id, created_at ASC, ledger_event_id ASC);
    CREATE INDEX IF NOT EXISTS universal_settlement_ledger_source_idx
      ON universal_settlement_ledger(source_category, source_record_id, created_at DESC);
  `).then(() => true).catch(error => {
    universalSettlementLedgerDbInit = null;
    console.error("[universal-settlement-ledger] database unavailable:", error.message);
    return false;
  });
  return universalSettlementLedgerDbInit;
}
async function ensureAlertHistoryDb() {
  if (!analyticsPool) return false;
  if (!alertHistoryDbInit) alertHistoryDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS alert_history (
      alert_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      level TEXT NOT NULL CHECK (level IN ('AI','VIP')),
      created_at TIMESTAMPTZ NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS alert_history_created_at_idx ON alert_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS alert_history_event_id_idx ON alert_history(event_id);
  `).then(() => true).catch(error => {
    alertHistoryDbInit = null;
    console.error("Alert history database unavailable:", error.message);
    return false;
  });
  return alertHistoryDbInit;
}

let pressureHunterDbInit = null;
async function ensurePressureHunterDb() {
  if (!analyticsPool) return false;
  if (!pressureHunterDbInit) pressureHunterDbInit = analyticsPool.query(
    "CREATE TABLE IF NOT EXISTS pressure_hunter_history (alert_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, level TEXT NOT NULL CHECK (level IN ('DUAL_PRESSURE','EXTREME')), created_at TIMESTAMPTZ NOT NULL, payload JSONB NOT NULL); CREATE INDEX IF NOT EXISTS pressure_hunter_history_created_at_idx ON pressure_hunter_history(created_at DESC); CREATE INDEX IF NOT EXISTS pressure_hunter_history_event_id_idx ON pressure_hunter_history(event_id)"
  ).then(() => true).catch(error => {
    pressureHunterDbInit = null;
    console.error("Pressure Hunter database unavailable:", error.message);
    return false;
  });
  return pressureHunterDbInit;
}

let gptGoalIntelligenceDbInit = null;
async function ensureGptGoalIntelligenceDb() {
  if (!analyticsPool) return false;
  if (!gptGoalIntelligenceDbInit) gptGoalIntelligenceDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS gpt_goal_intelligence_history (
      alert_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, level TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL, payload JSONB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS gpt_goal_intelligence_history_created_at_idx ON gpt_goal_intelligence_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS gpt_goal_intelligence_history_event_id_idx ON gpt_goal_intelligence_history(event_id);
  `).then(() => true).catch(error => {
    gptGoalIntelligenceDbInit = null;
    console.error("GPT Goal Intelligence database unavailable:", error.message);
    return false;
  });
  return gptGoalIntelligenceDbInit;
}

let highActivityHistoryDbInit = null;
async function ensureHighActivityHistoryDb() {
  if (!highActivityHistoryPool) return false;
  if (!highActivityHistoryDbInit) highActivityHistoryDbInit = highActivityHistoryPool.query(`
    CREATE TABLE IF NOT EXISTS high_activity_history (
      observation_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS high_activity_history_created_at_idx ON high_activity_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS high_activity_history_event_id_idx ON high_activity_history(event_id);
  `).then(() => true).catch(error => {
    highActivityHistoryDbInit = null;
    console.error("High Activity history database unavailable:", error.message);
    return false;
  });
  return highActivityHistoryDbInit;
}

let protocolAnalystDbInit = null;
let protocolAnalystRunInFlight = null;

let eliteFiveBotDbInit = null;
let eliteFiveBotRunInFlight = null;
async function ensureEliteFiveBotDb() {
  if (!analyticsPool) return false;
  if (!eliteFiveBotDbInit) eliteFiveBotDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS elite_five_bot_daily_reports (
      report_date DATE PRIMARY KEY,
      generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      report JSONB NOT NULL
    );
    CREATE INDEX IF NOT EXISTS elite_five_bot_daily_reports_generated_at_idx
      ON elite_five_bot_daily_reports(generated_at DESC);
  `).then(() => true).catch(error => {
    eliteFiveBotDbInit = null;
    console.error("Elite five-bot report database unavailable:", error.message);
    return false;
  });
  return eliteFiveBotDbInit;
}

function athensDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const part = type => parts.find(item => item.type === type)?.value;
  return part("year") + "-" + part("month") + "-" + part("day");
}
function previousAthensDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const part = type => Number(parts.find(item => item.type === type)?.value);
  const utcMidnight = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
  utcMidnight.setUTCDate(utcMidnight.getUTCDate() - 1);
  return utcMidnight.toISOString().slice(0, 10);
}
async function runEliteFiveBotDailyReport(date = previousAthensDateKey()) {
  if (eliteFiveBotRunInFlight) return eliteFiveBotRunInFlight;
  eliteFiveBotRunInFlight = (async () => {
    if (!await ensureAlertHistoryDb() || !await ensureHighActivityHistoryDb() ||
        !await ensureAnalyticsDb() || !await ensureEliteFiveBotDb()) {
      throw new Error("One or more persistent GoalMatrix history databases are unavailable");
    }
    const [alertsResult, hiResult, snapshotsResult] = await Promise.all([
      analyticsPool.query(
        "SELECT alert_id, event_id, created_at, payload FROM alert_history WHERE (created_at AT TIME ZONE 'Europe/Athens')::date = $1::date ORDER BY created_at ASC LIMIT 20000",
        [date]
      ),
      highActivityHistoryPool.query(
        "SELECT observation_id, event_id, created_at, payload FROM high_activity_history WHERE (created_at AT TIME ZONE 'Europe/Athens')::date = $1::date ORDER BY created_at ASC LIMIT 20000",
        [date]
      ),
      analyticsPool.query(
        "SELECT event_id, match_date, team_name, observed_at, shots_on_target, corners, attacks, dangerous_attacks, minute FROM live_stat_snapshots WHERE (observed_at AT TIME ZONE 'Europe/Athens')::date = $1::date ORDER BY observed_at ASC LIMIT 50000",
        [date]
      )
    ]);
    const report = buildFiveBotDailyReport({
      date,
      alerts: alertsResult.rows,
      hiActivity: hiResult.rows,
      snapshots: snapshotsResult.rows,
      generatedAt: new Date().toISOString()
    });
    report.sourceCoverage.highActivityHistoryPersistent = true;
    report.sourceCoverage.alertHistoryPersistent = true;
    report.sourceCoverage.snapshotsPersistent = true;
    await analyticsPool.query(
      "INSERT INTO elite_five_bot_daily_reports(report_date,generated_at,report) VALUES($1::date,$2,$3::jsonb) ON CONFLICT(report_date) DO UPDATE SET generated_at=EXCLUDED.generated_at,report=EXCLUDED.report",
      [date, report.generatedAt, JSON.stringify(report)]
    );
    console.log("GoalMatrix five-bot daily report completed:", JSON.stringify({
      date, alerts: report.summary.alerts, verifiedSettled: report.summary.verifiedSettled,
      hiActivity: report.sourceCoverage.hiActivityRecordsLoaded,
      snapshots: report.sourceCoverage.snapshotsLoaded,
      bots: report.bots.map(bot => bot.name)
    }));
    return report;
  })().catch(error => {
    console.error("GoalMatrix five-bot daily report failed:", String(error.message || error));
    return null;
  }).finally(() => { eliteFiveBotRunInFlight = null; });
  return eliteFiveBotRunInFlight;
}

async function ensureProtocolAnalystDb() {
  if (!analyticsPool) return false;
  if (!protocolAnalystDbInit) protocolAnalystDbInit = analyticsPool.query(
    "CREATE TABLE IF NOT EXISTS protocol_analyst_reports (id BIGSERIAL PRIMARY KEY, generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), report JSONB NOT NULL); CREATE INDEX IF NOT EXISTS protocol_analyst_reports_generated_at_idx ON protocol_analyst_reports(generated_at DESC)"
  ).then(() => true).catch(error => {
    protocolAnalystDbInit = null;
    console.error("Protocol analyst database unavailable:", error.message);
    return false;
  });
  return protocolAnalystDbInit;
}

// Deployment verification marker: automatic AI alerts accept verified decimal odds above 1.00, with no 1.60 floor.
async function runProtocolAnalyst() {
  if (protocolAnalystRunInFlight) return protocolAnalystRunInFlight;
  protocolAnalystRunInFlight = (async () => {
    if (!await ensureAlertHistoryDb() || !await ensureProtocolAnalystDb()) return null;
    const result = await analyticsPool.query(
      "SELECT payload, created_at FROM alert_history WHERE payload->>'source'='server-push' AND COALESCE(payload->>'level','AI')='AI' AND payload->>'betOutcome' IN ('won','lost') AND payload->>'betSettlementProvider' IS NOT NULL AND payload->>'betSettlementFixtureId' IS NOT NULL AND payload->>'betScoreScope' IN ('first_half','full_time') AND payload->>'betFinalScore' ~ '^[0-9]+-[0-9]+$' AND (payload->>'betScoreScope' <> 'first_half' OR (NULLIF(payload->>'betHalfTimeScore','') IS NOT NULL AND payload->>'betHalfTimeScore'=payload->>'betFinalScore')) AND created_at > NOW() - INTERVAL '180 days' ORDER BY created_at DESC LIMIT 10000"
    );
    const allRecords = result.rows.map(row => {
      const p = row.payload || {};
      const won = p.betOutcome === "won";
      const minuteCandidate = p.minuteNumber !== null && p.minuteNumber !== undefined && String(p.minuteNumber).trim() !== ""
        ? p.minuteNumber : String(p.minute || "").match(/\d{1,3}/)?.[0];
      const parsedMinute = Number(minuteCandidate);
      const minute = Number.isFinite(parsedMinute) ? parsedMinute : Number(String(minuteCandidate ?? "").match(/\d{1,3}/)?.[0]);
      const odds = p.odds !== null && p.odds !== undefined && p.odds !== "" ? Number(p.odds) : NaN;
      const stats = p.statsAtSignal || {};
      return {
        won, minute: Number.isFinite(minute) ? minute : null,
        phase: p.periodAtSignal || "unknown",
        oddsBand: Number.isFinite(odds) ? (odds < 1.2 ? "1.01–1.19" : odds < 1.4 ? "1.20–1.39" : odds < 1.6 ? "1.40–1.59" : odds < 1.8 ? "1.60–1.79" : odds < 2 ? "1.80–1.99" : "2.00+") : "missing",
        minuteBand: !Number.isFinite(minute) ? "unknown" : (p.periodAtSignal === "first_half" ? (minute < 30 ? "1′–29′" : "30′–40′") : (minute < 60 ? "46′–59′" : minute < 75 ? "60′–74′" : "75′–88′")),
        onTarget: stats.onTarget !== null && stats.onTarget !== undefined && Number.isFinite(Number(stats.onTarget)) ? Number(stats.onTarget) : null,
        onTarget10m: stats.onTarget10m !== null && stats.onTarget10m !== undefined && Number.isFinite(Number(stats.onTarget10m)) ? Number(stats.onTarget10m) : null,
        xGDelta: stats.xGDelta !== null && stats.xGDelta !== undefined && Number.isFinite(Number(stats.xGDelta)) ? Number(stats.xGDelta) : null,
        dirtySheetSupport: stats.dirtySheetSupport !== null && stats.dirtySheetSupport !== undefined && Number.isFinite(Number(stats.dirtySheetSupport)) ? Number(stats.dirtySheetSupport) : null,
        dirtySheetBand: stats.dirtySheetSample >= 5 && Number.isFinite(Number(stats.dirtySheetHomeRate)) && Number.isFinite(Number(stats.dirtySheetAwayRate))
          ? ((Number(stats.dirtySheetHomeRate) + Number(stats.dirtySheetAwayRate)) / 2 >= 0.8 ? "80%+" : (Number(stats.dirtySheetHomeRate) + Number(stats.dirtySheetAwayRate)) / 2 >= 0.6 ? "60–79%" : "<60%")
          : "missing",
        shotsOnTargetInsideBox: stats.shotsOnTargetInsideBox !== null && stats.shotsOnTargetInsideBox !== undefined && Number.isFinite(Number(stats.shotsOnTargetInsideBox)) ? Number(stats.shotsOnTargetInsideBox) : null,
        bigChances: stats.bigChances !== null && stats.bigChances !== undefined && Number.isFinite(Number(stats.bigChances)) ? Number(stats.bigChances) : null,
        liveConversionSupport: stats.liveConversionSupport !== null && stats.liveConversionSupport !== undefined && Number.isFinite(Number(stats.liveConversionSupport)) ? Number(stats.liveConversionSupport) : null,
        totalSotSupport: stats.totalSotSupport !== null && stats.totalSotSupport !== undefined && Number.isFinite(Number(stats.totalSotSupport)) ? Number(stats.totalSotSupport) : null,
        historicalOverSupport: stats.historicalOverSupport !== null && stats.historicalOverSupport !== undefined && String(stats.historicalOverSupport).trim() !== "" && Number.isFinite(Number(stats.historicalOverSupport)) ? Number(stats.historicalOverSupport) : null,
        shotQualityBand: stats.shotsOnTargetInsideBox == null && stats.bigChances == null ? "missing"
          : ((stats.shotsOnTargetInsideBox != null && Number.isFinite(Number(stats.shotsOnTargetInsideBox)) && Number(stats.shotsOnTargetInsideBox) >= 4) ||
             (stats.bigChances != null && Number.isFinite(Number(stats.bigChances)) && Number(stats.bigChances) >= 3) ? "strong"
            : ((stats.shotsOnTargetInsideBox != null && Number.isFinite(Number(stats.shotsOnTargetInsideBox)) && Number(stats.shotsOnTargetInsideBox) >= 2) ||
               (stats.bigChances != null && Number.isFinite(Number(stats.bigChances)) && Number(stats.bigChances) >= 1) ? "some" : "low")),
        liveConversionBand: stats.liveConversionSupport == null ? "missing"
          : (Number(stats.liveConversionSupport) >= 1.5 ? "high" : Number(stats.liveConversionSupport) > 0 ? "some" : "none"),
        shotBand: "missing",
        onTargetBand: stats.onTarget === null || stats.onTarget === undefined ? "missing" : Number(stats.onTarget) < 1 ? "0" : Number(stats.onTarget) < 2 ? "1" : Number(stats.onTarget) < 3 ? "2" : "3+",
        onTarget10mBand: stats.onTarget10m === null || stats.onTarget10m === undefined ? "missing" : Number(stats.onTarget10m) < 3 ? "0–2" : Number(stats.onTarget10m) < 6 ? "3–5" : "6+",
        xGBand: stats.xGDelta === null || stats.xGDelta === undefined ? "missing" : Number(stats.xGDelta) < 0.1 ? "0–0.09" : Number(stats.xGDelta) < 0.25 ? "0.10–0.24" : Number(stats.xGDelta) < 0.5 ? "0.25–0.49" : "0.50+",
        createdAt: row.created_at
      };
    });
    // Analyze only the currently approved AI window: second half 46–88.
    // Never include first-half, halftime, stoppage/out-of-window alerts, or unknown periods.
    const records = allRecords.filter(row =>
      row.phase === "second_half" && Number.isFinite(row.minute) && row.minute >= 46 && row.minute <= 88
    );
    // Trigger-level attribution is explicit and forward-looking. Older alerts without
    // triggerIds remain visible as unattributed; never infer their cause from outcomes.
    const triggerHistoryResult = await analyticsPool.query(
      "SELECT payload, created_at FROM alert_history WHERE payload->>'source'='server-push' AND COALESCE(payload->>'level','AI')='AI' AND created_at > NOW() - INTERVAL '180 days' ORDER BY created_at DESC LIMIT 10000"
    );
    const triggerHistoryRows = triggerHistoryResult.rows.map(row => {
      const p = row.payload || {};
      const rawMinute = p.minuteNumber !== null && p.minuteNumber !== undefined && String(p.minuteNumber).trim() !== ""
        ? p.minuteNumber : String(p.minute || "").match(/\d{1,3}/)?.[0];
      const parsedMinute = Number(rawMinute);
      const minute = Number.isFinite(parsedMinute) ? parsedMinute : null;
      const phase = p.periodAtSignal || "unknown";
      const finalScore = String(p.betFinalScore || "");
      const verified = ["won","lost"].includes(String(p.betOutcome || "").toLowerCase()) &&
        Boolean(p.betSettlementProvider) && Boolean(p.betSettlementFixtureId) &&
        ["first_half","full_time"].includes(String(p.betScoreScope || "")) &&
        /^[0-9]+-[0-9]+$/.test(finalScore) &&
        (p.betScoreScope !== "first_half" || (String(p.betHalfTimeScore || "").trim() !== "" && String(p.betHalfTimeScore) === finalScore));
      const outcome = verified ? String(p.betOutcome).toLowerCase()
        : ["won","lost","void","push"].includes(String(p.betOutcome || "").toLowerCase()) ? "unverified" : "pending";
      return {
        triggerIds: Array.isArray(p.triggerIds) ? [...new Set(p.triggerIds.map(String))] : [],
        supportSignalIds: Array.isArray(p.supportSignalIds) ? [...new Set(p.supportSignalIds.map(String))] : [],
        minute,
        phase,
        minuteBand: !Number.isFinite(minute) ? "Άγνωστο λεπτό"
          : phase === "first_half" ? (minute < 30 ? "1′–29′" : "30′–40′")
          : (minute < 60 ? "46′–59′" : minute < 75 ? "60′–74′" : "75′–88′"),
        powerRankingMinuteBand: !Number.isFinite(minute) ? "Άγνωστο λεπτό"
          : phase === "first_half" ? (minute < 30 ? "1′–29′" : "30′–35′")
          : (minute < 60 ? "46′–59′" : minute < 75 ? "60′–74′" : "75′–88′"),
        league: String(p.league || "Άγνωστη διοργάνωση"),
        outcome,
        createdAt: row.created_at
      };
    });
    const approvedWindowTriggerRows = triggerHistoryRows.filter(row =>
      row.phase === "second_half" && Number.isInteger(row.minute) && row.minute >= 46 && row.minute <= 88
    );
    const instrumentedTriggerRows = approvedWindowTriggerRows.filter(row => row.triggerIds.length > 0);
    const legacyUnattributedAlerts = approvedWindowTriggerRows.filter(row => row.triggerIds.length === 0).length;
    const triggerDefinitions = [
      { id: "recent_sot_pressure", label: "Πρόσφατη πίεση SOT", detail: "3+ SOT / 5′ ή 6+ SOT / 10′" },
      { id: "cumulative_20_sot", label: "20+ συνολικά SOT", detail: "20+ συνολικά SOT από το 1′ έως και το 65′" },
      { id: "xg_threshold", label: "Υψηλό xG δύο ομάδων", detail: "Μία ομάδα ≥3.50 xG και η άλλη ≥2.50 xG" },
      { id: "man_advantage_pressure", label: "Man Advantage", detail: "Πρόσφατη κόκκινη κάρτα και πίεση της αριθμητικά υπερέχουσας ομάδας" },
      { id: "power_ranking_59", label: "Power Ranking 59+", detail: "Βαθμολογία ≥59/100 · trigger μέσα στα AI Alerts" },
      { id: "power_ranking_autonomous_65", label: "Αυτόνομο Power Ranking 65+", detail: "Ανεξάρτητη ειδοποίηση μόνο από βαθμολογία ≥65/100" }
    ];
    const summarizeTriggerRows = rows => {
      const wins = rows.filter(row => row.outcome === "won").length;
      const losses = rows.filter(row => row.outcome === "lost").length;
      const verifiedSettled = wins + losses;
      return {
        activated: rows.length,
        verifiedSettled,
        wins,
        losses,
        pending: rows.filter(row => row.outcome === "pending").length,
        unverified: rows.filter(row => row.outcome === "unverified").length,
        successRate: verifiedSettled ? Math.round(wins / verifiedSettled * 1000) / 10 : null
      };
    };
    const groupTriggerRows = (rows, field) => {
      const groups = new Map();
      for (const row of rows) {
        const key = String(row[field] || "Άγνωστο");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }
      return [...groups.entries()].map(([value, groupRows]) => ({
        value, ...summarizeTriggerRows(groupRows)
      })).sort((a,b) => b.activated - a.activated);
    };
    const triggerPerformance = triggerDefinitions.map(definition => {
      const rows = ["power_ranking_59", "power_ranking_autonomous_65"].includes(definition.id)
        ? triggerHistoryRows.filter(row => row.triggerIds.includes(definition.id) && (
            (row.phase === "first_half" && Number.isInteger(row.minute) && row.minute >= 1 && row.minute <= 35) ||
            (row.phase === "second_half" && Number.isInteger(row.minute) && row.minute >= 46 && row.minute <= 88)
          ))
        : instrumentedTriggerRows.filter(row => row.triggerIds.includes(definition.id));
      return {
        ...definition,
        ...summarizeTriggerRows(rows),
        byMinute: groupTriggerRows(rows, ["power_ranking_59", "power_ranking_autonomous_65"].includes(definition.id) ? "powerRankingMinuteBand" : "minuteBand"),
        byLeague: groupTriggerRows(rows, "league")
      };
    });
    const triggerCombinationMap = new Map();
    for (const row of instrumentedTriggerRows.filter(item => !item.triggerIds.includes("power_ranking_autonomous_65"))) {
      const key = [...row.triggerIds].sort().join(" + ");
      if (!key) continue;
      if (!triggerCombinationMap.has(key)) triggerCombinationMap.set(key, []);
      triggerCombinationMap.get(key).push(row);
    }
    const triggerCombinations = [...triggerCombinationMap.entries()].map(([combination, rows]) => ({
      combination,
      labels: combination.split(" + ").map(id => triggerDefinitions.find(item => item.id === id)?.label || id),
      ...summarizeTriggerRows(rows)
    })).sort((a,b) => b.activated - a.activated);
    const dangerousAttackSupportRows = instrumentedTriggerRows.filter(row => row.supportSignalIds.includes("dangerous_attacks_pressure"));
    const dangerousAttackSupport = {
      label: "Επικίνδυνες επιθέσεις (συμπληρωματική ένδειξη, όχι αυτόνομο trigger)",
      ...summarizeTriggerRows(dangerousAttackSupportRows),
      byMinute: groupTriggerRows(dangerousAttackSupportRows, "minuteBand"),
      byLeague: groupTriggerRows(dangerousAttackSupportRows, "league")
    };
    const summarize = rows => {
      const wins = rows.filter(row => row.won).length;
      return { settled: rows.length, wins, losses: rows.length - wins, successRate: rows.length ? Math.round(wins / rows.length * 1000) / 10 : null };
    };
    const overall = summarize(records);
    // Diagnose the requested late-alert windows independently of the live protocol's 88′ cutoff.
    const bySignalWindow = [
      { window: "2ο ημίχρονο 46′–59′", ...summarize(records.filter(row => row.minute >= 46 && row.minute <= 59)) },
      { window: "2ο ημίχρονο 60′–74′", ...summarize(records.filter(row => row.minute >= 60 && row.minute <= 74)) },
      { window: "2ο ημίχρονο 75′–88′", ...summarize(records.filter(row => row.minute >= 75 && row.minute <= 88)) }
    ];
    const segment = (field, label, sourceRows = records) => {
      const values = [...new Set(sourceRows.map(row => row[field]).filter(value => value !== null && value !== undefined && value !== ""))].sort();
      return values.map(value => ({ [label]: value, ...summarize(sourceRows.filter(row => row[field] === value)) }))
        .filter(row => row.settled >= 5)
        .sort((a,b) => b.settled - a.settled);
    };
    const recommendations = [];
    if (records.length < 20) {
      recommendations.push({
        priority: "data",
        title: "Συγκέντρωση επαρκούς ιστορικού",
        detail: "Υπάρχουν " + records.length + " πραγματικά διακανονισμένα AI alerts στο δείγμα των τελευταίων 180 ημερών. Χρειάζονται τουλάχιστον 20 συνολικά και 20 ανά ομάδα πριν προταθεί αλλαγή κανόνα."
      });
    } else {
      for (const item of segment("oddsBand", "oddsBand")) {
        if (item.settled < 20 || item.successRate == null) continue;
        const difference = item.successRate - overall.successRate;
        if (difference <= -10) recommendations.push({
          priority: "review",
          title: "Επανέλεγχος alerts με απόδοση " + item.oddsBand,
          detail: "Το ποσοστό επιτυχίας είναι " + item.successRate + "% σε " + item.settled + " περιπτώσεις, " + Math.abs(difference).toFixed(1) + " μονάδες κάτω από το συνολικό " + overall.successRate + "%. Να ελεγχθούν τα συγκεκριμένα ματς και οι αποδόσεις πριν αλλάξει ο κανόνας."
        });
        if (difference >= 8) recommendations.push({
          priority: "test",
          title: "Υποψήφια ομάδα για δοκιμή: " + item.oddsBand,
          detail: "Η ομάδα έχει " + item.successRate + "% σε " + item.settled + " περιπτώσεις, πάνω από τη συνολική επίδοση. Να ελεγχθεί σε ανεξάρτητο ιστορικό δείγμα· δεν αλλάζει αυτόματα το live πρωτόκολλο."
        });
      }
      for (const [field, label] of [["shotBand", "τελικές στο 5λεπτο"], ["onTargetBand", "σουτ στην εστία στο 5λεπτο"], ["onTarget10mBand", "σουτ στην εστία στο 10λεπτο"], ["xGBand", "μεταβολή xG στο 5λεπτο"], ["dirtySheetBand", "ιστορικό ομάδων που δέχονται γκολ"]]) {
        for (const item of segment(field, field)) {
          if (item.settled < 20 || item.successRate == null || item[field] === "missing") continue;
          const difference = item.successRate - overall.successRate;
          if (difference <= -10) recommendations.push({
            priority: "review",
            title: "Επανέλεγχος σήματος: " + label + " (" + item[field] + ")",
            detail: "Επιτυχία " + item.successRate + "% σε " + item.settled + " settled alerts, " + Math.abs(difference).toFixed(1) + " μονάδες κάτω από τη συνολική επίδοση. Να ελεγχθεί αν χρειάζεται αυστηρότερο κατώφλι."
          });
          if (difference >= 8) recommendations.push({
            priority: "test",
            title: "Δοκιμή σήματος: " + label + " (" + item[field] + ")",
            detail: "Επιτυχία " + item.successRate + "% σε " + item.settled + " settled alerts, πάνω από τη συνολική επίδοση. Απαιτείται ανεξάρτητος ιστορικός έλεγχος πριν από αλλαγή."
          });
        }
      }
      for (const item of segment("minuteBand", "minuteBand")) {
        if (item.settled < 20 || item.successRate == null) continue;
        const difference = item.successRate - overall.successRate;
        if (difference <= -12) recommendations.push({
          priority: "review",
          title: "Έλεγχος χρονικού παραθύρου " + item.minuteBand,
          detail: "Επιτυχία " + item.successRate + "% σε " + item.settled + " settled alerts. Να εξεταστεί αν τα σήματα αυτού του χρονικού παραθύρου χρειάζονται αυστηρότερα κριτήρια."
        });
      }
      if (!recommendations.length) recommendations.push({
        priority: "observe",
        title: "Δεν τεκμηριώνεται ακόμη αλλαγή",
        detail: "Το τρέχον δείγμα δεν δείχνει αρκετά μεγάλη, επαρκώς τεκμηριωμένη διαφορά ανά ομάδα. Διατηρούμε τους κανόνες και συνεχίζουμε τη μέτρηση."
      });
    }
    // Compare signal groups within each half, never against a pooled cross-half baseline.
    // Recommendations are research-only and require at least 20 settled alerts per segment.
    for (const phase of ["second_half"]) {
      const phaseRows = records.filter(row => row.phase === phase);
      const phaseOverall = summarize(phaseRows);
      if (phaseOverall.settled < 20) continue;
      for (const [field, label] of [
        ["minuteBand", "χρονικό παράθυρο έκδοσης alert"],
        ["onTargetBand", "πρόσφατα SOT 5λέπτου"],
        ["onTarget10mBand", "πρόσφατα SOT 10λέπτου"],
        ["shotQualityBand", "ποιότητα τελικών εντός περιοχής / μεγάλες ευκαιρίες"],
        ["liveConversionBand", "αποτελεσματικότητα SOT"],
        ["dirtySheetBand", "Dirty Sheet ιστορικό"],
        ["xGBand", "μεταβολή xG"],
        ["totalSotSupport", "υποστήριξη συνολικών SOT"],
        ["historicalOverSupport", "ιστορική υποστήριξη Over"]
      ]) {
        for (const item of segment(field, field, phaseRows)) {
          if (item.settled < 20 || item.successRate == null || item[field] === "missing") continue;
          const difference = item.successRate - phaseOverall.successRate;
          if (difference <= -10) recommendations.push({
            priority: "review",
            title: (phase === "first_half" ? "1ο ημίχρονο" : "2ο ημίχρονο") + " · επανέλεγχος " + label + " (" + item[field] + ")",
            detail: "Επιτυχία " + item.successRate + "% σε " + item.settled + " settled alerts, " + Math.abs(difference).toFixed(1) + " μονάδες κάτω από το αντίστοιχο ημίχρονο (" + phaseOverall.successRate + "%). Απαιτείται έλεγχος πριν από οποιαδήποτε αλλαγή."
          });
          if (difference >= 8) recommendations.push({
            priority: "test",
            title: (phase === "first_half" ? "1ο ημίχρονο" : "2ο ημίχρονο") + " · θετικό σήμα " + label + " (" + item[field] + ")",
            detail: "Επιτυχία " + item.successRate + "% σε " + item.settled + " settled alerts, " + difference.toFixed(1) + " μονάδες πάνω από το αντίστοιχο ημίχρονο. Χρειάζεται ανεξάρτητη επιβεβαίωση· δεν αλλάζει αυτόματα το live πρωτόκολλο."
          });
        }
      }
    }
    const dailyResult = await analyticsPool.query(
      "SELECT payload FROM alert_history WHERE payload->>'source'='server-push' AND COALESCE(payload->>'level','AI')='AI' AND created_at >= ((date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens')) AT TIME ZONE 'Europe/Athens') ORDER BY created_at DESC LIMIT 5000"
    );
    const dailyOutcomes = dailyResult.rows.map(row => String(row.payload?.betOutcome || 'pending').toLowerCase());
    const dailyWins = dailyOutcomes.filter(value => value === 'won').length;
    const dailyLosses = dailyOutcomes.filter(value => value === 'lost').length;
    const dailyPending = dailyOutcomes.filter(value => !['won','lost','push','void'].includes(value)).length;
    const dailyPushes = dailyOutcomes.filter(value => value === 'push').length;
    const dailyVoids = dailyOutcomes.filter(value => value === 'void').length;
    const dailySettled = dailyWins + dailyLosses;
    const report = {
      generatedAt: new Date().toISOString(),
      windowDays: 180,
      dailySummary: {
        date: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
        total: dailyOutcomes.length, wins: dailyWins, losses: dailyLosses, pending: dailyPending,
        pushes: dailyPushes, voids: dailyVoids, settled: dailySettled,
        successRate: dailySettled ? Math.round(dailyWins / dailySettled * 1000) / 10 : null,
        note: "AI alerts created today in Greece local time; excludes HI ACTIVITY observations."
      },
      method: "statistical_review_of_settled_server_generated_ai_alerts_second_half_only",
      automaticRuleChanges: false,
      sample: overall,
      dataQuality: {
        recordsAnalyzed: records.length,
        allSettledAlertsIn180Days: allRecords.length,
        researchScope: "second_half_46_to_88_only",
        alertsExcludedOutsideResearchScope: allRecords.length - records.length,
        alertsMissingOdds: records.filter(row => row.oddsBand === "missing").length,
        alertsMissingSignalStats: result.rows.filter(row => !row.payload?.statsAtSignal).length,
        alertsWithDirtySheetHistory: records.filter(row => row.dirtySheetBand !== "missing").length,
        minimumRecommendedSamplePerSegment: 20,
        note: "Μόνο πραγματικά server-generated AI alerts με καταγεγραμμένο αποτέλεσμα· δεν κατασκευάζονται αποτελέσματα."
      },
      byOdds: segment("oddsBand", "oddsBand"),
      byMinute: segment("minuteBand", "minuteBand"),
      bySignalWindow,
      byPeriod: segment("phase", "period"),
      byShots: [],
      byOnTarget: segment("onTargetBand", "onTargetBand"),
      byOnTarget10m: segment("onTarget10mBand", "onTarget10mBand"),
      byXG: segment("xGBand", "xGBand"),
      byDirtySheet: segment("dirtySheetBand", "dirtySheetBand"),
      byShotQuality: segment("shotQualityBand", "shotQualityBand"),
      byLiveConversion: segment("liveConversionBand", "liveConversionBand"),
      byTotalSotSupport: segment("totalSotSupport", "totalSotSupport"),
      byHistoricalOverSupport: segment("historicalOverSupport", "historicalOverSupport"),
      triggerEvaluation: {
        windowDays: 180,
        instrumentedAlerts: instrumentedTriggerRows.length,
        legacyUnattributedAlerts: legacyUnattributedAlerts,
        triggers: triggerPerformance,
        combinations: triggerCombinations,
        dangerousAttackSupport,
        note: "Η απόδοση υπολογίζεται μόνο από διακανονισμένα alerts με επαληθευμένο provider, fixture και σκορ. Τα παλαιότερα alerts χωρίς triggerIds δεν αποδίδονται εκ των υστέρων. Τα ποσοστά συνδυασμών δείχνουν συσχέτιση, όχι αιτιότητα."
      },
      missingData: { historicalOverSupport: records.filter(row => row.historicalOverSupport === null || row.historicalOverSupport === undefined).length },
      recommendations
    };
    await analyticsPool.query("INSERT INTO protocol_analyst_reports(generated_at,report) VALUES($1,$2::jsonb)", [report.generatedAt, JSON.stringify(report)]);
    await analyticsPool.query("DELETE FROM protocol_analyst_reports WHERE id NOT IN (SELECT id FROM protocol_analyst_reports ORDER BY generated_at DESC LIMIT 50)").catch(() => {});
    console.log("Goal Pulse protocol analyst completed:", JSON.stringify({ settledAlerts: overall.settled, successRate: overall.successRate, byPeriod: report.byPeriod, recommendations: recommendations.length }));
    return report;
  })().catch(error => {
    console.error("Goal Pulse protocol analyst failed:", error.message);
    return null;
  }).finally(() => { protocolAnalystRunInFlight = null; });
  return protocolAnalystRunInFlight;
}

async function savePushSubscription(subscription) {
  const endpoint = String(subscription?.endpoint || "");
  if (!endpoint.startsWith("https://") || !subscription?.keys?.p256dh || !subscription?.keys?.auth) throw new Error("Invalid push subscription");
  pushSubscriptions.set(endpoint, subscription);
  if (await ensurePushDb()) {
    await analyticsPool.query(
      "INSERT INTO push_subscriptions(endpoint,subscription,created_at,updated_at) VALUES($1,$2::jsonb,NOW(),NOW()) ON CONFLICT(endpoint) DO UPDATE SET subscription=EXCLUDED.subscription,updated_at=NOW()",
      [endpoint, JSON.stringify(subscription)]
    );
  }
}
function formatPushMatchContext(context) {
  if (!context || typeof context !== "object") return "";
  const clean = value => String(value == null ? "" : value).replace(/[\\r\\n]+/g, " ").trim();
  const league = clean(context.league) || "Διοργάνωση μη διαθέσιμη";
  const country = clean(context.country) || "Χώρα μη διαθέσιμη";
  const home = clean(context.home) || "Γηπεδούχος";
  const away = clean(context.away) || "Φιλοξενούμενος";
  const minute = clean(context.minute);
  const score = context.score && context.score.home != null && context.score.away != null
    ? String(context.score.home) + "–" + String(context.score.away) : "";
  return [league + " · " + country, home + " – " + away, minute, score].filter(Boolean).join(" | ");
}
async function sendPushToSubscribers(payload) {
  if (payload && payload.matchContext) {
    const matchLine = formatPushMatchContext(payload.matchContext);
    if (matchLine) payload = { ...payload, body: matchLine + (payload.body ? " | " + String(payload.body) : "") };
    const { matchContext, ...pushPayload } = payload;
    payload = pushPayload;
  }
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return { sent: 0, failed: 0, configured: false };
  let subscriptions = [...pushSubscriptions.values()];
  if (await ensurePushDb()) {
    try {
      const result = await analyticsPool.query("SELECT subscription FROM push_subscriptions");
      subscriptions = result.rows.map(row => row.subscription);
    } catch {}
  }
  let sent = 0, failed = 0;
  await Promise.all(subscriptions.map(async subscription => {
    try {
      const pushResponse = await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 300, urgency: "high" });
      sent++;
      console.info("GoalMatrix push service accepted notification:", JSON.stringify({
        statusCode: Number(pushResponse?.statusCode || pushResponse?.status || 0),
        providerResponseReceived: true,
        ttlSeconds: 300,
        urgency: "high",
        endpointHost: (() => { try { return new URL(subscription.endpoint).host; } catch { return "invalid"; } })()
      }));
    } catch (error) {
      failed++;
      console.error("Goal Pulse push delivery failed:", JSON.stringify({
        statusCode: Number(error.statusCode || 0),
        message: String(error.message || "unknown push error").slice(0, 180),
        endpointHost: (() => { try { return new URL(subscription.endpoint).host; } catch { return "invalid"; } })()
      }));
      if (error.statusCode === 404 || error.statusCode === 410) {
        console.warn("Removing expired Goal Pulse push subscription:", JSON.stringify({
          statusCode: error.statusCode,
          endpointHost: (() => { try { return new URL(subscription.endpoint).host; } catch { return "invalid"; } })()
        }));
        pushSubscriptions.delete(subscription.endpoint);
        if (await ensurePushDb()) await analyticsPool.query("DELETE FROM push_subscriptions WHERE endpoint=$1", [subscription.endpoint]).catch(() => {});
      }
    }
  }));
  return { sent, failed, configured: true };
}
// Cloud Alert and Matrix Alert have independent evaluators, scanners, stores and gates.
const CLOUD_ALERT_SCANNER_ENABLED = process.env.CLOUD_ALERT_SCANNER_ENABLED !== "false";
const CLOUD_ALERT_PUSH_ENABLED = process.env.CLOUD_ALERT_PUSH_ENABLED === "true";
const MATRIX_ALERT_PUSH_ENABLED = process.env.MATRIX_ALERT_PUSH_ENABLED === "true" ||
  (process.env.MATRIX_ALERT_PUSH_ENABLED == null && process.env.CLOUD_ALERT_PUSH_ENABLED === "true"); // legacy fallback only when the Matrix gate is unset
const cloudAlertRuntime = createCloudAlertRuntime({ getPool: () => cloudAlertPool, sendPush: sendPushToSubscribers, pushEnabled: CLOUD_ALERT_PUSH_ENABLED });
const cloudAlertSettlement = createCloudAlertSettlement({ getPool: () => cloudAlertPool, ensureSignalSchema: () => cloudAlertRuntime.ensureSchema() });
const cloudAlertScanner = createCloudAlertScanner({
  baseUrl: "http://127.0.0.1:" + PORT,
  runtime: cloudAlertRuntime,
  settlement: cloudAlertSettlement,
  pushEnabled: CLOUD_ALERT_PUSH_ENABLED
});
const matrixAlertRuntime = createMatrixAlertRuntime({ getPool: () => cloudAlertPool, sendPush: sendPushToSubscribers, pushEnabled: MATRIX_ALERT_PUSH_ENABLED });
const matrixAlertSettlement = createMatrixAlertSettlement({ getPool: () => cloudAlertPool, ensureSignalSchema: () => matrixAlertRuntime.ensureSchema() });
const matrixAlertScanner = createMatrixAlertScanner({
  baseUrl: "http://127.0.0.1:" + PORT,
  runtime: matrixAlertRuntime,
  settlement: matrixAlertSettlement,
  pushEnabled: MATRIX_ALERT_PUSH_ENABLED
});
// Independent LIVE INTELLIGENCE scanner. It observes its own analysis endpoint,
// persists only its own state/history, and never writes to other protocol stores.
const liveIntelligenceRuntime = createLiveIntelligenceRuntime({
  getPool: () => analyticsPool,
  sendPush: sendPushToSubscribers,
  intervalMs: 30000,
  getMatches: async () => {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const response = await fetch("http://127.0.0.1:" + PORT + "/api/live-intelligence?date=" + date, {
      headers: { "Accept": "application/json" },
      signal: AbortSignal.timeout(55000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.independent !== true) throw new Error(data.error || ("LIVE INTELLIGENCE feed HTTP " + response.status));
    return Array.isArray(data.matches) ? data.matches : [];
  }
});
function pushRequestAllowed(req, res) {
  const origin = req.headers.origin || "";
  if (!isAllowedOrigin(origin)) { send(res, 403, { error: "Origin not allowed" }); return false; }
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
  const rateKey = ip + ":" + new URL(req.url, "http://localhost").pathname;
  const now = Date.now(), previous = pushRateLimit.get(rateKey) || 0;
  if (now - previous < 800) { send(res, 429, { error: "Too many requests" }); return false; }
  pushRateLimit.set(rateKey, now);
  return true;
}
async function readJsonBody(req, maxBytes = 20000) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > maxBytes) throw new Error("Request body too large");
  }
  return JSON.parse(raw || "{}");
}

const cache = new Map();
// All scanner scopes consume one normalized live snapshot per date.
const sharedLiveMetricsCoordinator = createSharedLiveMetricsCoordinator({ ttlMs: 15000, maxEntries: 8 });
const pitchInflight = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const SCOREBOARD_STALE_TTL_MS = 15 * 1000;
const SCOREBOARD_LEAGUES = [
  "eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "por.1", "ned.1", "sco.1", "gre.1", "tur.1", "bra.1", "arg.1", "usa.1", "mex.1", "aus.1", "eng.2", "esp.2", "ita.2", "ger.2", "fra.2", "bel.1", "aut.1", "sui.1", "den.1", "nor.1", "swe.1", "pol.1", "jpn.1", "kor.1", "sau.1", "bra.2", "eng.3", "eng.4", "ita.3", "ger.3", "fra.3", "por.2", "ned.2", "sco.2", "bel.2", "aut.2", "sui.2", "den.2", "nor.2", "swe.2", "pol.2", "tur.2", "usa.2", "bra.3", "arg.2", "uefa.champions", "uefa.europa", "uefa.europa.conf", "eng.fa", "eng.league_cup", "esp.copa_del_rey", "esp.super_cup", "ita.coppa_italia", "ita.super_cup", "ger.dfb_pokal", "ger.super_cup", "fra.coupe_de_france", "ned.cup", "sco.tennents", "sco.cis", "por.taca.portugal", "gre.cup", "arg.copa", "bra.copa_do_brazil", "conmebol.libertadores", "conmebol.sudamericana", "eng.5", "eng.6", "eng.7", "esp.3", "ita.4", "ger.4", "fra.4", "por.3", "ned.3", "gre.2", "bra.4", "arg.3", "jpn.2", "kor.2", "aus.2", "usa.nwsl", "eng.w.1", "esp.w.1", "fra.w.1", "uefa.nations", "fifa.world", "fifa.worldq.uefa", "fifa.worldq.conmebol", "conmebol.copa_america", "concacaf.gold", "concacaf.nations", "caf.nations", "afc.asian.cup", "fifa.cwc", "fifa.friendly", "ita.w.1", "ger.w.1", "por.w.1", "mex.w.1", "bra.w.1", "arg.w.1", "aus.w.1", "uefa.w.champions", "chi.1", "col.1", "uru.1", "par.1", "ecu.1", "per.1", "bol.1", "ven.1", "crc.1", "egy.1", "rsa.1", "mar.1", "irn.1", "qat.1", "uae.1", "ind.1", "tha.1", "idn.1", "mys.1", "irl.1", "isl.1", "fin.1", "rou.1", "cro.1", "srb.1", "cze.1", "svk.1", "hun.1", "bul.1", "ukr.1", "rus.1", "nzl.1", "chi.2", "col.2", "uru.2", "par.2", "ecu.2", "per.2", "rou.2", "cro.2", "cze.2", "irl.2", "fin.2", "isl.2", "irq.1", "aze.1", "arm.1", "int.ukrainian_youth"
];
// Probe every configured ESPN competition once after startup. If ESPN returns
// HTTP 400, skip that path for the rest of this process to avoid repeated failures.
// This keeps historical exclusions from permanently hiding competitions that may
// now be available, without changing match selection or alert protocols.
const ESPN_UNSUPPORTED_LEAGUES = new Set();
const scoreboardCache = new Map();
const scoreboardInflight = new Map();
const sportScoreWidgetSlugCache = { at: 0, map: new Map() };
const sportScoreMatchDetailCache = new Map();
// Timestamp of the last actual outbound detail request per fixture slug.
const sportScoreFixtureRequestState = new Map();
// SportScore's widget edge cache is ~60 seconds; reuse detail payloads for that window.
const SPORT_SCORE_DETAIL_CACHE_MS = 60 * 1000;
// SportScore rate-limits detail widgets across both live-metrics scopes.
// Keep a rolling request budget and rotate fixture order so the same first
// matches are not the only ones that ever receive fresh statistics.
const SPORT_SCORE_DETAIL_RATE_WINDOW_MS = 60 * 1000;
const SPORT_SCORE_DETAIL_MAX_REQUESTS_PER_WINDOW = 12;
let sportScoreDetailRequestTimes = [];
let sportScoreDetailRotationCursor = 0;
// Observability only: consecutive live-scan cycles since each fixture last received a fresh detail request.
const sportScoreDetailCycleWaits = new Map();
function reserveSportScoreDetailRequest(now = Date.now()) {
  sportScoreDetailRequestTimes = sportScoreDetailRequestTimes.filter(at => now - at < SPORT_SCORE_DETAIL_RATE_WINDOW_MS);
  if (sportScoreDetailRequestTimes.length >= SPORT_SCORE_DETAIL_MAX_REQUESTS_PER_WINDOW) return false;
  sportScoreDetailRequestTimes.push(now);
  return true;
}
// A 429 pauses all detail requests briefly instead of retrying every match independently.
const SPORT_SCORE_DETAIL_MIN_GAP_MS = 3000;
let sportScoreDetailLastOutboundAt = 0;
let sportScoreDetail429Streak = 0;
let sportScoreDetailCooldownUntil = 0;
function getSportScoreRetryAfterMs(response, now = Date.now()) {
  const value = String(response?.headers?.get("retry-after") || "").trim();
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const retryAt = Date.parse(value);
  return Number.isFinite(retryAt) && retryAt > now ? retryAt - now : null;
}
const sportScoreMatchDetailInflight = new Map();
const sportScoreDetailScheduler = createFairRequestScheduler({
  scopeOrder: ["settlement", "cloud-alert", "matrix-alert", "high-activity", "default"],
  // Provider pacing is enforced immediately before outbound requests below.
  // The scheduler itself must drain blocked work promptly so a full 12/minute
  // budget cannot keep the entire /api/live-metrics response waiting for minutes.
  minGapMs: 0
});
function withSportScoreDetailSlot(task, scope = "default") {
  // One shared round-robin queue prevents any scanner scope from monopolizing
  // the global rolling request budget when multiple scopes have pending work.
  return sportScoreDetailScheduler.run(scope, task);
}
// Share ESPN's per-match summary between AI/VIP, HI Activity, and push scans.
// A short TTL limits duplicate provider calls while keeping live stats reasonably fresh.
const espnSoccerSummaryCache = new Map();
const espnSoccerSummaryInflight = new Map();
const ESPN_SOCCER_SUMMARY_CACHE_MS = 12000;
async function fetchEspnSoccerSummary(leagueCode, eventId) {
  const league = String(leagueCode || "");
  const event = String(eventId || "");
  const key = league + ":" + event;
  const now = Date.now();
  const cached = espnSoccerSummaryCache.get(key);
  if (cached && now - cached.at < ESPN_SOCCER_SUMMARY_CACHE_MS) {
    return { ok: true, status: 200, payload: cached.payload, cached: true };
  }
  if (espnSoccerSummaryInflight.has(key)) return espnSoccerSummaryInflight.get(key);
  const request = (async () => {
    const path = "/apis/site/v2/sports/soccer/" + encodeURIComponent(espnLeagueSlug(league)) +
      "/summary?event=" + encodeURIComponent(event);
    let response = await fetch("https://site.api.espn.com" + path, {
      headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(8000)
    });
    if ([403, 429].includes(response.status) || response.status >= 500) {
      response = await fetch("https://site.web.api.espn.com" + path, {
        headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(8000)
      });
    }
    if (!response.ok) return { ok: false, status: response.status, payload: null, cached: false };
    const payload = await response.json();
    espnSoccerSummaryCache.set(key, { at: Date.now(), payload });
    if (espnSoccerSummaryCache.size > 500) {
      const oldest = [...espnSoccerSummaryCache.entries()].sort((a, b) => a[1].at - b[1].at);
      for (let i = 0; i < oldest.length - 500; i++) espnSoccerSummaryCache.delete(oldest[i][0]);
    }
    return { ok: true, status: response.status, payload, cached: false };
  })();
  espnSoccerSummaryInflight.set(key, request);
  try {
    return await request;
  } finally {
    if (espnSoccerSummaryInflight.get(key) === request) espnSoccerSummaryInflight.delete(key);
  }
}

async function fetchSportScoreMatchDetail(slug, cycleAudit = null, scope = "default", exactId = false) {
  const matchIdentifier = String(slug || "");
  const key = exactId ? "id:" + matchIdentifier : matchIdentifier;
  const now = Date.now();
  const cached = sportScoreMatchDetailCache.get(key);
  if (cached && now - cached.at < SPORT_SCORE_DETAIL_CACHE_MS) {
    if (cycleAudit) cycleAudit.cacheHits++;
    return { ok: true, status: 200, payload: cached.payload, cached: true };
  }
  const staleCache = cached ? { stalePayload: cached.payload, staleAt: cached.at } : {};
  if (now < sportScoreDetailCooldownUntil) {
    return { ok: false, status: 429, payload: null, cached: false, cooldown: true, retryAt: sportScoreDetailCooldownUntil, ...staleCache };
  }
  if (sportScoreMatchDetailInflight.has(key)) {
    if (cycleAudit) cycleAudit.inflightHits++;
    return sportScoreMatchDetailInflight.get(key);
  }
  // Cooldown and request budget are checked again inside the request slot.
  // A caller may wait in the queue while another request receives HTTP 429.
  // Reserving here (before the queue) would let those waiters leak through
  // after the cooldown starts.
  const request = (async () => {
    const url = "https://sportscore.com/api/widget/match/?sport=football&" + (exactId ? "id=" : "slug=") + encodeURIComponent(matchIdentifier) + "&src=goal-pulse";
    let lastStatus = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      let response;
      try {
        response = await withSportScoreDetailSlot(async () => {
          // Pace actual outbound requests, not queued/blocked work. When the
          // 12-per-60-second budget is exhausted, queued callers return a
          // rate-limited result immediately instead of waiting for future slots.
          const pacingWaitMs = Math.max(0, SPORT_SCORE_DETAIL_MIN_GAP_MS - (Date.now() - sportScoreDetailLastOutboundAt));
          if (pacingWaitMs > 0) await new Promise(resolve => setTimeout(resolve, pacingWaitMs));
          const requestAt = Date.now();
          if (requestAt < sportScoreDetailCooldownUntil) {
            return { blocked: true, cooldown: true, retryAt: sportScoreDetailCooldownUntil };
          }
          // Reserve only when a slot is actually available and immediately
          // before the outbound request, so queued work cannot bypass 429.
          if (!reserveSportScoreDetailRequest(requestAt)) {
            return { blocked: true, rateLimited: true };
          }
          if (cycleAudit) cycleAudit.newRequests++;
          sportScoreFixtureRequestState.set(key, requestAt);
          sportScoreDetailLastOutboundAt = requestAt;
          return fetch(url, {
            headers: { "Accept": "application/json" },
            signal: AbortSignal.timeout(10000)
          });
        }, scope);
        if (response?.blocked) {
          return {
            ok: false,
            status: 429,
            payload: null,
            cached: false,
            cooldown: Boolean(response.cooldown),
            rateLimited: Boolean(response.rateLimited),
            retryAt: response.retryAt,
            ...staleCache
          };
        }
      } catch (error) {
        if (attempt === 2) return { ok: false, status: 0, payload: null, cached: false, networkError: true, ...staleCache };
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
        continue;
      }
      lastStatus = response.status;
      if (response.ok) {
        sportScoreDetail429Streak = 0;
        const payload = await response.json();
        sportScoreMatchDetailCache.set(key, { at: Date.now(), payload });
        if (sportScoreMatchDetailCache.size > 240) {
          const oldest = [...sportScoreMatchDetailCache.entries()].sort((a, b) => a[1].at - b[1].at);
          for (let i = 0; i < oldest.length - 240; i++) sportScoreMatchDetailCache.delete(oldest[i][0]);
        }
        return { ok: true, status: response.status, payload, cached: false };
      }
      if (response.status === 429) {
        sportScoreDetail429Streak = Math.min(8, sportScoreDetail429Streak + 1);
        const retryAfterMs = getSportScoreRetryAfterMs(response);
        // Honor Retry-After exactly; otherwise back off 75s, 150s, then cap at 180s.
        const cooldownMs = getSportScore429CooldownMs(sportScoreDetail429Streak, retryAfterMs);
        sportScoreDetailCooldownUntil = Math.max(sportScoreDetailCooldownUntil, Date.now() + cooldownMs);
        const providerErrorPayload = await response.clone().json().catch(() => null);
        const providerRateLimitDiagnostic = getSportScore429Diagnostic(response, providerErrorPayload);
        console.warn("[SportScore detail HTTP 429]", JSON.stringify({
          scope, slug: key, retryAfterMs, cooldownMs,
          rollingRequests: sportScoreDetailRequestTimes.length,
          ...providerRateLimitDiagnostic,
          cooldownUntil: new Date(sportScoreDetailCooldownUntil).toISOString()
        }));
        return { ok: false, status: 429, payload: null, cached: false, cooldown: true, provider429: true, retryAfterMs: cooldownMs, retryAt: sportScoreDetailCooldownUntil, ...staleCache };
      }
      if (![500, 502, 503, 504].includes(response.status) || attempt === 2) {
        return { ok: false, status: response.status, payload: null, cached: false, ...staleCache };
      }
      const retryDelay = Math.min(4000, 700 * (2 ** attempt));
      await new Promise(resolve => setTimeout(resolve, retryDelay));
    }
    return { ok: false, status: lastStatus, payload: null, cached: false, ...staleCache };
  })();
  sportScoreMatchDetailInflight.set(key, request);
  try { return await request; }
  finally { sportScoreMatchDetailInflight.delete(key); }
}

const liveHistory = new Map();
// HI Activity and Cloud Alert each own isolated rolling histories.
const highActivityLiveHistory = new Map();
const cloudAlertLiveHistory = new Map();
function resolveDatabaseUrl(raw) {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  // These compatibility rules are specific to the Render deployment. Do not
  // rewrite a database host when this same API is deployed on another platform.
  const onRender = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID);
  const renderHost = "dpg-db9t153rjlhs7382ko40-a";
  if (/^[a-f0-9]{32}$/i.test(trimmed)) {
    if (!onRender) {
      console.warn("DATABASE_URL looks like a password rather than a connection URL; database disabled.");
      return "";
    }
    const username = process.env.PGUSER || "goal_pulse_memberships_user";
    const database = process.env.PGDATABASE || "goal_pulse_memberships";
    const password = process.env.PGPASSWORD || process.env.DATABASE_PASSWORD || trimmed;
    return "postgresql://" + encodeURIComponent(username) + ":" + encodeURIComponent(password) + "@" + renderHost + "/" + encodeURIComponent(database);
  }
  // Keep a valid platform-provided connection URL unchanged outside Render.
  try {
    const parsed = new URL(trimmed);
    if (onRender && (parsed.hostname.toLowerCase() === "base" ||
        parsed.hostname.toLowerCase() === renderHost)) {
      parsed.hostname = renderHost;
    }
    return parsed.toString();
  } catch {
    if (!onRender) return trimmed;
    // Render-only fallback for its known placeholder hostname.
    return trimmed
      .replace(/@base(?=[:/?#]|$)/i, "@" + renderHost)
      .replace(/:\/\/base(?=[:/?#]|$)/i, "://" + renderHost)
      .replace(/@dpg-db9t153rjlhs7382ko40-a(?=[:/?#]|$)/i, "@" + renderHost)
      .replace(/:\/\/dpg-db9t153rjlhs7382ko40-a(?=[:/?#]|$)/i, "://" + renderHost);
  }
}
function getConfiguredDatabaseUrl() {
  const directUrl = process.env.DATABASE_URL || process.env.ConnectionStrings__DefaultConnection || process.env.ConnectionStrings__Default || "";
  if (directUrl.trim()) return directUrl;
  // VibeNest may expose PostgreSQL credentials as separate environment variables.
  const host = process.env.POSTGRES_HOST || process.env.PGHOST || "";
  const user = process.env.POSTGRES_USER || process.env.PGUSER || "";
  const password = process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD || "";
  const database = process.env.POSTGRES_DB || process.env.PGDATABASE || "";
  const port = process.env.POSTGRES_PORT || process.env.PGPORT || "5432";
  if (!host || !user || !password || !database) return "";
  return "postgresql://" + encodeURIComponent(user) + ":" + encodeURIComponent(password) +
    "@" + host + ":" + encodeURIComponent(port) + "/" + encodeURIComponent(database);
}
const resolvedDatabaseUrl = resolveDatabaseUrl(getConfiguredDatabaseUrl());
// node-postgres lets SSL query parameters in connectionString override the
// explicit ssl object. Aiven service URIs can include verify-ca/verify-full
// parameters that reject Aiven's provider certificate chain in this runtime.
// Keep TLS encryption enabled, but let the explicit Pool SSL configuration
// control certificate verification instead of conflicting URI parameters.
function getPoolConnectionString(raw) {
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    for (const key of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}
const poolConnectionString = getPoolConnectionString(resolvedDatabaseUrl);
// Aiven PostgreSQL uses a project-specific CA. Set AIVEN_CA_CERT in the
// hosting environment to enable full server-certificate verification.
// Railway supports multiline values; escaped \\n sequences are normalized too.
const aivenCaCertificate = String(process.env.AIVEN_CA_CERT || "").replace(/\\n/g, "\n").trim();
const poolHost = (() => { try { return new URL(poolConnectionString).hostname; } catch { return ""; } })();
const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(poolHost);
const poolSsl = isLocalDatabase
  ? false
  : aivenCaCertificate
    ? { rejectUnauthorized: true, ca: aivenCaCertificate }
    : { rejectUnauthorized: false };
if (poolConnectionString && !isLocalDatabase && !aivenCaCertificate) {
  console.warn("Aiven PostgreSQL TLS: encrypted connection active, but certificate verification is not enabled; configure AIVEN_CA_CERT to verify the Aiven CA.");
}
const analyticsPool = poolConnectionString && Pool ? new Pool({
  connectionString: poolConnectionString,
  ssl: poolSsl,
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 15000
}) : null;
const { getPregames260DurableService } = createPregames260DurableServiceFactory({
  getMode: getPregames260Mode,
  pool: analyticsPool,
  createLedger: createPregames260LedgerPg,
  createAuditWriter,
  createService: createShadowLedgerService,
  rootDir: path.join(ROOT, "data", "pregames-260-shadow-audit")
});
// Durable PostgreSQL quota: fail closed if storage is unavailable; shared across restarts/instances.
const soccerDataRequestBudget = createDailyRequestBudget({
  pool: analyticsPool, provider: "soccer-data", limit: SOCCER_DATA_DAILY_REQUEST_LIMIT
});
const goalApiRequestBudget = createDailyRequestBudget({
  pool: analyticsPool, provider: "goal-api-live-stats", limit: GOAL_API_DAILY_REQUEST_LIMIT
});
// Keep Cloud Alert persistence isolated from the shared analytics pool.
// This prevents unrelated history/analytics queries from starving live alert
// reconciliation and push-state transactions.
const cloudAlertPool = poolConnectionString && Pool ? new Pool({
  connectionString: poolConnectionString,
  ssl: poolSsl,
  max: 1,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000
}) : null;
const competitionHistoryStore = createCompetitionHistoryStore({ pool: analyticsPool });
const pregameStore = analyticsPool ? createPregameStore({ pool: analyticsPool }) : null;
const pregameMatchEventsCache = new Map();
const pregameRuntime = pregameStore ? createPregameRuntime({
  store: pregameStore,
  fetchScoreboard: async date => {
    const response = await fetch("http://127.0.0.1:" + PORT + "/api/scoreboard?date=" + encodeURIComponent(date), { signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error("Pregame scoreboard HTTP " + response.status);
    return response.json();
  },
  fetchHistory: async (leagueCode, kickoffDate, options = {}) => {
    const year = Number(String(kickoffDate).slice(0, 4));
    const month = Number(String(kickoffDate).slice(4, 6));
    const calendarSeason = ["bra.1", "arg.1", "usa.1", "bra.copa_do_brazil", "arg.copa", "conmebol.libertadores", "conmebol.sudamericana"].includes(leagueCode);
    const currentSeason = calendarSeason ? year : month >= 7 ? year : year - 1;
    const season = currentSeason + (Number(options?.seasonOffset) || 0);
    const endpoint = "http://127.0.0.1:" + PORT + "/api/competition-history?league=" + encodeURIComponent(leagueCode) + "&season=" + season;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error("Pregame history HTTP " + response.status);
    const snapshot = await response.json();
    return { ...snapshot, season, seasonOffset: Number(options?.seasonOffset) || 0 };
  },
  fetchMatchEvents: async matchId => {
    const id = String(matchId || "");
    if (!/^m_[A-Za-z0-9]{6}$/.test(id)) return null;
    const cached = pregameMatchEventsCache.get(id);
    if (cached && Date.now() - cached.at < 24 * 60 * 60 * 1000) return cached.events;
    const payload = await pitchGet("/v1/matches/" + encodeURIComponent(id) + "/events", 24 * 60 * 60 * 1000);
    const events = Array.isArray(payload?.data?.events) ? payload.data.events : null;
    if (events) pregameMatchEventsCache.set(id, { at: Date.now(), events });
    return events;
  }
}) : null;
// Dedicated pool prevents shared analytics traffic from starving HI Activity history.
const highActivityHistoryPool = poolConnectionString && Pool ? new Pool({
  connectionString: poolConnectionString,
  ssl: poolSsl,
  max: 2,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000
}) : null;
if (!ISOLATED_TEST_BOOT) {
  ensureAlertHistoryDb().then(ready => console.log('Persistent alert history schema:', ready ? 'ready' : 'unavailable')).catch(error => console.error('Persistent alert history initialization failed:', error.message));
}
let analyticsDbInit = null;
let analyticsDbWarningLogged = false;

async function ensureAnalyticsDb() {
  if (!analyticsPool) return false;
  if (!analyticsDbInit) {
    analyticsDbInit = analyticsPool.query(`
      CREATE TABLE IF NOT EXISTS live_stat_snapshots (
        id BIGSERIAL PRIMARY KEY,
        event_id TEXT NOT NULL,
        match_date TEXT NOT NULL,
        team_name TEXT NOT NULL,
        observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        shots_on_target DOUBLE PRECISION,
        corners DOUBLE PRECISION,
        attacks DOUBLE PRECISION,
        dangerous_attacks DOUBLE PRECISION,
        minute TEXT
      );
      ALTER TABLE live_stat_snapshots ADD COLUMN IF NOT EXISTS attacks DOUBLE PRECISION;
      ALTER TABLE live_stat_snapshots ADD COLUMN IF NOT EXISTS dangerous_attacks DOUBLE PRECISION;
      CREATE INDEX IF NOT EXISTS live_stat_snapshots_event_team_time_idx
        ON live_stat_snapshots (event_id, team_name, observed_at DESC);
      CREATE INDEX IF NOT EXISTS live_stat_snapshots_time_idx
        ON live_stat_snapshots (observed_at DESC);
    `).then(() => true).catch(error => {
      analyticsDbInit = null;
      if (!analyticsDbWarningLogged) {
        console.error("Goal Pulse analytics database unavailable; using in-memory fallback:", error.message);
        analyticsDbWarningLogged = true;
      }
      return false;
    });
  }
  return analyticsDbInit;
}

if (!ISOLATED_TEST_BOOT) {
ensureAnalyticsDb().then(async ready => {
  if (!ready) return;
  let client;
  try {
    client = await analyticsPool.connect();
    await client.query("BEGIN");
    const probeEventId = "goal-pulse-db-write-test-" + Date.now();
    const inserted = await client.query(
      "INSERT INTO live_stat_snapshots (event_id, match_date, team_name, shots_on_target) VALUES ($1, $2, $3, $4) RETURNING id, event_id",
      [probeEventId, new Date().toISOString().slice(0, 10), "Goal Pulse DB write test", 1]
    );
    const verified = await client.query("SELECT id FROM live_stat_snapshots WHERE id = $1 AND event_id = $2", [inserted.rows[0].id, probeEventId]);
    await client.query("ROLLBACK");
    const counts = await analyticsPool.query("SELECT COUNT(*)::int AS snapshot_count, COUNT(DISTINCT event_id)::int AS event_count FROM live_stat_snapshots");
    console.log("Goal Pulse analytics database write test:", JSON.stringify({
      connected: true,
      schemaReady: true,
      insertVerified: verified.rowCount === 1,
      testRowRolledBack: true,
      savedSnapshots: counts.rows[0].snapshot_count,
      savedEvents: counts.rows[0].event_count
    }));
  } catch (error) {
    if (client) { try { await client.query("ROLLBACK"); } catch (_) {} }
    console.error("Goal Pulse analytics database write test failed:", error.code || error.message);
  } finally {
    if (client) client.release();
  }
});
}

async function persistRollingTrends(matches, date, scope = "default") {
  if (!analyticsPool || !await ensureAnalyticsDb()) return false;
  try {
    const snapshots = [];
    for (const match of matches) for (const team of match.teams || []) {
      const hasPersistableStat = ["shotsOnTarget", "corners", "attacks", "dangerousAttacks"]
        .some(key => team[key] != null && Number.isFinite(Number(team[key])));
      if (team.team && hasPersistableStat) {
        snapshots.push([String(match.eventId), date, String(team.team), team.shotsOnTarget, team.corners, team.attacks, team.dangerousAttacks, String(match.minute || "")]);
      }
    }
    // Continue reading persisted baselines even when this cycle has no fresh stats.
    let insertedRows = 0;
    if (snapshots.length) {
      const values = [];
      const tuples = snapshots.map((row, index) => {
        const n = index * 8;
        values.push(...row);
        return `($${n+1}::text, $${n+2}::text, $${n+3}::text, $${n+4}::double precision, $${n+5}::double precision, $${n+6}::double precision, $${n+7}::double precision, $${n+8}::text)`;
      });
      // All scanner scopes contribute to one persistent SOT history. Avoid writing
    // duplicate samples when AI, HI Activity and Cloud Alert inspect the same
    // fixture close together. If an earlier scope had no SOT, a later scope may
    // still contribute the first real SOT sample inside this interval.
      const snapshotInsert = await analyticsPool.query(
      `INSERT INTO live_stat_snapshots
       (event_id, match_date, team_name, observed_at, shots_on_target, corners, attacks, dangerous_attacks, minute)
       SELECT incoming.event_id, incoming.match_date, incoming.team_name, NOW(),
              incoming.shots_on_target, incoming.corners, incoming.attacks,
              incoming.dangerous_attacks, incoming.minute
       FROM (VALUES ${tuples.join(", ")}) AS incoming
         (event_id, match_date, team_name, shots_on_target, corners, attacks, dangerous_attacks, minute)
       WHERE NOT EXISTS (
         SELECT 1
         FROM live_stat_snapshots recent
         WHERE recent.event_id = incoming.event_id
           AND recent.match_date = incoming.match_date
           AND LOWER(recent.team_name) = LOWER(incoming.team_name)
           AND recent.observed_at >= NOW() - INTERVAL '45 seconds'
           AND (incoming.shots_on_target IS NULL OR recent.shots_on_target IS NOT NULL)
       )`, values
      );
      insertedRows = snapshotInsert.rowCount;
    }
    const eventIds = [...new Set(matches.map(match => String(match.eventId)).filter(Boolean))];
    const persistedCheck = await analyticsPool.query(
      `SELECT COUNT(*)::int AS snapshots, COUNT(DISTINCT event_id)::int AS events
       FROM live_stat_snapshots
       WHERE event_id = ANY($1::text[]) AND match_date = $2`,
      [eventIds, date]
    );
    console.log("Goal Pulse live snapshot persistence verified:", JSON.stringify({
      date, scope, attemptedRows: snapshots.length, insertedRows,
      savedSnapshotsForEvents: persistedCheck.rows[0].snapshots,
      savedEventsForDate: persistedCheck.rows[0].events
    }));
    const baselines = {};
    for (const minutes of [5, 10]) {
      const result = await analyticsPool.query(
        `SELECT DISTINCT ON (event_id, team_name)
           event_id, team_name, observed_at, shots_on_target, corners, attacks, dangerous_attacks
         FROM live_stat_snapshots
         WHERE event_id = ANY($1::text[])
           AND (
             shots_on_target IS NOT NULL
             OR corners IS NOT NULL
             OR attacks IS NOT NULL
             OR dangerous_attacks IS NOT NULL
           )
           AND observed_at <= NOW() - ($2::interval)
           AND observed_at >= NOW() - ($2::interval + $3::interval)
         ORDER BY event_id, team_name, observed_at DESC`,
        [eventIds, minutes + " minutes", minutes === 5 ? "2 minutes" : "3 minutes"]
      );
      baselines[minutes] = result.rows;
    }
    for (const match of matches) {
      const makeWindow = minutes => {
        const teams = (match.teams || []).map(team => {
          const previous = baselines[minutes].find(row =>
            row.event_id === String(match.eventId) &&
            String(row.team_name).trim().toLowerCase() === String(team.team || "").trim().toLowerCase()
          );
          const delta = (currentKey, previousKey = currentKey) => {
            const current = team[currentKey];
            const old = previous?.[previousKey];
            if (!previous || current == null || old == null || !Number.isFinite(Number(current)) || !Number.isFinite(Number(old))) return null;
            return Math.max(0, Number(current) - Number(old));
          };
          return {
            team: team.team,
            shotsOnTarget: delta("shotsOnTarget", "shots_on_target"),
            corners: delta("corners"),
            attacks: delta("attacks"),
            dangerousAttacks: delta("dangerousAttacks", "dangerous_attacks")
          };
        });
        const baselineTimes = baselines[minutes]
          .filter(row => row.event_id === String(match.eventId))
          .map(row => new Date(row.observed_at).getTime())
          .filter(Number.isFinite);
        const sampleMinutes = baselineTimes.length
          ? Math.round((Date.now() - Math.max(...baselineTimes)) / 60000)
          : minutes;
        return {
          available: teams.some(team => team.shotsOnTarget != null || team.corners != null || team.attacks != null || team.dangerousAttacks != null),
          sampleMinutes,
          teams
        };
      };
      match.trend = { source: "PostgreSQL-persisted cumulative-stat deltas", window5m: makeWindow(5), window10m: makeWindow(10) };
    }
    console.log("Goal Pulse rolling trend verification:", JSON.stringify({
      date, scope, liveMatchesChecked: matches.length,
      window5mAvailable: matches.filter(match => match.trend?.window5m?.available).length,
      window10mAvailable: matches.filter(match => match.trend?.window10m?.available).length,
      persistedBaselineRows5m: baselines[5].length,
      persistedBaselineRows10m: baselines[10].length
    }));
    return true;
  } catch (error) {
    if (!analyticsDbWarningLogged) {
      console.error("Goal Pulse persistent trend storage failed; using in-memory fallback:", error.message);
      analyticsDbWarningLogged = true;
    }
    return false;
  }
}



function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

function pitchLeagueAliases(code) {
  const aliases = {
    "eng.1":["premier league"],"eng.2":["championship"],"eng.3":["league one"],"eng.4":["league two"],"eng.5":["national league"],"eng.w.1":["women\u0027s super league","barclays women\u0027s super league","fa women\u0027s super league"],
    "esp.1":["laliga","la liga"],"esp.2":["laliga 2","segunda division"],
    "ita.1":["serie a"],"ita.2":["serie b"],"ita.3":["serie c"],
    "ger.1":["bundesliga"],"ger.2":["2. bundesliga"],"ger.3":["3. liga"],
    "fra.1":["ligue 1"],"fra.2":["ligue 2"],"fra.3":["championnat national"],"fra.4":["national 2"],
    "por.1":["primeira liga","liga portugal"],"por.2":["liga portugal 2"],"por.3":["liga 3"],
    "ned.1":["eredivisie"],"ned.2":["eerste divisie"],"ned.3":["tweede divisie"],
    "sco.1":["premiership"],"sco.2":["championship"],
    "gre.1":["super league greece","super league"],"gre.2":["super league 2"],
    "tur.1":["super lig","süper lig"],
    "bra.1":["serie a"],"bra.2":["serie b"],"arg.1":["liga profesional","primera division"],"arg.2":["primera nacional"],"arg.3":["primera b metropolitana"],
    "usa.1":["major league soccer","mls"],"usa.2":["usl championship"],"mex.1":["liga mx"],"aus.1":["a-league men","a-league"],
    "bel.1":["pro league"],"bel.2":["challenger pro league"],
    "aut.1":["bundesliga"],"aut.2":["2. liga"],
    "sui.1":["super league"],"den.1":["superliga"],"nor.1":["eliteserien"],"nor.2":["obos-ligaen"],"swe.1":["allsvenskan"],"swe.2":["superettan"],
    "pol.1":["ekstraklasa"],"jpn.1":["j1 league"],"kor.1":["k league 1"],"sau.1":["saudi pro league"],
    "irn.1":["persian gulf pro league","persian gulf league","iran pro league"],
    "irq.1":["iraqi stars league","iraq stars league","iraqi premier league"],
    "aze.1":["azerbaijan premier league","misli premier league","premyer liqa"],
    "arm.1":["armenian premier league","fastex premier league"],
    "int.ukrainian_youth":["ukrainian youth team championship","ukrainian youth championship"],
    "uefa.champions":["uefa champions league","champions league"],"uefa.europa":["uefa europa league","europa league"],
    "uefa.europa.conf":["uefa conference league","conference league"],"eng.fa":["fa cup"],"eng.league_cup":["efl cup","league cup"],
    "esp.copa_del_rey":["copa del rey"],"ita.coppa_italia":["coppa italia"],"ger.dfb_pokal":["dfb pokal"]
  };
  return aliases[code] || [];
}
function pitchSeasonForCode(code, year, seasons) {
  const calendar = ["bra.1","arg.1","usa.1","mex.1","aus.1","bra.2","arg.2","arg.3"].includes(code);
  const wanted = calendar ? String(year) : String(year)+"/"+String(year+1);
  const available = Array.isArray(seasons) ? seasons.map(String) : [];
  if (available.includes(wanted)) return wanted;
  if (available.includes(String(year-1)+"/"+String(year))) return String(year-1)+"/"+String(year);
  if (available.includes(String(year-1))) return String(year-1);
  if (available.length) return available[0];
  return wanted;
}
async function findPitchLeague(code) {
  const dynamicCode = /^pitch\.([a-z0-9_-]+)$/i.test(String(code || ""));
  if (dynamicCode) {
    const response = await pitchGet("/v1/leagues");
    return findPitchLeagueByDynamicCode(code, response?.data?.leagues || []);
  }
  const directory = await fetchPitchLeagueDirectoryForCode(code, { pitchGet, pitchLeagueAliases });
  if (!directory) return null;
  const { aliases, leagues } = directory;
  const normal = value => String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  // Match a competition only when its normalized name matches an explicit alias.
  // Substring matching and falling back to the first result can silently map
  // unrelated leagues (e.g. Egypt's Premier League as England's Premier League).
  const candidates = leagues.filter(item => aliases.some(alias => normal(item.name) === normal(alias)));
  const country = code.split(".")[0];
  const countryCodes = {eng:["ENG","GB","GBR","UK"],esp:["ESP"],ita:["ITA"],ger:["DEU","GER","DE"],fra:["FRA"],por:["PRT","POR","PT"],ned:["NLD","NED","NL"],sco:["SCO","GB","GBR","UK"],gre:["GRC","GRE","GR"],tur:["TUR"],bra:["BRA"],arg:["ARG"],usa:["USA"],mex:["MEX"],aus:["AUS"],bel:["BEL"],aut:["AUT"],sui:["CHE","SUI","CH"],den:["DNK","DEN","DK"],nor:["NOR"],swe:["SWE"],pol:["POL"],jpn:["JPN"],kor:["KOR"],sau:["SAU"],irn:["IRN","IR"],irq:["IRQ","IQ"],aze:["AZE","AZ"],arm:["ARM","AM"],int:["INT","UKR","UA","UKRAINE"]};
  const allowed = countryCodes[country] || [];
  return candidates.find(item => allowed.includes(String(item.country_code || "").toUpperCase())) || null;
}
// Recent Dirty Sheet profile: share of the team's latest completed league matches in which it CONCEDED at least one goal.
// Missing history/provider data is neutral and never fabricated; cache per league for six hours.
const dirtySheetLeagueCache = new Map();
async function getDirtySheetSupport(leagueCode, homeName, awayName) {
  try {
    if (!leagueCode || !homeName || !awayName) return { support: 0, homeRate: null, awayRate: null, sample: 0 };
    const now = Date.now();
    let cached = dirtySheetLeagueCache.get(String(leagueCode));
    if (!cached || now - cached.at > 6 * 60 * 60 * 1000) {
      const league = await findPitchLeague(String(leagueCode));
      if (!league?.id) return { support: 0, homeRate: null, awayRate: null, sample: 0 };
      const year = new Date().getUTCFullYear();
      const season = pitchSeasonForCode(String(leagueCode), year, league.seasons);
      const response = await pitchGet("/v1/leagues/" + encodeURIComponent(league.id) + "/matches?season=" + encodeURIComponent(season) + "&status=all");
      const rows = response?.data?.matches || [];
      const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const completed = rows.map(m => ({
        date: String(m.time_utc || m.date || ""), status: String(m.status || "").toLowerCase(),
        home: norm(m.home_team?.name), away: norm(m.away_team?.name),
        hs: Number(m.score_home), as: Number(m.score_away)
      })).filter(m => /finished|full.?time|\bft\b|ended/.test(m.status) && m.home && m.away && Number.isFinite(m.hs) && Number.isFinite(m.as));
      cached = { at: now, completed }; dirtySheetLeagueCache.set(String(leagueCode), cached);
    }
    const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const rates = name => {
      const target = norm(name);
      const matches = cached.completed.filter(m => m.home === target || m.away === target).sort((a,b) => b.date.localeCompare(a.date)).slice(0, 10);
      if (matches.length < 5) return { rate: null, sample: matches.length };
      const conceded = matches.filter(m => m.home === target ? m.as > 0 : m.hs > 0).length;
      return { rate: conceded / matches.length, sample: matches.length };
    };
    const h = rates(homeName), a = rates(awayName);
    // Weight Dirty Sheet rates by the actual number of completed matches available for each team.
    // Small samples contribute less; unavailable history stays neutral and is never fabricated.
    const usable = [h,a].filter(x => x.rate != null && Number(x.sample) >= 5);
    const totalSample = usable.reduce((sum,x) => sum + Number(x.sample), 0);
    const avg = totalSample > 0 ? usable.reduce((sum,x) => sum + x.rate * Number(x.sample), 0) / totalSample : null;
    const support = avg == null ? 0 : avg >= 0.9 ? 2 : avg >= 0.8 ? 1.5 : avg >= 0.7 ? 1 : avg >= 0.6 ? 0.5 : 0;
    return { support, homeRate: h.rate, awayRate: a.rate, sample: Math.min(h.sample, a.sample) };
  } catch (error) {
    console.warn("Dirty Sheet history unavailable; neutral fallback:", String(error.message || error).slice(0,160));
    return { support: 0, homeRate: null, awayRate: null, sample: 0 };
  }
}
// Supporting historical Over profile for the exact live market line.
// Uses the same completed league-season cache as Dirty Sheet; small samples stay neutral.
async function getHistoricalOverSupport(leagueCode, homeName, awayName, targetLine) {
  try {
    const line = Number(targetLine);
    if (!leagueCode || !homeName || !awayName || !Number.isFinite(line)) {
      return { support: 0, homeRate: null, awayRate: null, homeSample: 0, awaySample: 0, line: Number.isFinite(line) ? line : null };
    }
    const cached = dirtySheetLeagueCache.get(String(leagueCode));
    if (!cached || !Array.isArray(cached.completed)) {
      return { support: 0, homeRate: null, awayRate: null, homeSample: 0, awaySample: 0, line };
    }
    const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const profile = name => {
      const target = norm(name);
      const matches = cached.completed.filter(m => m.home === target || m.away === target)
        .sort((a,b) => b.date.localeCompare(a.date)).slice(0, 15);
      if (matches.length < 5) return { rate: null, sample: matches.length };
      const wins = matches.filter(m => (m.hs + m.as) > line).length;
      return { rate: wins / matches.length, sample: matches.length };
    };
    const home = profile(homeName), away = profile(awayName);
    const usable = [home, away].filter(x => x.rate != null && x.sample >= 5);
    const best = usable.length ? Math.max(...usable.map(x => x.rate)) : null;
    const support = best == null ? 0 : best >= 0.75 ? 2 : best >= 0.65 ? 1.5 : best >= 0.55 ? 1 : best >= 0.5 ? 0.5 : 0;
    return { support, homeRate: home.rate, awayRate: away.rate, homeSample: home.sample, awaySample: away.sample, line };
  } catch (error) {
    console.warn("Historical Over profile unavailable; neutral fallback:", String(error.message || error).slice(0,160));
    return { support: 0, homeRate: null, awayRate: null, homeSample: 0, awaySample: 0, line: Number.isFinite(Number(targetLine)) ? Number(targetLine) : null };
  }
}


// PRE-MATCH: free ESPN season-wide league history. This is isolated from live
// alert history and is strictly additive; missing data never changes live eligibility.
const preMatchSeasonProfileCache = new Map();
const preMatchSeasonCollectionAt = new Map();
const preMatchScanState = { status: "idle", startedAt: null, completedAt: null, results: [], error: null };

let preMatchSeasonDbInit = null;
const PRE_MATCH_PROFILE_TTL_MS = 12 * 60 * 60 * 1000;
function isPreMatchLeagueCode(code) {
  const value = String(code || "");
  if (!SCOREBOARD_LEAGUES.includes(value)) return false;
  if (/^(uefa|fifa|conmebol|concacaf|caf|afc|int)\./i.test(value)) return false;
  if (/(?:^|\.)(?:cup|copa|fa|league_cup|super_cup|tennents|cis)$/i.test(value)) return false;
  return true;
}
function preMatchNormalizeTeam(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
async function ensurePreMatchSeasonDb() {
  if (!analyticsPool) return false;
  if (!preMatchSeasonDbInit) preMatchSeasonDbInit = analyticsPool.query(`
    CREATE TABLE IF NOT EXISTS pre_match_season_profiles (
      league_code TEXT NOT NULL,
      season_key TEXT NOT NULL,
      team_key TEXT NOT NULL,
      team_name TEXT NOT NULL,
      profile JSONB NOT NULL,
      source TEXT NOT NULL DEFAULT 'ESPN public scoreboard',
      fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (league_code, season_key, team_key)
    );
    CREATE INDEX IF NOT EXISTS pre_match_season_profiles_fetched_idx
      ON pre_match_season_profiles(fetched_at DESC);
    CREATE TABLE IF NOT EXISTS pre_match_collection_state (
      league_code TEXT NOT NULL,
      season_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle',
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      last_success_at TIMESTAMPTZ,
      retry_after TIMESTAMPTZ,
      fixtures INTEGER NOT NULL DEFAULT 0,
      teams INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      source TEXT NOT NULL DEFAULT 'ESPN public scoreboard',
      PRIMARY KEY (league_code, season_key)
    );
  `).then(() => true).catch(error => {
    preMatchSeasonDbInit = null;
    console.warn("[Pre-Match] persistent profile store unavailable:", error.message);
    return false;
  });
  return preMatchSeasonDbInit;
}
function preMatchSeasonBounds(leagueCode, now = new Date()) {
  return seasonBoundsForLeague(leagueCode, now);
}
function preMatchScoreValue(value) {
  if (value && typeof value === "object") value = value.value ?? value.displayValue;
  const n = Number(String(value ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}
function preMatchSeasonMonthKeys(startValue, endValue) {
  const start = new Date(Date.UTC(Number(String(startValue).slice(0,4)), Number(String(startValue).slice(4,6))-1, 1));
  const end = new Date(Date.UTC(Number(String(endValue).slice(0,4)), Number(String(endValue).slice(4,6))-1, 1));
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) return [];
  const months = [];
  for (let d = start; d <= end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 1))) months.push(String(d.getUTCFullYear()) + String(d.getUTCMonth()+1).padStart(2, "0"));
  return months;
}

async function collectPreMatchLeagueSeason(leagueCode, options = {}) {
  const code = String(leagueCode || "");
  if (!isPreMatchLeagueCode(code)) return { ok: false, reason: "unsupported-league" };
  const bounds = preMatchSeasonBounds(code);
  const cacheKey = code + "|" + bounds.seasonKey;
  const now = Date.now();
  const last = preMatchSeasonCollectionAt.get(cacheKey) || 0;
  if (!options.force && now - last < PRE_MATCH_PROFILE_TTL_MS) return { ok: true, cached: true, leagueCode: code, season: bounds.seasonKey };
  preMatchSeasonCollectionAt.set(cacheKey, now);
  const dbReadyAtStart = await ensurePreMatchSeasonDb();
  if (dbReadyAtStart) {
    await analyticsPool.query(
      `INSERT INTO pre_match_collection_state (league_code,season_key,status,started_at,completed_at,retry_after,last_error)
       VALUES ($1,$2,'running',NOW(),NULL,NULL,NULL)
       ON CONFLICT (league_code,season_key) DO UPDATE SET
       status='running',started_at=NOW(),completed_at=NULL,retry_after=NULL,last_error=NULL`,
      [code, bounds.seasonKey]
    ).catch(error => console.warn("[Pre-Match] collection state start write failed:", error.message));
  }
  try {
    const startYear = Number(bounds.start.slice(0,4));
    const monthRanges = preMatchSeasonMonthKeys(bounds.start, bounds.end);
    if (!monthRanges.length) throw new Error("Invalid ESPN season month range");
    const allEvents = [];
    // ESPN now accepts YYYYMM month selectors; date-range selectors return HTTP 400.
    // Keep month requests batched to avoid calendar-year response truncation.
    for (let offset = 0; offset < monthRanges.length; offset += 3) {
      const monthResults = await Promise.all(monthRanges.slice(offset, offset + 3).map(async month => {
        const url = "https://site.api.espn.com/apis/site/v2/sports/soccer/" + encodeURIComponent(espnLeagueSlug(code)) +
          "/scoreboard?dates=" + month + "&limit=500";
        let response = await fetch(url, { headers: ESPN_HEADERS, signal: AbortSignal.timeout(25000) });
        if (response.status === 403 || response.status === 429 || response.status >= 500) {
          response = await fetch(url.replace("site.api.espn.com", "site.web.api.espn.com"),
            { headers: ESPN_HEADERS, signal: AbortSignal.timeout(25000) });
        }
        if (!response.ok) throw new Error("ESPN season-month HTTP " + response.status + " (" + month + ")");
        const body = await response.json();
        const rows = Array.isArray(body.events) ? body.events : [];
        if (rows.length >= 500) throw new Error("ESPN season-month response reached the 500-event safety cap (" + month + ")");
        return rows;
      }));
      allEvents.push(...monthResults.flat());
    }
    const expectedSeasonSlug = String(options.seasonSlug || "");
    const expectedSeasonYear = Number(options.seasonYear || startYear);
    // The month windows cover the exact season dates. Filter again by ESPN's
    // season slug/year so adjacent competitions or season spillover stay excluded.
    const events = allEvents.filter(event => {
      const actualSlug = String(event.season?.slug || "");
      if (expectedSeasonSlug) return actualSlug === expectedSeasonSlug;
      return Number(event.season?.year) === expectedSeasonYear;
    });
    const completed = new Map();
    for (const event of events) {
      const competition = Array.isArray(event.competitions) ? event.competitions[0] : null;
      const status = competition?.status?.type || event.status?.type || {};
      if (status.completed !== true && String(status.state || "").toLowerCase() !== "post") continue;
      const competitors = Array.isArray(competition?.competitors) ? competition.competitors : [];
      const home = competitors.find(side => String(side.homeAway || "").toLowerCase() === "home") || competitors[0];
      const away = competitors.find(side => side !== home) || competitors[1];
      if (!home?.team?.id || !away?.team?.id) continue;
      const homeGoals = preMatchScoreValue(home.score);
      const awayGoals = preMatchScoreValue(away.score);
      if (homeGoals == null || awayGoals == null) continue;
      const id = String(event.id || competition.id || "");
      if (!id || completed.has(id)) continue;
      completed.set(id, {
        id, date: String(event.date || ""), homeId: String(home.team.id), awayId: String(away.team.id),
        home: String(home.team.displayName || home.team.name || ""),
        away: String(away.team.displayName || away.team.name || ""),
        homeGoals, awayGoals
      });
    }
    const aggregates = new Map();
    const leagueOverCounts = Object.fromEntries(PRE_MATCH_OVER_LINES.map(line => [line, 0]));
    const emptyStats = () => ({
      matches: 0, goalsFor: 0, goalsAgainst: 0, cleanSheets: 0, failedToScore: 0,
      over: Object.fromEntries(PRE_MATCH_OVER_LINES.map(line => [line, 0]))
    });
    const ensure = (id, name) => {
      const key = preMatchNormalizeTeam(name);
      if (!key) return null;
      if (!aggregates.has(key)) aggregates.set(key, {
        teamId: String(id), teamName: String(name), ...emptyStats(),
        homeMatches: 0, awayMatches: 0,
        homeAway: { home: emptyStats(), away: emptyStats() },
        opponents: {}
      });
      return aggregates.get(key);
    };
    const updateStats = (target, goalsFor, goalsAgainst) => {
      target.matches++;
      target.goalsFor += goalsFor;
      target.goalsAgainst += goalsAgainst;
      if (goalsAgainst === 0) target.cleanSheets++;
      if (goalsFor === 0) target.failedToScore++;
      for (const line of PRE_MATCH_OVER_LINES) if (goalsFor + goalsAgainst > Number(line)) target.over[line]++;
    };
    const updateOpponent = (target, opponentName, goalsFor, goalsAgainst) => {
      const opponentKey = preMatchNormalizeTeam(opponentName);
      if (!opponentKey) return;
      if (!target.opponents[opponentKey]) target.opponents[opponentKey] = {
        teamName: String(opponentName), ...emptyStats(), wins: 0, draws: 0, losses: 0
      };
      const item = target.opponents[opponentKey];
      updateStats(item, goalsFor, goalsAgainst);
      if (goalsFor > goalsAgainst) item.wins++;
      else if (goalsFor === goalsAgainst) item.draws++;
      else item.losses++;
    };
    const finalizeStats = stats => ({
      ...stats,
      goalsForAvg: stats.matches ? Number((stats.goalsFor / stats.matches).toFixed(3)) : null,
      goalsAgainstAvg: stats.matches ? Number((stats.goalsAgainst / stats.matches).toFixed(3)) : null,
      cleanSheetRate: stats.matches ? Number((stats.cleanSheets / stats.matches).toFixed(4)) : null,
      failedToScoreRate: stats.matches ? Number((stats.failedToScore / stats.matches).toFixed(4)) : null,
      overRates: Object.fromEntries(Object.entries(stats.over).map(([line, count]) =>
        [line, stats.matches ? Number((count / stats.matches).toFixed(4)) : null]))
    });
    for (const match of completed.values()) {
      const total = match.homeGoals + match.awayGoals;
      const h = ensure(match.homeId, match.home), a = ensure(match.awayId, match.away);
      if (!h || !a) continue;
      updateStats(h, match.homeGoals, match.awayGoals);
      updateStats(a, match.awayGoals, match.homeGoals);
      h.homeMatches++; a.awayMatches++;
      updateStats(h.homeAway.home, match.homeGoals, match.awayGoals);
      updateStats(a.homeAway.away, match.awayGoals, match.homeGoals);
      updateOpponent(h, match.away, match.homeGoals, match.awayGoals);
      updateOpponent(a, match.home, match.awayGoals, match.homeGoals);
      for (const line of PRE_MATCH_OVER_LINES) if (total > Number(line)) leagueOverCounts[line]++;
    }
    const leagueOverRates = Object.fromEntries(PRE_MATCH_OVER_LINES.map(line =>
      [line, completed.size ? Number((leagueOverCounts[line] / completed.size).toFixed(4)) : null]
    ));
    if (!completed.size) throw new Error("ESPN returned no completed, score-validated fixtures for the selected season");
    const profiles = [];
    for (const [teamKey, value] of aggregates) {
      if (!value.matches) continue;
      const profile = {
        ...finalizeStats(value),
        homeAway: {
          home: finalizeStats(value.homeAway.home),
          away: finalizeStats(value.homeAway.away)
        },
        opponents: Object.fromEntries(Object.entries(value.opponents).map(([opponentKey, opponent]) =>
          [opponentKey, finalizeStats(opponent)])),
        leagueOverRates,
        profileVersion: 2,
        coverage: "provider-season-range",
        season: bounds.seasonKey,
        seasonSlug: expectedSeasonSlug || null,
        leagueCode: code,
        source: "ESPN public scoreboard",
        fixtureCount: completed.size,
        fetchedAt: new Date().toISOString()
      };
      const entry = { at: now, profile };
      preMatchSeasonProfileCache.set(code + "|" + bounds.seasonKey + "|" + teamKey, entry);
      profiles.push({ teamKey, teamName: value.teamName, profile });
    }
    if (!profiles.length) throw new Error("No valid team profiles could be built from the completed fixtures");
    const dbReady = await ensurePreMatchSeasonDb();
    if (dbReady && profiles.length) {
      const client = await analyticsPool.connect();
      try {
        await client.query("BEGIN");
        for (const item of profiles) {
          await client.query(
            `INSERT INTO pre_match_season_profiles (league_code,season_key,team_key,team_name,profile,source,fetched_at)
             VALUES ($1,$2,$3,$4,$5::jsonb,$6,NOW())
             ON CONFLICT (league_code,season_key,team_key) DO UPDATE SET
             team_name=EXCLUDED.team_name, profile=EXCLUDED.profile, source=EXCLUDED.source, fetched_at=NOW()`,
            [code, bounds.seasonKey, item.teamKey, item.teamName, JSON.stringify(item.profile), "ESPN public scoreboard"]
          );
        }
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally { client.release(); }
    }
    const fetchedAt = new Date().toISOString();
    if (dbReady) {
      await analyticsPool.query(
        `INSERT INTO pre_match_collection_state
           (league_code,season_key,status,started_at,completed_at,last_success_at,retry_after,fixtures,teams,last_error,source)
         VALUES ($1,$2,'complete',NOW(),NOW(),NOW(),NULL,$3,$4,NULL,$5)
         ON CONFLICT (league_code,season_key) DO UPDATE SET
           status='complete',completed_at=NOW(),last_success_at=NOW(),retry_after=NULL,
           fixtures=EXCLUDED.fixtures,teams=EXCLUDED.teams,last_error=NULL,source=EXCLUDED.source`,
        [code, bounds.seasonKey, completed.size, profiles.length, "ESPN public scoreboard"]
      );
    }
    return {
      ok: true, leagueCode: code, season: bounds.seasonKey, source: "ESPN public scoreboard",
      fixtures: completed.size, teams: profiles.length, persisted: dbReady,
      coverage: expectedSeasonSlug ? "season-slug-filtered" : "season-year-filtered",
      fetchedAt
    };
  } catch (error) {
    // Back off on provider failures; persist the failure so a restart cannot trigger
    // an immediate retry storm. A failed refresh never overwrites valid team profiles.
    const retryAt = Date.now() + 30 * 60 * 1000;
    preMatchSeasonCollectionAt.set(cacheKey, retryAt - PRE_MATCH_PROFILE_TTL_MS);
    if (await ensurePreMatchSeasonDb()) {
      await analyticsPool.query(
        `INSERT INTO pre_match_collection_state
           (league_code,season_key,status,started_at,completed_at,retry_after,last_error)
         VALUES ($1,$2,'error',NOW(),NOW(),TO_TIMESTAMP($3 / 1000.0),$4)
         ON CONFLICT (league_code,season_key) DO UPDATE SET
           status='error',completed_at=NOW(),retry_after=EXCLUDED.retry_after,last_error=EXCLUDED.last_error`,
        [code, bounds.seasonKey, retryAt, String(error.message || error).slice(0, 500)]
      ).catch(stateError => console.warn("[Pre-Match] collection failure state write failed:", stateError.message));
    }
    console.warn("[Pre-Match] season collection unavailable for", code, error.message);
    return { ok: false, leagueCode: code, season: bounds.seasonKey, reason: "provider-unavailable", error: String(error.message || error).slice(0, 240) };
  }
}
async function getPreMatchSeasonProfile(leagueCode, teamName) {
  const code = String(leagueCode || "");
  const bounds = preMatchSeasonBounds(code);
  const teamKey = preMatchNormalizeTeam(teamName);
  if (!code || !teamKey) return null;
  const key = code + "|" + bounds.seasonKey + "|" + teamKey;
  const cached = preMatchSeasonProfileCache.get(key);
  if (cached?.profile && Date.now() - Number(cached.at || 0) < PRE_MATCH_PROFILE_TTL_MS) return cached.profile;
  if (await ensurePreMatchSeasonDb()) {
    try {
      const result = await analyticsPool.query(
        "SELECT profile FROM pre_match_season_profiles WHERE league_code=$1 AND season_key=$2 AND team_key=$3",
        [code, bounds.seasonKey, teamKey]
      );
      if (result.rows?.[0]?.profile) {
        const profile = result.rows[0].profile;
        preMatchSeasonProfileCache.set(key, { at: Date.now(), profile });
        return profile;
      }
    } catch (error) {
      console.warn("[Pre-Match] profile read unavailable:", error.message);
    }
  }
  return null;
}
async function getPreMatchSeasonSupport(leagueCode, homeName, awayName, targetLine) {
  const line = Number(targetLine);
  const neutral = { support: 0, homeRate: null, awayRate: null, homeSample: 0, awaySample: 0, season: null, context: null };
  if (!Number.isFinite(line)) return neutral;
  const [home, away] = await Promise.all([
    getPreMatchSeasonProfile(leagueCode, homeName), getPreMatchSeasonProfile(leagueCode, awayName)
  ]);
  const context = buildPreMatchMatchupContext(home, away, homeName, awayName);
  const rateFor = profile => profile?.overRates?.[String(line)] ?? null;
  const hr = rateFor(home), ar = rateFor(away);
  // Preserve the existing Over-only support score exactly. New metrics are
  // captured as transparent context for shadow evaluation, not trigger gates.
  const support = (hr != null && hr >= 0.65 ? 0.5 : 0) + (ar != null && ar >= 0.65 ? 0.5 : 0);
  return {
    support, homeRate: hr, awayRate: ar,
    homeSample: Number(home?.matches || 0), awaySample: Number(away?.matches || 0),
    season: home?.season || away?.season || null,
    context: context && (home || away) ? context : null
  };
}
async function schedulePreMatchSeasonCollection(events) {
  if (!Array.isArray(events) || !events.length) return { attempted: 0, skipped: 0, results: [] };
  const leagues = [...new Set(events.map(event => String(event.__goalPulseLeagueCode || "")).filter(code => isPreMatchLeagueCode(code)))];
  const candidates = leagues.map(code => {
    const leagueEvents = events.filter(event => String(event.__goalPulseLeagueCode || "") === code);
    const seasonEvent = leagueEvents.find(event => event.season?.slug || event.season?.year) || leagueEvents[0];
    const bounds = preMatchSeasonBounds(code);
    const seasonFilter = seasonEventFilterForLeague(code, seasonEvent);
    return {
      code, ...seasonFilter,
      seasonKey: bounds.seasonKey, key: code + "|" + bounds.seasonKey
    };
  });
  const persisted = new Map();
  if (await ensurePreMatchSeasonDb()) {
    const states = await analyticsPool.query(
`SELECT league_code,season_key,status,last_success_at,retry_after,
              EXISTS (
                SELECT 1 FROM pre_match_season_profiles p
                 WHERE p.league_code=pre_match_collection_state.league_code
                   AND p.season_key=pre_match_collection_state.season_key
                   AND p.profile->>'profileVersion'='2'
              ) AS profile_v2
         FROM pre_match_collection_state
        WHERE league_code = ANY($1::text[])`,
      [candidates.map(item => item.code)]
    ).catch(error => {
      console.warn("[Pre-Match] collection state read failed:", error.message);
      return { rows: [] };
    });
    for (const row of states.rows || []) persisted.set(row.league_code + "|" + row.season_key, row);
  }
  const now = Date.now();
  const due = [];
  let skipped = 0;
  for (const item of candidates) {
    const state = persisted.get(item.key);
    const successAt = state?.last_success_at ? new Date(state.last_success_at).getTime() : 0;
    const retryAt = state?.retry_after ? new Date(state.retry_after).getTime() : 0;
    const memoryAt = preMatchSeasonCollectionAt.get(item.key) || 0;
    const fresh = successAt > 0 && now - successAt < PRE_MATCH_PROFILE_TTL_MS && state?.profile_v2 === true;
    const coolingDown = retryAt > now;
    const collecting = state?.status === "running";
    const memoryFresh = !state && memoryAt > 0 && now - memoryAt < PRE_MATCH_PROFILE_TTL_MS;
    if (fresh || coolingDown || collecting || memoryFresh) { skipped++; continue; }
    due.push(item);
  }
  // Keep provider load bounded: two league jobs at a time, at most three month requests per job.
  // Persisted state makes the 12-hour refresh window survive service restarts.
  const results = [];
  for (let offset = 0; offset < due.length; offset += 2) {
    const batch = await Promise.all(due.slice(offset, offset + 2).map(item =>
      collectPreMatchLeagueSeason(item.code, { seasonSlug: item.seasonSlug, seasonYear: item.seasonYear }).catch(error => {
        console.warn("[Pre-Match] collection task failed for", item.code, error.message);
        return { ok: false, leagueCode: item.code, reason: "collection-failed", error: String(error.message || error).slice(0, 240) };
      })
    ));
    results.push(...batch);
  }
  return { attempted: due.length, skipped, results };
}

function getAthensDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now);
  const part = type => parts.find(item => item.type === type)?.value || "";
  return part("year") + part("month") + part("day");
}
let preMatchDailyScanDate = "";
let preMatchDailyRetryAt = 0;
let preMatchDailyScanRunning = false;
async function runScheduledPreMatchCollection() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date());
  const hour = Number(parts.find(part => part.type === "hour")?.value);
  if (!Number.isFinite(hour) || hour < 6) return { skipped: "before-daily-scan-time" };
  const date = getAthensDateKey();
  if (preMatchDailyScanRunning || preMatchScanState.status === "running" || preMatchDailyScanDate === date || Date.now() < preMatchDailyRetryAt) {
    return { skipped: "already-running-or-run-or-retrying" };
  }
  preMatchDailyScanRunning = true;
  preMatchScanState.status = "running";
  preMatchScanState.startedAt = new Date().toISOString();
  preMatchScanState.completedAt = null;
  preMatchScanState.results = [];
  preMatchScanState.error = null;
  try {
    const response = await fetch("http://127.0.0.1:" + PORT + "/api/scoreboard?date=" + date, {
      headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(90000)
    });
    if (!response.ok) throw new Error("Daily scoreboard unavailable: HTTP " + response.status);
    const scoreboard = await response.json();
    const events = (scoreboard.feeds || []).flatMap(feed =>
      (feed.events || []).map(event => ({ ...event, __goalPulseLeagueCode: feed.code || "" }))
    );
    const result = await schedulePreMatchSeasonCollection(events);
    const preScanCandidates = await collectPreScanCandidates(events);
    preMatchDailyScanDate = date;
    preMatchDailyRetryAt = 0;
    preMatchScanState.status = "complete";
    preMatchScanState.completedAt = new Date().toISOString();
    preMatchScanState.results = result.results || [];
    preMatchScanState.skipped = Number(result.skipped || 0);
    preMatchScanState.error = result.attempted === 0 && result.skipped === 0
      ? "No supported league fixtures were found in today's scoreboard."
      : null;
    console.log("[Pre-Match] scheduled daily scan completed:", JSON.stringify({
      date, scheduledFixtures: events.length,
      supportedLeagues: [...new Set(events.map(event => event.__goalPulseLeagueCode).filter(isPreMatchLeagueCode))].length,
      attempted: result.attempted, skipped: result.skipped,
      successful: result.results.filter(item => item.ok).length,
      preScanCandidates: preScanCandidates.candidates, preScanCandidatesPersisted: preScanCandidates.persisted,
      failed: result.results.filter(item => !item.ok).length
    }));
    return result;
  } catch (error) {
    preMatchDailyRetryAt = Date.now() + 15 * 60 * 1000;
    preMatchScanState.status = "error";
    preMatchScanState.completedAt = new Date().toISOString();
    preMatchScanState.error = String(error.message || error).slice(0, 240);
    console.warn("[Pre-Match] scheduled daily scan failed; will retry:", String(error.message || error).slice(0, 180));
    throw error;
  } finally {
    preMatchDailyScanRunning = false;
  }
}

async function pitchGet(apiPath, ttlMs = CACHE_TTL_MS) {
  const key = process.env.PITCH_API_KEY;
  if (!key) {
    const error = new Error("PITCH_API_KEY is not configured");
    error.status = 503;
    throw error;
  }
  const cached = cache.get(apiPath);
  if (cached && Date.now() - cached.at < ttlMs) return cached.body;

  let sharedRequest = pitchInflight.get(apiPath);
  if (!sharedRequest) {
    sharedRequest = (async () => {
      let response;
      try {
        response = await fetch(API_BASE + apiPath, {
          headers: { "X-API-KEY": key, "Accept": "application/json" },
          signal: AbortSignal.timeout(12000)
        });
      } catch (requestError) {
        const causeCode = requestError?.cause?.code || requestError?.code || requestError?.name || "unknown";
        const detail = requestError instanceof Error ? requestError.message : String(requestError);
        const error = new Error("PitchAPI network request failed for " + apiPath + " (" + causeCode + "): " + detail);
        error.code = causeCode;
        error.apiPath = apiPath;
        throw error;
      }
      const raw = await response.text();
      let body;
      try { body = JSON.parse(raw); } catch { body = { error: { message: "Invalid response from football data provider" } }; }
      if (!response.ok) {
        const error = new Error(body?.error?.message || "Football data provider error");
        error.status = response.status;
        error.code = body?.error?.code;
        throw error;
      }
      cache.set(apiPath, { at: Date.now(), body });
      if (cache.size > 200) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey !== undefined) cache.delete(oldestKey);
      }
      return body;
    })();
    pitchInflight.set(apiPath, sharedRequest);
  }
  try {
    return await sharedRequest;
  } finally {
    if (pitchInflight.get(apiPath) === sharedRequest) pitchInflight.delete(apiPath);
  }
}



/*
 * PitchAPI's date catalogue is intentionally not assumed to cover every
 * SportScore live fixture. When an exact team-pair match is absent, resolve
 * the competition through PitchAPI's authoritative league catalogue and
 * inspect only that league's current-season fixtures.
 */
const pitchApiLeagueCatalogueCache = { at: 0, leagues: null };
const PITCH_API_LEAGUE_CATALOGUE_TTL_MS = 24 * 60 * 60 * 1000;
const PITCH_API_LEAGUE_MATCHES_TTL_MS = 10 * 60 * 1000;

async function getPitchApiLeagueFixtureRows(leagueName, countryName) {
  if (!leagueName) return { rows: [], reason: "missingLeague" };
  let leagues = pitchApiLeagueCatalogueCache.leagues;
  if (!leagues || Date.now() - pitchApiLeagueCatalogueCache.at >= PITCH_API_LEAGUE_CATALOGUE_TTL_MS) {
    const catalogue = await pitchGet("/v1/leagues", PITCH_API_LEAGUE_CATALOGUE_TTL_MS);
    const freshLeagues = Array.isArray(catalogue?.data?.leagues) ? catalogue.data.leagues : [];
    if (!freshLeagues.length) return { rows: [], reason: "emptyLeagueCatalogue" };
    pitchApiLeagueCatalogueCache.leagues = freshLeagues;
    pitchApiLeagueCatalogueCache.at = Date.now();
    leagues = freshLeagues;
  }
  const matches = findPitchApiLeagueCandidates(leagues, { name: leagueName, country: countryName });
  if (matches.length !== 1) {
    const sameCountryLeagueNames = findPitchApiLeaguesByCountry(leagues, countryName)
      .map(league => String(league?.name || "").trim()).filter(Boolean).slice(0, 20);
    return { rows: [], reason: matches.length ? "ambiguousLeague" : "leagueNotCovered",
      leagueCandidates: matches.length, sameCountryLeagueNames };
  }
  const leagueId = String(matches[0]?.id || "");
  if (!/^l_[A-Za-z0-9]{6}$/.test(leagueId)) return { rows: [], reason: "invalidLeagueId" };
  const payload = await pitchGet("/v1/leagues/" + encodeURIComponent(leagueId) + "/matches?status=all", PITCH_API_LEAGUE_MATCHES_TTL_MS);
  return {
    rows: Array.isArray(payload?.data?.matches) ? payload.data.matches : [],
    reason: "leagueLookup",
    leagueId,
    leagueName: String(matches[0]?.name || leagueName)
  };
}

const ODDS_PAPI_BASE = "https://api.oddspapi.io/v4";
// Accept common existing Render secret names, while keeping OddsPapi authentication server-side.
function getOddsPapiApiKey() {
  return process.env.ODDSPAPI_API_KEY || process.env.ODDSPAPI_KEY || process.env.ODDS_PAPI_API_KEY || process.env.ODDS_API_KEY || "";
}
const oddsPapiCache = new Map();
let oddsPapiBlockedUntil = 0;
let oddsPapiBlockedStatus = 0;
const normalizeOddsTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
async function oddsPapiGet(pathname, params = {}, ttlMs = 15000) {
  const apiKey = getOddsPapiApiKey();
  if (!apiKey || Date.now() < oddsPapiBlockedUntil) return null;
  const query = new URLSearchParams({ ...params, apiKey });
  const cacheKey = pathname + "?" + query.toString().replace(/apiKey=[^&]+/, "apiKey=[redacted]");
  const cached = oddsPapiCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ttlMs) return cached.body;
  const response = await fetch(ODDS_PAPI_BASE + "/" + pathname + "?" + query.toString(), {
    headers: { "Accept": "application/json" },
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) {
    // Capture a short, sanitized provider error so 403s can be diagnosed as key,
    // account-plan, endpoint-access, or other provider-side failures.
    const providerErrorText = (await response.text().catch(() => "")).replace(/apiKey=[^&\s"'<>]+/gi, "apiKey=[redacted]").replace(/Bearer\s+[^\s"'<>]+/gi, "Bearer [redacted]").slice(0, 300);
    // Avoid hammering the provider after rate-limit or access-denied responses.
    // Unverified odds remain suppressed; retry only after a cooldown.
    if (response.status === 429 || response.status === 403) {
      oddsPapiBlockedStatus = response.status;
      oddsPapiBlockedUntil = Date.now() + (response.status === 429 ? 5 * 60 * 1000 : 15 * 60 * 1000);
      console.warn("OddsPapi temporarily paused after HTTP " + oddsPapiBlockedStatus + "; retrying after cooldown; provider detail: " + (providerErrorText || "empty response"));
      return null;
    }
    const error = new Error("OddsPapi HTTP " + response.status + (providerErrorText ? ": " + providerErrorText : ""));
    error.status = response.status;
    throw error;
  }
  const body = await response.json();
  oddsPapiCache.set(cacheKey, { at: Date.now(), body });
  if (oddsPapiCache.size > 100) oddsPapiCache.delete(oddsPapiCache.keys().next().value);
  return body;
}
// Odds are optional for Goal Pulse alerts; never block an alert solely because odds are unavailable.
function minimumLiveAlertOdds() {
  return 0;
}
async function getVerifiedOverOddsPapi(match, targetLine, period = "first_half") {
  if (!getOddsPapiApiKey()) return null;
  const line = Number(targetLine);
  if (!Number.isFinite(line) || line < 0.5 || Math.abs(line * 2 - Math.round(line * 2)) > 0.001) return null;
  // Use a stable, hour-aligned fixture window so identical live scans share the cache
  // instead of generating a fresh from/to query (and API request) for every candidate.
  const hourMs = 60 * 60 * 1000;
  const windowBase = Math.floor(Date.now() / hourMs) * hourMs;
  const from = new Date(windowBase - 12 * hourMs).toISOString();
  const to = new Date(windowBase + 13 * hourMs).toISOString();
  // Keep the query window below the API 48-hour limit and reuse the live-fixture list.
  const fixtures = await oddsPapiGet("fixtures", { sportId: "10", from, to, statusId: "1" }, 60 * 1000);
  if (!Array.isArray(fixtures)) return null;
  const home = normalizeOddsTeam(match.home || match.homeTeam || match.teams?.[0]?.name);
  const away = normalizeOddsTeam(match.away || match.awayTeam || match.teams?.[1]?.name);
  if (!home || !away) return null;
  const teamAliases = value => [...new Set([
    value?.home, value?.homeTeam, value?.participant1Name, value?.participant1ShortName,
    value?.away, value?.awayTeam, value?.participant2Name, value?.participant2ShortName
  ].filter(Boolean).map(normalizeOddsTeam).filter(Boolean))];
  const sourceHomeAliases = [...new Set([match.home, match.homeTeam, match.teams?.[0]?.name].filter(Boolean).map(normalizeOddsTeam))];
  const sourceAwayAliases = [...new Set([match.away, match.awayTeam, match.teams?.[1]?.name].filter(Boolean).map(normalizeOddsTeam))];
  // Match provider team aliases safely: exact aliases first, then only when all
  // meaningful tokens of the shorter name occur in the longer name. This handles
  // prefixes such as "FK"/"FC" and expanded club names without matching one vague token.
  const meaningfulTeamTokens = value => normalizeOddsTeam(value)
    .split(/\s+/)
    .filter(token => token && !/^(fc|fk|sc|ac|cf|cd|ud|afc|club|football|soccer|the)$/.test(token));
  const teamNamesMatch = (left, right) => {
    const a = meaningfulTeamTokens(left);
    const b = meaningfulTeamTokens(right);
    if (!a.length || !b.length) return false;
    if (a.join(" ") === b.join(" ")) return true;
    const shorter = a.length <= b.length ? a : b;
    const longer = a.length <= b.length ? b : a;
    if (shorter.some(token => token.length < 4)) return false;
    if (shorter.length === 1 && shorter[0].length < 7) return false;
    return shorter.every(token => longer.includes(token));
  };
  const fixture = fixtures.find(item => {
    const status = String(item.statusName || "").toLowerCase();
    if (!/in.play|live|1st half|first half|half.time|2nd half|second half/.test(status)) return false;
    const fixtureHomeAliases = [item.participant1Name, item.participant1ShortName, item.participant1Abbr].filter(Boolean);
    const fixtureAwayAliases = [item.participant2Name, item.participant2ShortName, item.participant2Abbr].filter(Boolean);
    return sourceHomeAliases.some(name => fixtureHomeAliases.some(alias => teamNamesMatch(name, alias))) &&
      sourceAwayAliases.some(name => fixtureAwayAliases.some(alias => teamNamesMatch(name, alias)));
  });
  if (!fixture || !fixture.fixtureId || fixture.statusName === "Ended") {
    console.warn("OddsPapi fixture match missing:", JSON.stringify({
      home, away, fixturesReturned: fixtures.length,
      liveFixtures: fixtures.filter(item => /in.play|live|1st half|first half|half.time|2nd half|second half/i.test(String(item.statusName || ""))).length,
      sample: fixtures.slice(0, 4).map(item => ({home: item.participant1Name, homeShort: item.participant1ShortName, away: item.participant2Name, awayShort: item.participant2ShortName, status: item.statusName}))
    }));
    return null;
  }
  const [markets, odds] = await Promise.all([
    oddsPapiGet("markets", { language: "en" }, 6 * 60 * 60 * 1000),
    oddsPapiGet("odds", { fixtureId: fixture.fixtureId, oddsFormat: "decimal" }, 12000)
  ]);
  if (!Array.isArray(markets) || !odds || !odds.bookmakerOdds) {
    console.warn("OddsPapi odds payload missing:", JSON.stringify({
      home, away, fixtureId: fixture.fixtureId, hasMarkets: Array.isArray(markets),
      marketCount: Array.isArray(markets) ? markets.length : null,
      oddsReturned: Boolean(odds), hasBookmakerOdds: Boolean(odds?.bookmakerOdds),
      hasOdds: fixture.hasOdds ?? odds?.hasOdds ?? null
    }));
    return null;
  }
  const isFirstHalf = period !== "second_half";
  const matchingMarkets = markets.filter(m => {
    if (Number(m.sportId) !== 10 || Math.abs(Number(m.handicap) - line) >= 0.001 || String(m.marketType || "").toLowerCase() !== "totals") return false;
    const marketName = String(m.marketName || "");
    const normalizedPeriod = String(m.period || "").toLowerCase().replace(/[_ -]/g, "");
    if (/asian/i.test(marketName) || /asian/i.test(normalizedPeriod)) return false;
    if (isFirstHalf) return /over.?under.*first half|first half.*over.?under/i.test(marketName) && normalizedPeriod.includes("firsthalf");
    // In the second half, recommend only non-Asian full-match totals, settled at full time.
    return !/first half|second half|asian/i.test(marketName) && !normalizedPeriod.includes("firsthalf") && !normalizedPeriod.includes("secondhalf") && /(fulltime|fullmatch|match|regular time|ft)/i.test(normalizedPeriod);
  });
  if (!matchingMarkets.length) {
    console.warn("OddsPapi target market missing:", JSON.stringify({
      home, away, fixtureId: fixture.fixtureId, period, targetLine: line,
      marketCount: markets.length,
      totalsSamples: markets.filter(m => Number(m.sportId) === 10 && String(m.marketType || "").toLowerCase() === "totals").slice(0, 12).map(m => ({
        marketId: m.marketId, marketName: m.marketName, period: m.period, handicap: m.handicap,
        outcomes: (m.outcomes || []).map(o => o.outcomeName)
      }))
    }));
    return null;
  }
  const valid = [];
  for (const [bookmaker, board] of Object.entries(odds.bookmakerOdds)) {
    if (board?.bookmakerIsActive === false || board?.suspended === true) continue;
    for (const marketDef of matchingMarkets) {      const market = board?.markets?.[String(marketDef.marketId)];      if (!market || market.marketActive === false) continue;
      for (const [outcomeId, outcome] of Object.entries(market.outcomes || {})) {
        const definition = (marketDef.outcomes || []).find(o => String(o.outcomeId) === String(outcomeId));
        if (!/over/i.test(String(definition?.outcomeName || ""))) continue;
        const player = outcome?.players?.["0"];
        const price = Number(player?.price);
        if (!player?.active || !Number.isFinite(price) || price <= 1.0) continue;
        // changedAt records the last price movement, not feed freshness; an unchanged active quote remains valid.
        const changedAt = Date.parse(player.changedAt || player.bookmakerChangedAt || "");
        valid.push({ price, bookmaker, line: Number(marketDef.handicap), changedAt: Number.isFinite(changedAt) ? changedAt : null });
      }
    }
  }
  valid.sort((a, b) => b.price - a.price);
  if (!valid.length) {
    console.warn("OddsPapi target market has no valid active Over quote:", JSON.stringify({
      home, away, fixtureId: fixture.fixtureId, period, targetLine: line,
      matchingMarkets: matchingMarkets.map(m => ({marketId: m.marketId, marketName: m.marketName, period: m.period, handicap: m.handicap})),
      bookmakerCount: Object.keys(odds.bookmakerOdds || {}).length,
      sampleBookmakers: Object.entries(odds.bookmakerOdds || {}).slice(0, 3).map(([name, board]) => ({
        name, active: board?.bookmakerIsActive, marketKeys: Object.keys(board?.markets || {}).slice(0, 8)
      }))
    }));
  }
  return valid[0] || null;
}


async function getVerifiedOver(match, targetLine, period = "first_half") {
  return getVerifiedOverOddsPapi(match, targetLine, period);
}

const ALLOWED_ORIGINS = new Set([
  "https://goal-pulse.onrender.com",
  "https://goalmatrix-live.onrender.com",
  "https://goal-pulse.vibenest.net",
  "https://goal-pulse-live-2026-2.onrender.com",
  "https://nikosvretos28-commits.github.io",
  "https://goalmatrix-production.up.railway.app"
]);

function isAllowedOrigin(value) {
  if (ALLOWED_ORIGINS.has(value || "")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" &&
      (parsed.hostname === "vibenest.net" || parsed.hostname.endsWith(".vibenest.net"));
  } catch {
    return false;
  }
}

function isAllowedRequestOrigin(req) {
  const origin = req.headers.origin;
  if (origin) return isAllowedOrigin(origin);
  // Browsers commonly omit Origin on same-origin GET requests. Accept that case
  // only when the HTTPS Referer host matches this request's Host header.
  const referer = req.headers.referer || "";
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  try {
    const parsed = new URL(referer);
    // The platform may terminate TLS at its edge and omit forwarded-proto
    // on internal requests. An HTTPS Referer matching the effective request host
    // is sufficient for this same-origin fallback.
    return parsed.protocol === "https:" &&
      parsed.host.toLowerCase() === host &&
      isAllowedOrigin(parsed.origin);
  } catch {
    return false;
  }
}
// Read-only display of how many verified results came from each season (stored in proposal evidence).
function publicSeasonUsage(evidence) {
  const usage = evidence && evidence.seasonUsage;
  if (!usage) return null;
  const current = Number(usage.current), previous = Number(usage.previous);
  if (!Number.isInteger(current) || !Number.isInteger(previous) || current < 0 || previous < 0) return null;
  return { current, previous };
}

// Public, read-only snapshot of the exact venue statistics used when a proposal
// was saved. Whitelist numeric fields; never expose raw evidence/provenance here.
function publicVenueStats(stats) {
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) return null;
  const sample = Number(stats.sample);
  const firstHalfSample = Number(stats.firstHalfSample);
  if (!Number.isInteger(sample) || sample < 0 ||
      !Number.isInteger(firstHalfSample) || firstHalfSample < 0) return null;
  const rate = value => {
    if (value === null || value === undefined) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 && number <= 1 ? number : null;
  };
  return {
    sample,
    over15: rate(stats.over15),
    over25: rate(stats.over25),
    btts: rate(stats.btts),
    scored: rate(stats.scored),
    conceded: rate(stats.conceded),
    firstHalfOver05: rate(stats.firstHalfOver05),
    firstHalfSample
  };
}

// Last scan's per-fixture display record (in memory only; no schema change, never used for decisions).
function publicEvaluations(list) {
  const out = {};
  for (const item of Array.isArray(list) ? list : []) {
    const id = String(item && item.fixture_id || "");
    if (!id) continue;
    out[id] = {
      fixture_id: id,
      league_code: String(item.league_code || ""),
      home_team: String(item.home_team || ""),
      away_team: String(item.away_team || ""),
      kickoff_at: item.kickoff_at || null,
      season_usage: publicSeasonUsage({ seasonUsage: item.season_usage }),
      reason: String(item.reason || ""),
      history_matches: Number.isInteger(Number(item.history_matches)) ? Number(item.history_matches) : 0,
      home_stats: item.home_stats && typeof item.home_stats === "object" ? item.home_stats : null,
      away_stats: item.away_stats && typeof item.away_stats === "object" ? item.away_stats : null,
      trends: item.trends && typeof item.trends === "object" ? item.trends : null,
      diagnostics: item.diagnostics && typeof item.diagnostics === "object" ? item.diagnostics : null,
      primary: item.primary && typeof item.primary === "object" ? item.primary : null,
      candidates: Array.isArray(item.candidates) ? item.candidates : [],
      history_rows: Array.isArray(item.history_rows) ? item.history_rows : []
    };
  }
  return out;
}

let pregameLastEvaluations = {};
let pregamePublicScanAt = 0;
let pregamePublicScanPromise = null;
const PREGAME_PUBLIC_SCAN_COOLDOWN_MS = 10 * 60 * 1000;

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const requestUrl = new URL(req.url, "http://localhost");
  // The isolated Pregame preview may read only the public scoreboard and
  // completed competition history. Keep it out of the general origin allowlist
  // so it cannot access any POST/admin endpoints.
  const isPregamePreviewRead = origin === "https://goalmatrix-pregame-preview.onrender.com" &&
    ["GET", "OPTIONS"].includes(req.method) &&
    ["/api/scoreboard", "/api/competition-history", "/api/pregame/public"].includes(requestUrl.pathname) &&
    (req.method !== "OPTIONS" || String(req.headers["access-control-request-method"] || "").toUpperCase() === "GET");
  const isPregamePreviewWrite = origin === "https://goalmatrix-pregame-preview.onrender.com" &&
    req.method === "POST" && ["/api/pregame/scan", "/api/pregame/history"].includes(requestUrl.pathname);
  const isPregameAdminOrigin = req.headers.origin === "https://goalmatrix-pregame-preview.onrender.com";
  if (origin && (isAllowedOrigin(origin) || isPregamePreviewRead || isPregamePreviewWrite)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Cache-Control");
  }
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const url = new URL(req.url, "http://localhost");
  if (req.method !== "GET" && req.method !== "POST") return send(res, 405, { error: "Method not allowed" });

  if ((url.pathname === "/pregame" || url.pathname === "/pregame/") && req.method === "GET") {
    return fs.readFile(path.join(ROOT, "preview", "pregame", "index.html"), (error, data) => {
      if (error) return send(res, 404, "Pregame page not found", "text/plain; charset=utf-8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" });
      res.end(data);
    });
  }
  if (url.pathname === "/pregame-domain.js" && req.method === "GET") {
    return fs.readFile(path.join(ROOT, "preview", "pregame", "pregame-domain.js"), (error, data) => {
      if (error) return send(res, 404, "Pregame engine not found", "text/plain; charset=utf-8");
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "X-Content-Type-Options": "nosniff" });
      res.end(data);
    });
  }

  if (url.pathname === "/api/public-config" && req.method === "GET") {
    return send(res, 200, { previewUnlock: GOALMATRIX_PREVIEW_UNLOCK });
  }

  // Public proposal feed also triggers the server-side Pregame runtime.
  // This is what turns the page visit into a real scan + ledger write; it is
  // throttled and shared across concurrent requests to avoid duplicate work.
  if (url.pathname === "/api/pregame/public" && req.method === "GET") {
    if (!pregameStore || !pregameRuntime) return send(res, 503, { ok: false, error: "Pregame persistence database unavailable" });
    let scanResult = null;
    let scanError = null;
    try {
      const now = Date.now();
      if (pregamePublicScanPromise) {
        scanResult = await pregamePublicScanPromise;
      } else if (now - pregamePublicScanAt >= PREGAME_PUBLIC_SCAN_COOLDOWN_MS) {
        pregamePublicScanPromise = pregameRuntime.run({ date: athensDateKey().replace(/-/g, "") });
        try {
          scanResult = await pregamePublicScanPromise;
          pregamePublicScanAt = Date.now();
          pregameLastEvaluations = publicEvaluations(scanResult && scanResult.evaluations);
        } finally {
          pregamePublicScanPromise = null;
        }
      }
    } catch (error) {
      scanError = String(error.message || error);
      console.error("[Pregame] public-triggered scan failed:", scanError);
    }
    try {
      const rows = await pregameStore.listProposals({ limit: 500 });
      const proposals = rows.map(row => ({
        id: row.id, fixture_id: row.fixture_id, league_code: row.league_code,
        kickoff_at: row.kickoff_at, home_team: row.home_team, away_team: row.away_team,
        market: row.market, model_version: row.model_version, source: row.source,
        outcome: row.outcome || "pending",
        final_home_score: row.final_home_score ?? null,
        final_away_score: row.final_away_score ?? null,
        result_source: row.result_source || null, settled_at: row.settled_at || null,
        created_at: row.created_at,
        season_usage: publicSeasonUsage(row.evidence),
        home_stats: publicVenueStats(row.evidence && row.evidence.homeStats),
        away_stats: publicVenueStats(row.evidence && row.evidence.awayStats)
      }));
      res.setHeader("Cache-Control", "no-store, max-age=0");
      return send(res, 200, { ok: true, count: proposals.length, proposals, scan: scanResult ? scanResult.summary : null, scanError, evaluations: pregameLastEvaluations });
    } catch (error) {
      console.error("[Pregame] public proposal read failed:", error.message || error);
      return send(res, 503, { ok: false, error: "Pregame proposals could not be loaded" });
    }
  }

  if (url.pathname === "/api/pregame/scan" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req) && !isPregameAdminOrigin) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!pregameRuntime || !pregameStore) return send(res, 503, { ok: false, error: "Pregame persistence database unavailable" });
    const requestedDate = String(auth.body.date || "");
    if (requestedDate && !/^\d{8}$/.test(requestedDate)) return send(res, 400, { ok: false, error: "Date must be YYYYMMDD" });
    try {
      const result = await pregameRuntime.run({ date: requestedDate || undefined });
      const history = await pregameStore.listHistory({ limit: 100 });
      const proposals = await pregameStore.listProposals({ limit: 100 });
      const aggregates = await pregameStore.getHistory();
      return send(res, 200, { ...result, history, proposals, aggregates });
    } catch (error) {
      console.error("[Pregame] scan/settlement failed:", error.message || error);
      return send(res, 503, { ok: false, error: "Pregame scan or settlement could not complete" });
    }
  }

  if (url.pathname === "/api/pregame/history" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req) && !isPregameAdminOrigin) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!pregameStore) return send(res, 503, { ok: false, error: "Pregame persistence database unavailable" });
    try {
      const history = await pregameStore.listHistory({ limit: auth.body.limit || 100, leagueCode: auth.body.leagueCode, market: auth.body.market });
      const proposals = await pregameStore.listProposals({ limit: auth.body.limit || 100, leagueCode: auth.body.leagueCode, market: auth.body.market });
      const aggregates = await pregameStore.getHistory({ leagueCode: auth.body.leagueCode, market: auth.body.market });
      return send(res, 200, { ok: true, history, proposals, aggregates });
    } catch (error) {
      return send(res, 400, { ok: false, error: String(error.message || error).slice(0, 180) });
    }
  }

  if (url.pathname === "/api/power-games/access" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    if (!POWER_GAMES_ADMIN_PIN) return send(res, 503, { error: "Power Games admin access is not configured" });
    const ip = String(req.socket?.remoteAddress || "unknown").slice(0, 100);
    const now = Date.now();
    const attempt = powerGamesAuthAttempts.get(ip) || { count: 0, since: now, blockedUntil: 0 };
    if (attempt.blockedUntil > now) return send(res, 429, { error: "Too many attempts" });
    if (now - attempt.since > 10 * 60 * 1000) { attempt.count = 0; attempt.since = now; attempt.blockedUntil = 0; }
    try {
      const body = await readJsonBody(req, 4096);
      const supplied = String(body.pin || "");
      if (supplied !== POWER_GAMES_ADMIN_PIN) {
        attempt.count += 1;
        if (attempt.count >= 8) attempt.blockedUntil = now + 10 * 60 * 1000;
        powerGamesAuthAttempts.set(ip, attempt);
        return send(res, attempt.blockedUntil > now ? 429 : 401, { ok: false, error: "Invalid admin PIN" });
      }
      powerGamesAuthAttempts.delete(ip);
      return send(res, 200, { ok: true });
    } catch (error) {
      return send(res, 400, { ok: false, error: "Invalid request" });
    }
  }

  if (url.pathname === "/api/settlement/trigger-audit" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!await ensureTriggerActivationAuditDb()) return send(res, 503, { ok: false, error: "Trigger audit database unavailable" });
    const body = auth.body || {};
    try {
      if (body.action === "list") {
        const eventId = String(body.eventId || "").trim().slice(0, 180);
        const alertId = String(body.alertId || "").trim().slice(0, 180);
        if (!eventId && !alertId) return send(res, 400, { ok: false, error: "eventId or alertId is required" });
        const result = await analyticsPool.query(
          "SELECT audit_id, event_id, category, source_record_id, alert_id, trigger_id, trigger_name, protocol_id, minute, period, snapshot, evidence_type, evidence_ref, entry_mode, verification_status, actor, notes, reverses_audit_id, created_at FROM trigger_activation_audit WHERE ($1 = '' OR event_id = $1) AND ($2 = '' OR alert_id = $2) ORDER BY created_at ASC LIMIT 500",
          [eventId, alertId]
        );
        return send(res, 200, { ok: true, appendOnly: true, count: result.rowCount, entries: result.rows });
      }
      if (body.action === "reverse") {
        const reversal = buildTriggerAuditReversal(body.auditId, { reason: body.reason, actor: body.actor });
        if (!reversal.ok) return send(res, 400, { ok: false, error: reversal.reason });
        const original = await analyticsPool.query("SELECT audit_id, event_id, category, source_record_id, alert_id FROM trigger_activation_audit WHERE audit_id = $1", [body.auditId]);
        if (!original.rowCount) return send(res, 404, { ok: false, error: "Original audit entry not found" });
        const row = original.rows[0];
        const id = require("crypto").randomUUID();
        await analyticsPool.query(
          "INSERT INTO trigger_activation_audit (audit_id,event_id,category,source_record_id,alert_id,trigger_id,trigger_name,protocol_id,minute,period,snapshot,evidence_type,evidence_ref,entry_mode,verification_status,actor,notes,reverses_audit_id) VALUES ($1,$2,$3,$4,$5,'REVERSAL','Audit reversal','audit_reversal',0,'unknown','{}'::jsonb,'user_supplied',$6,'manual_reversal','reversed',$7,$8,$9)",
          [id,row.event_id,row.category,row.source_record_id,row.alert_id,String(body.evidenceRef || 'manual reversal').slice(0,1000),reversal.entry.actor,reversal.entry.reason,row.audit_id]
        );
        return send(res, 201, { ok: true, appended: true, auditId: id, reversesAuditId: row.audit_id });
      }
      const checked = validateTriggerAudit(body);
      if (!checked.ok) return send(res, 400, { ok: false, error: checked.reason });
      const entry = checked.entry;
      if (entry.category === "ai" || entry.category === "vip") {
        if (!await ensureAlertHistoryDb()) return send(res, 503, { ok: false, error: "Alert history source unavailable" });
        const linked = await analyticsPool.query("SELECT event_id, level, payload FROM alert_history WHERE alert_id = $1", [entry.alertId || entry.sourceRecordId]);
        const expectedLevel = entry.category === "vip" ? "VIP" : "AI";
        const linkedPayload = linked.rows[0]?.payload || {};
        const linkedTriggerIds = Array.isArray(linkedPayload.triggerIds) ? linkedPayload.triggerIds : [];
        const isPowerGamesRecord = linkedPayload.source === "manual-power-games";
        const isPowerRankingRecord = linkedPayload.source === "manual-power-ranking" ||
          String(linkedPayload.alertType || "").startsWith("power_ranking_") ||
          linkedTriggerIds.some(value => String(value).startsWith("power_ranking_"));
        const categoryMatches = entry.category === "vip"
          ? !isPowerGamesRecord && !isPowerRankingRecord
          : !isPowerRankingRecord;
        if (!linked.rowCount || linked.rows[0].event_id !== entry.eventId ||
            linked.rows[0].level !== expectedLevel || !categoryMatches) {
          return send(res, 409, { ok: false, error: "Linked AI/VIP history record does not match event and category" });
        }
      } else if (entry.category === "hi_activity") {
        if (!await ensureHighActivityHistoryDb()) return send(res, 503, { ok: false, error: "HI Activity history source unavailable" });
        const linked = await highActivityHistoryPool.query("SELECT event_id FROM high_activity_history WHERE observation_id = $1", [entry.sourceRecordId]);
        if (!linked.rowCount || linked.rows[0].event_id !== entry.eventId) return send(res, 409, { ok: false, error: "Linked HI Activity record does not match event" });
      } else if (entry.category === "pressure_hunter") {
        if (!await ensurePressureHunterDb()) return send(res, 503, { ok: false, error: "Pressure Hunter history source unavailable" });
        const linked = await analyticsPool.query("SELECT event_id FROM pressure_hunter_history WHERE alert_id = $1", [entry.alertId || entry.sourceRecordId]);
        if (!linked.rowCount || linked.rows[0].event_id !== entry.eventId) return send(res, 409, { ok: false, error: "Linked Pressure Hunter record does not match event" });
      } else if (entry.category === "power_games" || entry.category === "power_ranking") {
        if (!entry.alertId) return send(res, 400, { ok: false, error: "Power category requires its original alert ID" });
        if (!await ensureAlertHistoryDb()) return send(res, 503, { ok: false, error: "Power alert history unavailable" });
        const linked = await analyticsPool.query("SELECT event_id, level, payload FROM alert_history WHERE alert_id = $1", [entry.alertId]);
        const payload = linked.rows[0]?.payload || {};
        const triggerIds = Array.isArray(payload.triggerIds) ? payload.triggerIds : [];
        const isPowerGames = entry.category === "power_games" &&
          linked.rows[0]?.level === "VIP" && payload.source === "manual-power-games";
        const isPowerRanking = entry.category === "power_ranking" && (
          (linked.rows[0]?.level === "VIP" && payload.source === "manual-power-ranking") ||
          (linked.rows[0]?.level === "AI" && (String(payload.alertType || "").startsWith("power_ranking_") ||
            triggerIds.some(value => String(value).startsWith("power_ranking_"))))
        );
        if (!linked.rowCount || linked.rows[0].event_id !== entry.eventId || (!isPowerGames && !isPowerRanking)) {
          return send(res, 409, { ok: false, error: "Linked Power Games/Ranking history record does not match event and source" });
        }
      } else {
        return send(res, 409, { ok: false, error: "This category has no verified canonical history source yet" });
      }
      const id = require("crypto").randomUUID();
      const result = await analyticsPool.query(
        "INSERT INTO trigger_activation_audit (audit_id,event_id,category,source_record_id,alert_id,trigger_id,trigger_name,protocol_id,minute,period,snapshot,evidence_type,evidence_ref,entry_mode,verification_status,actor,notes,idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (idempotency_key) DO NOTHING RETURNING audit_id, event_id, category, alert_id, trigger_id, trigger_name, protocol_id, minute, period, snapshot, evidence_type, evidence_ref, entry_mode, verification_status, actor, notes, created_at",
        [id,entry.eventId,entry.category,entry.sourceRecordId,entry.alertId,entry.triggerId,entry.triggerName,entry.protocolId,entry.minute,entry.period,JSON.stringify(entry.snapshot),entry.evidenceType,entry.evidenceRef,entry.entryMode,entry.verificationStatus,entry.actor,entry.notes,entry.idempotencyKey]
      );
      if (!result.rowCount && entry.idempotencyKey) {
        const existing = await analyticsPool.query("SELECT audit_id FROM trigger_activation_audit WHERE idempotency_key = $1", [entry.idempotencyKey]);
        return send(res, 200, { ok: true, duplicate: true, auditId: existing.rows[0]?.audit_id || null });
      }
      return send(res, 201, { ok: true, appended: true, audit: result.rows[0] });
    } catch (error) {
      console.error("[trigger-audit] request failed:", error.message);
      return send(res, 500, { ok: false, error: "Trigger audit request failed" });
    }
  }

  if (url.pathname === "/api/settlement/ledger" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!await ensureUniversalSettlementLedgerDb()) return send(res, 503, { ok: false, error: "Settlement ledger database unavailable" });
    const body = auth.body || {};
    try {
      if (body.action === "settle") {
        const request = body.event || {};
        const sourceCategory = String(request.sourceCategory || "").trim().toLowerCase();
        const sourceRecordId = String(request.sourceRecordId || "").trim().slice(0, 180);
        const eventId = String(request.eventId || "").trim().slice(0, 180);
        const settlementId = String(request.settlementId || "").trim().slice(0, 180);
        const actor = String(request.actor || "owner").trim().slice(0, 120);
        const idempotencyKey = String(request.idempotencyKey || require("node:crypto").randomUUID()).trim().slice(0, 180);
        const evidenceCheck = validateEvidence(request.evidence || {});
        if (!settlementId || !sourceRecordId || !eventId || !actor ||
            !["ai_alert","vip_alert","hi_activity","pressure_hunter","power_games","power_ranking"].includes(sourceCategory) ||
            !evidenceCheck.ok) return send(res, 400, { ok: false, error: evidenceCheck.reason || "invalid_settlement_identity" });
        const evidence = evidenceCheck.evidence;
        if (evidence.provider === "user_supplied" || !evidence.sourceUrl) return send(res, 400, { ok: false, error: "Settlement requires independently attributable provider evidence with a source URL" });
        const client = await analyticsPool.connect();
        try {
          await client.query("BEGIN");
          await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [settlementId]);
          const duplicate = await client.query("SELECT ledger_event_id FROM universal_settlement_ledger WHERE idempotency_key = ANY($1::text[]) ORDER BY created_at DESC LIMIT 1", [[idempotencyKey+":evidence",idempotencyKey+":verified",idempotencyKey+":finalized"]]);
          if (duplicate.rowCount) { await client.query("COMMIT"); return send(res, 200, { ok: true, duplicate: true, ledgerEventId: duplicate.rows[0].ledger_event_id }); }
          const latest = await client.query("SELECT status FROM universal_settlement_ledger WHERE settlement_id=$1 ORDER BY created_at DESC,ledger_event_id DESC LIMIT 1", [settlementId]);
          const currentStatus = latest.rows[0]?.status || "pending";
          if (!["pending","disputed"].includes(currentStatus)) {
            await client.query("ROLLBACK");
            return send(res, 409, { ok: false, error: "Only pending or disputed settlements can be evaluated; existing verified/finalized state is preserved" });
          }
          let source, record;
          if (sourceCategory === "hi_activity") {
            if (!await ensureHighActivityHistoryDb()) throw new Error("HI Activity history unavailable");
            source = await highActivityHistoryPool.query("SELECT event_id,payload FROM high_activity_history WHERE observation_id=$1", [sourceRecordId]);
          } else if (sourceCategory === "pressure_hunter") {
            if (!await ensurePressureHunterDb()) throw new Error("Pressure Hunter history unavailable");
            source = await client.query("SELECT event_id,payload FROM pressure_hunter_history WHERE alert_id=$1", [sourceRecordId]);
          } else {
            if (!await ensureAlertHistoryDb()) throw new Error("Alert history unavailable");
            source = await client.query("SELECT event_id,level,payload FROM alert_history WHERE alert_id=$1", [sourceRecordId]);
          }
          if (!source?.rowCount || String(source.rows[0].event_id) !== eventId) {
            await client.query("ROLLBACK");
            return send(res, 409, { ok: false, error: "Canonical source record/event mismatch" });
          }
          record = source.rows[0].payload || {};
          const ids = Array.isArray(record.triggerIds) ? record.triggerIds : [];
          const categoryMatches = sourceCategory === "hi_activity" || sourceCategory === "pressure_hunter" ||
            (sourceCategory === "ai_alert" && source.rows[0].level === "AI" && record.source !== "manual-power-ranking" && !String(record.alertType || "").startsWith("power_ranking_") && !ids.some(value => String(value).startsWith("power_ranking_"))) ||
            (sourceCategory === "vip_alert" && source.rows[0].level === "VIP" && !["manual-power-games","manual-power-ranking"].includes(record.source)) ||
            (sourceCategory === "power_games" && source.rows[0].level === "VIP" && record.source === "manual-power-games") ||
            (sourceCategory === "power_ranking" && (record.source === "manual-power-ranking" || String(record.alertType || "").startsWith("power_ranking_") || ids.some(value => String(value).startsWith("power_ranking_"))));
          if (!categoryMatches) { await client.query("ROLLBACK"); return send(res, 409, { ok: false, error: "Canonical record does not belong to the selected category" }); }
          let evaluated;
          if (sourceCategory === "hi_activity") evaluated = resolveGoalAfterSignal(record, evidence);
          else if (sourceCategory === "pressure_hunter") evaluated = resolveGoalAfterSignal(record, evidence);
          else evaluated = resolveAlertSettlement(record, evidence);
          if (!evaluated?.ok || !evaluated.settlement?.outcome) {
            await client.query("ROLLBACK");
            return send(res, 422, { ok: false, error: evaluated?.reason || "settlement_evaluation_unresolved", noSettlementWritten: true });
          }
          const sequence = [
            { action: "evidence_attached", status: "pending", evidence, evaluation: null, key: idempotencyKey+":evidence" },
            { action: "verified", status: "verified", evidence: null, evaluation: null, key: idempotencyKey+":verified" },
            { action: "finalized", status: "finalized", evidence: null, evaluation: evaluated.settlement, key: idempotencyKey+":finalized" }
          ];
          let previous = currentStatus, finalRow = null;
          for (const item of sequence) {
            const event = { action: item.action, status: item.status };
            const transition = validateLedgerTransition(previous, event);
            if (!transition.ok) throw new Error(transition.reason);
            const ledgerId = require("node:crypto").randomUUID();
            const inserted = await client.query(
              "INSERT INTO universal_settlement_ledger (ledger_event_id,settlement_id,source_category,source_record_id,event_id,action,status,actor,reason,evidence,evaluation,idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12) RETURNING ledger_event_id,settlement_id,source_category,source_record_id,event_id,action,status,actor,reason,evidence,evaluation,created_at",
              [ledgerId,settlementId,sourceCategory,sourceRecordId,eventId,item.action,item.status,actor,item.action==="finalized"?"server_evaluated":null,item.evidence?JSON.stringify(item.evidence):null,item.evaluation?JSON.stringify(item.evaluation):null,item.key]
            );
            finalRow = inserted.rows[0]; previous = item.status;
          }
          // Sync legacy alert history in the same transaction as ledger finalization.
          if (["ai_alert", "vip_alert", "power_games", "power_ranking"].includes(sourceCategory)) {
            const historyPatch = buildSettledAlertPayloadPatch(evidence, evaluated.settlement, new Date().toISOString());
            const synced = await client.query(
              "UPDATE alert_history SET payload = COALESCE(payload, '{}'::jsonb) || $3::jsonb WHERE alert_id=$1 AND event_id=$2 AND COALESCE(payload->>'betOutcome','') NOT IN ('won','lost','push','void') RETURNING alert_id",
              [sourceRecordId, eventId, JSON.stringify(historyPatch)]
            );
            if (synced.rowCount !== 1) throw new Error("Canonical alert history could not be synchronized after ledger finalization");
          }
          await client.query("COMMIT");
          return send(res, 201, { ok: true, finalized: true, outcome: evaluated.settlement.outcome, evaluation: evaluated.settlement, ledgerEventsAppended: 3, historySynced: ["ai_alert", "vip_alert", "power_games", "power_ranking"].includes(sourceCategory), event: finalRow });
        } catch (error) {
          await client.query("ROLLBACK").catch(() => {});
          console.error("[universal-settlement-ledger] evaluation failed:", error.message);
          return send(res, 500, { ok: false, error: "Settlement evaluation failed; no partial ledger write was committed" });
        } finally { client.release(); }
      }
      if (body.action === "list") {
        const settlementId = String(body.settlementId || "").trim().slice(0, 180);
        const sourceRecordId = String(body.sourceRecordId || "").trim().slice(0, 180);
        if (!settlementId && !sourceRecordId) return send(res, 400, { ok: false, error: "settlementId or sourceRecordId is required" });
        const result = await analyticsPool.query(
          "SELECT ledger_event_id, settlement_id, source_category, source_record_id, event_id, action, status, actor, reason, evidence, evaluation, idempotency_key, created_at FROM universal_settlement_ledger WHERE ($1 = '' OR settlement_id = $1) AND ($2 = '' OR source_record_id = $2) ORDER BY created_at ASC, ledger_event_id ASC LIMIT 1000",
          [settlementId, sourceRecordId]
        );
        return send(res, 200, { ok: true, appendOnly: true, count: result.rowCount, events: result.rows, states: reduceLedgerEvents(result.rows) });
      }
      if (body.action !== "append") return send(res, 400, { ok: false, error: "Unsupported ledger action" });
      const checked = validateLedgerEvent(body.event || {});
      if (!checked.ok) return send(res, 400, { ok: false, error: checked.reason });
      const event = checked.event;
      if (["verified", "finalized"].includes(event.action)) {
        return send(res, 409, { ok: false, error: "Server-side evidence verification and market grading are not wired yet; fail-closed, no settlement was finalized" });
      }
      const client = await analyticsPool.connect();
      try {
        await client.query("BEGIN");
        if (event.idempotencyKey) {
          const duplicate = await client.query("SELECT ledger_event_id FROM universal_settlement_ledger WHERE idempotency_key = $1", [event.idempotencyKey]);
          if (duplicate.rowCount) {
            await client.query("COMMIT");
            return send(res, 200, { ok: true, duplicate: true, ledgerEventId: duplicate.rows[0].ledger_event_id });
          }
        }
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [event.settlementId]);
        const prior = await client.query(
          "SELECT status FROM universal_settlement_ledger WHERE settlement_id = $1 ORDER BY created_at DESC, ledger_event_id DESC LIMIT 1 FOR UPDATE",
          [event.settlementId]
        );
        const transition = validateLedgerTransition(prior.rows[0]?.status || "pending", event);
        if (!transition.ok) {
          await client.query("ROLLBACK");
          return send(res, 409, { ok: false, error: transition.reason });
        }
        let source;
        let categoryMatches = false;
        if (event.sourceCategory === "hi_activity") {
          if (!await ensureHighActivityHistoryDb()) throw new Error("HI Activity history unavailable");
          source = await highActivityHistoryPool.query("SELECT event_id FROM high_activity_history WHERE observation_id = $1", [event.sourceRecordId]);
          categoryMatches = true;
        } else if (event.sourceCategory === "pressure_hunter") {
          if (!await ensurePressureHunterDb()) throw new Error("Pressure Hunter history unavailable");
          source = await client.query("SELECT event_id FROM pressure_hunter_history WHERE alert_id = $1", [event.sourceRecordId]);
          categoryMatches = true;
        } else {
          if (!await ensureAlertHistoryDb()) throw new Error("Alert history unavailable");
          source = await client.query("SELECT event_id, level, payload FROM alert_history WHERE alert_id = $1", [event.sourceRecordId]);
          const payload = source.rows[0]?.payload || {};
          const ids = Array.isArray(payload.triggerIds) ? payload.triggerIds : [];
          categoryMatches =
            (event.sourceCategory === "ai_alert" && source.rows[0]?.level === "AI" && payload.source !== "manual-power-ranking" && payload.alertType !== "power_ranking_signal" && !ids.some(value => String(value).startsWith("power_ranking_"))) ||
            (event.sourceCategory === "vip_alert" && source.rows[0]?.level === "VIP" && payload.source !== "manual-power-games" && payload.source !== "manual-power-ranking") ||
            (event.sourceCategory === "power_games" && source.rows[0]?.level === "VIP" && payload.source === "manual-power-games") ||
            (event.sourceCategory === "power_ranking" && (payload.source === "manual-power-ranking" || String(payload.alertType || "").startsWith("power_ranking_") || ids.some(value => String(value).startsWith("power_ranking_"))));
        }
        if (!source?.rowCount || String(source.rows[0].event_id) !== event.eventId || !categoryMatches) {
          await client.query("ROLLBACK");
          return send(res, 409, { ok: false, error: "Source history record does not match the supplied event and category" });
        }
        const id = require("node:crypto").randomUUID();
        const inserted = await client.query(
          "INSERT INTO universal_settlement_ledger (ledger_event_id,settlement_id,source_category,source_record_id,event_id,action,status,actor,reason,evidence,evaluation,idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12) RETURNING ledger_event_id,settlement_id,source_category,source_record_id,event_id,action,status,actor,reason,evidence,evaluation,created_at",
          [id,event.settlementId,event.sourceCategory,event.sourceRecordId,event.eventId,event.action,transition.status,event.actor,event.reason,JSON.stringify(event.evidence),JSON.stringify(event.evaluation),event.idempotencyKey]
        );
        await client.query("COMMIT");
        return send(res, 201, { ok: true, appended: true, event: inserted.rows[0] });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally { client.release(); }
    } catch (error) {
      console.error("[universal-settlement-ledger] request failed:", error.message);
      return send(res, 500, { ok: false, error: "Settlement ledger request failed" });
    }
  }

  if (url.pathname === "/api/settlement/universal-queue" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    const limit = Math.max(100, Math.min(1000, Math.trunc(Number(auth.body.limit) || 1000)));
    const cursor = Math.max(0, Math.min(1000000, Math.trunc(Number(auth.body.cursor) || 0)));
    const sources = {
      aiVip: { available: false, count: 0 },
      powerGames: { available: false, count: 0 },
      powerRanking: { available: false, count: 0 },
      hiActivity: { available: false, count: 0 },
      pressureHunter: { available: false, count: 0 }
    };
    let more = false;
    try {
      const alertsReady = await ensureAlertHistoryDb();
      if (alertsReady) {
        const [page, count] = await Promise.all([
          analyticsPool.query(
            "SELECT alert_id, event_id, level, created_at, payload FROM alert_history ORDER BY created_at DESC, alert_id DESC LIMIT $1 OFFSET $2",
            [limit + 1, cursor]
          ),
          analyticsPool.query("SELECT COUNT(*)::bigint AS count, COUNT(*) FILTER (WHERE payload->>'source'='manual-power-games')::bigint AS power_games, COUNT(*) FILTER (WHERE payload->>'source'='manual-power-ranking' OR payload->>'alertType' LIKE 'power_ranking_%' OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(payload->'triggerIds')='array' THEN payload->'triggerIds' ELSE '[]'::jsonb END) AS trigger_id WHERE trigger_id LIKE 'power_ranking_%'))::bigint AS power_ranking FROM alert_history")
        ]);
        more = more || page.rowCount > limit;
        var alertRows = page.rows.slice(0, limit);
        sources.aiVip = { available: true, count: Number(count.rows[0]?.count || 0) };
        sources.powerGames.count = Number(count.rows[0]?.power_games || 0);
        sources.powerRanking.count = Number(count.rows[0]?.power_ranking || 0);
        sources.powerGames.available = true;
        sources.powerRanking.available = true;
      }
      const hiReady = await ensureHighActivityHistoryDb();
      if (hiReady) {
        const [page, count] = await Promise.all([
          highActivityHistoryPool.query(
            "SELECT observation_id, event_id, created_at, payload FROM high_activity_history ORDER BY created_at DESC, observation_id DESC LIMIT $1 OFFSET $2",
            [limit + 1, cursor]
          ),
          highActivityHistoryPool.query("SELECT COUNT(*)::bigint AS count FROM high_activity_history")
        ]);
        more = more || page.rowCount > limit;
        var hiRows = page.rows.slice(0, limit);
        sources.hiActivity = { available: true, count: Number(count.rows[0]?.count || 0) };
      }
      const hunterReady = await ensurePressureHunterDb();
      if (hunterReady) {
        const [page, count] = await Promise.all([
          analyticsPool.query(
            "SELECT alert_id, event_id, created_at, payload FROM pressure_hunter_history ORDER BY created_at DESC, alert_id DESC LIMIT $1 OFFSET $2",
            [limit + 1, cursor]
          ),
          analyticsPool.query("SELECT COUNT(*)::bigint AS count FROM pressure_hunter_history")
        ]);
        more = more || page.rowCount > limit;
        var hunterRows = page.rows.slice(0, limit);
        sources.pressureHunter = { available: true, count: Number(count.rows[0]?.count || 0) };
      }
      const queue = buildUniversalSettlementQueue({
        alerts: alertRows || [], hiActivity: hiRows || [], pressureHunter: hunterRows || []
      }, Math.min(5000, limit * 3));
      const unavailable = Object.entries(sources).filter(([, value]) => !value.available).map(([key]) => key);
      return send(res, 200, {
        ok: true, readOnly: true, generatedAt: new Date().toISOString(),
        complete: unavailable.length === 0 && !more, unavailableSources: unavailable,
        sources, cursor, nextCursor: more ? cursor + limit : null, hasMore: more, ...queue
      });
    } catch (error) {
      console.error("[universal-settlement] Queue read failed:", error.message);
      return send(res, 503, { ok: false, error: "Could not build the universal settlement queue" });
    }
  }

  if (url.pathname === "/api/alerts/settlement/manual-repair" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!analyticsPool || !await ensureAlertHistoryDb()) {
      return send(res, 503, { ok: false, error: "Persistent alert history database unavailable" });
    }
    let client;
    try {
      client = await analyticsPool.connect();
      await client.query("BEGIN");
      const selected = await client.query(
        "SELECT alert_id, event_id, level, payload FROM alert_history WHERE alert_id = ANY($1::text[]) ORDER BY alert_id FOR UPDATE",
        [MANUAL_SETTLEMENT_REPAIR.alertIds]
      );
      if (selected.rowCount !== MANUAL_SETTLEMENT_REPAIR.alertIds.length) {
        throw new Error("Repair aborted: not all four approved alert rows exist");
      }
      const byId = new Map(selected.rows.map(row => [row.alert_id, row]));
      const orderedRows = MANUAL_SETTLEMENT_REPAIR.alertIds.map(id => byId.get(id));
      if (orderedRows.some(row => !row)) throw new Error("Repair aborted: approved alert set is incomplete");
      const settledAt = new Date().toISOString();
      const updates = orderedRows.map(row => ({
        alertId: row.alert_id,
        eventId: row.event_id,
        payload: buildManualFirstHalfSettlement(row, settledAt)
      }));
      for (const update of updates) {
        const result = await client.query(
          "UPDATE alert_history SET payload = $1::jsonb, updated_at = NOW() WHERE alert_id = $2 AND event_id = $3 AND (payload->>'betOutcome' IS NULL OR LOWER(payload->>'betOutcome') NOT IN ('won','lost','push','void'))",
          [JSON.stringify(update.payload), update.alertId, update.eventId]
        );
        if (result.rowCount !== 1) throw new Error("Repair aborted: an alert changed or was settled concurrently");
      }
      await client.query("COMMIT");
      return send(res, 200, {
        ok: true,
        repaired: updates.length,
        eventId: MANUAL_SETTLEMENT_REPAIR.eventId,
        scoreScope: "first_half",
        halfTimeScore: "7-1",
        evidence: "user_supplied_sofascore_screenshot",
        results: updates.map(update => ({
          alertId: update.alertId,
          market: update.payload.market,
          outcome: update.payload.betOutcome,
          overLine: update.payload.manualSettlementAudit.overLine
        }))
      });
    } catch (error) {
      if (client) {
        try { await client.query("ROLLBACK"); } catch {}
      }
      console.error("Targeted manual AI alert settlement repair failed:", String(error.message || error));
      return send(res, 409, { ok: false, error: String(error.message || "Manual settlement repair failed") });
    } finally {
      if (client) client.release();
    }
  }

  if (url.pathname === "/api/alerts/history/verify" && req.method === "GET") {
    // Read-only audit: allow direct navigation when both Origin and Referer are absent.\n    // If either header is present, it must still match the allowlist.\n    if ((req.headers.origin || req.headers.referer) && !isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    if (!await ensureAlertHistoryDb()) return send(res, 503, { error: "Persistent alert history database unavailable" });
    try {
      // Read-only integrity audit: it never edits or settles alerts.
      const result = await analyticsPool.query(
        "SELECT alert_id, event_id, created_at, payload FROM alert_history WHERE payload->>'source'='server-push' AND COALESCE(payload->>'level','AI')='AI' AND created_at > NOW() - INTERVAL '180 days' ORDER BY created_at DESC LIMIT 10000"
      );
      const rows = result.rows.map(row => ({ id: row.alert_id, eventId: row.event_id, createdAt: row.created_at, payload: row.payload || {} }));
      const terminal = rows.filter(row => ['won','lost','push','void'].includes(String(row.payload.betOutcome || '').toLowerCase()));
      const isVerifiedSettlement = payload => {
        const scope = String(payload.betScoreScope || "");
        const score = String(payload.betFinalScore || "").match(/^(\d+)\s*-\s*(\d+)$/);
        if (!score || !payload.betSettlementProvider || !payload.betSettlementFixtureId) return false;
        if (scope === "first_half") return Boolean(payload.betHalfTimeScore) && String(payload.betHalfTimeScore) === String(payload.betFinalScore);
        return scope === "full_time";
      };
      const verifiedTerminal = terminal.filter(row => isVerifiedSettlement(row.payload));
      const unverifiedTerminal = terminal.length - verifiedTerminal.length;
      const pending = rows.filter(row => !['won','lost','push','void'].includes(String(row.payload.betOutcome || '').toLowerCase()));
      const signalMinute = payload => {
        const raw = payload.minuteNumber !== null && payload.minuteNumber !== undefined && String(payload.minuteNumber).trim() !== ""
          ? payload.minuteNumber : String(payload.minute || "").match(/\d{1,3}/)?.[0];
        const value = Number(raw);
        if (Number.isFinite(value)) return value;
        const fallback = Number(String(raw ?? "").match(/\d{1,3}/)?.[0]);
        return Number.isFinite(fallback) ? fallback : null;
      };
      const summarizeSignalWindow = (period, minMinute, maxMinute, label) => {
        const sample = rows.filter(row => row.payload.periodAtSignal === period && signalMinute(row.payload) !== null
          && signalMinute(row.payload) >= minMinute && signalMinute(row.payload) <= maxMinute);
        const verified = sample.filter(row => isVerifiedSettlement(row.payload));
        const unverified = sample.filter(row => ['won','lost','push','void'].includes(String(row.payload.betOutcome || '').toLowerCase()) && !isVerifiedSettlement(row.payload)).length;
        const outcomes = verified.map(row => String(row.payload.betOutcome || "pending").toLowerCase());
        const wins = outcomes.filter(value => value === "won").length;
        const losses = outcomes.filter(value => value === "lost").length;
        const pushes = outcomes.filter(value => value === "push").length;
        const voids = outcomes.filter(value => value === "void").length;
        const settled = wins + losses;
        return { window: label, total: sample.length, settled, wins, losses, unverified,
          pending: sample.length - verified.length - unverified, pushes, voids,
          successRate: settled ? Math.round(wins / settled * 1000) / 10 : null };
      };
      const bySignalWindow = [
        summarizeSignalWindow("first_half", 35, 40, "1ο ημίχρονο 35′–40′"),
        summarizeSignalWindow("second_half", 76, 88, "2ο ημίχρονο 76′–88′")
      ];
      const byOutcome = {};
      const byPeriod = {};
      for (const row of terminal) {
        const outcome = String(row.payload.betOutcome || 'unknown').toLowerCase();
        byOutcome[outcome] = (byOutcome[outcome] || 0) + 1;
      }
      for (const row of verifiedTerminal) {
        const outcome = String(row.payload.betOutcome || 'unknown').toLowerCase();
        const period = String(row.payload.periodAtSignal || 'unknown');
        if (!byPeriod[period]) byPeriod[period] = { settled: 0, wins: 0, losses: 0, pushes: 0, voids: 0 };
        byPeriod[period].settled++;
        if (outcome === 'won') byPeriod[period].wins++;
        if (outcome === 'lost') byPeriod[period].losses++;
        if (outcome === 'push') byPeriod[period].pushes++;
        if (outcome === 'void') byPeriod[period].voids++;
      }
      const issues = [];
      let issueCountTotal = 0;
      const addIssue = (row, code, detail) => {
        issueCountTotal++;
        if (issues.length < 100) issues.push({
          alertId: row.id, eventId: row.eventId,
          teams: [row.payload.homeTeam || row.payload.home || null, row.payload.awayTeam || row.payload.away || null],
          market: row.payload.market || null, minute: row.payload.minuteNumber ?? row.payload.minute ?? null,
          periodAtSignal: row.payload.periodAtSignal || null,
          evaluationRule: row.payload.evaluationRule || null,
          betOutcome: row.payload.betOutcome || 'pending',
          finalScore: row.payload.betFinalScore || null,
          issue: code, detail
        });
      };
      for (const row of rows) {
        const p = row.payload;
        const outcome = String(p.betOutcome || 'pending').toLowerCase();
        if (['won','lost','push','void'].includes(outcome)) {
          if (!p.betFinalScore) addIssue(row, 'missing_final_score', 'Settled alert has no recorded final score.');
          if (!p.betSettledAt) addIssue(row, 'missing_settlement_time', 'Settled alert has no recorded settlement timestamp.');
          if (!p.evaluationRule) addIssue(row, 'missing_evaluation_rule', 'Settled alert has no recorded evaluation rule.');
          if (p.periodAtSignal === 'second_half' && p.evaluationRule === 'end_of_first_half_score') addIssue(row, 'period_rule_conflict', 'Second-half alert is marked as settled using first-half score.');
          // Internal consistency check: compare stored settlement against its recorded score and Over line.
          // This does not independently verify the score with a provider; it catches contradictory stored outcomes.
          const scoreMatch = String(p.betFinalScore || '').match(/^\s*(\d+)\s*[-:]\s*(\d+)\s*$/);
          const overMatch = String(p.market || '').match(/\bover\s*(\d+(?:\.\d+)?)/i);
          const firstHalfSettlement = p.evaluationRule === 'end_of_first_half_score' || p.periodAtSignal === 'first_half';
          const expectedScoreScope = firstHalfSettlement ? 'first_half' : 'full_time';
          const scoreScopeVerified = p.betScoreScope === expectedScoreScope;
          if (!scoreScopeVerified) addIssue(row, 'settlement_score_scope_unverified', 'Saved score scope is missing or does not match the alert period; the outcome cannot be safely verified from this record.');
          if (!p.betSettlementProvider || !p.betSettlementFixtureId) addIssue(row, 'settlement_source_unverified', 'Legacy settlement does not identify the score provider and fixture used.');
          if (firstHalfSettlement && !p.betHalfTimeScore) addIssue(row, 'first_half_score_unverified', 'First-half settlement does not retain the exact half-time score separately.');
          else if (firstHalfSettlement && String(p.betHalfTimeScore) !== String(p.betFinalScore)) addIssue(row, 'first_half_score_conflict', 'Saved first-half settlement score does not match the separately retained half-time score.');
          if (p.lineType === 'asian' && p.asianPeriod === 'second_half' && ['won','lost','push'].includes(outcome)) {
            const secondHalfGoals = Number(p.betSecondHalfGoals);
            const line = overMatch ? Number(overMatch[1]) : Number(p.overLine);
            if (!Number.isFinite(secondHalfGoals) || !Number.isFinite(line)) {
              addIssue(row, 'asian_period_score_unverified', 'Second-half Asian result has no saved second-half goal total or valid line for outcome verification.');
            } else {
              const expected = secondHalfGoals === line && Number.isInteger(line) ? 'push' : secondHalfGoals > line ? 'won' : 'lost';
              if (expected !== outcome) addIssue(row, 'market_score_outcome_conflict', 'Recorded Asian outcome conflicts with saved second-half goals and Over line (expected ' + expected + ', stored ' + outcome + ').');
            }
          } else if (scoreScopeVerified && scoreMatch && overMatch && ['won','lost','push'].includes(outcome) && p.lineType !== 'asian') {
            const totalGoals = Number(scoreMatch[1]) + Number(scoreMatch[2]);
            const line = Number(overMatch[1]);
            const expected = totalGoals === line && Number.isInteger(line) ? 'push' : totalGoals > line ? 'won' : 'lost';
            if (expected !== outcome) addIssue(row, 'market_score_outcome_conflict', 'Recorded outcome conflicts with the saved period score and Over line (expected ' + expected + ', stored ' + outcome + ').');
          }
        }
        if (p.periodAtSignal === 'second_half' && p.evaluationRule === 'end_of_first_half_score' && !['won','lost','push','void'].includes(outcome)) {
          addIssue(row, 'period_rule_conflict_pending', 'Second-half alert is associated with first-half settlement rule.');
        }
        // Surface old unresolved records explicitly; do not guess their outcome.
        if (!['won','lost','push','void'].includes(outcome)) {
          const ageHours = (Date.now() - new Date(row.created_at).getTime()) / 3600000;
          if (Number.isFinite(ageHours) && ageHours >= 6) {
            const market = String(p.market || '').trim();
            if (!market) {
              addIssue(row, 'pending_missing_market', 'Alert is still pending and has no saved market/line, so its outcome cannot be graded safely.');
            } else {
              addIssue(row, 'stale_pending_settlement', 'Alert has remained pending for at least 6 hours; verify provider final/period score before settlement.');
            }
          }
        }
      }
      const winRate = verifiedTerminal.filter(row => String(row.payload.betOutcome).toLowerCase() === 'won' || String(row.payload.betOutcome).toLowerCase() === 'lost');
      const wins = winRate.filter(row => String(row.payload.betOutcome).toLowerCase() === 'won').length;
      const nowMs = Date.now();
      const pendingRows = rows.filter(row => pending.includes(row));
      const pendingAge = { under1h: 0, from1to24h: 0, from1to7d: 0, over7d: 0, missingCreatedAt: 0 };
      for (const row of pendingRows) {
        const created = new Date(row.createdAt).getTime();
        if (!Number.isFinite(created)) pendingAge.missingCreatedAt++;
        else {
          const age = nowMs - created;
          if (age < 60 * 60 * 1000) pendingAge.under1h++;
          else if (age < 24 * 60 * 60 * 1000) pendingAge.from1to24h++;
          else if (age < 7 * 24 * 60 * 60 * 1000) pendingAge.from1to7d++;
          else pendingAge.over7d++;
        }
      }
      const pendingSample = [...pendingRows].sort((a,b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).slice(0, 30).map(row => ({
        alertId: row.id, eventId: row.eventId,
        createdAt: row.createdAt,
        ageHours: Number.isFinite(new Date(row.createdAt).getTime()) ? Math.round((nowMs - new Date(row.createdAt).getTime()) / 360000) / 10 : null,
        teams: [row.payload.homeTeam || row.payload.home || null, row.payload.awayTeam || row.payload.away || null],
        market: row.payload.market || null,
        minute: row.payload.minuteNumber ?? row.payload.minute ?? null,
        periodAtSignal: row.payload.periodAtSignal || null,
        evaluationRule: row.payload.evaluationRule || null,
        eventStatus: row.payload.status || row.payload.matchStatus || null,
        startScore: row.payload.startScore ?? null,
        betOutcome: row.payload.betOutcome || 'pending'
      }));
      return send(res, 200, {
        ok: true, readOnly: true, generatedAt: new Date().toISOString(), windowDays: 180,
        scanned: rows.length, settled: terminal.length, verifiedSettled: verifiedTerminal.length,
        unverifiedSettled: unverifiedTerminal, pending: pending.length,
        pendingAge, pendingSample,
        settledWinLossSample: winRate.length,
        wins, losses: winRate.length - wins,
        successRate: winRate.length ? Math.round(wins / winRate.length * 1000) / 10 : null,
        byOutcome, byPeriod, bySignalWindow,
        integrity: { issueCount: issueCountTotal, issueLimit: 100, issues },
        note: "Read-only audit. Accuracy rates include only settlements with explicit score scope, provider, fixture ID and retained half-time score where applicable. Legacy outcomes remain visible but are excluded until independently reconciled; this audit does not itself re-fetch provider scores."
      });
    } catch (error) {
      console.error("Alert history verification failed:", error.message);
      return send(res, 503, { error: "Could not verify alert history" });
    }
  }

  if (url.pathname === "/api/elite-team/data-audit" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { ok: false, error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    const windowDays = Math.max(1, Math.min(180, Math.floor(Number(auth.body.windowDays || 180))));
    if (!analyticsPool) return send(res, 503, { ok: false, error: "Persistent audit database unavailable" });
    try {
      // Read-only coverage query. It never updates alert history or live snapshots.
      const result = await analyticsPool.query(
        `WITH scoped_alerts AS (
           SELECT alert_id, event_id, created_at, payload
             FROM alert_history
            WHERE payload->>'source' = 'server-push'
              AND COALESCE(payload->>'level', 'AI') = 'AI'
              AND created_at > NOW() - ($1::int * INTERVAL '1 day')
            ORDER BY created_at DESC
            LIMIT 10000
         )
         SELECT a.alert_id, a.event_id, a.created_at, a.payload,
                COUNT(s.id) FILTER (WHERE s.id IS NOT NULL)::int AS snapshot_rows,
                COUNT(s.id) FILTER (WHERE s.shots_on_target IS NOT NULL)::int AS sot_snapshot_rows,
                COUNT(s.id) FILTER (WHERE s.id IS NOT NULL AND s.observed_at <= a.created_at)::int AS snapshots_before_signal,
                COUNT(s.id) FILTER (WHERE s.shots_on_target IS NOT NULL AND s.observed_at <= a.created_at)::int AS sot_snapshots_before_signal,
                COUNT(s.id) FILTER (WHERE s.id IS NOT NULL AND s.observed_at > a.created_at)::int AS snapshots_after_signal,
                COUNT(s.id) FILTER (WHERE s.shots_on_target IS NOT NULL AND s.observed_at > a.created_at)::int AS sot_snapshots_after_signal,
                COUNT(DISTINCT s.team_name) FILTER (WHERE s.id IS NOT NULL)::int AS snapshot_teams
           FROM scoped_alerts a
           LEFT JOIN live_stat_snapshots s
             ON s.event_id = a.event_id
            AND s.observed_at >= a.created_at - INTERVAL '15 minutes'
            AND s.observed_at <= a.created_at + INTERVAL '2 minutes'
          GROUP BY a.alert_id, a.event_id, a.created_at, a.payload
          ORDER BY a.created_at DESC`,
        [windowDays]
      );
      const report = summarizeEliteDataAudit(result.rows, { windowDays });
      return send(res, 200, report);
    } catch (error) {
      console.error("Elite team data audit failed:", String(error.message || error));
      return send(res, 503, { ok: false, error: "Could not build read-only Elite data audit" });
    }
  }

  if (url.pathname === "/api/protocol-analyst/alerts" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!await ensureAlertHistoryDb()) return send(res, 503, { error: "Persistent alert history database unavailable" });
    try {
      // Read-only detail view. The returned records are filtered with the existing verified-settlement rules.
      const result = await analyticsPool.query(
        "SELECT alert_id, event_id, created_at, payload FROM alert_history WHERE payload->>'source'='server-push' AND COALESCE(payload->>'level','AI')='AI' AND COALESCE(payload->>'alertType','') NOT LIKE 'power_ranking_%' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(payload->'triggerIds')='array' THEN payload->'triggerIds' ELSE '[]'::jsonb END) AS t(trigger_id) WHERE t.trigger_id LIKE 'power_ranking_%') AND payload->>'betOutcome' IN ('won','lost') AND payload->>'betSettlementProvider' IS NOT NULL AND payload->>'betSettlementFixtureId' IS NOT NULL AND payload->>'betScoreScope'='full_time' AND payload->>'betFinalScore' ~ '^[0-9]+-[0-9]+$' AND created_at > NOW() - INTERVAL '180 days' ORDER BY created_at DESC LIMIT 10000"
      );
      const records = result.rows.map(row => {
        const p = row.payload || {};
        const minuteCandidate = p.minuteNumber !== null && p.minuteNumber !== undefined && String(p.minuteNumber).trim() !== ""
          ? p.minuteNumber : String(p.minute || "").match(/[0-9]{1,3}/)?.[0];
        const parsedMinute = Number(minuteCandidate);
        const minute = Number.isFinite(parsedMinute) ? parsedMinute : Number(String(minuteCandidate ?? "").match(/[0-9]{1,3}/)?.[0]);
        const rawOdds = p.odds ?? p.oddsAtSignal ?? null;
        const odds = rawOdds !== "" && rawOdds !== undefined && rawOdds !== null ? Number(rawOdds) : null;
        const stats = p.statsAtSignal || {};
        const scoreParts = String(p.betFinalScore || "").split("-").map(Number);
        const verifiedScore = scoreParts.length === 2 && String(p.betFinalScore || "").split("-").every(part => part.length > 0 && [...part].every(char => char >= "0" && char <= "9")) && scoreParts.every(value => Number.isInteger(value) && value >= 0);
        return {
          alertId: row.alert_id, eventId: row.event_id, createdAt: row.created_at,
          alertType: p.alertType || null,
          teams: [p.homeTeam || p.home || null, p.awayTeam || p.away || null],
          league: p.league || "Άγνωστη διοργάνωση",
          minute: Number.isFinite(minute) ? minute : null, period: p.periodAtSignal || "unknown",
          odds: Number.isFinite(odds) && odds > 1 ? odds : null,
          triggerIds: Array.isArray(p.triggerIds) ? [...new Set(p.triggerIds.map(String))] : [],
          supportSignalIds: Array.isArray(p.supportSignalIds) ? [...new Set(p.supportSignalIds.map(String))] : [],
          market: p.market || null, startScore: p.startScore ?? null, startScoreline: (p.startHomeScore ?? p.scoreAtSignal?.home) != null && (p.startAwayScore ?? p.scoreAtSignal?.away) != null ? `${p.startHomeScore ?? p.scoreAtSignal.home}-${p.startAwayScore ?? p.scoreAtSignal.away}` : null, finalScore: p.betFinalScore || null,
          halfTimeScore: p.betHalfTimeScore || null, outcome: p.betOutcome, scoreScope: p.betScoreScope,
          settlementProvider: p.betSettlementProvider, settlementFixtureId: p.betSettlementFixtureId, verifiedScore,
          statsAtSignal: { onTarget: stats.onTarget ?? null, onTarget10m: stats.onTarget10m ?? null, totalOnTarget: stats.totalOnTarget ?? null, xG: stats.xG ?? null, xGDelta: stats.xGDelta ?? null }
        };
      }).filter(row => !String(row.alertType || "").startsWith("power_ranking_") && !row.triggerIds.some(id => id.startsWith("power_ranking_")) && isVerifiedSecondHalfMieRecord(row));
      return send(res, 200, {
        ok: true, readOnly: true, windowDays: 180, generatedAt: new Date().toISOString(),
        scanned: result.rows.length, verifiedSettled: records.length, records,
        note: "Only server-generated AI alerts with verified provider, fixture, score scope and final score are included. No records or live rules are changed."
      });
    } catch (error) {
      console.error("MIE alert detail read failed:", error.message);
      return send(res, 503, { error: "Could not load verified alert details" });
    }
  }

  // Server-to-server, read-only integration endpoint for the GoalMatrix report reader.
  // It exposes only the stored Elite AI daily report and never refreshes or mutates live data.
  if (url.pathname === "/api/integrations/elite-report" && req.method === "GET") {
    const expectedToken = String(process.env.GOALMATRIX_READONLY_TOKEN || "");
    const authorization = String(req.headers.authorization || "");
    const suppliedToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    const expectedBytes = Buffer.from(expectedToken);
    const suppliedBytes = Buffer.from(suppliedToken);
    const tokenMatches = expectedBytes.length > 0 &&
      expectedBytes.length === suppliedBytes.length &&
      require("node:crypto").timingSafeEqual(expectedBytes, suppliedBytes);
    if (!tokenMatches) return send(res, 401, { ok: false, error: "Unauthorized" });
    if (!analyticsPool) return send(res, 503, { ok: false, error: "Analytics database unavailable" });
    const requestedDate = String(url.searchParams.get("date") || previousAthensDateKey());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      return send(res, 400, { ok: false, error: "Date must be YYYY-MM-DD" });
    }
    try {
      const result = await analyticsPool.query(
        "SELECT report, generated_at FROM elite_five_bot_daily_reports WHERE report_date=$1::date",
        [requestedDate]
      );
      if (!result.rowCount) {
        return send(res, 404, { ok: false, readOnly: true, date: requestedDate, error: "No stored Elite AI daily report for this date" });
      }
      return send(res, 200, {
        ok: true,
        readOnly: true,
        resource: "elite-ai-daily-report",
        date: requestedDate,
        generatedAt: result.rows[0].generated_at,
        report: result.rows[0].report
      });
    } catch (error) {
      console.error("Read-only Elite report integration failed:", String(error.message || error));
      return send(res, 503, { ok: false, error: "Could not read stored Elite AI daily report" });
    }
  }

  if (url.pathname === "/api/elite-five-bots/daily" && ["GET", "POST"].includes(req.method)) {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!await ensureEliteFiveBotDb()) return send(res, 503, { ok: false, error: "Five-bot report database unavailable" });
    const requestedDate = String(url.searchParams.get("date") || previousAthensDateKey());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) return send(res, 400, { ok: false, error: "Date must be YYYY-MM-DD" });
    if (req.method === "POST" && auth.body?.refresh !== false) {
      const report = await runEliteFiveBotDailyReport(requestedDate);
      if (!report) return send(res, 503, { ok: false, error: "Five-bot report could not be generated" });
      return send(res, 200, { ok: true, report, refreshed: true });
    }
    try {
      const result = await analyticsPool.query(
        "SELECT report,generated_at FROM elite_five_bot_daily_reports WHERE report_date=$1::date",
        [requestedDate]
      );
      if (!result.rowCount) return send(res, 404, { ok: false, error: "No daily five-bot report has been generated for this date", date: requestedDate });
      return send(res, 200, { ok: true, report: result.rows[0].report, generatedAt: result.rows[0].generated_at });
    } catch (error) {
      console.error("Five-bot daily report read failed:", String(error.message || error));
      return send(res, 503, { ok: false, error: "Could not read five-bot daily report" });
    }
  }

  if (url.pathname === "/api/protocol-analyst" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    if (!await ensureProtocolAnalystDb()) return send(res, 503, { error: "Protocol analyst database unavailable" });
    try {
      // Always recompute from current settled history; cached reports may predate
      // the latest halftime repair or settlement pass.
      const report = await runProtocolAnalyst();
      if (!report) return send(res, 503, { error: "Protocol analysis could not be refreshed" });
      return send(res, 200, { ok: true, report, refreshed: true });
    } catch (error) {
      console.error("Protocol analyst read failed:", error.message);
      return send(res, 503, { error: "Could not load protocol analysis" });
    }
  }

  if (url.pathname === "/api/high-activity/history" && req.method === "GET") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    if (!await ensureHighActivityHistoryDb()) {
      const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get("limit") || 5000)));
      const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset") || 0)));
      return send(res, 200, { ok: true, persistent: false, volatile: true, observations: volatileHistoryRows(volatileHighActivityHistory).slice(offset, offset + limit) });
    }
    try {
      const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get("limit") || 5000)));
      const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset") || 0)));
      const result = await highActivityHistoryPool.query("SELECT payload FROM high_activity_history ORDER BY created_at DESC, observation_id DESC LIMIT $1 OFFSET $2", [limit, offset]);
      return send(res, 200, { ok: true, persistent: true, observations: result.rows.map(row => row.payload) });
    } catch (error) {
      console.error("High Activity history read failed:", error.message);
      return send(res, 503, { error: "Could not load High Activity history" });
    }
  }
  if (url.pathname === "/api/high-activity/history" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    const highActivityDbReady = await ensureHighActivityHistoryDb();
    try {
      const body = await readJsonBody(req, 4 * 1024 * 1024);
      const incoming = Array.isArray(body.observations) ? body.observations.slice(0, 5000) : body.observation ? [body.observation] : [];
      const records = incoming.filter(x => x && x.observationId && x.eventId && Number.isFinite(Number(x.createdAt))).map(x => ({
        observation_id: String(x.observationId).slice(0, 240),
        event_id: String(x.eventId).slice(0, 120),
        created_at: Number(x.createdAt),
        payload: x
      }));
      if (!records.length) return send(res, 400, { error: "No valid High Activity observations supplied" });
      // PostgreSQL cannot upsert the same observation_id twice in one INSERT.
      // Merge duplicate observations in the incoming batch before writing.
      const deduplicatedRecords = new Map();
      for (const record of records) {
        const previous = deduplicatedRecords.get(record.observation_id);
        deduplicatedRecords.set(record.observation_id, previous
          ? { ...previous, ...record, payload: { ...previous.payload, ...record.payload } }
          : record);
      }
      const uniqueRecords = Array.from(deduplicatedRecords.values());
      if (!highActivityDbReady) {
        for (const record of records) saveVolatileRecord(volatileHighActivityHistory, record.observation_id, record.payload, ["outcome", "settledAt", "settlementReason", "settlementScore", "settlementProvider", "settlementFixtureId", "settlementFixtureDate", "settlementLeague"]);
        return send(res, 200, { ok: true, saved: records.length, persistent: false, volatile: true });
      }
      await highActivityHistoryPool.query(
        `INSERT INTO high_activity_history(observation_id,event_id,created_at,payload,updated_at)
         SELECT x.observation_id,x.event_id,to_timestamp(x.created_at/1000.0),x.payload,NOW()
         FROM jsonb_to_recordset($1::jsonb) AS x(observation_id text,event_id text,created_at double precision,payload jsonb)
         ON CONFLICT(observation_id) DO UPDATE SET payload=CASE
           WHEN high_activity_history.payload->>'outcome' IN ('won','lost')
            AND COALESCE(EXCLUDED.payload->>'outcome','pending') NOT IN ('won','lost')
           THEN EXCLUDED.payload || jsonb_build_object(
             'outcome', high_activity_history.payload->'outcome',
             'settledAt', high_activity_history.payload->'settledAt',
             'settlementReason', high_activity_history.payload->'settlementReason',
             'settlementScore', high_activity_history.payload->'settlementScore',
             'settlementProvider', high_activity_history.payload->'settlementProvider',
             'settlementFixtureId', high_activity_history.payload->'settlementFixtureId',
             'settlementFixtureDate', high_activity_history.payload->'settlementFixtureDate',
             'settlementLeague', high_activity_history.payload->'settlementLeague'
           )
           ELSE EXCLUDED.payload
         END,updated_at=NOW()`,
        [JSON.stringify(uniqueRecords)]
      );
      return send(res, 200, { ok: true, saved: uniqueRecords.length, persistent: true });
    } catch (error) {
      console.error("High Activity history save failed:", error.message);
      return send(res, 503, { error: "Could not save High Activity history" });
    }
  }

  if (url.pathname === "/api/high-activity/resolve" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    try {
      const body = await readJsonBody(req, 512 * 1024);
      const incoming = Array.isArray(body.observations) ? body.observations.slice(0, 100) : [];
      const normalize = normalizeFixtureName;
      const slug = value => normalize(value).replace(/\s+/g, "-");
      const parseScore = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
      const resolved = [];
      for (const item of incoming) {
        if (!item || !item.observationId || !item.home || !item.away || !Number.isFinite(Number(item.createdAt))) continue;
        let createdAt = Number(item.createdAt);
        if (createdAt > 0 && createdAt < 1e12) createdAt *= 1000;
        const date = new Date(createdAt).toISOString().slice(0, 10);
        const candidateByKey = new Map();
        for (const teamName of [item.home, item.away]) {
          const key = date + "|" + slug(teamName);
          let cached = historicalTeamResultCache.get(key);
          const ttl = cached?.matches?.length ? 15 * 60 * 1000 : 2 * 60 * 1000;
          if (!cached || Date.now() - cached.at > ttl) {
            try {
              const response = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" + encodeURIComponent(date) + "&status=finished&team=" + encodeURIComponent(slug(teamName)) + "&limit=200&src=goal-pulse", {
                headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000)
              });
              const payload = response.ok ? await response.json() : {};
              const matches = Array.isArray(payload.matches) ? payload.matches : Array.isArray(payload.data) ? payload.data : Array.isArray(payload.fixtures) ? payload.fixtures : [];
              cached = { at: Date.now(), matches };
              historicalTeamResultCache.set(key, cached);
              if (historicalTeamResultCache.size > 1000) historicalTeamResultCache.delete(historicalTeamResultCache.keys().next().value);
            } catch (error) { cached = { at: Date.now(), matches: [] }; historicalTeamResultCache.set(key, cached); }
          }
          for (const candidate of cached.matches) {
            const home = String(candidate.home || candidate.home_name || candidate.home_team?.name || candidate.homeTeam?.name || "").trim();
            const away = String(candidate.away || candidate.away_name || candidate.away_team?.name || candidate.awayTeam?.name || "").trim();
            const league = String(candidate.league?.name || candidate.league_name || candidate.competition?.name || candidate.competition_name || candidate.tournament?.name || "");
            const fixtureDate = String(candidate.date || candidate.match_date || candidate.fixture_date || date).slice(0, 10);
            const id = String(candidate.id || candidate.fixture_id || candidate.event_id || "");
            candidateByKey.set(id ? "id:" + id : JSON.stringify(candidate), {
              id, date: fixtureDate, kickoffAt: candidate.time || candidate.start_time || candidate.starting_at || candidate.date || candidate.kickoff || null,
              home, away, league, raw: candidate
            });
          }
        }
        const fixture = findUniqueCompletedFixture([...candidateByKey.values()], {
          eventId: item.providerFixtureId || "", home: item.home, away: item.away, league: item.league || item.competition || "", date
        });
        const match = fixture?.raw;
        if (!match) continue;
        const homeScore = parseScore(match.home_score ?? match.homeScore ?? match.scores?.home ?? match.score?.home);
        const awayScore = parseScore(match.away_score ?? match.awayScore ?? match.scores?.away ?? match.score?.away);
        if (homeScore == null || awayScore == null) continue;
        const homeHtScore = parseScore(match.home_ht_score ?? match.homeHtScore ?? match.half_time_score?.home);
        const awayHtScore = parseScore(match.away_ht_score ?? match.awayHtScore ?? match.half_time_score?.away);
        resolved.push({ observationId: String(item.observationId), homeScore, awayScore, homeHtScore, awayHtScore,
          status: "post", source: "SportScore", fixtureId: fixture.id || null,
          fixtureDate: fixture.date, league: fixture.league || null, home: fixture.home, away: fixture.away });
      }
      return send(res, 200, { ok: true, resolved });
    } catch (error) {
      console.error("High Activity historical resolution failed:", error.message);
      return send(res, 503, { error: "Could not resolve High Activity history" });
    }
  }

  if (url.pathname === "/api/alerts/history/private" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    const auth = await authorizePrivateAdminRequest(req);
    if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
    const body = auth.body;
    const now = Date.now();
    try {
      const limit = Math.max(1, Math.min(1000, Number(body.limit || 500)));
      const offset = Math.max(0, Math.floor(Number(body.offset || 0)));
      const period = String(body.period || "all").toLowerCase();
      if (!await ensureAlertHistoryDb()) {
        const dateKey = value => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
        const today = dateKey(now), yesterday = dateKey(now - 86400000);
        const rows = volatileHistoryRows(volatileAlertHistory).filter(item => {
          const at = Number(item.createdAt || 0);
          if (!at) return false;
          if (period === "today") return dateKey(at) === today;
          if (period === "yesterday") return dateKey(at) === yesterday;
          if (period === "7d") return at >= now - 7 * 86400000;
          if (period === "30d") return at >= now - 30 * 86400000;
          return true;
        });
        return send(res, 200, { ok: true, private: true, persistent: false, alerts: rows.slice(offset, offset + limit) });
      }
      const windowSql = period === "today"
        ? "created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens') AT TIME ZONE 'Europe/Athens')"
        : period === "yesterday"
          ? "created_at >= ((date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens') - INTERVAL '1 day') AT TIME ZONE 'Europe/Athens') AND created_at < (date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens') AT TIME ZONE 'Europe/Athens')"
          : period === "7d" ? "created_at >= NOW() - INTERVAL '7 days'"
          : period === "30d" ? "created_at >= NOW() - INTERVAL '30 days'" : "TRUE";
      const result = await analyticsPool.query(
        `SELECT payload FROM alert_history WHERE ${windowSql} ORDER BY created_at DESC, alert_id DESC LIMIT $1 OFFSET $2`,
        [limit, offset]
      );
      return send(res, 200, { ok: true, private: true, persistent: true, alerts: result.rows.map(row => row.payload) });
    } catch (error) {
      console.error("Private AI alert history request failed:", error.message);
      return send(res, 400, { ok: false, error: "Could not load private AI alert history" });
    }
  }

  if (url.pathname === "/api/hunter/history" && req.method === "GET") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    if (!await ensurePressureHunterDb()) return send(res, 503, { error: "Pressure Hunter history unavailable" });
    try {
      const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit") || 50)));
      const result = await analyticsPool.query(
        "SELECT payload FROM pressure_hunter_history ORDER BY created_at DESC LIMIT $1",
        [limit]
      );
      return send(res, 200, { ok: true, autonomous: true, alerts: result.rows.map(row => row.payload) });
    } catch (error) {
      console.error("Pressure Hunter history request failed:", error.message);
      return send(res, 503, { error: "Could not load Pressure Hunter history" });
    }
  }

  if (url.pathname === "/api/alerts/history" && req.method === "GET") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    if (!await ensureAlertHistoryDb()) {
      const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get("limit") || 5000)));
      const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset") || 0)));
      const period = String(url.searchParams.get("period") || "all").toLowerCase();
      const now = Date.now();
      const dateKey = value => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
      const today = dateKey(now), yesterday = dateKey(now - 86400000);
      const rows = volatileHistoryRows(volatileAlertHistory).filter(item => {
        const at = Number(item.createdAt || 0);
        if (!at) return false;
        if (period === "today") return dateKey(at) === today;
        if (period === "yesterday") return dateKey(at) === yesterday;
        if (period === "7d") return at >= now - 7 * 86400000;
        if (period === "30d") return at >= now - 30 * 86400000;
        return true;
      });
      return send(res, 200, { ok: true, persistent: false, volatile: true, historyScope: period, alerts: rows.slice(offset, offset + limit).map(publicAlertPayload) });
    }
    try {
      // Return the requested history window using Greece-local calendar boundaries.
      const limit = Math.max(1, Math.min(5000, Number(url.searchParams.get("limit") || 5000)));
      const offset = Math.max(0, Math.floor(Number(url.searchParams.get("offset") || 0)));
      const period = String(url.searchParams.get("period") || "all").toLowerCase();
      const windowSql = period === "today"
        ? "created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens') AT TIME ZONE 'Europe/Athens')"
        : period === "yesterday"
          ? "created_at >= ((date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens') - INTERVAL '1 day') AT TIME ZONE 'Europe/Athens') AND created_at < (date_trunc('day', NOW() AT TIME ZONE 'Europe/Athens') AT TIME ZONE 'Europe/Athens')"
          : period === "7d"
            ? "created_at >= NOW() - INTERVAL '7 days'"
            : period === "30d"
              ? "created_at >= NOW() - INTERVAL '30 days'"
              : "TRUE";
      const result = await analyticsPool.query(
        `SELECT payload
           FROM alert_history
          WHERE ${windowSql}
          ORDER BY created_at DESC, alert_id DESC
          LIMIT $1 OFFSET $2`,
        [limit, offset]
      );
      return send(res, 200, { ok: true, persistent: true, historyScope: period, alerts: result.rows.map(row => publicAlertPayload(row.payload)) });
    } catch (error) {
      return send(res, 503, { error: "Could not load alert history" });
    }
  }
  if (url.pathname === "/api/alerts/history" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    const alertHistoryDbReady = await ensureAlertHistoryDb();
    try {
      const body = await readJsonBody(req, 4 * 1024 * 1024);
      const incoming = Array.isArray(body.alerts) ? body.alerts.slice(0, 5000) : body.alert ? [body.alert] : [];
      if (!incoming.length) return send(res, 400, { error: "No alert records supplied" });
      const records = incoming.filter(a => a && a.eventId && Number.isFinite(Number(a.createdAt))).map(a => {
        const level = a.level === "VIP" ? "VIP" : "AI";
        const alertId = String(a.alertId || [a.eventId, level, a.createdAt, a.market || ""].join(":")).slice(0, 240);
        return { alert_id: alertId, event_id: String(a.eventId), level, created_at: Number(a.createdAt), payload: { ...a, alertId, level } };
      });
      if (!records.length) return send(res, 400, { error: "No valid alert records supplied" });
      // PostgreSQL cannot upsert the same conflict key twice in one INSERT.
      // Merge duplicate alert IDs in the incoming batch before sending the
      // jsonb_to_recordset payload, preserving fields supplied by either copy.
      const deduplicatedRecords = new Map();
      for (const record of records) {
        const previous = deduplicatedRecords.get(record.alert_id);
        deduplicatedRecords.set(record.alert_id, previous
          ? { ...previous, ...record, payload: { ...previous.payload, ...record.payload } }
          : record);
      }
      const uniqueRecords = Array.from(deduplicatedRecords.values());
      if (!alertHistoryDbReady) {
        for (const record of uniqueRecords) saveVolatileRecord(volatileAlertHistory, record.alert_id, record.payload, ["betOutcome", "outcome", "betSettlementLabel", "betSettlementReason", "betFinalScore", "betMatchFinalScore", "betHalfTimeScore", "betScoreScope", "betScoreSource", "betSettlementProvider", "betSettlementFixtureId", "betSettlementFixtureDate", "betSettlementLeague", "betSettledAt", "evaluatedAt", "evaluationRule"]);
        return send(res, 200, { ok: true, persistent: false, volatile: true, saved: uniqueRecords.length });
      }
      await analyticsPool.query(
        `INSERT INTO alert_history(alert_id,event_id,level,created_at,payload,updated_at) SELECT x.alert_id,x.event_id,x.level,to_timestamp(x.created_at/1000.0),x.payload,NOW() FROM jsonb_to_recordset($1::jsonb) AS x(alert_id text,event_id text,level text,created_at numeric,payload jsonb) ON CONFLICT(alert_id) DO UPDATE SET payload=CASE
          WHEN alert_history.payload->>'periodAtSignal'='second_half'
           AND alert_history.payload->>'evaluationRule'='end_of_match_score'
           AND EXCLUDED.payload->>'periodAtSignal'='halftime'
          THEN EXCLUDED.payload || jsonb_build_object(
            'periodAtSignal', alert_history.payload->'periodAtSignal',
            'evaluationRule', alert_history.payload->'evaluationRule',
            'betOutcome', alert_history.payload->'betOutcome',
            'outcome', alert_history.payload->'outcome',
            'betSettlementLabel', alert_history.payload->'betSettlementLabel',
            'betFinalScore', alert_history.payload->'betFinalScore',
            'betSettledAt', alert_history.payload->'betSettledAt',
            'evaluatedAt', alert_history.payload->'evaluatedAt'
          )
          WHEN alert_history.payload->>'betOutcome' IN ('won','lost','void','push')
           AND COALESCE(EXCLUDED.payload->>'betOutcome','pending') NOT IN ('won','lost','void','push')
          THEN EXCLUDED.payload || jsonb_build_object(
            'betOutcome', alert_history.payload->'betOutcome',
            'outcome', COALESCE(alert_history.payload->'outcome','"εκκρεμεί"'::jsonb),
            'betSettlementLabel', alert_history.payload->'betSettlementLabel',
            'betSettlementReason', alert_history.payload->'betSettlementReason',
            'betFinalScore', alert_history.payload->'betFinalScore',
            'betMatchFinalScore', alert_history.payload->'betMatchFinalScore',
            'betHalfTimeScore', alert_history.payload->'betHalfTimeScore',
            'betScoreScope', alert_history.payload->'betScoreScope',
            'betScoreSource', alert_history.payload->'betScoreSource',
            'betSettlementProvider', alert_history.payload->'betSettlementProvider',
            'betSettlementFixtureId', alert_history.payload->'betSettlementFixtureId',
            'betSettlementFixtureDate', alert_history.payload->'betSettlementFixtureDate',
            'betSettlementLeague', alert_history.payload->'betSettlementLeague',
            'betSettledAt', alert_history.payload->'betSettledAt',
            'evaluatedAt', alert_history.payload->'evaluatedAt',
            'evaluationRule', alert_history.payload->'evaluationRule'
          )
          WHEN alert_history.payload->>'betOutcome' IN ('won','lost','void','push')
           AND EXCLUDED.payload->>'betOutcome' IN ('won','lost','void','push')
          THEN EXCLUDED.payload || jsonb_strip_nulls(jsonb_build_object(
            'betFinalScore', COALESCE(NULLIF(EXCLUDED.payload->'betFinalScore','null'::jsonb), alert_history.payload->'betFinalScore'),
            'betMatchFinalScore', COALESCE(NULLIF(EXCLUDED.payload->'betMatchFinalScore','null'::jsonb), alert_history.payload->'betMatchFinalScore'),
            'betScoreScope', COALESCE(NULLIF(EXCLUDED.payload->'betScoreScope','null'::jsonb), alert_history.payload->'betScoreScope'),
            'betSettledAt', COALESCE(NULLIF(EXCLUDED.payload->'betSettledAt','null'::jsonb), alert_history.payload->'betSettledAt'),
            'evaluatedAt', COALESCE(NULLIF(EXCLUDED.payload->'evaluatedAt','null'::jsonb), alert_history.payload->'evaluatedAt'),
            'evaluationRule', COALESCE(NULLIF(EXCLUDED.payload->'evaluationRule','null'::jsonb), alert_history.payload->'evaluationRule'),
            'betSettlementLabel', COALESCE(NULLIF(EXCLUDED.payload->'betSettlementLabel','null'::jsonb), alert_history.payload->'betSettlementLabel'),
            'betSettlementReason', COALESCE(NULLIF(EXCLUDED.payload->'betSettlementReason','null'::jsonb), alert_history.payload->'betSettlementReason'),
            'betHalfTimeScore', COALESCE(NULLIF(EXCLUDED.payload->'betHalfTimeScore','null'::jsonb), alert_history.payload->'betHalfTimeScore'),
            'betScoreSource', COALESCE(NULLIF(EXCLUDED.payload->'betScoreSource','null'::jsonb), alert_history.payload->'betScoreSource'),
            'betSettlementProvider', COALESCE(NULLIF(EXCLUDED.payload->'betSettlementProvider','null'::jsonb), alert_history.payload->'betSettlementProvider'),
            'betSettlementFixtureId', COALESCE(NULLIF(EXCLUDED.payload->'betSettlementFixtureId','null'::jsonb), alert_history.payload->'betSettlementFixtureId'),
            'betSettlementFixtureDate', COALESCE(NULLIF(EXCLUDED.payload->'betSettlementFixtureDate','null'::jsonb), alert_history.payload->'betSettlementFixtureDate'),
            'betSettlementLeague', COALESCE(NULLIF(EXCLUDED.payload->'betSettlementLeague','null'::jsonb), alert_history.payload->'betSettlementLeague')
          ))
          ELSE EXCLUDED.payload
        END || jsonb_strip_nulls(jsonb_build_object(
          'reason', CASE WHEN EXCLUDED.payload ? 'reason' THEN NULL ELSE alert_history.payload->'reason' END,
          'triggerIds', CASE WHEN EXCLUDED.payload ? 'triggerIds' THEN NULL ELSE alert_history.payload->'triggerIds' END,
          'supportSignalIds', CASE WHEN EXCLUDED.payload ? 'supportSignalIds' THEN NULL ELSE alert_history.payload->'supportSignalIds' END,
          'statsAtSignal', CASE WHEN EXCLUDED.payload ? 'statsAtSignal' THEN NULL ELSE alert_history.payload->'statsAtSignal' END,
          'odds', CASE WHEN EXCLUDED.payload ? 'odds' THEN NULL ELSE alert_history.payload->'odds' END,
          'bookmaker', CASE WHEN EXCLUDED.payload ? 'bookmaker' THEN NULL ELSE alert_history.payload->'bookmaker' END,
          'oddsVerifiedAt', CASE WHEN EXCLUDED.payload ? 'oddsVerifiedAt' THEN NULL ELSE alert_history.payload->'oddsVerifiedAt' END,
          'scoreAtSignal', CASE WHEN EXCLUDED.payload ? 'scoreAtSignal' THEN NULL ELSE alert_history.payload->'scoreAtSignal' END,
          'supportingCriteriaScore', CASE WHEN EXCLUDED.payload ? 'supportingCriteriaScore' THEN NULL ELSE alert_history.payload->'supportingCriteriaScore' END,
          'evidenceKinds', CASE WHEN EXCLUDED.payload ? 'evidenceKinds' THEN NULL ELSE alert_history.payload->'evidenceKinds' END,
          'points', CASE WHEN EXCLUDED.payload ? 'points' THEN NULL ELSE alert_history.payload->'points' END
        )), updated_at=NOW()`,
        [JSON.stringify(uniqueRecords)]
      );
      return send(res, 200, { ok: true, persistent: true, saved: uniqueRecords.length });
    } catch (error) {
      console.error("Alert history write failed:", error.message);
      return send(res, 503, { error: "Could not save alert history" });
    }
  }

  if (url.pathname === "/api/pre-scan/status" && req.method === "GET") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    try {
      const persistent = await ensurePreScanDb();
      let database = { matches: 0, latestSeenAt: null };
      if (persistent) {
        const result = await analyticsPool.query(
          "SELECT COUNT(*)::int AS matches, MAX(last_seen_at) AS latest_seen_at FROM pre_scan_live_matches"
        );
        const candidateResult = await analyticsPool.query("SELECT COUNT(*)::int AS candidates FROM pre_scan_candidates WHERE kickoff_at >= NOW() - make_interval(hours => 36)");
        database = {
          matches: Number(result.rows?.[0]?.matches || 0),
          latestSeenAt: result.rows?.[0]?.latest_seen_at || null,
          upcomingCandidates: Number(candidateResult.rows?.[0]?.candidates || 0)
        };
      }
      return send(res, 200, {
        ok: true,
        active: true,
        source: "live scanner exact cumulative SOT",
        trackedInMemory: preScanTracker.size(),
        persistent,
        database
      });
    } catch (error) {
      console.warn("[Pre-Scan] status request failed:", error.message);
      return send(res, 503, { ok: false, active: false, error: "Pre-Scan status unavailable" });
    }
  }

  if (url.pathname === "/api/pre-match/scan" && req.method === "GET") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    try {
      let leagues = [];
      let persistent = false;
      if (await ensurePreMatchSeasonDb()) {
        const result = await analyticsPool.query(
          `SELECT COALESCE(p.league_code,s.league_code) AS league_code,
                  COALESCE(p.season_key,s.season_key) AS season_key,
                  COUNT(*)::int AS teams,
                  MAX(p.fetched_at) AS updated_at,
                  MAX(COALESCE((p.profile->>'fixtureCount')::int, 0)) AS fixtures,
                  MAX(s.status) AS collection_status,
                  MAX(s.last_error) AS last_error,
                  MAX(s.last_success_at) AS last_success_at,
                  MAX(s.retry_after) AS retry_after
             FROM pre_match_collection_state s
             FULL OUTER JOIN pre_match_season_profiles p
               ON s.league_code=p.league_code AND s.season_key=p.season_key
            GROUP BY COALESCE(p.league_code,s.league_code), COALESCE(p.season_key,s.season_key)
            ORDER BY MAX(COALESCE(s.completed_at,p.fetched_at)) DESC
            LIMIT 40`
        );
        leagues = result.rows.map(row => ({
          leagueCode: row.league_code, season: row.season_key,
          teams: Number(row.teams || 0), fixtures: Number(row.fixtures || 0),
          updatedAt: row.updated_at, lastSuccessAt: row.last_success_at || row.updated_at,
          status: row.collection_status || "legacy-profile",
          lastError: row.last_error || null, retryAfter: row.retry_after || null
        }));
        persistent = true;
      } else {
        const grouped = new Map();
        for (const [key, entry] of preMatchSeasonProfileCache) {
          if (!entry?.profile) continue;
          const [leagueCode, season] = key.split("|");
          const groupKey = leagueCode + "|" + season;
          const item = grouped.get(groupKey) || { leagueCode, season, teams: 0, fixtures: 0, updatedAt: entry.profile.fetchedAt || null };
          item.teams++;
          item.fixtures = Math.max(item.fixtures, Number(entry.profile.fixtureCount || 0));
          grouped.set(groupKey, item);
        }
        leagues = [...grouped.values()];
      }
      return send(res, 200, {
        ok: true, persistent, run: preMatchScanState,
        summary: {
          competitions: leagues.length,
          teams: leagues.reduce((sum, item) => sum + item.teams, 0),
          fixtures: leagues.reduce((sum, item) => sum + item.fixtures, 0),
          freshLeagues: leagues.filter(item => item.updatedAt && Date.now() - new Date(item.updatedAt).getTime() < PRE_MATCH_PROFILE_TTL_MS).length,
          staleLeagues: leagues.filter(item => !item.updatedAt || Date.now() - new Date(item.updatedAt).getTime() >= PRE_MATCH_PROFILE_TTL_MS).length,
          failedLeagues: leagues.filter(item => item.status === "error").length,
          lastUpdatedAt: leagues.reduce((latest, item) => !latest || new Date(item.updatedAt || 0) > new Date(latest) ? item.updatedAt : latest, null),
          leagues
        }
      });
    } catch (error) {
      console.error("[Pre-Match] status read failed:", error.message);
      return send(res, 503, { ok: false, error: "Could not read Pre-Match scan status" });
    }
  }
  if (url.pathname === "/api/pre-match/scan" && req.method === "POST") {
    if (!isAllowedRequestOrigin(req)) return send(res, 403, { error: "Origin not allowed" });
    if (preMatchScanState.status === "running") return send(res, 202, { ok: true, run: preMatchScanState });
    try {
      const date = getAthensDateKey();
      const base = "http://127.0.0.1:" + PORT;
      const response = await fetch(base + "/api/scoreboard?date=" + date, { signal: AbortSignal.timeout(25000) });
      if (!response.ok) throw new Error("Scoreboard unavailable: " + response.status);
      const scoreboard = await response.json();
      const events = (scoreboard.feeds || []).flatMap(feed =>
        (feed.events || []).map(event => ({ ...event, __goalPulseLeagueCode: feed.code || "" }))
      );
      const supported = [...new Set(events.map(event => String(event.__goalPulseLeagueCode || "")).filter(isPreMatchLeagueCode))];
      preMatchScanState.status = "running";
      preMatchScanState.startedAt = new Date().toISOString();
      preMatchScanState.completedAt = null;
      preMatchScanState.results = [];
      preMatchScanState.error = null;
      if (!supported.length) {
        preMatchScanState.status = "complete";
        preMatchScanState.completedAt = new Date().toISOString();
        preMatchScanState.error = "No supported league fixtures were found in today's scoreboard.";
        return send(res, 200, { ok: true, run: preMatchScanState, supportedLeagues: 0 });
      }
      schedulePreMatchSeasonCollection(events).then(result => {
        preMatchScanState.status = "complete";
        preMatchScanState.completedAt = new Date().toISOString();
        preMatchScanState.results = result.results || [];
        preMatchScanState.skipped = Number(result.skipped || 0);
        preMatchScanState.error = result.attempted === 0
          ? "All supported competitions are within the refresh window or a provider retry cooldown."
          : null;
        console.log("[Pre-Match] manual scan completed:", JSON.stringify({
          supportedLeagues: supported.length, attempted: result.attempted,
          skipped: preMatchScanState.skipped,
          successful: preMatchScanState.results.filter(item => item.ok).length,
          failed: preMatchScanState.results.filter(item => !item.ok).length
        }));
      }).catch(error => {
        preMatchScanState.status = "error";
        preMatchScanState.completedAt = new Date().toISOString();
        preMatchScanState.error = String(error.message || error).slice(0, 240);
        console.error("[Pre-Match] manual scan failed:", preMatchScanState.error);
      });
      return send(res, 202, { ok: true, run: preMatchScanState, supportedLeagues: supported.length });
    } catch (error) {
      preMatchScanState.status = "error";
      preMatchScanState.completedAt = new Date().toISOString();
      preMatchScanState.error = String(error.message || error).slice(0, 240);
      console.error("[Pre-Match] manual scan could not start:", preMatchScanState.error);
      return send(res, 503, { ok: false, run: preMatchScanState });
    }
  }

  if (url.pathname === "/api/push/vapid-public-key" && req.method === "GET") {
    return send(res, VAPID_PUBLIC_KEY ? 200 : 503, VAPID_PUBLIC_KEY ? { publicKey: VAPID_PUBLIC_KEY } : { error: "Push is not configured" });
  }
  if (url.pathname === "/api/push/subscribe" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      const body = await readJsonBody(req);
      await savePushSubscription(body.subscription);
      return send(res, 201, { ok: true, persistent: Boolean(analyticsPool && await ensurePushDb()) });
    } catch (error) {
      return send(res, 400, { error: error.message || "Invalid subscription" });
    }
  }
  if (url.pathname === "/api/push/unsubscribe" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      const body = await readJsonBody(req);
      const endpoint = String(body.endpoint || "");
      if (!endpoint.startsWith("https://")) return send(res, 400, { error: "Invalid subscription endpoint" });
      pushSubscriptions.delete(endpoint);
      let persistent = false;
      if (await ensurePushDb()) {
        await analyticsPool.query("DELETE FROM push_subscriptions WHERE endpoint=$1", [endpoint]);
        persistent = true;
      }
      return send(res, 200, { ok: true, persistent });
    } catch (error) {
      return send(res, 400, { error: error.message || "Could not unsubscribe" });
    }
  }
  if (url.pathname === "/api/push/ack" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      const body = await readJsonBody(req, 2000);
      const stage = body.stage === "shown" ? "shown" : body.stage === "show_failed" ? "show_failed" : "";
      if (!stage) return send(res, 400, { error: "Invalid push acknowledgement stage" });
      console.info("GoalMatrix push client acknowledgement:", JSON.stringify({
        stage,
        tag: String(body.tag || "").slice(0, 120),
        error: stage === "show_failed" ? String(body.error || "showNotification failed").slice(0, 140) : undefined
      }));
      return send(res, 200, { ok: true });
    } catch (error) {
      return send(res, 400, { error: error.message || "Push acknowledgement failed" });
    }
  }

  if (url.pathname === "/api/matrix-alert/test-push" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    if (!MATRIX_ALERT_PUSH_ENABLED) {
      return send(res, 503, {
        ok: false, test: true, channel: "matrix-alert",
        disabled: true, error: "Matrix Alert push is disabled"
      });
    }
    try {
      // Delivery-only Matrix Alert test. It deliberately bypasses candidate
      // evaluation and never writes signals, reservations, settlements, or history.
      const result = await sendPushToSubscribers(buildMatrixAlertTestPushPayload());
      return send(res, result.configured === false || result.sent < 1 ? 503 : 200, {
        ok: result.sent > 0, test: true, channel: "matrix-alert", ...result
      });
    } catch (error) {
      return send(res, 503, {
        ok: false, test: true, channel: "matrix-alert",
        error: error.message || "Matrix Alert test push failed"
      });
    }
  }

  if (url.pathname === "/api/cloud-alert/test-push" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      // Isolated delivery-only test: never enters Cloud Alert candidate processing,
      // signal storage, push reservations, settlement, or any alert history.
      const result = await sendPushToSubscribers({
        title: "☁️ GOALMATRIX · CLOUD ALERT TEST",
        body: "Αυτή είναι μόνο δοκιμαστική ειδοποίηση Cloud Alert. Δεν αντιστοιχεί σε πραγματικό αγώνα ή σήμα.",
        tag: "goalmatrix-cloud-alert-test",
        url: "/#cloudAlertPanel",
        cloudAlertTest: true
      });
      return send(res, result.configured === false || result.sent < 1 ? 503 : 200, {
        ok: result.sent > 0, test: true, channel: "cloud-alert", ...result
      });
    } catch (error) {
      return send(res, 503, { ok: false, test: true, channel: "cloud-alert", error: error.message || "Cloud Alert test push failed" });
    }
  }

  if (url.pathname === "/api/gpt-goal-intelligence/test-push" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      // Delivery-only GPT Goal Intelligence test. Never writes history,
      // evaluates a fixture, changes scanner state, or affects other protocols.
      const result = await sendPushToSubscribers({
        title: "TEST · GPT GOAL INTELLIGENCE",
        body: "Δοκιμαστική ειδοποίηση GPT Goal Intelligence. Δεν είναι πραγματικός αγώνας ή ενεργό σήμα.",
        tag: "goal-matrix-gpt-goal-intelligence-test",
        url: "/"
      });
      return send(res, result.configured === false || result.sent < 1 ? 503 : 200, {
        ok: result.sent > 0, test: true, channel: "gpt-goal-intelligence", ...result
      });
    } catch (error) {
      return send(res, 503, {
        ok: false, test: true, channel: "gpt-goal-intelligence",
        error: error.message || "GPT Goal Intelligence test push failed"
      });
    }
  }

  if (url.pathname === "/api/push/test" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      // Synthetic AI-alert-shaped push test. Clearly labelled and never stored,
      // scored, settled, or included in AI/HI/VIP history or scanner results.
      const result = await sendPushToSubscribers({
        title: "TEST · ΔΟΚΙΜΑΣΤΙΚΟ AI ALERT",
        body: "ΔΟΚΙΜΑΣΤΙΚΟΣ ΑΓΩΝΑΣ — North City 1–0 South United · 32′ | 3 SOT στα τελευταία 5′ (εικονικά στοιχεία). Δεν είναι πραγματικός αγώνας ή πρόταση στοιχήματος.",
        tag: "goal-matrix-synthetic-ai-test",
        url: "/"
      });
      return send(res, result.configured === false ? 503 : 200, { ok: result.sent > 0, test: true, ...result });
    } catch (error) {
      return send(res, 503, { ok: false, test: true, error: error.message || "Push test failed" });
    }
  }

  if (url.pathname === "/api/push/alert" && req.method === "POST") {
    if (!pushRequestAllowed(req, res)) return;
    try {
      const body = await readJsonBody(req);
      // Odds are optional. Do not reject a legitimate alert because a price is unavailable.
      const level = body.level === "VIP" ? "VIP" : "AI";
      const title = level === "VIP" ? "GoalMatrix · ◆ VIP ALERT" : "GoalMatrix · AI ALERT";
      const alertBody = String(body.body || "Νέα live ένδειξη στο GoalMatrix").slice(0, 180);
      const eventId = String(body.eventId || "").slice(0, 160);
      const result = await sendPushToSubscribers({
        title,
        body: alertBody,
        tag: "goal-pulse-" + level.toLowerCase() + "-" + String(body.eventId || "live").slice(0, 60),
        url: "/",
        matchContext: body.matchContext || ((body.home || body.away || body.league || body.country)
          ? { league: body.league, country: body.country, home: body.home, away: body.away,
              minute: body.minute, score: body.score || { home: body.homeScore, away: body.awayScore } }
          : null)
      });
      // The frontend saves the full alert record (teams, market, outcomes) before sending push.
      // Avoid inserting a second, incomplete client-push row into the persistent alert history.
      return send(res, 200, { ok: true, ...result });
    } catch (error) {
      return send(res, 400, { error: error.message || "Push send failed" });
    }
  }


  if (url.pathname === "/api/cloud-alert/history" && req.method === "GET") {
    try {
      const result = await cloudAlertRuntime.listHistory(url.searchParams.get("limit"));
      return send(res, result.persistent ? 200 : 503, result);
    } catch (error) {
      return send(res, 503, { persistent: false, error: String(error.message || error).slice(0, 180), signals: [], pushes: [] });
    }
  }

  if (url.pathname === "/api/cloud-alert/settlements" && req.method === "GET") {
    try {
      const [result, current] = await Promise.all([
        cloudAlertSettlement.list(url.searchParams.get("limit")),
        cloudAlertSettlement.listCurrent(url.searchParams.get("limit"))
      ]);
      return send(res, result.persistent && current.persistent ? 200 : 503,
        { persistent: result.persistent && current.persistent, events: result.events, settlements: current.settlements });
    } catch (error) {
      return send(res, 503, { persistent: false, error: String(error.message || error).slice(0, 180), events: [] });
    }
  }

  if (url.pathname === "/api/cloud-alert/settlements/integrity" && req.method === "GET") {
    try {
      const result = await cloudAlertSettlement.integrity(url.searchParams.get("limit"));
      return send(res, result.persistent ? 200 : 503, result);
    } catch (error) {
      return send(res, 503, { ok: false, persistent: false, error: String(error.message || error).slice(0, 180), issues: [] });
    }
  }

  if (url.pathname === "/api/cloud-alert/settlements/export.csv" && req.method === "GET") {
    try {
      const result = await cloudAlertSettlement.exportCsv(url.searchParams.get("limit"));
      if (!result.persistent) return send(res, 503, { error: "Cloud Alert settlement database unavailable" });
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="cloud-alert-settlements.csv"',
        "X-Content-Type-Options": "nosniff"
      });
      return res.end(result.csv);
    } catch (error) {
      return send(res, 503, { error: String(error.message || error).slice(0, 180) });
    }
  }

  if (url.pathname === "/api/cloud-alert/settlements" && req.method === "POST") {
    const adminToken = String(process.env.CLOUD_ALERT_SETTLEMENT_TOKEN || "");
    if (!adminToken || req.headers.authorization !== "Bearer " + adminToken) {
      return send(res, 401, { error: "Cloud Alert settlement authorization required" });
    }
    try {
      const body = await readJsonBody(req, 10000);
      const result = await cloudAlertSettlement.appendEvent(body);
      return send(res, result.ok ? 200 : 400, result);
    } catch (error) {
      return send(res, 400, { ok: false, error: String(error.message || error).slice(0, 180) });
    }
  }

  if (url.pathname === "/api/matrix-alert/history" && req.method === "GET") {
    try {
      const result = await matrixAlertRuntime.listHistory(url.searchParams.get("limit"));
      return send(res, result.persistent ? 200 : 503, result);
    } catch (error) {
      return send(res, 503, { persistent: false, error: String(error.message || error).slice(0, 180), signals: [], pushes: [] });
    }
  }

  if (url.pathname === "/api/matrix-alert/settlements" && req.method === "GET") {
    try {
      const [result, current] = await Promise.all([
        matrixAlertSettlement.list(url.searchParams.get("limit")),
        matrixAlertSettlement.listCurrent(url.searchParams.get("limit"))
      ]);
      return send(res, result.persistent && current.persistent ? 200 : 503,
        { persistent: result.persistent && current.persistent, events: result.events, settlements: current.settlements });
    } catch (error) {
      return send(res, 503, { persistent: false, error: String(error.message || error).slice(0, 180), events: [] });
    }
  }

  if (url.pathname === "/api/matrix-alert/settlements/integrity" && req.method === "GET") {
    try {
      const result = await matrixAlertSettlement.integrity(url.searchParams.get("limit"));
      return send(res, result.persistent ? 200 : 503, result);
    } catch (error) {
      return send(res, 503, { ok: false, persistent: false, error: String(error.message || error).slice(0, 180), issues: [] });
    }
  }

  if (url.pathname === "/api/matrix-alert/settlements/export.csv" && req.method === "GET") {
    try {
      const result = await matrixAlertSettlement.exportCsv(url.searchParams.get("limit"));
      if (!result.persistent) return send(res, 503, { error: "Matrix Alert settlement database unavailable" });
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="matrix-alert-settlements.csv"',
        "X-Content-Type-Options": "nosniff"
      });
      return res.end(result.csv);
    } catch (error) {
      return send(res, 503, { error: String(error.message || error).slice(0, 180) });
    }
  }

  if (url.pathname === "/api/matrix-alert/settlements" && req.method === "POST") {
    const adminToken = String(process.env.MATRIX_ALERT_SETTLEMENT_TOKEN || "");
    if (!adminToken || req.headers.authorization !== "Bearer " + adminToken) {
      return send(res, 401, { error: "Matrix Alert settlement authorization required" });
    }
    try {
      const body = await readJsonBody(req, 10000);
      const result = await matrixAlertSettlement.appendEvent(body);
      return send(res, result.ok ? 200 : 400, result);
    } catch (error) {
      return send(res, 400, { ok: false, error: String(error.message || error).slice(0, 180) });
    }
  }

  if (url.pathname === "/api/push/scan" && req.method === "POST") {
    if (!PUSH_SCAN_TOKEN || req.headers.authorization !== "Bearer " + PUSH_SCAN_TOKEN) {
      return send(res, 401, { error: "Unauthorized scanner" });
    }
    if (pushScanInFlight) {
      console.info("[settlement] Push scan skipped because another scan is already in progress.");
      return send(res, 202, { ok: true, skipped: true, reason: "scan_in_progress" });
    }
    pushScanInFlight = true;
    try {
      const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const base = "http://127.0.0.1:" + PORT;
      // Reserve up to two existing SportScore detail slots for the oldest pending
      // exact-ID settlements before live-stat collectors consume the shared 12/60 budget.
      await prefetchPendingSportScoreSettlementDetails();
      // Scoreboard identity/score data and live statistics are independent inputs.
      // Fetch them together so the scanner does not wait for one endpoint before
      // starting the other; keep the existing timeouts and all downstream logic.
      const [scoreboardResponse, metricsResponse] = await Promise.all([
        fetch(base + "/api/scoreboard?date=" + date, { signal: AbortSignal.timeout(90_000) }),
        fetch(base + "/api/live-metrics?date=" + date, { signal: AbortSignal.timeout(90_000) })
      ]);
      if (!scoreboardResponse.ok) throw new Error("Scoreboard unavailable: " + scoreboardResponse.status);
      if (!metricsResponse.ok) throw new Error("Live metrics unavailable: " + metricsResponse.status);
      const [scoreboard, metrics] = await Promise.all([
        scoreboardResponse.json(),
        metricsResponse.json()
      ]);
      const scoreboardEvents = (scoreboard.feeds || []).flatMap(feed => (feed.events || []).map(event => ({ ...event, __goalPulseLeagueCode: feed.code || "" })));
      // Include recent completed fixtures so pending alerts can settle after UTC midnight.
      // Keep the current-day feed unchanged and append only finished events from prior dates.
      for (const daysBack of [1, 2]) {
        const pastDate = new Date(Date.now() - daysBack * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
        try {
          const pastResponse = await fetch(base + "/api/scoreboard?date=" + pastDate, { signal: AbortSignal.timeout(15000) });
          if (!pastResponse.ok) continue;
          const pastScoreboard = await pastResponse.json();
          for (const feed of (pastScoreboard.feeds || [])) {
            for (const event of (feed.events || [])) {
              const state = String(event.status?.type?.state || "").toLowerCase();
              const label = String(event.status?.type?.name || event.status?.type?.detail || event.status?.type?.shortDetail || "").toLowerCase();
              if (state === "post" || /final|full.?time|finished|ended|\bft\b/.test(label)) {
                scoreboardEvents.push({ ...event, __goalPulseLeagueCode: feed.code || "" });
              }
            }
          }
        } catch (pastScoreboardError) {
          console.warn("[settlement] Prior-date scoreboard unavailable for", pastDate, pastScoreboardError.message);
        }
      }
      // Automatically collect full-season league profiles for today's scheduled competitions.
      // This runs in the background and never delays or gates the live scanner.
      schedulePreMatchSeasonCollection(scoreboardEvents).catch(error => {
        console.warn("[Pre-Match] automatic preparation failed:", error.message);
      });
      // Join scoreboard score/status fields to the separate live-stat feed by normalized team names.
      // The stats endpoint does not include scores, and displayClock often looks like "45:00";
      // without this join the AI scanner silently sees no eligible first-half matches.
      const normalizeLiveTeam = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const scoreboardByTeams = new Map();
      let scoreboardJoinedMatches = 0;
      const scoreboardJoinSamples = [];
      for (const event of scoreboardEvents) {
        const competition = event.competitions?.[0];
        const competitors = competition?.competitors || [];
        const home = competitors.find(team => team.homeAway === "home") || competitors[0];
        const away = competitors.find(team => team.homeAway === "away") || competitors[1];
        if (!home?.team?.displayName || !away?.team?.displayName) continue;
        const key = normalizeLiveTeam(home.team.displayName) + "|" + normalizeLiveTeam(away.team.displayName);
        // ESPN can expose event-level and competition-level status separately.
        // The event-level object may be present but omit its clock, while the
        // competition-level object still carries the numeric displayClock.
        const eventStatus = event.status || {};
        const competitionStatus = competition?.status || {};
        const firstStatusValue = (...values) => values.find(value => value != null && String(value).trim() !== "");
        const statusText = String(firstStatusValue(
          eventStatus.type?.detail, competitionStatus.type?.detail,
          eventStatus.type?.shortDetail, competitionStatus.type?.shortDetail,
          eventStatus.type?.name, competitionStatus.type?.name,
          eventStatus.displayClock, competitionStatus.displayClock
        ) || "");
        // Prefer a real numeric minute/clock, not a non-empty status label.
        // A provider can expose "2nd half" at event level while the competition
        // status still carries the actual clock needed by the AI first-half gate.
        const isNumericScoreboardClock = value => {
          const raw = String(value ?? "").trim();
          return /^[0-9]{1,3}(?::[0-9]{1,2})?\s*['′’]?$/.test(raw);
        };
        const scoreboardMinute = [
          eventStatus.displayClock, competitionStatus.displayClock,
          eventStatus.type?.displayClock, competitionStatus.type?.displayClock
        ].find(isNumericScoreboardClock) || "";
        scoreboardByTeams.set(key, {
          homeScore: home.score != null ? Number(home.score) : null,
          awayScore: away.score != null ? Number(away.score) : null,
          statusText,
          status: String(firstStatusValue(eventStatus.type?.state, competitionStatus.type?.state, eventStatus.type?.name, competitionStatus.type?.name) || ""),
          minute: scoreboardMinute,
          leagueCode: String(event.__goalPulseLeagueCode || ""),
          settlementProvider: "ESPN",
          settlementFixtureId: event.id == null ? "" : String(event.id),
          settlementFixtureDate: String(event.date || "").slice(0, 10),
          settlementLeague: String(competition?.name || "")
        });
      }
      for (const match of (metrics.matches || [])) {
        const key = normalizeLiveTeam(match.home) + "|" + normalizeLiveTeam(match.away);
        const score = scoreboardByTeams.get(key);
        if (!score) continue;
        scoreboardJoinedMatches++;
        if (scoreboardJoinSamples.length < 3) scoreboardJoinSamples.push({ home: match.home, away: match.away, statsMinute: match.minute ?? "", scoreMinute: score.minute, homeScore: score.homeScore, awayScore: score.awayScore, statusText: score.statusText });
        if (match.homeScore == null) match.homeScore = score.homeScore;
        if (match.awayScore == null) match.awayScore = score.awayScore;
        if (!match.statusText) match.statusText = score.statusText;
        if (!match.status) match.status = score.status;
        if (!match.leagueCode && score.leagueCode) match.leagueCode = score.leagueCode;
        // Carry the exact scoreboard fixture identity with the score; never invent a fixture ID from an alert ID.
        if (score.settlementFixtureId) {
          match.settlementProvider = score.settlementProvider;
          match.settlementFixtureId = score.settlementFixtureId;
          match.settlementFixtureDate = score.settlementFixtureDate;
          match.settlementLeague = score.settlementLeague;
        }
        // Convert clocks like "45:00" to a minute number for the alert gate.
        if (match.minute != null && !Number.isFinite(Number(match.minute))) {
          const clockMatch = String(match.minute).trim().match(/^([0-9]{1,3})(?::[0-9]{1,2})?[ ]*['′’]?$/);
          if (clockMatch) match.minute = Number(clockMatch[1]);
        }
        if ((!Number.isFinite(Number(match.minute)) || Number(match.minute) === 0) && score.minute) {
          const clockMatch = String(score.minute).trim().match(/^([0-9]{1,3})(?::[0-9]{1,2})?[ ]*['′’]?$/);
          if (clockMatch) match.minute = Number(clockMatch[1]);
        }
      }
      const now = Date.now();
      // Evaluate persisted real push alerts at the end of their selected half.
      // First-half outcomes use halftime scores, so second-half goals cannot falsely confirm them.
      if (await ensureAlertHistoryDb()) {
        try {
          // Repair older HT alerts: the live market at half-time is the second-half remainder,
          // but earlier records were stored as "halftime" and incorrectly settled against HT score.
          // Reopen only those clearly misclassified push alerts so they can be graded from the final score.
          const repairedHalftime = await analyticsPool.query(
            "UPDATE alert_history SET payload = jsonb_set(jsonb_set(jsonb_set(jsonb_set(payload, '{periodAtSignal}', '\"second_half\"'::jsonb), '{evaluationRule}', '\"end_of_match_score\"'::jsonb), '{betOutcome}', '\"pending\"'::jsonb), '{outcome}', '\"εκκρεμεί\"'::jsonb), updated_at=NOW() WHERE payload->>'source'='server-push' AND payload->>'periodAtSignal'='halftime' AND payload->>'evaluationRule'='end_of_first_half_score' AND payload->>'betOutcome' IN ('won','lost') AND payload->>'market' ILIKE 'Over %' AND payload->>'market' NOT ILIKE '%corner%' AND payload->>'market' NOT ILIKE '%κόρνερ%' AND payload->>'market' NOT ILIKE '%asian%' AND created_at > NOW() - INTERVAL '30 days' RETURNING alert_id"
          );
          if (repairedHalftime.rowCount) console.warn("Goal Pulse history repaired: reopened halftime alerts misgraded against first-half score", JSON.stringify({ repaired: repairedHalftime.rowCount }));
          const pending = await analyticsPool.query(
            "SELECT alert_id,payload,created_at FROM alert_history WHERE (lower(trim(COALESCE(payload->>'outcome',''))) IN " + PENDING_OUTCOME_SQL_VALUES + " OR lower(trim(COALESCE(payload->>'betOutcome',''))) IN " + PENDING_OUTCOME_SQL_VALUES + ") AND COALESCE(payload->>'level','AI') IN ('AI','VIP') AND ((payload->>'market' ILIKE '%goal%' OR payload->>'market' ILIKE '%γκολ%' OR payload->>'market' ILIKE '%over%') OR (NULLIF(trim(payload->>'market'),'') IS NULL AND payload->>'source'='server-push' AND payload->>'startScore' IS NOT NULL AND ((NULLIF(trim(payload->>'home'),'') IS NOT NULL AND NULLIF(trim(payload->>'away'),'') IS NOT NULL) OR (jsonb_typeof(payload->'teams')='array' AND jsonb_array_length(payload->'teams') >= 2)))) AND COALESCE(payload->>'market','') NOT ILIKE '%ασιατ%' AND COALESCE(payload->>'market','') NOT ILIKE '%asian%' AND COALESCE(payload->>'market','') NOT ILIKE '%corner%' AND COALESCE(payload->>'market','') NOT ILIKE '%κόρνερ%' ORDER BY created_at ASC"
          );
          // Fetch historical scoreboard dates only when unresolved alerts actually need them.
          // This extends reconciliation beyond the previous fixed 2-day window without
          // requesting every past date on every scan.
          const todayUtc = new Date().toISOString().slice(0, 10).replace(/-/g, "");
          const loadedPastDates = new Set([1, 2].map(daysBack =>
            new Date(Date.now() - daysBack * 86400000).toISOString().slice(0, 10).replace(/-/g, "")
          ));
          const pendingDates = new Set();
          for (const pendingRow of pending.rows) {
            if (!pendingRow.created_at) continue;
            const alertDate = new Date(pendingRow.created_at).toISOString().slice(0, 10);
            // A UTC alert timestamp can fall on a different calendar day from the
            // provider's fixture date. Load adjacent historical scoreboard dates too.
            for (const offset of [0, -1, 1]) {
              const lookupDate = new Date(Date.parse(alertDate + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
              if (lookupDate <= todayUtc && lookupDate !== todayUtc && !loadedPastDates.has(lookupDate)) pendingDates.add(lookupDate);
            }
          }
          for (const alertDate of pendingDates) {
            try {
              const historicalResponse = await fetch(base + "/api/scoreboard?date=" + alertDate, { signal: AbortSignal.timeout(15000) });
              if (!historicalResponse.ok) continue;
              const historicalScoreboard = await historicalResponse.json();
              let addedFinished = 0;
              for (const feed of (historicalScoreboard.feeds || [])) {
                for (const event of (feed.events || [])) {
                  const state = String(event.status?.type?.state || "").toLowerCase();
                  const label = String(event.status?.type?.name || event.status?.type?.detail || event.status?.type?.shortDetail || "").toLowerCase();
                  if (state === "post" || /final|full.?time|finished|ended|\bft\b/.test(label)) {
                    scoreboardEvents.push({ ...event, __goalPulseLeagueCode: feed.code || "" });
                    addedFinished++;
                  }
                }
              }
              console.info("[settlement] Historical pending-alert date checked:", JSON.stringify({ date: alertDate, addedFinished }));
            } catch (historicalError) {
              console.warn("[settlement] Historical pending-alert date unavailable:", JSON.stringify({ date: alertDate, error: historicalError.message }));
            }
          }
          const metricById = new Map((metrics.matches || []).map(item => [String(item.eventId), item]));
          // Use the same club-name normalization as fixture matching. In particular, strip
          // suffixes such as SC/FC as well as prefixes, so provider lookup and candidate
          // validation agree (e.g. 'Puerto Rico Surf SC' vs 'Puerto Rico Surf').
          const normalizeTeam = normalizeFixtureName;
          const completedScoreboardFixtures = [];
          for (const event of scoreboardEvents) {
            const competition = event.competitions?.[0];
            const competitors = competition?.competitors || [];
            const home = competitors.find(team => team.homeAway === "home") || competitors[0];
            const away = competitors.find(team => team.homeAway === "away") || competitors[1];
            const state = String(event.status?.type?.state || competition?.status?.type?.state || "").toLowerCase();
            const statusLabel = [event.status?.type?.name, event.status?.type?.detail, event.status?.type?.shortDetail,
              competition?.status?.type?.name, competition?.status?.type?.detail, competition?.status?.type?.shortDetail].filter(Boolean).join(" ").toLowerCase();
            if (!home?.team?.displayName || !away?.team?.displayName || !(state === "post" || /final|full.?time|finished|ended|\bft\b/.test(statusLabel))) continue;
            const homeFirstPeriod = Number(home.linescores?.[0]?.value ?? home.linescores?.[0]?.displayValue);
            const awayFirstPeriod = Number(away.linescores?.[0]?.value ?? away.linescores?.[0]?.displayValue);
            const fixtureDate = String(event.date || "").slice(0, 10);
            const leagueName = String(competition?.name || "");
            const completedResult = { status: "post", statusText: "finished", homeScore: home.score, awayScore: away.score,
              homeHtScore: Number.isFinite(homeFirstPeriod) ? homeFirstPeriod : null, awayHtScore: Number.isFinite(awayFirstPeriod) ? awayFirstPeriod : null,
              settlementProvider: "ESPN", settlementFixtureId: String(event.id || ""), settlementFixtureDate: fixtureDate, settlementLeague: leagueName,
              settlementLeagueCode: String(event.__goalPulseLeagueCode || "") };
            completedScoreboardFixtures.push({ id: event.id == null ? "" : String(event.id), date: fixtureDate, kickoffAt: event.date || null, league: leagueName,
              home: home.team.displayName, away: away.team.displayName, result: completedResult });
          }
          // The SportScore historical lookup is globally rate-limited. Process recent pending
          // alerts first so a large backlog cannot consume every lookup opportunity
          // before newly-created alerts are examined; rotation below preserves fairness.
          const settlementRows = prioritizeSettlementRows(pending.rows);
          const settlementOffset = settlementRows.length ? aiSettlementScanCursor % settlementRows.length : 0;
          const orderedSettlementRows = rotateSettlementRows(settlementRows, settlementOffset);
          if (settlementRows.length) aiSettlementScanCursor = (settlementOffset + 1) % settlementRows.length;
          const athensToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
          const teamSlug = value => normalizeTeam(value).replace(/\s+/g, "-");
          const describePendingRow = row => {
            const alert = row.payload || {};
            const minuteMatch = String(alert.minuteNumber ?? alert.minute ?? "").match(/(\d{1,3})/);
            const signalMinute = Number(alert.minuteNumber ?? (minuteMatch ? minuteMatch[1] : NaN));
            const explicitPeriod = String(alert.periodAtSignal || "").toLowerCase();
            // Trust the explicit period captured at signal time over a parsed clock number.
            // Some feeds expose "2nd half" in a clock field, whose first digit can parse as minute 2.
            // At half-time the first-half market has ended; new alerts target the remaining
            // match (second-half goals), so they must settle at full-time, not against HT score.
            const firstHalf = explicitPeriod
              ? explicitPeriod === "first_half"
              : Number.isFinite(signalMinute) && signalMinute <= 45;
            const secondHalf = explicitPeriod
              ? explicitPeriod === "second_half" || explicitPeriod === "halftime"
              : !firstHalf && Number.isFinite(signalMinute) && signalMinute > 45;
            const alertHome = alert.home || (Array.isArray(alert.teams) ? alert.teams[0] : "");
            const alertAway = alert.away || (Array.isArray(alert.teams) ? alert.teams[1] : "");
            const alertDate = String(alert.kickoffAt || alert.matchDate || alert.fixtureDate || "").slice(0, 10) ||
              (row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : "");
            const matchedCompletedFixture = findUniqueCompletedFixture(completedScoreboardFixtures, {
              eventId: row.event_id || alert.eventId, home: alertHome, away: alertAway, league: alert.league, date: alertDate, dateToleranceDays: 1,
              kickoffAt: alert.kickoffAt || alert.matchKickoffAt || alert.scheduledAt || alert.matchDateTime || null, kickoffToleranceHours: 4
            });
            return { alert, firstHalf, secondHalf, explicitPeriod, alertHome, alertAway, alertDate, matchedCompletedFixture };
          };
          // Choose this scan's single historical lookup across the whole backlog.
          const lookupNeeds = [];
          for (const row of settlementRows) {
            const info = describePendingRow(row);
            const result = info.matchedCompletedFixture?.result;
            const missingResult = !result || (info.firstHalf && (result.homeHtScore == null || result.awayHtScore == null));
            // A fixture still in the live feed cannot have a finished result yet.
            if (!missingResult || metricById.has(String(info.alert.eventId)) || !row.created_at) continue;
            if (!info.alertHome || !info.alertAway || info.alertDate > athensToday) continue;
            lookupNeeds.push({ date: info.alertDate, teamSlugs: [teamSlug(info.alertHome), teamSlug(info.alertAway)] });
          }
          const plannedLookupKey = pickSettlementLookup({ needs: lookupNeeds, today: athensToday, attempts: settlementLookupAttempts,
            isCached: key => {
              const cached = historicalTeamResultCache.get(key);
              return Boolean(cached) && Date.now() - cached.at <= (cached.matches?.length ? 15 * 60 * 1000 : 2 * 60 * 1000);
            } });
          if (settlementRows.length) console.info("[settlement] Backlog:", JSON.stringify({ pending: settlementRows.length,
            awaitingLookup: lookupNeeds.length, oldestSignalAt: settlementRows[settlementRows.length - 1].created_at, plannedLookupKey }));
          const plannedLookupAttemptedAt = settlementLookupAttempts.get(plannedLookupKey);
          let plannedLookupRateLimited = false;
          for (const row of orderedSettlementRows) {
            const { alert, firstHalf, secondHalf, explicitPeriod, alertHome, alertAway, alertDate, matchedCompletedFixture } = describePendingRow(row);
            // Completed scoreboard entries can recover final scores and, when supplied by
            // the provider, the first-period (half-time) score. Never substitute full-time
            // goals for a missing half-time score.
            let live = metricById.get(String(alert.eventId));
            let completed = matchedCompletedFixture?.result || null;
            // The public day endpoint caps finished fixtures at 200. For a specific
            // unresolved alert, query SportScore by team so busy dates cannot hide its result.
            // Also query SportScore when ESPN found the fixture but omitted half-time linescores:
            // a final score alone must never block a provider that can verify the requested half.
            let completedHasHalfTime = completed?.homeHtScore != null && completed?.awayHtScore != null;
            // ESPN's scoreboard can omit period linescores even when its per-event summary
            // exposes the verified first-half goals. Use that summary only for an exact
            // completed ESPN fixture; cache results and cap this fallback at five calls/minute.
            if (((firstHalf && !completedHasHalfTime) || (secondHalf && !completed)) && alertHome && alertAway &&
                /^sportscore:/i.test(String(alert.eventId || row.event_id || ""))) {
              const sportScoreResult = await fetchSportScoreHistoricalSettlement(
                String(alert.eventId || row.event_id || ""),
                { home: alertHome, away: alertAway, date: alertDate, requireHalfTime: firstHalf }
              );
              if (sportScoreResult) {
                completed = sportScoreResult;
                completedHasHalfTime = true;
              }
            }

            if (firstHalf && !completedHasHalfTime && alertHome && alertAway) {
              // Use the alert's original ESPN event ID and league code even when its fixture
              // is older than the two-day scoreboard window. Validate both teams and date
              // against the returned summary before accepting its completed half-time score.
              const summaryTarget = completed?.settlementProvider === "ESPN" ? completed : {
                settlementFixtureId: String(alert.eventId || row.event_id || ""),
                settlementLeagueCode: String(alert.league || "")
              };
              const summaryResult = await fetchEspnSettlementResult(summaryTarget, {
                home: alertHome, away: alertAway, date: alertDate,
                leagueCode: String(alert.league || "")
              });
              if (summaryResult) {
                completed = summaryResult;
                completedHasHalfTime = true;
              }
            }

            if ((!completed || (firstHalf && !completedHasHalfTime)) && alertHome && alertAway && row.created_at && alertDate <= athensToday) {
              const parseScore = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
              const toCompleted = match => {
                const matchHome = String(match.home || match.home_name || match.home_team?.name || match.homeTeam?.name || "").trim();
                const matchAway = String(match.away || match.away_name || match.away_team?.name || match.awayTeam?.name || "").trim();
                if (normalizeTeam(matchHome) !== normalizeTeam(alertHome) || normalizeTeam(matchAway) !== normalizeTeam(alertAway)) return null;
                const homeFinal = parseScore(match.home_score ?? match.homeScore ?? match.scores?.home ?? match.score?.home);
                const awayFinal = parseScore(match.away_score ?? match.awayScore ?? match.scores?.away ?? match.score?.away);
                if (homeFinal == null || awayFinal == null) return null;
                const homeHt = parseScore(match.home_ht_score ?? match.homeHtScore ??
                  match.half_time_score?.home ?? match.halfTimeScore?.home ??
                  match.scores?.half_time?.home ?? match.scores?.halftime?.home ??
                  match.period_scores?.first_half?.home ?? match.periods?.first_half?.home);
                const awayHt = parseScore(match.away_ht_score ?? match.awayHtScore ??
                  match.half_time_score?.away ?? match.halfTimeScore?.away ??
                  match.scores?.half_time?.away ?? match.scores?.halftime?.away ??
                  match.period_scores?.first_half?.away ?? match.periods?.first_half?.away);
                const leagueName = String(match.league?.name || match.league_name || match.competition?.name || match.competition_name || match.tournament?.name || "");
                const fixtureDate = String(match.date || match.match_date || match.fixture_date || alertDate).slice(0, 10);
                return { status: "post", statusText: "finished", homeScore: homeFinal, awayScore: awayFinal,
                  homeHtScore: homeHt, awayHtScore: awayHt, settlementProvider: "SportScore",
                  settlementFixtureId: getProviderFixtureId(match),
                  settlementFixtureDate: fixtureDate, settlementLeague: leagueName };
              };
              const alertDateCandidates = [alertDate, ...[-1, 1].map(offset =>
                new Date(Date.parse(alertDate + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10)
              )];
              lookupLoop: for (const lookupDate of alertDateCandidates) {
                for (const teamName of [alertHome, alertAway]) {
                  const slug = teamSlug(teamName);
                  if (!slug) continue;
                  const key = lookupDate + "|" + slug;
                  let cached = historicalTeamResultCache.get(key);
                  const cacheTtl = cached?.matches?.length ? 15 * 60 * 1000 : 2 * 60 * 1000;
                  if (!cached || Date.now() - cached.at > cacheTtl) {
                    // One historical request per minute maximum; live match stats have priority.
                    if (key !== plannedLookupKey) continue;
                    if (Date.now() - lastSportScoreSettlementLookupAt < SPORT_SCORE_SETTLEMENT_LOOKUP_GAP_MS) { plannedLookupRateLimited = true; continue; }
                    lastSportScoreSettlementLookupAt = Date.now();
                    settlementLookupAttempts.set(key, lastSportScoreSettlementLookupAt);
                    try {
                      let historicalResponse = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" + encodeURIComponent(lookupDate) + "&status=finished&team=" + encodeURIComponent(slug) + "&limit=200&src=goal-pulse", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
                      let body = historicalResponse.ok ? await historicalResponse.json() : {};
                      // Some SportScore team-filter requests return HTTP 200 with an empty
                      // matches array even though the date's finished-fixture feed contains
                      // the match. Fall back once per date to that complete feed, then apply
                      // the same strict team/date/league matching below.
                      let matches = historicalResponse.ok ? extractFixtureArray(body) : [];
                      const teamFixtureCount = matches.length;
                      let fallbackMeta = null;
                      if (historicalResponse.ok && !matches.length) {
                        const allKey = lookupDate + "|__all_finished__";
                        let allCached = historicalTeamResultCache.get(allKey);
                        if (!allCached || Date.now() - allCached.at > 15 * 60 * 1000) {
                          const allResponse = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" + encodeURIComponent(lookupDate) + "&status=finished&limit=200&src=goal-pulse", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
                          const allBody = allResponse.ok ? await allResponse.json() : {};
                          const allMatches = allResponse.ok ? extractFixtureArray(allBody) : [];
                          allCached = { at: Date.now(), matches: allMatches, httpStatus: allResponse.status,
                            rootKeys: allBody && typeof allBody === "object" ? Object.keys(allBody).slice(0, 20) : [] };
                          historicalTeamResultCache.set(allKey, allCached);
                        }
                        fallbackMeta = {
                          httpStatus: allCached.httpStatus ?? null,
                          fixtureCount: allCached.matches.length,
                          rootKeys: allCached.rootKeys || [],
                          used: Boolean(allCached.matches.length)
                        };
                        if (allCached.matches.length) {
                          matches = allCached.matches;
                          console.info("[settlement] SportScore used date-wide finished-fixture fallback:", JSON.stringify({
                            date: lookupDate, teamSlug: slug, fixtures: matches.length, httpStatus: allCached.httpStatus
                          }));
                        } else {
                          console.warn("[settlement] SportScore historical lookup and date-wide fallback returned no fixtures:", JSON.stringify({
                            date: lookupDate, teamSlug: slug, teamHttpStatus: historicalResponse.status,
                            teamRootKeys: body && typeof body === "object" ? Object.keys(body).slice(0, 20) : [],
                            fallbackHttpStatus: allCached.httpStatus, fallbackRootKeys: allCached.rootKeys
                          }));
                        }
                      }
                      // Targeted, bounded SportScore diagnostics for two unresolved historical fixtures.
                      // 3glrw7h4w59eqdy is the ID recorded on the pending alert; 3glrw7h4w55eqdy
                      // is the ID shown on the public Paysandu/Ponte Nova fixture page. Keep both
                      // visible until the provider response confirms which identifier is canonical.
                      const settlementDiagnosticTargetIds = new Set([
                        "6ypq3nhvjz52md7",
                        "3glrw7h4w59eqdy",
                        "3glrw7h4w55eqdy"
                      ]);
                      const diagnosticEventId = String(alert.eventId || row.event_id || "").replace(/^sportscore:/, "");
                      const diagnosticProjection = match => ({
                        id: getProviderFixtureId(match) || null,
                        home: match.home || match.home_name || match.home_team?.name || match.homeTeam?.name || null,
                        away: match.away || match.away_name || match.away_team?.name || match.awayTeam?.name || null,
                        date: match.date || match.match_date || match.fixture_date || null,
                        status: match.status ?? match.status_text ?? match.statusText ?? match.state ?? match.fixture?.status ?? null,
                        finalScoreFields: {
                          home_score: match.home_score ?? null,
                          away_score: match.away_score ?? null,
                          homeScore: match.homeScore ?? null,
                          awayScore: match.awayScore ?? null,
                          scores_home: match.scores?.home ?? null,
                          scores_away: match.scores?.away ?? null,
                          score_home: match.score?.home ?? null,
                          score_away: match.score?.away ?? null
                        },
                        halfTimeScoreFields: {
                          home_ht_score: match.home_ht_score ?? null,
                          away_ht_score: match.away_ht_score ?? null,
                          homeHtScore: match.homeHtScore ?? null,
                          awayHtScore: match.awayHtScore ?? null,
                          half_time_score_home: match.half_time_score?.home ?? null,
                          half_time_score_away: match.half_time_score?.away ?? null,
                          halfTimeScore_home: match.halfTimeScore?.home ?? null,
                          halfTimeScore_away: match.halfTimeScore?.away ?? null,
                          scores_half_time_home: match.scores?.half_time?.home ?? null,
                          scores_half_time_away: match.scores?.half_time?.away ?? null,
                          scores_halftime_home: match.scores?.halftime?.home ?? null,
                          scores_halftime_away: match.scores?.halftime?.away ?? null,
                          period_scores_first_half_home: match.period_scores?.first_half?.home ?? null,
                          period_scores_first_half_away: match.period_scores?.first_half?.away ?? null,
                          periods_first_half_home: match.periods?.first_half?.home ?? null,
                          periods_first_half_away: match.periods?.first_half?.away ?? null
                        }
                      });
                      const targetIdMatches = matches
                        .filter(match => settlementDiagnosticTargetIds.has(String(getProviderFixtureId(match) || "")))
                        .map(diagnosticProjection);
                      if (settlementDiagnosticTargetIds.has(diagnosticEventId) || targetIdMatches.length) {
                        console.info("[settlement][target-fixture-diagnostic]:", JSON.stringify({
                          alertEventId: diagnosticEventId || null,
                          targetIds: [...settlementDiagnosticTargetIds],
                          requestedTeams: { home: alertHome, away: alertAway },
                          requestedDate: alertDate,
                          lookupDate,
                          teamSlug: slug,
                          teamHttpStatus: historicalResponse.status,
                          teamRootKeys: body && typeof body === "object" ? Object.keys(body).slice(0, 20) : [],
                          teamFixtureCount,
                          fallback: fallbackMeta,
                          candidateCountAfterFallback: matches.length,
                          targetIdMatches,
                          candidateSamples: matches.slice(0, 8).map(diagnosticProjection)
                        }));
                      }
                      cached = { at: Date.now(), matches, httpStatus: historicalResponse.status,
                        rootKeys: body && typeof body === "object" ? Object.keys(body).slice(0, 20) : [] };
                      historicalTeamResultCache.set(key, cached);
                      if (historicalTeamResultCache.size > 1000) historicalTeamResultCache.delete(historicalTeamResultCache.keys().next().value);
                    } catch (lookupError) {
                      console.warn("[settlement] SportScore historical lookup failed:", JSON.stringify({ key, error: lookupError.message }));
                      cached = { at: Date.now(), matches: [] };
                      historicalTeamResultCache.set(key, cached);
                    }
                  }
                  const candidates = cached.matches.map(match => {
                    const result = toCompleted(match);
                    if (!result) return null;
                    const matchHome = String(match.home || match.home_name || match.home_team?.name || match.homeTeam?.name || "").trim();
                    const matchAway = String(match.away || match.away_name || match.away_team?.name || match.awayTeam?.name || "").trim();
                    return { id: result.settlementFixtureId, date: result.settlementFixtureDate, league: result.settlementLeague,
                      home: matchHome, away: matchAway, result, raw: match };
                  }).filter(Boolean);
                  const uniqueCandidates = [...new Map(candidates.map(candidate => [
                    candidate.id ? "id:" + candidate.id : JSON.stringify(candidate.raw), candidate
                  ])).values()];
                  const exactMatch = findUniqueCompletedFixture(uniqueCandidates, {
                    home: alertHome, away: alertAway, league: alert.league, date: alertDate, dateToleranceDays: 1,
                    kickoffAt: alert.kickoffAt || alert.matchKickoffAt || alert.scheduledAt || alert.matchDateTime || null, kickoffToleranceHours: 4
                  });
                  if (exactMatch) {
                    const sportScoreHasHalfTime = exactMatch.result.homeHtScore != null && exactMatch.result.awayHtScore != null;
                    // Prefer a provider result with verified HT score for first-half markets.
                    // Otherwise retain an existing ESPN fixture match for second-half/final-score use.
                    if (!firstHalf || sportScoreHasHalfTime || !completed) {
                      completed = exactMatch.result;
                      if (!firstHalf || sportScoreHasHalfTime) break lookupLoop;
                    }
                  }
                }
              }
            }
            if (secondHalf && completed) live = completed;
            else if (firstHalf && completed && completed.homeHtScore != null && completed.awayHtScore != null) live = completed;
            if (/κόρνερ|corner/i.test(String(alert.market || ""))) continue;
            if (!live) {
              console.warn("[settlement] Pending alert not matched to a verifiable period score:", JSON.stringify({
                alertId: row.alert_id, eventId: alert.eventId || row.event_id || null,
                home: alertHome || null, away: alertAway || null, league: alert.league || null,
                alertDate, period: firstHalf ? "first_half" : secondHalf ? "second_half" : explicitPeriod || null,
                completedFixtureMatched: Boolean(completed),
                missingHalfTimeScore: Boolean(firstHalf && completed && (completed.homeHtScore == null || completed.awayHtScore == null))
              }));
              continue;
            }
            const statusText = String(live.statusText || live.status || "").toLowerCase();
            const homeScore = Number(live.homeScore), awayScore = Number(live.awayScore);
            const hasFullScore = live.homeScore != null && live.awayScore != null && Number.isFinite(homeScore) && Number.isFinite(awayScore);
            let startScore = Number(alert.startScore);
            if (!Number.isFinite(startScore) && alert.startHomeScore != null && alert.startAwayScore != null &&
                Number.isFinite(Number(alert.startHomeScore)) && Number.isFinite(Number(alert.startAwayScore))) {
              startScore = Number(alert.startHomeScore) + Number(alert.startAwayScore);
            }
            if (!Number.isFinite(startScore) && alert.alertType === "power_ranking_signal" &&
                /goal|γκολ/i.test(String(alert.market || "")) && (firstHalf || secondHalf)) {
              // Recover legacy "next goal" Power Ranking rows only when every settled
              // sibling for this exact fixture and half agrees on the same Over market,
              // outcome, final score and verified provider fixture. Otherwise leave pending.
              try {
                const siblingResult = await analyticsPool.query(
                  "SELECT payload FROM alert_history WHERE event_id=$1 AND alert_id<>$2 AND payload->>'source'='server-push' AND payload->>'home'=$3 AND payload->>'away'=$4 AND payload->>'periodAtSignal'=$5 AND payload->>'market' ILIKE 'Over %' AND payload->>'market' NOT ILIKE '%corner%' AND payload->>'market' NOT ILIKE '%ασιατ%' AND payload->>'betOutcome' IN ('won','lost','push') AND payload->>'betFinalScore' IS NOT NULL AND payload->>'betSettlementProvider' IS NOT NULL AND payload->>'betSettlementFixtureId' IS NOT NULL AND created_at > NOW() - INTERVAL '30 days' ORDER BY created_at ASC",
                  [String(row.event_id || alert.eventId || ""), String(row.alert_id), String(alertHome), String(alertAway), firstHalf ? "first_half" : "second_half"]
                );
                const siblings = siblingResult.rows.map(item => item.payload || {}).filter(item => Number.isFinite(parseOverLine(item.market)));
                const signatures = new Set(siblings.map(item => JSON.stringify([
                  String(item.market || "").trim().toLowerCase(), item.betOutcome, item.betFinalScore,
                  item.betScoreScope, item.betSettlementProvider, item.betSettlementFixtureId,
                  item.betSettlementFixtureDate || null
                ])));
                if (siblings.length > 0 && signatures.size === 1) {
                  const sibling = siblings[0];
                  alert.betOutcome = sibling.betOutcome;
                  alert.betSettlementLabel = sibling.betSettlementLabel || (sibling.betOutcome === "won" ? "Κερδισμένο" : sibling.betOutcome === "lost" ? "Χαμένο" : "Επιστροφή");
                  alert.outcome = sibling.outcome || (sibling.betOutcome === "won" ? "Επιβεβαιώθηκε · επιτεύχθηκε ο στόχος γκολ" : sibling.betOutcome === "lost" ? "Δεν επιβεβαιώθηκε · δεν επιτεύχθηκε ο στόχος γκολ" : "Επιστροφή · ισοπαλία στη γραμμή Over");
                  for (const field of ["betFinalScore","betMatchFinalScore","betScoreScope","betSettlementProvider","betSettlementFixtureId","betSettlementFixtureDate","betSettlementLeague","betScoreSource","betHalfTimeScore"]) {
                    if (sibling[field] != null) alert[field] = sibling[field];
                  }
                  alert.betSettledAt = now;
                  alert.evaluatedAt = now;
                  alert.evaluationRule = "legacy_power_ranking_sibling_reconciliation";
                  alert.betSettlementReason = "Unanimous settlement inherited from settled Over alerts for the same fixture and half";
                  const siblingWrite = await analyticsPool.query("UPDATE alert_history SET payload=$2::jsonb,updated_at=NOW() WHERE alert_id=$1 AND (lower(trim(COALESCE(payload->>'betOutcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + " OR lower(trim(COALESCE(payload->>'outcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + ") RETURNING alert_id", [row.alert_id, JSON.stringify(alert)]);
                  if (siblingWrite.rowCount !== 1) continue;
                  console.info("[settlement] Legacy Power Ranking alert reconciled from unanimous siblings:", JSON.stringify({ alertId: row.alert_id, eventId: alert.eventId || row.event_id || null, outcome: alert.betOutcome, score: alert.betFinalScore, siblingCount: siblings.length }));
                  continue;
                }
              } catch (siblingError) {
                console.warn("[settlement] Legacy Power Ranking sibling reconciliation skipped:", JSON.stringify({ alertId: row.alert_id, error: siblingError.message }));
              }
            }
            if ((!Number.isFinite(startScore) && !canSettleOverWithoutStartScore(alert.market)) || (!firstHalf && !secondHalf)) continue;
            const settlement = getPeriodSettlementScore({ period: firstHalf ? "first_half" : "second_half",
              status: live.status, statusText, minute: live.minute, homeScore: live.homeScore, awayScore: live.awayScore,
              homeHtScore: live.homeHtScore, awayHtScore: live.awayHtScore });
            if (!settlement) continue;
            // A result is not considered settled unless its score is tied to a real provider fixture.
            // Keep the record pending when a feed supplies a score but no verifiable fixture identity.
            if (!live.settlementProvider || !live.settlementFixtureId) {
              console.warn("[settlement] Skipped score without provider fixture identity:", JSON.stringify({
                alertId: row.alert_id, eventId: alert.eventId || row.event_id || null,
                provider: live.settlementProvider || null, fixtureId: live.settlementFixtureId || null
              }));
              continue;
            }
            const outcomeScore = settlement.total;
            const marketText = String(alert.market || "");
            let betOutcome;
            if (/\bover\b/i.test(marketText) && !/corner|κόρνερ/i.test(marketText)) {
              const overLine = parseOverLine(marketText);
              if (overLine == null) continue;
              betOutcome = gradeOverMarket(outcomeScore, overLine);
            } else betOutcome = outcomeScore > startScore ? "won" : "lost";
            if (!betOutcome) continue;
            const won = betOutcome === "won", isPush = betOutcome === "push";
            // Alert evaluation and the user's Bet result are independent fields.
            // Reconcile a pending evaluation even when the Bet was already settled manually,
            // but never overwrite that existing Bet outcome or its settlement evidence.
            alert.outcome = won ? "Επιβεβαιώθηκε · επιτεύχθηκε ο στόχος γκολ" :
              isPush ? "Επιστροφή · ισοπαλία στη γραμμή Over" : "Δεν επιβεβαιώθηκε · δεν επιτεύχθηκε ο στόχος γκολ";
            const existingBetOutcome = String(alert.betOutcome || "").trim().toLowerCase();
            const betAlreadySettled = ["won", "lost", "void", "push"].includes(existingBetOutcome);
            if (!betAlreadySettled) {
              alert.betOutcome = betOutcome;
              alert.betSettlementLabel = won ? "Κερδισμένο" : isPush ? "Επιστροφή" : "Χαμένο";
              alert.betFinalScore = settlement.home + "-" + settlement.away;
              if (hasFullScore) alert.betMatchFinalScore = homeScore + "-" + awayScore;
              if (live.homeHtScore != null && live.awayHtScore != null &&
                  Number.isFinite(Number(live.homeHtScore)) && Number.isFinite(Number(live.awayHtScore))) {
                alert.betHalfTimeScore = Number(live.homeHtScore) + "-" + Number(live.awayHtScore);
              }
              alert.betScoreScope = settlement.scope;
              alert.betSettlementProvider = String(live.settlementProvider);
              alert.betSettlementFixtureId = String(live.settlementFixtureId);
              alert.betSettlementFixtureDate = live.settlementFixtureDate || alertDate;
              alert.betSettlementLeague = live.settlementLeague || alert.league || null;
              alert.betScoreSource = firstHalf ? "period_1_linescore" : "confirmed_full_time_score";
              alert.betSettledAt = now;
            }
            alert.evaluatedAt = now;
            alert.evaluationRule = firstHalf ? "end_of_first_half_score" : "end_of_match_score";
            const settledWrite = await analyticsPool.query(
              "UPDATE alert_history SET payload=$2::jsonb,updated_at=NOW() WHERE alert_id=$1 AND (lower(trim(COALESCE(payload->>'betOutcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + " OR lower(trim(COALESCE(payload->>'outcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + ") RETURNING alert_id",
              [row.alert_id, JSON.stringify(alert)]
            );
            if (settledWrite.rowCount !== 1) {
              console.warn("[settlement] AI alert write skipped because it was no longer pending or was not unique:", JSON.stringify({ alertId: row.alert_id, rowCount: settledWrite.rowCount }));
              continue;
            }
            console.info("AI alert auto-settled:", JSON.stringify({
              alertId: row.alert_id,
              eventId: alert.eventId || null,
              market: alert.market || null,
              outcome: alert.betOutcome,
              score: alert.betFinalScore,
              scoreScope: alert.betScoreScope,
              provider: alert.betSettlementProvider,
              fixtureId: alert.betSettlementFixtureId,
              minute: alert.minute ?? null,
              rule: alert.evaluationRule
            }));
          }
          // If another source resolved the row that needed this key, no request was made.
          // Move the key to the back of the queue so it cannot block the rest of the backlog.
          if (plannedLookupKey && !plannedLookupRateLimited &&
              settlementLookupAttempts.get(plannedLookupKey) === plannedLookupAttemptedAt) {
            settlementLookupAttempts.set(plannedLookupKey, Date.now());
          }
          // Unverified VIP alerts stay pending in persistent history indefinitely.
          // The browser moves them out of the Live card after 48h; missing scores
          // must never be converted into an automatic VOID.
        } catch (evaluationError) {
          console.error("AI alert halftime outcome evaluation failed:", evaluationError.message);
        }
      }
      // Automatically settle Asian Over bets from the final score. An exact integer line is a push/refund.
      if (await ensureAlertHistoryDb()) {
        try {
          const pendingAsian = await analyticsPool.query(
            "SELECT alert_id,payload FROM alert_history WHERE payload->>'lineType'='asian' AND lower(trim(COALESCE(payload->>'betOutcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + " AND created_at > NOW() - INTERVAL '30 days' ORDER BY created_at ASC LIMIT 2000"
          );
          const finalFixtures = [];
          for (const event of scoreboardEvents) {
            const competition = event.competitions?.[0];
            const competitors = competition?.competitors || [];
            const home = competitors.find(team => team.homeAway === "home") || competitors[0];
            const away = competitors.find(team => team.homeAway === "away") || competitors[1];
            const state = String(event.status?.type?.state || "").toLowerCase();
            const statusLabel = String(event.status?.type?.name || event.status?.type?.detail || event.status?.type?.shortDetail || "").toLowerCase();
            const hs = Number(home?.score), as = Number(away?.score);
            if (!home?.team?.displayName || !away?.team?.displayName || !(state === "post" || /final|full.?time|finished|ended|\bft\b/.test(statusLabel)) || !Number.isFinite(hs) || !Number.isFinite(as)) continue;
            const fixtureDate = String(event.date || "").slice(0, 10);
            const leagueName = String(competition?.name || "");
            if (!event.id || !fixtureDate) continue;
            finalFixtures.push({
              id: String(event.id), date: fixtureDate, league: leagueName,
              home: home.team.displayName, away: away.team.displayName,
              result: { homeScore: hs, awayScore: as, settlementProvider: "ESPN",
                settlementFixtureId: String(event.id), settlementFixtureDate: fixtureDate,
                settlementLeague: leagueName }
            });
          }
          let settledAsianBets = 0;
          for (const row of pendingAsian.rows) {
            const bet = row.payload || {};
            if (!bet.home || !bet.away || !Number.isFinite(Number(bet.overLine))) continue;
            const alertDate = row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : "";
            const exactFixture = findUniqueCompletedFixture(finalFixtures, {
              home: bet.home, away: bet.away, league: bet.league, date: alertDate, dateToleranceDays: 1
            });
            const final = exactFixture?.result;
            if (!final) continue;
            // Asian alerts are second-half-only. Never grade one against full-time total
            // when its period/start score metadata is missing; leave it pending for review.
            const isSecondHalfAsian = bet.lineType === "asian" && bet.asianPeriod === "second_half" &&
              bet.startScore != null && Number.isFinite(Number(bet.startScore));
            if (!isSecondHalfAsian) {              console.warn("Asian bet settlement skipped: missing second-half period/start score", JSON.stringify({alertId: row.alert_id, asianPeriod: bet.asianPeriod || null, startScore: bet.startScore ?? null}));
              continue;            }
            const finalTotal = final.homeScore + final.awayScore;
            const settledTotal = finalTotal - Number(bet.startScore);
            if (settledTotal < 0) {
              console.warn("Asian bet settlement skipped: final total below recorded start score", JSON.stringify({alertId: row.alert_id, finalTotal, startScore: bet.startScore}));
              continue;
            }
            const line = Number(bet.overLine);
            if (!Number.isFinite(line)) continue;
            const result = settledTotal > line ? "won" : settledTotal === line && Number.isInteger(line) ? "push" : "lost";
            bet.betOutcome = result;
            bet.betSettlementLabel = result === "won" ? "Κερδισμένο" : result === "lost" ? "Χαμένο" : "Επιστροφή (ασιατικό push)";
            bet.betFinalScore = final.homeScore + "-" + final.awayScore;
            bet.betScoreScope = "full_time";
            bet.betSettlementProvider = final.settlementProvider;
            bet.betSettlementFixtureId = final.settlementFixtureId;
            bet.betSettlementFixtureDate = final.settlementFixtureDate;
            bet.betSettlementLeague = final.settlementLeague || bet.league || null;
            bet.betScoreSource = "confirmed_full_time_score";
            bet.evaluationRule = "asian_over_second_half_goals_vs_line";
            bet.betSettledAt = now;
            bet.betSettlementRule = "asian_over_second_half_goals_vs_line";
            bet.betSecondHalfGoals = settledTotal;
            bet.betUpdatedAt = now;
            bet.recordUpdatedAt = now;
            await analyticsPool.query(
              "UPDATE alert_history SET payload=$2::jsonb,updated_at=NOW() WHERE alert_id=$1",
              [row.alert_id, JSON.stringify(bet)]
            );
            settledAsianBets++;
          }
          if (settledAsianBets) console.log("Asian bet history auto-settled:", JSON.stringify({settled: settledAsianBets}));
        } catch (settlementError) {
          console.error("Asian bet history auto-settlement failed:", settlementError.message);
        }
      }
      // Pressure Hunter settlement is deliberately outside the AI/VIP settlement block.
      // It reads and writes only its own history table.
      if (await ensurePressureHunterDb()) {
        try {
          const pendingHunterRows = (await analyticsPool.query(
            "SELECT alert_id,event_id,payload,created_at FROM pressure_hunter_history WHERE lower(trim(COALESCE(payload->>'outcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + " ORDER BY created_at ASC"
          )).rows;
          const todayHunterUtc = new Date().toISOString().slice(0, 10).replace(/-/g, "");
          const hunterDates = new Set();
          for (const row of pendingHunterRows) {
            if (!row.created_at) continue;
            const date = new Date(row.created_at).toISOString().slice(0, 10);
            for (const offset of [0, -1, 1]) {
              const lookupDate = new Date(Date.parse(date + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
              if (lookupDate <= todayHunterUtc && lookupDate !== todayHunterUtc) hunterDates.add(lookupDate);
            }
          }
          for (const date of hunterDates) {
            try {
              const response = await fetch(base + "/api/scoreboard?date=" + date, { signal: AbortSignal.timeout(15000) });
              if (!response.ok) continue;
              const historical = await response.json();
              for (const feed of (historical.feeds || [])) {
                for (const event of (feed.events || [])) {
                  const state = String(event.status?.type?.state || "").toLowerCase();
                  const label = String(event.status?.type?.name || event.status?.type?.detail || event.status?.type?.shortDetail || "").toLowerCase();
                  if (state === "post" || /final|full.?time|finished|ended|\bft\b/.test(label)) {
                    scoreboardEvents.push({ ...event, __goalPulseLeagueCode: feed.code || "" });
                  }
                }
              }
            } catch (historyError) {
              console.warn("[pressure-hunter] Historical scoreboard lookup skipped:", JSON.stringify({ date, error: historyError.message }));
            }
          }
          const hunterCompletedFixtures = [];
          for (const event of scoreboardEvents) {
            const competition = event.competitions?.[0];
            const competitors = competition?.competitors || [];
            const home = competitors.find(team => team.homeAway === "home") || competitors[0];
            const away = competitors.find(team => team.homeAway === "away") || competitors[1];
            const state = String(event.status?.type?.state || competition?.status?.type?.state || "").toLowerCase();
            const statusText = [event.status?.type?.name, event.status?.type?.detail, event.status?.type?.shortDetail,
              competition?.status?.type?.name, competition?.status?.type?.detail, competition?.status?.type?.shortDetail].filter(Boolean).join(" ").toLowerCase();
            if (!home?.team?.displayName || !away?.team?.displayName ||
                !(state === "post" || /final|full.?time|finished|ended|\bft\b/.test(statusText))) continue;
            hunterCompletedFixtures.push({
              id: event.id == null ? "" : String(event.id),
              date: String(event.date || "").slice(0, 10),
              league: String(competition?.name || ""),
              home: home.team.displayName,
              away: away.team.displayName,
              result: {
                status: "post", statusText: "finished",
                homeScore: home.score, awayScore: away.score,
                halfTimeHomeScore: Array.isArray(home.linescores) && home.linescores.length ? home.linescores[0]?.value : null,
                halfTimeAwayScore: Array.isArray(away.linescores) && away.linescores.length ? away.linescores[0]?.value : null,
                settlementProvider: "ESPN", settlementFixtureId: String(event.id || ""),
                settlementFixtureDate: String(event.date || "").slice(0, 10),
                settlementLeague: String(competition?.name || "")
              }
            });
          }
          for (const row of pendingHunterRows) {
            const hunter = row.payload || {};
            const date = row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : "";
            if (!date || !hunter.home || !hunter.away) continue;
            let matched = findUniqueCompletedFixture(hunterCompletedFixtures, {
              eventId: row.event_id || hunter.eventId, home: hunter.home, away: hunter.away,
              league: hunter.league, date, dateToleranceDays: 1
            });

            // Pressure Hunter also uses SportScore for historical fixtures that ESPN
            // does not cover. Keep the same strict ordered-team/date/league uniqueness
            // checks; never grade from a score-only or ambiguous candidate.
            if (!matched?.result) {
              const hunterSlug = value => normalizeFixtureName(value).replace(/\s+/g, "-");
              const parseHunterScore = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
              const hunterDatesToCheck = [date, ...[-1, 1].map(offset =>
                new Date(Date.parse(date + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10)
              )];
              const toHunterCompleted = match => {
                const homeName = String(match.home || match.home_name || match.home_team?.name || match.homeTeam?.name || "").trim();
                const awayName = String(match.away || match.away_name || match.away_team?.name || match.awayTeam?.name || "").trim();
                if (normalizeFixtureName(homeName) !== normalizeFixtureName(hunter.home) ||
                    normalizeFixtureName(awayName) !== normalizeFixtureName(hunter.away)) return null;
                const homeFinal = parseHunterScore(match.home_score ?? match.homeScore ?? match.scores?.home ?? match.score?.home);
                const awayFinal = parseHunterScore(match.away_score ?? match.awayScore ?? match.scores?.away ?? match.score?.away);
                if (homeFinal == null || awayFinal == null) return null;
                const homeHt = parseHunterScore(match.home_ht_score ?? match.homeHtScore ??
                  match.half_time_score?.home ?? match.halfTimeScore?.home ??
                  match.scores?.half_time?.home ?? match.scores?.halftime?.home ??
                  match.period_scores?.first_half?.home ?? match.periods?.first_half?.home);
                const awayHt = parseHunterScore(match.away_ht_score ?? match.awayHtScore ??
                  match.half_time_score?.away ?? match.halfTimeScore?.away ??
                  match.scores?.half_time?.away ?? match.scores?.halftime?.away ??
                  match.period_scores?.first_half?.away ?? match.periods?.first_half?.away);
                return {
                  status: "post", statusText: "finished", homeScore: homeFinal, awayScore: awayFinal,
                  halfTimeHomeScore: homeHt, halfTimeAwayScore: awayHt,
                  settlementProvider: "SportScore", settlementFixtureId: getProviderFixtureId(match),
                  settlementFixtureDate: String(match.date || match.match_date || match.fixture_date || date).slice(0, 10),
                  settlementLeague: String(match.league?.name || match.league_name || match.competition?.name || match.competition_name || match.tournament?.name || "")
                };
              };
              hunterLookup: for (const lookupDate of hunterDatesToCheck) {
                for (const teamName of [hunter.home, hunter.away]) {
                  const slug = hunterSlug(teamName);
                  if (!slug) continue;
                  const cacheKey = lookupDate + "|" + slug;
                  let cached = historicalTeamResultCache.get(cacheKey);
                  const ttl = cached?.matches?.length ? 15 * 60 * 1000 : 2 * 60 * 1000;
                  if (!cached || Date.now() - cached.at > ttl) {
                    if (Date.now() - lastSportScoreSettlementLookupAt < SPORT_SCORE_SETTLEMENT_LOOKUP_GAP_MS) continue;
                    lastSportScoreSettlementLookupAt = Date.now();
                    try {
                      const response = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" +
                        encodeURIComponent(lookupDate) + "&status=finished&team=" + encodeURIComponent(slug) +
                        "&limit=200&src=goal-pulse", { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
                      const body = response.ok ? await response.json() : {};
                      let matches = response.ok ? extractFixtureArray(body) : [];
                      if (response.ok && !matches.length) {
                        const allKey = lookupDate + "|__all_finished__";
                        let allCached = historicalTeamResultCache.get(allKey);
                        if (!allCached || Date.now() - allCached.at > 15 * 60 * 1000) {
                          const allResponse = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" +
                            encodeURIComponent(lookupDate) + "&status=finished&limit=200&src=goal-pulse",
                            { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
                          const allBody = allResponse.ok ? await allResponse.json() : {};
                          allCached = { at: Date.now(), matches: allResponse.ok ? extractFixtureArray(allBody) : [] };
                          historicalTeamResultCache.set(allKey, allCached);
                        }
                        if (allCached.matches.length) matches = allCached.matches;
                      }
                      cached = { at: Date.now(), matches };
                      historicalTeamResultCache.set(cacheKey, cached);
                    } catch (lookupError) {
                      cached = { at: Date.now(), matches: [] };
                      historicalTeamResultCache.set(cacheKey, cached);
                    }
                  }
                  const candidates = cached.matches.map(match => {
                    const result = toHunterCompleted(match);
                    if (!result || !result.settlementFixtureId) return null;
                    return {
                      id: result.settlementFixtureId, date: result.settlementFixtureDate,
                      league: result.settlementLeague,
                      home: String(match.home || match.home_name || match.home_team?.name || match.homeTeam?.name || ""),
                      away: String(match.away || match.away_name || match.away_team?.name || match.awayTeam?.name || ""),
                      result, raw: match
                    };
                  }).filter(Boolean);
                  const unique = [...new Map(candidates.map(candidate => [candidate.id, candidate])).values()];
                  matched = findUniqueCompletedFixture(unique, {
                    home: hunter.home, away: hunter.away, league: hunter.league,
                    date: lookupDate, dateToleranceDays: 1
                  });
                  if (matched?.result) break hunterLookup;
                }
              }
            }
            if (!matched?.result) continue;
            const settled = settlePressureHunterRecord(hunter, matched.result, now);
            if (!settled) continue;
            const updated = await analyticsPool.query(
              "UPDATE pressure_hunter_history SET payload=$2::jsonb WHERE alert_id=$1 AND lower(trim(COALESCE(payload->>'outcome','pending'))) IN " + PENDING_OUTCOME_SQL_VALUES + " RETURNING alert_id",
              [row.alert_id, JSON.stringify(settled)]
            );
            if (updated.rowCount) console.info("[pressure-hunter] Signal settled:", JSON.stringify({
              alertId: row.alert_id, outcome: settled.outcomeStatus,
              goalsAfterSignal: settled.goalsAfterSignal, finalScore: settled.finalScore
            }));
          }
        } catch (hunterSettlementError) {
          console.error("[pressure-hunter] Independent settlement cycle failed:", hunterSettlementError.message);
        }
      }
      let checked = 0, sent = 0, candidates = 0, powerRankingAlerts = 0;
      let strongSignals = 0, firstHalfOddsChecks = 0, secondHalfEligible = 0, oddsVerifiedCount = 0, oddsMissingCount = 0, oddsErrors = 0;
      const aiSignalDiagnostics = [];
      const sotBaselineAvailable = w => w?.available === true && Array.isArray(w.teams) &&
        w.teams.some(t => t?.shotsOnTarget != null && Number.isFinite(Number(t.shotsOnTarget)));
      // Enforce the existing maximum of four alerts separately for each AI trigger per match/half.
      // A different trigger never consumes this trigger's quota; counts survive restarts.
      const alertCountsByMatchHalf = new Map();
      try {
        if (await ensureAlertHistoryDb()) {
          const countRows = await analyticsPool.query(
            "SELECT event_id, CASE WHEN payload->>'periodAtSignal' IN ('second_half','halftime') THEN 'second_half' ELSE 'first_half' END AS alert_half, trigger_ids.trigger_id, COUNT(*)::int AS alert_count FROM alert_history CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(payload->'triggerIds')='array' THEN payload->'triggerIds' ELSE '[]'::jsonb END) AS trigger_ids(trigger_id) WHERE payload->>'source'='server-push' AND COALESCE(payload->>'level','AI')='AI' AND COALESCE(payload->>'alertType','') = trigger_ids.trigger_id AND COALESCE(payload->>'alertType','') <> 'power_ranking_signal' AND created_at > NOW() - INTERVAL '36 hours' GROUP BY event_id, CASE WHEN payload->>'periodAtSignal' IN ('second_half','halftime') THEN 'second_half' ELSE 'first_half' END, trigger_ids.trigger_id"
          );
          for (const row of countRows.rows) alertCountsByMatchHalf.set(String(row.event_id) + ":" + row.alert_half + ":" + String(row.trigger_id), Number(row.alert_count) || 0);
        }
      } catch (countError) {
        console.warn("AI per-half alert counts could not be loaded; in-memory cap remains active:", countError.message);
      }
      const parseLiveMinute = value => {
        const raw = String(value ?? "").trim();
        if (!raw || /half|period|not started|finished|full.?time|ημίχρονο|τέλος/i.test(raw)) return NaN;
        const numeric = Number(raw);
        if (Number.isFinite(numeric)) return numeric;
        const clock = raw.match(/^([0-9]{1,3})(?::[0-9]{1,2})?\s*['′’]?$/);
        return clock ? Number(clock[1]) : NaN;
      };
      // Some feeds put a status label such as "1st half" in match.minute while
      // the actual numeric clock is in live_minute. Prefer a parseable clock.
      const getMatchMinute = match => {
        const candidates = [match.live_minute, match.liveMinute, match.elapsed, match.time?.elapsed, match.minute, match.time?.minute];
        for (const candidate of candidates) {
          if (candidate == null || String(candidate).trim() === "") continue;
          if (Number.isFinite(parseLiveMinute(candidate))) return candidate;
        }
        return null;
      };
      const formatPushMinute = match => {
        const rawMinute = getMatchMinute(match);
        if (rawMinute != null && String(rawMinute).trim() !== "") {
          const numericMinute = parseLiveMinute(rawMinute);
          if (Number.isFinite(numericMinute) && numericMinute >= 0) return String(Math.floor(numericMinute)) + "′";
          return String(rawMinute).trim().slice(0, 24);
        }
        const statusText = String(match.status_text || match.statusText || match.status || "").trim();
        return statusText || "LIVE";
      };
      for (const match of (metrics.matches || [])) {
        if (!Array.isArray(match.teams) || match.teams.length < 2) continue;
        // A persisted rolling SOT window can remain valid when the provider's
        // current snapshot has no stats. Do not let statsAvailable=false hide
        // an otherwise qualifying 5m/10m SOT signal after a transient feed gap.
        const hasPersistedSotWindow = [match.trend?.window5m, match.trend?.window10m].some(window =>
          Array.isArray(window?.teams) && window.teams.some(team =>
            team?.shotsOnTarget != null && Number.isFinite(Number(team.shotsOnTarget))
          )
        );
        if (!match.statsAvailable && !hasPersistedSotWindow) continue;
        const teams = match.teams;
        const total = key => sumAvailableTeamMetric(teams, key);
        const minuteRawForEligibility = getMatchMinute(match);
        const minuteForEligibility = parseLiveMinute(minuteRawForEligibility);
        const statusForEligibility = [match.statusText, match.status, match.status_text]
          .filter(value => value != null && String(value).trim() !== "")
          .map(value => String(value).trim().toLowerCase()).join(" ");
        const goalsForEligibility = Number(match.homeScore) + Number(match.awayScore);
        const validSecondHalfMinute = Number.isFinite(minuteForEligibility) && minuteForEligibility >= 46 && minuteForEligibility <= 84;
        if (validSecondHalfMinute && /second half|2nd half|2ο ημίχρονο|δεύτερο ημίχρονο/.test(statusForEligibility) && Number.isFinite(goalsForEligibility) && goalsForEligibility < 2) secondHalfEligible++;
        // xG alternative: both teams must qualify, one at >= 3.50 and the other at >= 2.50.
        // Missing/invalid xG cannot qualify this trigger, but does not block independent SOT triggers.
        const teamXGValues = teams.map(team =>
          team.xG == null || !Number.isFinite(Number(team.xG)) ? null : Number(team.xG)
        );
        // Aggregate xG is display/history context only; it is not an alert trigger.
        // Require both team values so missing xG remains neutral and is never imputed.
        const totalXG = teamXGValues.length === 2 && teamXGValues.every(value => value != null)
          ? teamXGValues.reduce((sum, value) => sum + value, 0)
          : null;
        const validTeamXGValues = teamXGValues.filter(value => value != null);
        const qualifyingTeamXG = validTeamXGValues.length ? Math.max(...validTeamXGValues) : null;
        // xG support is available only when both teams meet the 3.50 / 2.50 thresholds.
        // Missing xG never qualifies the xG trigger; independent SOT triggers remain unaffected.
        const bothTeamsXGQualified = teamXGValues.length >= 2 &&
          ((teamXGValues[0] != null && teamXGValues[0] >= 3.5 && teamXGValues[1] != null && teamXGValues[1] >= 2.5) ||
           (teamXGValues[1] != null && teamXGValues[1] >= 3.5 && teamXGValues[0] != null && teamXGValues[0] >= 2.5));
        const teamSOTValues = teams
          .map(team => team.shotsOnTarget == null ? null : Number(team.shotsOnTarget))
          .filter(value => value != null && Number.isFinite(value));
        const maxTeamSOT = teamSOTValues.length ? Math.max(...teamSOTValues) : null;
        const current = {
          at: now,
          minute: parseLiveMinute(getMatchMinute(match)),
          redCardIncidents: Array.isArray(match.redCardIncidents) ? match.redCardIncidents : [],
          onTarget: total("shotsOnTarget"),
          // Preserve each team's SOT independently; a missing value for one side
          // must not erase the other side's valid rolling SOT measurement.
          sotByTeam: teams.map(team => ({
            team: String(team.team || "").trim().toLowerCase(),
            value: team.shotsOnTarget == null || !Number.isFinite(Number(team.shotsOnTarget))
              ? null : Number(team.shotsOnTarget)
          })),
          shotsInBoxByTeam: teams.map(team => ({ team: String(team.team || "").trim().toLowerCase(), value: team.shotsInBox == null || !Number.isFinite(Number(team.shotsInBox)) ? null : Number(team.shotsInBox) })),
          bigChancesByTeam: teams.map(team => ({ team: String(team.team || "").trim().toLowerCase(), value: team.bigChances == null || !Number.isFinite(Number(team.bigChances)) ? null : Number(team.bigChances) })),
          dangerousByTeam: teams.map(team => ({
            team: String(team.team || "").trim().toLowerCase(),
            value: team.dangerousAttacks == null || !Number.isFinite(Number(team.dangerousAttacks)) ? null : Number(team.dangerousAttacks)
          })),
          redCardsByTeam: teams.map(team => ({
            team: String(team.team || "").trim().toLowerCase(),
            value: team.redCards == null || !Number.isFinite(Number(team.redCards)) ? null : Number(team.redCards)
          })),
          shotsOnTargetInsideBox: total("shotsOnTargetInsideBox"),
          bigChances: total("bigChances"),
          maxTeamSOT,
          corners: total("corners"),
          attacks: total("attacks"),
          dangerous: total("dangerousAttacks"),
          xG: qualifyingTeamXG,
          bothTeamsXGQualified
        };
        const id = String(match.eventId);
        const preScanContext = await capturePreScanObservation({ eventId: id, match, current, now });
        // Keep a rolling five-minute window so activity spread across scanner cycles
        // is measured together, instead of comparing only with the immediately prior scan.
        const snapshots = pushScanSnapshots.get(id) || [];
        const priorScan = snapshots.length ? snapshots[snapshots.length - 1] : null;
        if (priorScan && Array.isArray(priorScan.redCardsByTeam) && Array.isArray(current.redCardsByTeam)) {
          for (const side of current.redCardsByTeam) {
            const priorSide = priorScan.redCardsByTeam.find(item => item.team === side.team);
            if (now - priorScan.at <= 2 * 60 * 1000 && side.value != null && priorSide?.value != null && side.value > priorSide.value) {
              const sideIndex = current.redCardsByTeam.indexOf(side), advantageIndex = 1 - sideIndex;
              pushScanRedCardSince.set(id, {
                team: side.team, at: now,
                advantagedTeam: current.sotByTeam[advantageIndex]?.team || null,
                sotAtCard: current.sotByTeam[advantageIndex]?.value ?? null,
                dangerousAtCard: current.dangerousByTeam[advantageIndex]?.value ?? null
              });
            }
          }
        }
        snapshots.push(current);
        // Keep 11 minutes of snapshots: the 10-minute SOT baseline accepts snapshots
        // aged 9.5–11 minutes, so a 10-minute retention window silently discarded
        // much of the valid baseline range and made the 10m trigger unreliable.
        const windowStart = now - 11 * 60 * 1000;
        const rollingSnapshots = snapshots.filter(snapshot => snapshot.at >= windowStart);
        pushScanSnapshots.set(id, rollingSnapshots);
        const previous = [...rollingSnapshots].reverse().find(snapshot => now - snapshot.at >= 4.5 * 60 * 1000 && now - snapshot.at <= 6 * 60 * 1000) || null;
        const previous10 = [...rollingSnapshots].reverse().find(snapshot => now - snapshot.at >= 9.5 * 60 * 1000 && now - snapshot.at <= 11 * 60 * 1000) || null;
        checked++;
        // Prefer PostgreSQL-persisted rolling baselines attached to the default
        // live-metrics response. They survive scanner restarts; use RAM only as fallback.
        const persistedSotDelta = window => {
          const rows = window?.teams;
          if (!Array.isArray(rows) || !rows.length) return null;
          // A known team's SOT delta can qualify when it alone reaches the
          // combined threshold. Missing opponent data must not erase it.
          // Unknown values are ignored, never fabricated as zero.
          const values = rows
            .map(team => team.shotsOnTarget)
            .filter(value => value != null && Number.isFinite(Number(value)));
          if (!values.length) return null;
          return values.reduce((sum, value) => sum + Math.max(0, Number(value)), 0);
        };
        const persisted5mSot = persistedSotDelta(match.trend?.window5m);
        const persisted10mSot = persistedSotDelta(match.trend?.window10m);
        // Missing rolling SOT baselines disable only the SOT trigger for this scan.
        // They must never skip the independent two-team xG alternative below.
        const delta = key => current[key] == null || previous?.[key] == null ? 0 : Math.max(0, current[key] - previous[key]);
        // Compare SOT per team, not the combined current total. This allows a
        // valid team's SOT delta to count when the opponent's SOT is unavailable,
        // while never treating an unknown value as zero.
        const memorySotDelta = baseline => {
          if (!Array.isArray(current.sotByTeam) || !Array.isArray(baseline?.sotByTeam)) return null;
          const previousByTeam = new Map(baseline.sotByTeam
            .filter(side => side?.team && side.value != null && Number.isFinite(Number(side.value)))
            .map(side => [side.team, Number(side.value)]));
          let comparableTeams = 0;
          const delta = current.sotByTeam.reduce((sum, side) => {
            if (!side?.team || side.value == null || !Number.isFinite(Number(side.value))) return sum;
            const oldValue = previousByTeam.get(side.team);
            if (oldValue == null) return sum;
            comparableTeams++;
            return sum + Math.max(0, Number(side.value) - oldValue);
          }, 0);
          return comparableTeams ? delta : null;
        };
        const memory5mSot = memorySotDelta(previous);
        const memory10mSot = memorySotDelta(previous10);
        // Require independent agreement when both rolling baselines exist.
        // Never allow a rolling delta to exceed the current match-wide cumulative SOT.
        const sot5Validation = validateRollingSot({
          memoryDelta: memory5mSot, persistedDelta: persisted5mSot, cumulativeTotal: current.onTarget
        });
        const sot10Validation = validateRollingSot({
          memoryDelta: memory10mSot, persistedDelta: persisted10mSot, cumulativeTotal: current.onTarget
        });
        // Keep invalid/unavailable rolling windows as null at the server boundary.
        // The validator's numeric zero is an internal fail-closed sentinel, not an observed statistic.
        const onTarget = sot5Validation.valid ? sot5Validation.value : null;
        const onTarget10m = sot10Validation.valid ? sot10Validation.value : null;
        const perTeamMetricWindow = (currentRows, memoryBaseline, trend, metric, minAge, maxAge) => {
          let values = null;
          if (Array.isArray(currentRows) && Array.isArray(memoryBaseline) && currentRows.length >= 2) {
            const prior = new Map(memoryBaseline.filter(row => row?.team && row.value != null && Number.isFinite(Number(row.value))).map(row => [row.team, Number(row.value)]));
            const deltas = currentRows.slice(0, 2).map(row => {
              const old = prior.get(row.team);
              return row?.team && row.value != null && old != null && Number.isFinite(Number(row.value)) ? Math.max(0, Number(row.value) - old) : null;
            });
            if (deltas.some(value => value !== null)) values = deltas;
          }
          const age = Number(trend?.sampleMinutes);
          if (trend?.available && Array.isArray(trend.teams) && trend.teams.length >= 2 && Number.isFinite(age) && age >= minAge && age <= maxAge) {
            const trendMap = new Map(trend.teams.filter(row => row?.team).map(row => [String(row.team).trim().toLowerCase(), row[metric]]));
            const trendValues = currentRows.slice(0, 2).map(row => {
              const value = trendMap.get(row.team);
              return value == null || !Number.isFinite(Number(value)) ? null : Math.max(0, Number(value));
            });
            if (trendValues.some(value => value !== null)) values = !values ? trendValues : values.map((value, index) => trendValues[index] === null ? value : value === null ? trendValues[index] : Math.max(value, trendValues[index]));
          }
          return values;
        };
        // These per-team rolling deltas are also consumed by the red-card pressure
        // check below. Keep unknown baselines null; never infer missing SOT as zero.
        const sotPressure5 = perTeamMetricWindow(current.sotByTeam, previous?.sotByTeam, match.trend?.window5m, "shotsOnTarget", 4.5, 6);
        const sotPressure10 = perTeamMetricWindow(current.sotByTeam, previous10?.sotByTeam, match.trend?.window10m, "shotsOnTarget", 9.5, 11);
        const dangerousAttacks5 = perTeamMetricWindow(current.dangerousByTeam, previous?.dangerousByTeam, match.trend?.window5m, "dangerousAttacks", 4.5, 6);
        const dangerousAttacks10 = perTeamMetricWindow(current.dangerousByTeam, previous10?.dangerousByTeam, match.trend?.window10m, "dangerousAttacks", 9.5, 11);
        // Pressure Hunter owns a separate two-window rolling SOT history.
        // Do not reuse the 5m/10m windows or state used by any other protocol.
        const hunterStatus = statusForEligibility;
        const hunterFirstHalf = /first half|1st half|1ο ημίχρονο|πρώτο ημίχρονο/.test(hunterStatus);
        const hunterSecondHalf = /second half|2nd half|2ο ημίχρονο|δεύτερο ημίχρονο/.test(hunterStatus);
        const hunterPeriod = hunterFirstHalf ? "first_half"
          : hunterSecondHalf || current.minute > 45 ? "second_half"
          : "first_half";
        const hunterCount = value => value == null || value === "" || !Number.isFinite(Number(value))
          ? null : Math.max(0, Number(value));
        const hunterSnapshot = {
          at: now,
          period: hunterPeriod,
          teams: teams.slice(0, 2).map(team => ({
            team: String(team.team || "").trim().toLowerCase(),
            shotsOnTarget: hunterCount(team.shotsOnTarget)
          }))
        };
        const hunterHistory = (pushScanHunterSnapshots.get(id) || []).filter(snapshot =>
          snapshot.period === hunterPeriod && now - snapshot.at <= 17.5 * 60 * 1000
        );
        hunterHistory.push(hunterSnapshot);
        pushScanHunterSnapshots.set(id, hunterHistory);
        const hunterBaseline = minAge => [...hunterHistory].reverse().find(snapshot => {
          const age = (now - snapshot.at) / 60000;
          return age >= minAge && age <= minAge + 1.5;
        }) || null;
        const hunterAt8 = hunterBaseline(7.5);
        const hunterAt16 = hunterBaseline(15.5);
        const hunterDelta = (newer, older) => {
          if (!newer || !older) return null;
          return newer.teams.map((team, index) => {
            const prior = older.teams.find(row => row.team && row.team === team.team) || older.teams[index];
            const delta = key => team[key] == null || prior?.[key] == null || team[key] < prior[key]
              ? null : Math.max(0, team[key] - prior[key]);
            return {
              shotsOnTarget: delta("shotsOnTarget")
            };
          });
        };
        const hunterWindow = (rows, sampleMinutes) => ({
          available: Boolean(rows && rows.length === 2 && rows.every(row =>
            row.shotsOnTarget !== null
          )),
          sampleMinutes,
          teams: rows || []
        });
        const firstEightRows = hunterDelta(hunterAt8, hunterAt16);
        const secondEightRows = hunterDelta(hunterSnapshot, hunterAt8);
        const hunterEvaluation = evaluatePressureHunter({
          minute: current.minute,
          status: statusForEligibility,
          teams: current.sotByTeam.map(side => ({ shotsOnTarget: side.value })),
          windows: {
            firstEightMinutes: hunterWindow(firstEightRows,
              hunterAt8 && hunterAt16 ? (hunterAt8.at - hunterAt16.at) / 60000 : null),
            secondEightMinutes: hunterWindow(secondEightRows,
              hunterAt8 ? (now - hunterAt8.at) / 60000 : null)
          }
        });
        if (hunterEvaluation.triggered && hunterEvaluation.level) {
          const hunterKey = id + ":" + hunterEvaluation.level;
          if (!pushScanPressureHunterAlerts.has(hunterKey)) {
            const hunterAlertId = "hunter:" + id + ":" + hunterEvaluation.level;
            try {
              if (await ensurePressureHunterDb()) {
                const hunterRecord = {
                  alertId: hunterAlertId,
                  source: "pressure-hunter",
                  eventId: id,
                  level: hunterEvaluation.level,
                  createdAt: now,
                  home: match.home || match.homeTeam || "",
                  away: match.away || match.awayTeam || "",
                  league: match.league || match.competition || "",
                  country: match.country || match.countryName || null,
                  minute: formatPushMinute(match),
                  minuteNumber: current.minute,
                  periodAtSignal: current.minute <= 45 ? "first_half" : "second_half",
                  score: hunterEvaluation.score,
                  reason: hunterEvaluation.reason,
                  statsAtSignal: hunterEvaluation.evidence,
                  scoreAtSignal: {
                    home: match.homeScore != null && Number.isFinite(Number(match.homeScore)) ? Number(match.homeScore) : null,
                    away: match.awayScore != null && Number.isFinite(Number(match.awayScore)) ? Number(match.awayScore) : null
                  },
                  settlementRule: current.minute <= 45 ? "goal_after_signal_until_half_time" : "goal_after_signal_until_full_time",
                  outcome: "εκκρεμεί"
                };
                const saved = await analyticsPool.query(
                  "INSERT INTO pressure_hunter_history(alert_id,event_id,level,created_at,payload) VALUES($1,$2,$3,to_timestamp($4/1000.0),$5::jsonb) ON CONFLICT(alert_id) DO NOTHING RETURNING alert_id",
                  [hunterAlertId, id, hunterEvaluation.level, now, JSON.stringify(hunterRecord)]
                );
                pushScanPressureHunterAlerts.add(hunterKey);
                if (saved.rows.length) {
                  try {
                    const hunterPush = await sendPushToSubscribers({
                      title: "GoalMatrix · PRESSURE HUNTER",
                      body: "🎯 CONTINUOUS SHOT FLOW" + " · " + hunterRecord.home + " – " + hunterRecord.away + " · " + hunterRecord.minute,
                      tag: "goal-matrix-pressure-hunter-" + id + "-" + hunterEvaluation.level.toLowerCase(),
                      url: "/",
                      matchContext: { league: hunterRecord.league, country: hunterRecord.country, home: hunterRecord.home, away: hunterRecord.away, minute: hunterRecord.minute, score: hunterRecord.scoreAtSignal }
                    });
                    sent += Number(hunterPush?.sent || 0);
                  } catch (hunterPushError) {
                    console.warn("Pressure Hunter push failed; dedicated history remains saved:", hunterPushError.message);
                  }
                  console.info("Pressure Hunter alert saved:", JSON.stringify({ eventId: id, level: hunterEvaluation.level, alertId: hunterAlertId }));
                }
              } else {
                console.error("Pressure Hunter alert not saved: dedicated persistent history unavailable", id);
              }
            } catch (hunterError) {
              console.error("Pressure Hunter dispatch failed:", hunterError.message);
            }
          }
        }
        // GPT Goal Intelligence: independent rolling SOT windows and confirmation.
        const gptTeamRows = current.sotByTeam.slice(0, 2).map(side => ({
          team: String(side.team || "").trim().toLowerCase(),
          shotsOnTarget: side.value == null || !Number.isFinite(Number(side.value)) ? null : Math.max(0, Number(side.value))
        }));
        const gptSnapshot = { at: now, teams: gptTeamRows };
        const gptHistory = (pushScanGptGoalSnapshots.get(id) || []).filter(row => now - row.at <= 13 * 60 * 1000);
        gptHistory.push(gptSnapshot);
        pushScanGptGoalSnapshots.set(id, gptHistory);
        const gptBaseline = (minAge, maxAge) => [...gptHistory].reverse().find(row => {
          const age = (now - row.at) / 60000;
          return age >= minAge && age <= maxAge;
        }) || null;
        const gptWindow = (older, sampleMinutes) => {
          if (!older || !gptSnapshot.teams.every(row => row.shotsOnTarget !== null)) return { available: false };
          const deltas = gptSnapshot.teams.map((row, index) => {
            const prior = older.teams.find(item => item.team && item.team === row.team) || older.teams[index];
            if (!prior || prior.shotsOnTarget === null || row.shotsOnTarget < prior.shotsOnTarget) return null;
            return { shotsOnTarget: row.shotsOnTarget - prior.shotsOnTarget };
          });
          return { available: deltas.every(Boolean), sampleMinutes, teams: deltas };
        };
        const gptAt5 = gptBaseline(4, 7);
        const gptAt10 = gptBaseline(8, 12);
        const gptEvaluation = evaluateGptGoalIntelligence({
          minute: current.minute, status: statusForEligibility, teams: gptTeamRows,
          window5m: gptWindow(gptAt5, gptAt5 ? (now - gptAt5.at) / 60000 : null),
          window10m: gptWindow(gptAt10, gptAt10 ? (now - gptAt10.at) / 60000 : null),
          preScanContext
        });
        if (gptEvaluation.triggered) {
          const signature = [...gptEvaluation.triggers].sort().join("+");
          const pending = pushScanGptGoalPending.get(id);
          if (!pending || pending.signature !== signature || now - pending.at > 150000) {
            pushScanGptGoalPending.set(id, { signature, at: now, score: gptEvaluation.score });
          } else if (now - pending.at >= 30000) {
            const previousAlert = pushScanGptGoalLastAlert.get(id);
            const isNewSignal = !previousAlert || previousAlert.signature !== signature ||
              (gptEvaluation.score >= previousAlert.score + 2 && now - previousAlert.at >= 8 * 60 * 1000);
            if (isNewSignal) {
              try {
                if (await ensureGptGoalIntelligenceDb()) {
                  const gptAlertId = "gptgi:" + id + ":" + now;
                  const gptRecord = {
                    alertId: gptAlertId, source: "gpt-goal-intelligence", eventId: id,
                    level: gptEvaluation.level, createdAt: now,
                    home: match.home || match.homeTeam || "", away: match.away || match.awayTeam || "",
                    league: match.league || match.competition || "", country: match.country || match.countryName || null,
                    minute: formatPushMinute(match), minuteNumber: current.minute,
                    score: gptEvaluation.score, triggers: gptEvaluation.triggers,
                    reason: gptEvaluation.reason, statsAtSignal: gptEvaluation.evidence,
                    preScanContext: gptEvaluation.preScanContext || preScanContext || null,
                    scoreAtSignal: {
                      home: match.homeScore != null && Number.isFinite(Number(match.homeScore)) ? Number(match.homeScore) : null,
                      away: match.awayScore != null && Number.isFinite(Number(match.awayScore)) ? Number(match.awayScore) : null
                    },
                    outcome: "εκκρεμεί"
                  };
                  const saved = await analyticsPool.query(
                    "INSERT INTO gpt_goal_intelligence_history(alert_id,event_id,level,created_at,payload) VALUES($1,$2,$3,to_timestamp($4/1000.0),$5::jsonb) ON CONFLICT(alert_id) DO NOTHING RETURNING alert_id",
                    [gptAlertId, id, gptEvaluation.level, now, JSON.stringify(gptRecord)]
                  );
                  if (saved.rows.length) {
                    pushScanGptGoalLastAlert.set(id, { signature, score: gptEvaluation.score, at: now });
                    try {
                      const gptPush = await sendPushToSubscribers({
                        title: "GoalMatrix · GPT GOAL INTELLIGENCE",
                        body: "⚡ " + gptEvaluation.level + " · " + gptEvaluation.triggers.join(" + ") + " · " +
                          gptRecord.home + " – " + gptRecord.away + " · " + gptRecord.minute,
                        tag: "goal-matrix-gpt-goal-intelligence-" + id + "-" + signature.toLowerCase(),
                        url: "/",
                        matchContext: { league: gptRecord.league, country: gptRecord.country, home: gptRecord.home, away: gptRecord.away, minute: gptRecord.minute, score: gptRecord.scoreAtSignal }
                      });
                      sent += Number(gptPush?.sent || 0);
                    } catch (gptPushError) {
                      console.warn("GPT Goal Intelligence push failed; dedicated history remains saved:", gptPushError.message);
                    }
                    console.info("GPT Goal Intelligence alert saved:", JSON.stringify({ eventId: id, level: gptEvaluation.level, triggers: gptEvaluation.triggers, alertId: gptAlertId }));
                  }
                } else console.error("GPT Goal Intelligence alert not saved: dedicated history unavailable", id);
              } catch (gptError) {
                console.error("GPT Goal Intelligence dispatch failed:", gptError.message);
              }
            }
          }
        } else if (gptEvaluation.eligible) {
          pushScanGptGoalPending.delete(id);
        }
        const redCardCountsKnown = current.redCardsByTeam.length >= 2 && current.redCardsByTeam.slice(0, 2).every(side => side.value != null && Number.isFinite(Number(side.value)));
        const redCardSideIndex = redCardCountsKnown
          ? current.redCardsByTeam[0].value > current.redCardsByTeam[1].value ? 0
            : current.redCardsByTeam[1].value > current.redCardsByTeam[0].value ? 1 : -1
          : -1;
        let redCardInfo = pushScanRedCardSince.get(id) || null;
        // Prefer the provider's dated red-card incident when available. This fixes
        // the first-snapshot gap: if scanning starts after the card, there is no
        // red-card count transition to observe, even though the dismissal is real.
        if (redCardSideIndex >= 0) {
          const latestCardIncident = current.redCardIncidents
            .filter(incident => incident?.sideIndex === redCardSideIndex && Number.isFinite(incident.minute))
            .sort((a, b) => a.minute - b.minute)
            .slice(-1)[0] || null;
          if (latestCardIncident && Number.isFinite(current.minute)) {
            const minutesSinceCard = Math.max(0, current.minute - latestCardIncident.minute);
            const incidentAt = now - minutesSinceCard * 60 * 1000;
            // Use the first observed snapshot strictly after the dismissal.
            // This avoids counting pre-card SOT / dangerous attacks in the trigger.
            const baselineAtCard = snapshots.find(snapshot =>
              Number.isFinite(snapshot.minute) &&
              snapshot.minute > latestCardIncident.minute &&
              snapshot.minute - latestCardIncident.minute <= 2
            ) || null;
            redCardInfo = {
              team: current.redCardsByTeam[redCardSideIndex].team,
              at: incidentAt,
              advantagedTeam: current.sotByTeam[1 - redCardSideIndex]?.team || null,
              sotAtCard: baselineAtCard?.sotByTeam?.[1 - redCardSideIndex]?.value ?? null,
              dangerousAtCard: baselineAtCard?.dangerousByTeam?.[1 - redCardSideIndex]?.value ?? null
            };
            pushScanRedCardSince.set(id, redCardInfo);
          }
        }
        // Conservative fallback for feeds that expose red-card counts but no
        // incident timeline. Start the post-card evidence clock at first detection.
        if (redCardSideIndex >= 0 && !redCardInfo) {
          redCardInfo = {
            team: current.redCardsByTeam[redCardSideIndex].team,
            at: now,
            advantagedTeam: current.sotByTeam[1 - redCardSideIndex]?.team || null,
            sotAtCard: current.sotByTeam[1 - redCardSideIndex]?.value ?? null,
            dangerousAtCard: current.dangerousByTeam[1 - redCardSideIndex]?.value ?? null
          };
          pushScanRedCardSince.set(id, redCardInfo);
        }
        const redCardRecent = redCardSideIndex >= 0 && redCardInfo &&
          redCardInfo.team === current.redCardsByTeam[redCardSideIndex].team &&
          now - redCardInfo.at >= 0 && now - redCardInfo.at <= 15 * 60 * 1000;
        const advantagedSideIndex = redCardSideIndex >= 0 ? 1 - redCardSideIndex : -1;
        const redCardAge = redCardInfo ? now - redCardInfo.at : Infinity;
        const manAdvantageSot5 = redCardAge < 5 * 60 * 1000
          ? (redCardInfo?.sotAtCard == null || current.sotByTeam[advantagedSideIndex]?.value == null ? null : Math.max(0, current.sotByTeam[advantagedSideIndex].value - redCardInfo.sotAtCard))
          : sotPressure5?.[advantagedSideIndex] ?? null;
        const manAdvantageSot10 = redCardAge < 10 * 60 * 1000
          ? (redCardInfo?.sotAtCard == null || current.sotByTeam[advantagedSideIndex]?.value == null ? null : Math.max(0, current.sotByTeam[advantagedSideIndex].value - redCardInfo.sotAtCard))
          : sotPressure10?.[advantagedSideIndex] ?? null;
        const manAdvantageDanger5 = redCardAge < 5 * 60 * 1000
          ? (redCardInfo?.dangerousAtCard == null || current.dangerousByTeam[advantagedSideIndex]?.value == null ? null : Math.max(0, current.dangerousByTeam[advantagedSideIndex].value - redCardInfo.dangerousAtCard))
          : dangerousAttacks5?.[advantagedSideIndex] ?? null;
        const manAdvantageDanger10 = redCardAge < 10 * 60 * 1000
          ? (redCardInfo?.dangerousAtCard == null || current.dangerousByTeam[advantagedSideIndex]?.value == null ? null : Math.max(0, current.dangerousByTeam[advantagedSideIndex].value - redCardInfo.dangerousAtCard))
          : dangerousAttacks10?.[advantagedSideIndex] ?? null;
        const manAdvantagePressure = Boolean(redCardRecent && advantagedSideIndex >= 0 &&
          redCardInfo?.advantagedTeam === current.sotByTeam[advantagedSideIndex]?.team &&
          current.sotByTeam[advantagedSideIndex]?.value != null && current.sotByTeam[advantagedSideIndex].value >= 4 &&
          manAdvantageSot5 != null && manAdvantageSot5 >= 1 &&
          manAdvantageSot10 != null && manAdvantageSot10 >= 2 &&
          manAdvantageDanger5 != null && manAdvantageDanger5 >= 3 &&
          manAdvantageDanger10 != null && manAdvantageDanger10 >= 10);
        // AI trigger: recent SOT threshold OR the strict two-team xG alternative:
        // one team with xG >= 3.50 and the other with xG >= 2.50. Both values are required.
        const xGQualifies = teamXGValues.length >= 2 &&
          ((teamXGValues[0] != null && teamXGValues[0] >= 3.5 && teamXGValues[1] != null && teamXGValues[1] >= 2.5) ||
           (teamXGValues[1] != null && teamXGValues[1] >= 3.5 && teamXGValues[0] != null && teamXGValues[0] >= 2.5));
        const recentSotQualifies = onTarget >= 3 || onTarget10m >= 6;
        const corners = delta("corners");
        const attacks = delta("attacks"), dangerous = delta("dangerous");
        // Reuse the strict two-team xG qualification computed above.
        const xGDelta = xGQualifies && previous?.xG != null
          ? Math.max(0, Number(current.xG) - Number(previous.xG)) : null;
        const xGSupport = xGDelta == null ? 0 : Math.min(2, xGDelta * 2);
        // Only the strict two-team xG threshold can add xG support.
        const xGTotalSupport = bothTeamsXGQualified ? 2.5 : 0;
        // Match the reference pressure model: last-five-minute corners support the signal,
        // SOT and non-shot context remain the only eligible live evidence.
        const evidenceKinds = [onTarget, corners, attacks, dangerous].filter(value => value > 0).length;
        // Corners add limited supporting weight; they can never trigger an alert alone.
        // Clean-sheet history is not supplied consistently by this live feed, so it is not imputed.
        // Numeric zero is retained only for fail-closed internal scoring; never serialize it as an observed SOT count.
        const totalOnTarget = current.onTarget == null ? 0 : Number(current.onTarget);
        const reportedTotalOnTarget = current.onTarget == null ? null : totalOnTarget;
        const totalAttacks = current.attacks == null ? 0 : Number(current.attacks);
        const totalDangerous = current.dangerous == null ? 0 : Number(current.dangerous);
        const totalCorners = current.corners == null ? 0 : Number(current.corners);
        // Some live providers (including SportScore's current widget feed) do not publish dangerous attacks.
        // only when dangerous attacks are genuinely absent, without fabricating that statistic.
        const dangerousAvailable = current.dangerous != null && previous?.dangerous != null;
        const attacksAvailable = current.attacks != null && previous?.attacks != null;
        const scoreAvailable = match.homeScore != null && match.awayScore != null && Number.isFinite(Number(match.homeScore)) && Number.isFinite(Number(match.awayScore));
        // Independent AI trigger: use the exact weighted score displayed in the live Power Ranking.
        // It shares the approved AI time windows but does not depend on the existing SOT/xG triggers,
        // odds lookup, per-half alert cap, or their cooldowns.
        const powerRankingMinute = minuteForEligibility;
        const powerRankingEligible = isPowerRankingMinuteEligible(powerRankingMinute, statusForEligibility);
        const powerRankingScore = calculatePowerRankingScore({ teams, trend: match.trend });
        const autonomousPowerRanking = calculateAutonomousPowerRankingScore({ teams, trend: match.trend });
        if (powerRankingEligible && powerRankingScore >= 59 && scoreAvailable && !pushScanPowerRankingAlerts.has(id)) {
          const alertId = "push:" + id + ":AI:power-ranking-59:" + now;
          try {
            if (await ensureAlertHistoryDb()) {
              const periodAtSignal = powerRankingMinute <= 34 ? "first_half" : "second_half";
              const homeScore = Number(match.homeScore), awayScore = Number(match.awayScore);
              const overLine = (homeScore + awayScore + 0.5).toFixed(1);
              const rawMinute = String(formatPushMinute(match));
              const alertRecord = {
                alertId, source: "server-push", eventId: id, level: "AI", createdAt: now,
                kickoffAt: match.date || match.time || match.start_time || match.starting_at || match.kickoff || null,
                home: match.home || match.homeTeam || "", away: match.away || match.awayTeam || "",
                league: match.league || match.competition || "", country: match.country || match.countryName || null,
                minute: rawMinute, minuteNumber: powerRankingMinute,
                market: "Over " + overLine,
                alertType: "power_ranking_signal",
                odds: null, oddsVerifiedAt: null, periodAtSignal, reason: "Power Ranking " + powerRankingScore + "/100 · όριο 59+",
                outcome: "εκκρεμεί", betOutcome: "pending", evaluationRule: "end_of_relevant_half",
                startScore: homeScore + awayScore, startHomeScore: homeScore, startAwayScore: awayScore,
                triggerIds: ["power_ranking_59"], supportSignalIds: [],
                statsAtSignal: { powerRankingScore, powerRankingThreshold: 59, powerRankingWindow: periodAtSignal === "first_half" ? "1′–34′" : "46′–84′" }
              };
              const saved = await analyticsPool.query(
                "INSERT INTO alert_history(alert_id,event_id,level,created_at,payload,updated_at) VALUES($1,$2,'AI',to_timestamp($3/1000.0),$4::jsonb,NOW()) ON CONFLICT(alert_id) DO NOTHING RETURNING alert_id",
                [alertId, id, now, JSON.stringify(alertRecord)]
              );
              // The stable primary key makes the one-alert-per-match rule survive process restarts.
              pushScanPowerRankingAlerts.add(id);
              if (saved.rows.length) {
                powerRankingAlerts++;
                candidates++;
                try {
                  const pushResult = await sendPushToSubscribers({
                    title: "GoalMatrix · AI ALERT",
                    body: "🏆 POWER RANKING " + powerRankingScore + "/100 · " + (match.home || "Γηπεδούχος") + " – " + (match.away || "Φιλοξενούμενος") + " · Over " + overLine + " · " + (periodAtSignal === "first_half" ? "1ο ΗΜΙΧΡΟΝΟ" : "ΤΕΛΙΚΟ ΣΥΝΟΛΟ") + " · " + rawMinute,
                    tag: "goal-pulse-bg-ai-power-ranking-" + id, url: "/",
                    matchContext: { league: alertRecord.league, country: alertRecord.country, home: alertRecord.home, away: alertRecord.away, minute: alertRecord.minute, score: { home: alertRecord.startHomeScore, away: alertRecord.startAwayScore } }
                  });
                  sent += Number(pushResult?.sent || 0);
                } catch (pushError) {
                  console.warn("Power Ranking AI push delivery failed; in-app alert remains saved:", pushError.message);
                }
                console.info("Power Ranking 59+ AI alert saved:", JSON.stringify({ eventId: id, minute: powerRankingMinute, period: periodAtSignal, score: powerRankingScore, alertId }));
              }
            } else {
              console.error("Power Ranking 59+ alert skipped: persistent history unavailable; one-per-match deduplication cannot be guaranteed", id);
            }
          } catch (powerRankingError) {
            console.error("Power Ranking 59+ AI alert failed:", powerRankingError.message);
          }
        }
        // Autonomous Power Ranking is a separate protocol: it does not depend on AI trigger 59+,
        // SOT/xG triggers, their cooldowns, or the AI Power Ranking deduplication state.
        // A dip to 65 or below rearms the next autonomous 2H alert. Persist this
        // on the latest signal so the re-crossing rule survives process restarts.
        if (powerRankingEligible && powerRankingMinute >= 46 && Number(autonomousPowerRanking.score) <= 65 &&
            await ensureAlertHistoryDb()) {
          await analyticsPool.query(
            "UPDATE alert_history SET payload=jsonb_set(payload,'{statsAtSignal,autonomousRearmed}','true'::jsonb,true),updated_at=NOW() WHERE alert_id=(SELECT alert_id FROM alert_history WHERE event_id=$1 AND payload->>'alertType'='power_ranking_autonomous_signal' AND payload->>'periodAtSignal'='second_half' ORDER BY created_at DESC LIMIT 1)",
            [id]
          );
          pushScanAutonomousPowerRankingAlerts.delete(id);
          pushScanAutonomousPowerRankingCandidates.delete(id);
        }
        const autonomousPowerRankingRawQualified = shouldEmitAutonomousPowerRankingAlert({
          score: autonomousPowerRanking.score,
          eligible: powerRankingEligible,
          qualified: autonomousPowerRanking.qualified
        });
        const autonomousPowerRankingQualified = confirmAutonomousPowerRankingObservation({
          candidates: pushScanAutonomousPowerRankingCandidates,
          eventId: id,
          qualified: autonomousPowerRankingRawQualified,
          now
        });
        if (autonomousPowerRankingQualified && !pushScanAutonomousPowerRankingAlerts.has(id)) {
          try {
            if (await ensureAlertHistoryDb()) {
              const autonomousPeriod = powerRankingMinute <= 34 ? "first_half" : "second_half";
              const priorSignals = await analyticsPool.query(
                "SELECT COUNT(*)::int AS count FROM alert_history WHERE event_id=$1 AND payload->>'alertType'='power_ranking_autonomous_signal' AND payload->>'periodAtSignal'=$2",
                [id, autonomousPeriod]
              );
              const priorCount = Number(priorSignals.rows[0]?.count || 0);
              const latestSignal = priorCount ? await analyticsPool.query(
                "SELECT alert_id,payload FROM alert_history WHERE event_id=$1 AND payload->>'alertType'='power_ranking_autonomous_signal' AND payload->>'periodAtSignal'=$2 ORDER BY created_at DESC LIMIT 1",
                [id, autonomousPeriod]
              ) : { rows: [] };
              const latestPayload = latestSignal.rows[0]?.payload || {};
              const latestStats = latestPayload.statsAtSignal || {};
              const latestDeliveryPending = latestStats.autonomousPushDeliveryStatus === "pending";
              const autonomousRearmed = latestStats.autonomousRearmed === true;
              let autonomousAlertIndex = priorCount + 1;
              if (autonomousPeriod === "first_half" && priorCount >= 1) {
                if (latestDeliveryPending) autonomousAlertIndex = priorCount;
                else throw Object.assign(new Error("autonomous first-half alert limit reached"), { code: "AUTONOMOUS_SKIP" });
              }
              if (autonomousPeriod === "second_half" && priorCount >= 3) {
                if (latestDeliveryPending) autonomousAlertIndex = priorCount;
                else throw Object.assign(new Error("autonomous second-half alert limit reached"), { code: "AUTONOMOUS_SKIP" });
              }
              if (autonomousPeriod === "second_half" && priorCount > 0 && !autonomousRearmed) {
                if (latestDeliveryPending) autonomousAlertIndex = priorCount;
                else throw Object.assign(new Error("autonomous second-half signal has not rearmed"), { code: "AUTONOMOUS_SKIP" });
              }
              const autonomousAlertId = latestDeliveryPending && latestSignal.rows[0]?.alert_id
                ? latestSignal.rows[0].alert_id
                : "push:" + id + ":POWER_RANKING:autonomous-" + autonomousPeriod + "-" + autonomousAlertIndex;
              // Match goals are metadata for the optional Over settlement, not an
              // eligibility condition for the autonomous Power Ranking notification.
              const autonomousMatchScoreAvailable = scoreAvailable;
              const autonomousHomeScore = autonomousMatchScoreAvailable ? Number(match.homeScore) : null;
              const autonomousAwayScore = autonomousMatchScoreAvailable ? Number(match.awayScore) : null;
              const autonomousOverLine = autonomousMatchScoreAvailable
                ? (autonomousHomeScore + autonomousAwayScore + 0.5).toFixed(1) : null;
              const autonomousRawMinute = String(formatPushMinute(match));
              const autonomousRecord = {
                alertId: autonomousAlertId, source: "server-push", eventId: id, level: "AI", createdAt: now,
                kickoffAt: match.date || match.time || match.start_time || match.starting_at || match.kickoff || null,
                home: match.home || match.homeTeam || "", away: match.away || match.awayTeam || "",
                league: match.league || match.competition || "", country: match.country || match.countryName || null,
                minute: autonomousRawMinute, minuteNumber: powerRankingMinute,
                market: autonomousOverLine ? "Over " + autonomousOverLine : "Power Ranking signal",
                alertType: "power_ranking_autonomous_signal",
                odds: null, oddsVerifiedAt: null, periodAtSignal: autonomousPeriod,
                reason: "Αυτόνομο Power Ranking " + autonomousPowerRanking.score + "/100 · όριο 70+",
                outcome: "εκκρεμεί", betOutcome: "pending",
                evaluationRule: autonomousMatchScoreAvailable ? "end_of_relevant_half" : "signal_only_no_score_at_signal",
                startScore: autonomousMatchScoreAvailable ? autonomousHomeScore + autonomousAwayScore : null,
                startHomeScore: autonomousHomeScore, startAwayScore: autonomousAwayScore,
                triggerIds: ["power_ranking_autonomous_70"], supportSignalIds: [],
                statsAtSignal: {
                  powerRankingScore: autonomousPowerRanking.score,
                  powerRankingThreshold: 70,
                  powerRankingComponents: autonomousPowerRanking.components,
                  powerRankingMode: "autonomous",
                  autonomousRearmed: false,
                  autonomousAlertIndex,
                  powerRankingWindow: autonomousPeriod === "first_half" ? "1′–34′" : "46′–84′"
                }
              };
              // Persist each period-specific activation before delivery. A pending
              // delivery is retried by the next qualifying scan.
              autonomousRecord.statsAtSignal.autonomousPushDeliveryStatus = "pending";
              const autonomousSaved = await analyticsPool.query(
                "INSERT INTO alert_history(alert_id,event_id,level,created_at,payload,updated_at) VALUES($1,$2,'AI',to_timestamp($3/1000.0),$4::jsonb,NOW()) ON CONFLICT(alert_id) DO NOTHING RETURNING alert_id",
                [autonomousAlertId, id, now, JSON.stringify(autonomousRecord)]
              );
              const autonomousWasInserted = autonomousSaved.rows.length > 0;
              let autonomousDeliveryRecord = autonomousRecord;
              if (!autonomousWasInserted) {
                const existingAutonomous = await analyticsPool.query(
                  "SELECT payload FROM alert_history WHERE alert_id=$1 LIMIT 1", [autonomousAlertId]
                );
                autonomousDeliveryRecord = existingAutonomous.rows[0]?.payload || null;
              }
              if (autonomousWasInserted) {
                powerRankingAlerts++;
                candidates++;
                console.info("Autonomous Power Ranking 70+ alert saved:", JSON.stringify({
                  eventId: id, minute: powerRankingMinute, period: autonomousPeriod,
                  score: autonomousPowerRanking.score, matchScoreAvailable: autonomousMatchScoreAvailable,
                  sotQualified: autonomousPowerRanking.qualified,
                  alertId: autonomousAlertId
                }));
              }
              if (!autonomousDeliveryRecord) {
                pushScanAutonomousPowerRankingAlerts.delete(id);
                console.error("Autonomous Power Ranking alert record could not be reloaded for push delivery", id);
              } else {
                const deliveryStats = autonomousDeliveryRecord.statsAtSignal &&
                  typeof autonomousDeliveryRecord.statsAtSignal === "object"
                  ? { ...autonomousDeliveryRecord.statsAtSignal } : {};
                const deliveryStatus = deliveryStats.autonomousPushDeliveryStatus;
                // Older records have no delivery state. Treat them as historical to avoid
                // replaying notifications that may already have been delivered before this fix.
                if (!autonomousWasInserted && deliveryStatus !== "pending") {
                  pushScanAutonomousPowerRankingAlerts.add(id);
                } else {
                  const storedScore = Number(deliveryStats.powerRankingScore ?? powerRankingScore);
                  const storedPeriod = autonomousDeliveryRecord.periodAtSignal || autonomousPeriod;
                  const storedMarket = String(autonomousDeliveryRecord.market || "");
                  const storedMinute = String(autonomousDeliveryRecord.minute || autonomousRawMinute);
                  const storedHome = autonomousDeliveryRecord.home || match.home || "Γηπεδούχος";
                  const storedAway = autonomousDeliveryRecord.away || match.away || "Φιλοξενούμενος";
                  const autonomousPushResult = await sendPushToSubscribers({
                    title: "GoalMatrix · POWER RANKING",
                    body: "🏆 ΑΥΤΟΝΟΜΟ POWER RANKING " + storedScore + "/100 · " +
                      storedHome + " – " + storedAway +
                      (/^Over\s/i.test(storedMarket) ? " · " + storedMarket : "") + " · " +
                      (storedPeriod === "first_half" ? "1ο ΗΜΙΧΡΟΝΟ" : "2ο ΗΜΙΧΡΟΝΟ") +
                      " · " + storedMinute,
                    tag: "goalmatrix-autonomous-power-ranking-" + id + "-" + autonomousAlertIndex,
                    url: "/",
                    matchContext: { league: autonomousDeliveryRecord.league, country: autonomousDeliveryRecord.country, home: storedHome, away: storedAway, minute: storedMinute, score: { home: autonomousDeliveryRecord.startHomeScore, away: autonomousDeliveryRecord.startAwayScore } }
                  });
                  const deliveryComplete = autonomousPushResult?.configured === true &&
                    Number(autonomousPushResult?.sent || 0) > 0 &&
                    Number(autonomousPushResult?.failed || 0) === 0;
                  sent += Number(autonomousPushResult?.sent || 0);
                  deliveryStats.autonomousPushDeliveryStatus = deliveryComplete ? "sent" : "pending";
                  deliveryStats.autonomousPushDeliveryAttempts =
                    Number(deliveryStats.autonomousPushDeliveryAttempts || 0) + 1;
                  deliveryStats.autonomousPushLastAttemptAt = now;
                  deliveryStats.autonomousPushLastResult = {
                    configured: Boolean(autonomousPushResult?.configured),
                    sent: Number(autonomousPushResult?.sent || 0),
                    failed: Number(autonomousPushResult?.failed || 0)
                  };
                  autonomousDeliveryRecord.statsAtSignal = deliveryStats;
                  await analyticsPool.query(
                    "UPDATE alert_history SET payload=$2::jsonb,updated_at=NOW() WHERE alert_id=$1",
                    [autonomousAlertId, JSON.stringify(autonomousDeliveryRecord)]
                  );
                  if (deliveryComplete) {
                    pushScanAutonomousPowerRankingAlerts.add(id);
                  } else {
                    pushScanAutonomousPowerRankingAlerts.delete(id);
                    console.warn("Autonomous Power Ranking push remains pending and will be retried:", JSON.stringify({
                      eventId: id, configured: Boolean(autonomousPushResult?.configured),
                      sent: Number(autonomousPushResult?.sent || 0),
                      failed: Number(autonomousPushResult?.failed || 0), alertId: autonomousAlertId
                    }));
                  }
                }
              }
            } else {
              console.error("Autonomous Power Ranking 70+ alert skipped: persistent history unavailable", id);
            }
          } catch (autonomousPowerRankingError) {
            if (autonomousPowerRankingError.code !== "AUTONOMOUS_SKIP") console.error("Autonomous Power Ranking alert failed:", autonomousPowerRankingError.message);
          }
        }
        const recentGoalEvidence = dangerousAvailable
          ? onTarget >= 1 && evidenceKinds >= 2 && dangerous >= 3
          : attacksAvailable && onTarget >= 1 && attacks >= 5;
        const sustainedGoalEvidence = dangerousAvailable
          ? totalOnTarget >= 4 && totalDangerous >= 20
          : attacksAvailable && totalOnTarget >= 4 && totalAttacks >= 60;
        // xG strengthens the candidate when available; missing xG never blocks evaluation.
        // Current-match SOT quality is supplemental, never a standalone trigger.
        // Use goals/SOT as a conservative live conversion indicator when the feed provides valid values.
        const homeGoalsLive = Number(match.homeScore);
        const awayGoalsLive = Number(match.awayScore);
        const goalsLiveAvailable = Number.isFinite(homeGoalsLive) && Number.isFinite(awayGoalsLive);
        const teamShotProfiles = teams.map((team, index) => {
          const teamGoals = goalsLiveAvailable ? (index === 0 ? homeGoalsLive : awayGoalsLive) : null;
          const teamOnTarget = Number(team.shotsOnTarget);
          return {
            onTarget: Number.isFinite(teamOnTarget) ? teamOnTarget : null,
            goals: teamGoals,
            conversionOnTarget: teamGoals != null && Number.isFinite(teamOnTarget) && teamOnTarget > 0
              ? Math.min(1, teamGoals / teamOnTarget) : null
          };
        });
        const liveConversionSupport = teamShotProfiles.reduce((sum, profile) => {
          if (profile.conversionOnTarget == null || profile.onTarget < 2) return sum;
          // Cap this bonus and require at least two SOT to reduce tiny-sample noise.
          return sum + Math.min(1, profile.conversionOnTarget * 1.5);
        }, 0);
        const shotQualitySupport = (current.shotsOnTargetInsideBox == null ? 0 : Math.min(2, current.shotsOnTargetInsideBox * 0.5)) + (current.bigChances == null ? 0 : Math.min(2, current.bigChances * 0.75));
        const basePoints = onTarget * 2 + Math.min(corners * 0.5, 2) + Math.min(attacks * 0.25, 3) + Math.min(dangerous * 0.75, 5) + xGSupport + xGTotalSupport + shotQualitySupport;
        const baseSustainedPoints = Math.min(totalOnTarget * 1.5, 9) + Math.min(totalCorners * 0.15, 2) + Math.min(totalDangerous * 0.05, 3) + (dangerousAvailable ? 0 : Math.min(totalAttacks * 0.025, 2)) + xGTotalSupport + shotQualitySupport;
        // Historical Dirty Sheet = percentage of recent completed matches in which a team conceded at least one goal.
        // Only fetch history for live-pressure candidates; unavailable history contributes zero, not invented data.
        const livePressureCandidate = scoreAvailable && ((recentGoalEvidence && basePoints + liveConversionSupport >= 5.5) || (sustainedGoalEvidence && baseSustainedPoints + liveConversionSupport >= 8));
        let dirtySheet = { support: 0, homeRate: null, awayRate: null, sample: 0 };
        if (livePressureCandidate) {
          try { dirtySheet = await getDirtySheetSupport(match.leagueCode, match.home, match.away); }
          catch (error) { console.warn("Optional Dirty Sheet support failed; AI triggers continue independently:", error.message); }
        }
        const dirtySheetSupport = Number(dirtySheet.support || 0);
        // Evaluate the exact Over line implied by the live score; one team's recent
        // league Over record can add support, but never blocks or triggers an alert.
        const liveGoalsForLine = Number(match.homeScore) + Number(match.awayScore);
        const supportingOverLine = Number.isFinite(liveGoalsForLine) ? Number((liveGoalsForLine + 0.5).toFixed(1)) : null;
        let historicalOver = { support: 0, homeRate: null, awayRate: null, homeSample: 0, awaySample: 0, line: supportingOverLine };
        if (livePressureCandidate && supportingOverLine != null) {
          try { historicalOver = await getHistoricalOverSupport(match.leagueCode, match.home, match.away, supportingOverLine); }
          catch (error) { console.warn("Optional historical Over support failed; AI triggers continue independently:", error.message); }
        }
        // Historical and conversion signals remain supporting context only.
        let preMatchSeason = { support: 0, homeRate: null, awayRate: null, homeSample: 0, awaySample: 0, season: null };
        if (livePressureCandidate && supportingOverLine != null) {
          try { preMatchSeason = await getPreMatchSeasonSupport(match.leagueCode, match.home, match.away, supportingOverLine); }
          catch (error) { console.warn("Optional pre-match season support failed; AI triggers continue independently:", error.message); }
        }
        // Historical context can adjust evidence ranking only; independent SOT/xG
        // trigger qualification below remains unchanged and history cannot create/veto alerts.
        const matchupEvidence = scorePreMatchMatchupContext(preMatchSeason.context);
        const supportingCriteriaScore = dirtySheetSupport + Number(historicalOver.support || 0) +
          Number(preMatchSeason.support || 0) + Number(matchupEvidence.score || 0) + liveConversionSupport;
        const points = basePoints + supportingCriteriaScore;
        const sustainedPoints = baseSustainedPoints + supportingCriteriaScore;
        // Standard AI windows: first half 1′–34′ and second half 46′–84′.
        // The independent cumulative 20+ SOT trigger has its own 1′–65′ window;
        // the separate 8+ combined-SOT trigger remains first-half-only through 34′.
        const aiMinute = parseLiveMinute(getMatchMinute(match));
        const eligibleMinute = isAiMinuteEligible(aiMinute, statusForEligibility);
        const firstHalfSotWindow = isFirstHalfSotMinute(aiMinute, statusForEligibility);
        // The 3+ SOT / 5m and 6+ SOT / 10m triggers are independent OR conditions
        // in both halves. Previously the shared rolling signal was calculated but
        // the first-half decision path admitted only the separate 8+ cumulative trigger.
        const firstHalfRecentSotQualifies = firstHalfSotWindow && recentSotQualifies;
        const firstHalfEightSotWindow = isFirstHalfEightSotMinute(aiMinute, statusForEligibility);
        const firstHalfEightSotQualifies = firstHalfEightSotWindow &&
          current.onTarget != null && Number(current.onTarget) >= 8;
        const cumulativeSotWindow = isCumulativeSotMinute(aiMinute, statusForEligibility);
        const combined20SotQualifies = cumulativeSotWindow && current.onTarget != null && Number(current.onTarget) >= 20;
        const cumulativeSotQualifies = combined20SotQualifies;
        // Every SOT-derived trigger must survive a second provider sample with
        // non-decreasing per-team cumulative SOT. This is separate from xG,
        // which remains an independent alternative trigger.
        // Confirm each SOT trigger against its own state. A sample qualifying one
        // trigger can never confirm, reset, or suppress another trigger.
        const sotTriggerConditions = [
          ["recent_sot_pressure", recentSotQualifies && (eligibleMinute || firstHalfSotWindow)],
          ["cumulative_20_sot", cumulativeSotQualifies],
          ["first_half_8_sot", firstHalfEightSotQualifies],
          ["man_advantage_pressure", (eligibleMinute || firstHalfSotWindow) && manAdvantagePressure]
        ];
        // Keep one fixture-wide provider-integrity guard in addition to per-trigger
        // confirmations. A provider correction must quarantine every SOT trigger,
        // including a trigger whose own confirmation state did not observe the regression.
        let providerSotIntegrity = { confirmed: false, reason: "provider_integrity_unchecked", regression: false };
        try {
          providerSotIntegrity = confirmSotSignal({
            stateMap: pushScanSotConfirmations,
            eventId: id,
            now,
            qualifies: true,
            cumulativeByTeam: current.sotByTeam
          });
        } catch (error) {
          providerSotIntegrity = { confirmed: false, reason: "provider_integrity_error", regression: false };
          console.error("Fixture-wide SOT provider integrity check failed closed:", JSON.stringify({ eventId: id, error: String(error.message || error).slice(0, 160) }));
        }
        const confirmedSotTriggerIds = [];
        const sotConfirmationReasons = {};
        const sotConfirmationRegressions = {};
        for (const [triggerId, triggerQualifies] of sotTriggerConditions) {
          try {
            const confirmation = confirmSotSignal({
              stateMap: pushScanSotConfirmations,
              eventId: sotTriggerConfirmationKey(id, triggerId),
              now,
              qualifies: Boolean(providerSotIntegrity.confirmed && triggerQualifies),
              cumulativeByTeam: current.sotByTeam
            });
            sotConfirmationReasons[triggerId] = confirmation.reason;
            sotConfirmationRegressions[triggerId] = confirmation.regression;
            if (confirmation.confirmed) confirmedSotTriggerIds.push(triggerId);
          } catch (error) {
            sotConfirmationReasons[triggerId] = "trigger_confirmation_error";
            sotConfirmationRegressions[triggerId] = false;
            console.error("SOT confirmation failed for one trigger only:", JSON.stringify({ eventId: id, triggerId, error: String(error.message || error).slice(0, 160) }));
          }
        }
        const sotSignalQualifies = sotTriggerConditions.some(([, qualifies]) => qualifies);
        const confirmedSotSignal = confirmedSotTriggerIds.length > 0;
        const qualifiedAiTriggers = buildIndependentAiTriggers({
          eligibleMinute,
          firstHalfSotWindow,
          cumulativeSotWindow,
          recentSotQualifies,
          cumulativeSotQualifies,
          firstHalfEightSotQualifies,
          manAdvantagePressure,
          xGQualifies,
          confirmedSotTriggerIds
        });
        const secondHalfAiQualifies = eligibleMinute && qualifiedAiTriggers.some(trigger => trigger.id !== "first_half_8_sot");
        const firstHalfSotAiQualifies = firstHalfSotWindow && qualifiedAiTriggers.some(trigger => trigger.id === "recent_sot_pressure" || trigger.id === "first_half_8_sot");
        const isAiGoal = scoreAvailable && qualifiedAiTriggers.length > 0;
        // Keep the first 16 general samples, but never omit an eligible 46′–84′ second-half match.
        // This makes the scanner diagnostics useful when late matches dominate feed ordering.
        if (eligibleMinute || firstHalfSotWindow || cumulativeSotWindow || aiSignalDiagnostics.length < 16) aiSignalDiagnostics.push({
          home: String(match.home || ""),
          away: String(match.away || ""),
          minute: Number.isFinite(aiMinute) ? aiMinute : null,
          status: String(match.statusText || match.status || match.status_text || ""),
          scoreAvailable,
          statsAvailable: Boolean(match.statsAvailable),
          sot5m: onTarget,
          sot10m: onTarget10m,
          sotCumulativeTotal: current.onTarget,
          sot5mBaselineAvailable: sotBaselineAvailable(match.trend?.window5m),
          sot10mBaselineAvailable: sotBaselineAvailable(match.trend?.window10m),
          sot5mBaselineAgeMinutes: sotBaselineAvailable(match.trend?.window5m) && Number.isFinite(Number(match.trend?.window5m?.sampleMinutes)) ? Number(match.trend.window5m.sampleMinutes) : null,
          sot10mBaselineAgeMinutes: sotBaselineAvailable(match.trend?.window10m) && Number.isFinite(Number(match.trend?.window10m?.sampleMinutes)) ? Number(match.trend.window10m.sampleMinutes) : null,
          sot5mValidation: sot5Validation,
          sot10mValidation: sot10Validation,
          xGHome: teamXGValues[0],
          xGAway: teamXGValues[1],
          recentSotQualifies,
          sotSignalQualifies,
          sotSignalConfirmed: confirmedSotSignal,
          sotSignalConfirmationReason: sotConfirmationReasons,
          sotProviderRegression: sotConfirmationRegressions,
          fixtureSotProviderIntegrity: { confirmed: providerSotIntegrity.confirmed, reason: providerSotIntegrity.reason, regression: providerSotIntegrity.regression },
          firstHalfSotWindow,
          firstHalfRecentSotQualifies,
          firstHalfEightSotQualifies,
          xGQualifies,
          combined20SotQualifies,
          cumulativeSotQualifies,
          manAdvantagePressure,
          redCardsByTeam: current.redCardsByTeam,
          redCardCountsKnown,
          redCardSideIndex,
          redCardRecent: Boolean(redCardRecent),
          redCardAgeSeconds: Number.isFinite(redCardAge) ? Math.round(redCardAge / 1000) : null,
          redCardIncidentMinutes: current.redCardIncidents.map(incident => incident.minute),
          manAdvantageSot5,
          manAdvantageSot10,
          manAdvantageDanger5,
          manAdvantageDanger10,
          dangerousAttacks5,
          dangerousAttacks10,
          eligibleMinute,
          qualifies: isAiGoal,
          qualifiedTriggerIds: qualifiedAiTriggers.map(trigger => trigger.id),
          rejection: !scoreAvailable ? "score_missing" : qualifiedAiTriggers.length ? "qualified_independent_triggers" : sotSignalQualifies && !confirmedSotSignal ? "awaiting_independent_sot_confirmation" : !eligibleMinute && !firstHalfSotWindow && !cumulativeSotWindow ? "minute_outside_approved_ai_window" : "no_independent_trigger_qualified"
        });
        const isVip = false; // VIP alerts are selected manually from HI ACTIVITY in the frontend.
        const levels = isAiGoal ? qualifiedAiTriggers.map(trigger => ({ level: "AI", triggerId: trigger.id })) : [];
        if (isAiGoal) strongSignals++;
        // Dispatch each qualifying AI trigger independently; no trigger shares another's cap or cooldown.
        for (const { level, triggerId } of levels) {
          try {
          // Final fail-closed guard immediately before any AI push work.
          // Do not rely only on the earlier candidate calculation: the exact displayed
          // minute is checked again at dispatch so stale/mismatched clock fields cannot
          // send an alert after the agreed window.
          const dispatchMinute = parseLiveMinute(getMatchMinute(match));
          const dispatchMinuteAllowed = Number.isFinite(dispatchMinute) &&
            ((dispatchMinute >= 1 && dispatchMinute <= 34) || (dispatchMinute >= 46 && dispatchMinute <= 84));
          if (level === "AI" && !dispatchMinuteAllowed) {
            console.warn("[AI push blocked: minute outside protocol window]", JSON.stringify({
              eventId: String(match.eventId),
              minute: getMatchMinute(match),
              parsedMinute: Number.isFinite(dispatchMinute) ? dispatchMinute : null,
              status: String(match.statusText || match.status || match.status_text || "")
            }));
            continue;
          }
          // Prefer a verified, active quote for the exact score-derived line and period.
          // If the provider has no licensed live-bookmaker coverage, keep the qualified
          // pressure signal but label the missing price explicitly; never invent odds.
          let verifiedOdds = null;
          // Compare the stats-feed score with the freshest joined scoreboard before
          // issuing a market. If the sources disagree, skip this scan rather than
          // sending a stale Over line after the target may already have been reached.
          const scoreValueForAlert = value => {
            if (value === null || value === undefined || value === "") return null;
            const n = Number(value);
            return Number.isFinite(n) ? n : null;
          };
          const scoreEventForAlert = scoreboardEvents.find(event => String(event.id || "") === id);
          const competitorsForAlert = scoreEventForAlert?.competitions?.[0]?.competitors || [];
          const homeCompetitorForAlert = competitorsForAlert.find(team => team.homeAway === "home") || competitorsForAlert[0];
          const awayCompetitorForAlert = competitorsForAlert.find(team => team.homeAway === "away") || competitorsForAlert[1];
          const statsHomeScore = scoreValueForAlert(match.homeScore);
          const statsAwayScore = scoreValueForAlert(match.awayScore);
          const boardHomeScore = scoreValueForAlert(homeCompetitorForAlert?.score);
          const boardAwayScore = scoreValueForAlert(awayCompetitorForAlert?.score);
          if (statsHomeScore !== null && statsAwayScore !== null &&
              boardHomeScore !== null && boardAwayScore !== null &&
              (statsHomeScore !== boardHomeScore || statsAwayScore !== boardAwayScore)) {
            console.info("AI alert skipped: live score sources disagree", JSON.stringify({
              eventId: id, match: match.home + " – " + match.away,
              statsScore: statsHomeScore + "-" + statsAwayScore,
              scoreboardScore: boardHomeScore + "-" + boardAwayScore
            }));
            continue;
          }
          const currentHomeScore = statsHomeScore ?? boardHomeScore;
          const currentAwayScore = statsAwayScore ?? boardAwayScore;
          if (currentHomeScore === null || currentAwayScore === null) continue;
          const currentGoalsForMarketCheck = currentHomeScore + currentAwayScore;
          // Query real live Over odds for the exact score-derived line and period.
          // If no trustworthy quote is available, keep odds unknown rather than inventing a price.
          const targetOverLine = Number((currentGoalsForMarketCheck + 0.5).toFixed(1));
          const oddsMinute = parseLiveMinute(getMatchMinute(match));
          const oddsStatus = String(match.statusText || match.status || match.status_text || "").toLowerCase();
          // At HT the first-half market has ended; use the full-match market for the second-half remainder.
          const isHalfTime = /\bht\b|half.?time|halftime|ανάπαυλα/.test(oddsStatus) ||
            String(getMatchMinute(match) || "").trim().toLowerCase() === "ht";
          const oddsPeriod = (Number.isFinite(oddsMinute) && oddsMinute > 45) ||
            /second half|2nd half|2ο ημίχρονο/.test(oddsStatus) || isHalfTime
            ? "second_half" : "first_half";
          if (oddsPeriod === "first_half") firstHalfOddsChecks++;
          try {
            verifiedOdds = await getVerifiedOver(match, targetOverLine, oddsPeriod);
            if (verifiedOdds && Number.isFinite(Number(verifiedOdds.price)) && Number(verifiedOdds.price) > 1) oddsVerifiedCount++;
            else oddsMissingCount++;
          } catch (oddsError) {
            oddsErrors++;
            oddsMissingCount++;
            console.warn("Verified live odds lookup failed:", String(oddsError.message || oddsError).slice(0, 180));
          }
          const hasOddsQuote = Boolean(verifiedOdds);
          const validOddsQuote = hasOddsQuote &&
            Number.isFinite(Number(verifiedOdds.price)) && Number(verifiedOdds.price) > 1 &&
            Number.isFinite(Number(verifiedOdds.line)) &&
            Math.abs(Number(verifiedOdds.line) - targetOverLine) <= 0.001;
          if (hasOddsQuote && !validOddsQuote) {
            // Odds are display context, never a trigger gate. Discard only the bad quote;
            // keep this independently qualified AI trigger eligible for dispatch.
            console.info("AI alert quote discarded without suppressing trigger", JSON.stringify({
              eventId: id, triggerId, match: (match.home || "") + " – " + (match.away || ""),
              period: oddsPeriod, targetLine: targetOverLine,
              verifiedPrice: verifiedOdds?.price ?? null,
              reason: "invalid_or_mismatched_market"
            }));
            verifiedOdds = null;
          }
          const cooldownKey = id + ":" + level + ":" + triggerId;
          const alertHalf = oddsPeriod === "second_half" ? "second_half" : "first_half";
          const perHalfCountKey = id + ":" + alertHalf + ":" + triggerId;
          if ((alertCountsByMatchHalf.get(perHalfCountKey) || 0) >= 4) {
            console.info("AI trigger alert skipped: its own per-half limit reached", JSON.stringify({ eventId: id, triggerId, half: alertHalf, limit: 4 }));
            continue;
          }
          const lastAlert = pushScanLastAlert.get(cooldownKey);
          if (lastAlert && now - Number(lastAlert.at || 0) < 8 * 60 * 1000) {
            const onTargetSinceLast = current.onTarget != null && lastAlert.onTarget != null ? Number(current.onTarget) - Number(lastAlert.onTarget) : 0;
            const cornersSinceLast = current.corners != null && lastAlert.corners != null ? Number(current.corners) - Number(lastAlert.corners) : 0;
            const xGSinceLast = current.xG != null && lastAlert.xG != null ? Number(current.xG) - Number(lastAlert.xG) : 0;
            const oddsImproved = Boolean(verifiedOdds && Number.isFinite(Number(verifiedOdds.price)) && Number(verifiedOdds.price) >= Number(lastAlert.price || 0) + 0.05);
            // Re-alert only when the match adds new SOT/xG evidence.
            if (onTargetSinceLast < 1 && cornersSinceLast < 2 && xGSinceLast < 0.2 && !oddsImproved) continue;
          }
          const reason = [
            triggerId,
            onTarget ? onTarget + " νέα σουτ στην εστία στο 5λεπτο" : "",
            onTarget10m >= 6 ? onTarget10m + " σουτ στην εστία στα τελευταία 10′" : "",
            corners ? corners + " νέα κόρνερ" : "",
            totalXG != null && Number.isFinite(totalXG) ? "xG " + totalXG.toFixed(2) : "",
            attacks ? attacks + " νέες επιθέσεις" : "",
            dangerous ? dangerous + " νέες επικίνδυνες επιθέσεις" : "",
            current.shotsOnTargetInsideBox != null ? current.shotsOnTargetInsideBox + " σουτ εντός εστίας από την περιοχή" : "",
            current.bigChances != null ? current.bigChances + " μεγάλες ευκαιρίες" : "",
            cumulativeSotQualifies ? "20+ συνολικά SOT από το 1′ έως και το 65′" : "",
            manAdvantagePressure ? "MAN ADVANTAGE PRESSURE (κόκκινη κάρτα + 4+ SOT, 2+/10′, 1+/5′, 10+/3+ επικίνδυνες επιθέσεις)" : "",
            dirtySheetSupport > 0 ? "Dirty Sheet +" + dirtySheetSupport.toFixed(1) : "",
            historicalOver.support > 0 ? "Ιστορικό Over " + supportingOverLine + " +" + Number(historicalOver.support).toFixed(1) : "",
            preMatchSeason.context?.home?.goalsForAvg != null ? "Home GF/GA " + preMatchSeason.context.home.goalsForAvg.toFixed(2) + "/" + (preMatchSeason.context.home.goalsAgainstAvg == null ? "—" : preMatchSeason.context.home.goalsAgainstAvg.toFixed(2)) : "",
            preMatchSeason.context?.away?.goalsForAvg != null ? "Away GF/GA " + preMatchSeason.context.away.goalsForAvg.toFixed(2) + "/" + (preMatchSeason.context.away.goalsAgainstAvg == null ? "—" : preMatchSeason.context.away.goalsAgainstAvg.toFixed(2)) : "",
            preMatchSeason.context?.home?.cleanSheetRate != null ? "Home clean sheets " + Math.round(preMatchSeason.context.home.cleanSheetRate * 100) + "%" : "",
            preMatchSeason.context?.away?.cleanSheetRate != null ? "Away clean sheets " + Math.round(preMatchSeason.context.away.cleanSheetRate * 100) + "%" : "",
            preMatchSeason.context?.expectedGoals?.total != null ? "Season goal estimate " + preMatchSeason.context.expectedGoals.total.toFixed(2) + " (heuristic)" : "",
            preMatchSeason.context?.headToHead?.available ? "H2H " + preMatchSeason.context.headToHead.sample + " αγώνες" : "",
            ...matchupEvidence.reasons,
            liveConversionSupport > 0 ? "Αποτελεσματικότητα SOT +" + liveConversionSupport.toFixed(1) : ""
          ].filter(Boolean).join(" · ");
          // Store a price only when the exact active market quote was verified.
          const hasVerifiedOdds = Boolean(verifiedOdds && Number.isFinite(Number(verifiedOdds.price)) && Number(verifiedOdds.price) > 1 && Number.isFinite(Number(verifiedOdds.line)) && Math.abs(Number(verifiedOdds.line) - targetOverLine) <= 0.001);
          // Reuse the same validated score snapshot for the alert line and history.
          const overLine = targetOverLine.toFixed(1);
          const alertTitle = level === "VIP" ? "GoalMatrix · ◆ VIP ALERT" : "GoalMatrix · AI ALERT";
          const notificationMinute = parseLiveMinute(getMatchMinute(match));
          const minutePrefix = Number.isFinite(notificationMinute) ? notificationMinute + "′ " : "";
          const marketLabel = oddsPeriod === "second_half" ? "Τελικό σύνολο Over " : "1ο ημίχ. Over ";
          const priceSuffix = hasVerifiedOdds
            ? " @" + Number(verifiedOdds.price).toFixed(2)
            : " (χωρίς επιβεβαιωμένη απόδοση)";
          const activatedSotRule = onTarget >= 3 ? "SOT 3+/5′" : onTarget10m >= 6 ? "SOT 6+/10′" : "SOT signal";
          const alertBody = minutePrefix + (match.home || "Γηπεδούχος") + " – " + (match.away || "Φιλοξενούμενος") + ", " + marketLabel + overLine + " · " + String(match.country || match.countryName || match.league || match.competition || "Live");
          const volatileAlertId = "push:" + id + ":" + level + ":" + triggerId + ":" + now;
          saveVolatileRecord(volatileAlertHistory, volatileAlertId, {
            alertId: volatileAlertId, source: "server-push", eventId: id, level, alertType: triggerId, triggerIds: [triggerId], createdAt: now,
            home: match.home || match.homeTeam || "", away: match.away || match.awayTeam || "",
            league: match.league || match.competition || "", country: match.country || match.countryName || null, minute: formatPushMinute(match),
            market: "Over " + overLine, odds: hasVerifiedOdds ? verifiedOdds.price : null,
            bookmaker: hasVerifiedOdds ? verifiedOdds.bookmaker : null,
            periodAtSignal: oddsPeriod, reason, outcome: "εκκρεμεί", betOutcome: "pending",
            evaluationRule: "end_of_relevant_half",
            ...(currentHomeScore != null && currentAwayScore != null ? { startScore: Number(currentHomeScore) + Number(currentAwayScore), startHomeScore: Number(currentHomeScore), startAwayScore: Number(currentAwayScore) } : {}),
            statsAtSignal: { onTarget, onTarget10m, totalOnTarget: reportedTotalOnTarget, manAdvantagePressure, redCardTeam: redCardInfo?.team || null, advantagedTeam: redCardInfo?.advantagedTeam || null, manAdvantageSot5, manAdvantageSot10, manAdvantageDanger5, manAdvantageDanger10, sotPressure5, sotPressure10, dangerousAttacks5, dangerousAttacks10, corners, attacks, dangerous, preMatchHistory: preMatchSeason.context || null, ...(totalXG != null ? { xG: totalXG } : {}) }
          }, ["betOutcome", "outcome", "betSettlementLabel", "betFinalScore", "betSettledAt", "evaluatedAt", "evaluationRule"]);
          // Persist every protocol-qualified AI alert independently of push delivery.
          // Push subscriptions are optional; an empty subscriber list must not hide alerts in-app.
          {
            alertCountsByMatchHalf.set(perHalfCountKey, (alertCountsByMatchHalf.get(perHalfCountKey) || 0) + 1);
            pushScanLastAlert.set(cooldownKey, {
              at: now,
              onTarget: current.onTarget,
              corners: current.corners,
              xG: current.xG,
              price: hasVerifiedOdds ? Number(verifiedOdds.price) : null
            });
            // Persist the server-generated AI alert, whether or not any browser push subscriber exists.
            // This record is also the source of truth for later outcome evaluation.
            try {
              if (await ensureAlertHistoryDb()) {
                const alertId = "push:" + id + ":" + level + ":" + triggerId + ":" + now;
                const scoreValue = value => {
                  const n = Number(value);
                  return value !== null && value !== undefined && value !== "" && Number.isFinite(n) ? n : null;
                };
                const scoreEvent = scoreboardEvents.find(event => String(event.id || "") === id);
                const competitors = scoreEvent?.competitions?.[0]?.competitors || [];
                const homeCompetitor = competitors.find(team => team.homeAway === "home") || competitors[0];
                const awayCompetitor = competitors.find(team => team.homeAway === "away") || competitors[1];
                const homeScore = currentHomeScore;
                const awayScore = currentAwayScore;
                const rawMinute = String(formatPushMinute(match));
                const minuteMatch = rawMinute.match(/(\d{1,3})(?:\s*\+\s*\d{1,2})?/);
                const minuteNumber = minuteMatch ? Number(minuteMatch[1]) : null;
                const statusDetail = String(match.statusText || match.status || scoreEvent?.competitions?.[0]?.status?.type?.detail || scoreEvent?.status?.type?.detail || "").toLowerCase();
                const statusClock = String(match.minute || scoreEvent?.competitions?.[0]?.status?.displayClock || scoreEvent?.status?.displayClock || "");
                const halfTime = /half.?time|halftime|ημίχρονο/.test(statusDetail);
                const secondHalf = /second half|2nd half|2ο ημίχρονο/.test(statusDetail) || (minuteNumber !== null && minuteNumber > 45) || /second half|2nd half/i.test(statusClock);
                const alertRecord = {
                  alertId, source: "server-push", eventId: id, level,
                  createdAt: now, home: homeCompetitor?.team?.displayName || match.home || match.homeTeam || "",
                  away: awayCompetitor?.team?.displayName || match.away || match.awayTeam || "",
                  league: scoreEvent?.competitions?.[0]?.name || match.league || match.competition || "",
                  country: match.country || match.countryName || scoreEvent?.competitions?.[0]?.country?.name || scoreEvent?.leagues?.[0]?.name || null,
                  minute: rawMinute, minuteNumber,
                  market: "Over " + overLine,
                  odds: hasVerifiedOdds ? verifiedOdds.price : null,
                  bookmaker: hasVerifiedOdds ? verifiedOdds.bookmaker : null,
                  alertType: triggerId,
                  ...(hasVerifiedOdds ? { oddsVerifiedAt: new Date(now).toISOString() } : { oddsVerifiedAt: null }),
                  periodAtSignal: halfTime ? "halftime" : secondHalf ? "second_half" : "first_half",
                  reason, outcome: "εκκρεμεί", evaluationRule: "end_of_relevant_half",
                  ...(homeScore !== null && awayScore !== null ? { startScore: homeScore + awayScore, startHomeScore: homeScore, startAwayScore: awayScore } : {}),
                  triggerIds: [triggerId],
                  supportSignalIds: [
                    ...(Array.isArray(dangerousAttacks5) && dangerousAttacks5.some(value => value != null && value >= 3) ||
                       Array.isArray(dangerousAttacks10) && dangerousAttacks10.some(value => value != null && value >= 10)
                      ? ["dangerous_attacks_pressure"] : [])
                  ],
                  statsAtSignal: { onTarget, onTarget10m, totalOnTarget: reportedTotalOnTarget, xGQualifies, recentSotQualifies, cumulativeSotQualifies, manAdvantagePressure, manAdvantageSot5, manAdvantageSot10, manAdvantageDanger5, manAdvantageDanger10, dangerousAttacks5, dangerousAttacks10, teamShotProfiles, liveConversionSupport, ...(current.shotsOnTargetInsideBox != null ? { shotsOnTargetInsideBox: current.shotsOnTargetInsideBox } : {}), ...(current.bigChances != null ? { bigChances: current.bigChances } : {}), corners, attacks, dangerous, ...(totalXG != null && Number.isFinite(totalXG) ? { xG: totalXG } : {}), ...(xGDelta != null ? { xGDelta } : {}), dirtySheetSupport, dirtySheetHomeRate: dirtySheet.homeRate, dirtySheetAwayRate: dirtySheet.awayRate, dirtySheetSample: dirtySheet.sample, historicalOverLine: historicalOver.line, historicalOverSupport: historicalOver.support, historicalOverHomeRate: historicalOver.homeRate, historicalOverAwayRate: historicalOver.awayRate, historicalOverHomeSample: historicalOver.homeSample, historicalOverAwaySample: historicalOver.awaySample, preMatchHistory: preMatchSeason.context || null, preMatchHistoryScore: matchupEvidence.score, preMatchHistoryReasons: matchupEvidence.reasons, supportingCriteriaScore, evidenceKinds, points }
                };
                await analyticsPool.query(
                  "INSERT INTO alert_history(alert_id,event_id,level,created_at,payload,updated_at) VALUES($1,$2,$3,to_timestamp($4/1000.0),$5::jsonb,NOW()) ON CONFLICT(alert_id) DO NOTHING",
                  [alertId, id, level, now, JSON.stringify(alertRecord)]
                );
                console.log("AI alert history saved independently of push delivery:", JSON.stringify({ alertId, eventId: id, level, alertType: alertRecord.alertType || "verified_odds" }));
              } else {
                console.error("Qualified AI alert could not be saved because persistent history database is unavailable:", id);
              }
            } catch (historyError) {
              console.error("Qualified AI alert history save failed:", historyError.message);
            }
          }
          try {
            const pushResult = await sendPushToSubscribers({
              title: alertTitle,
              body: alertBody.slice(0, 240),
              tag: "goal-pulse-bg-" + level.toLowerCase() + "-" + id + "-" + triggerId,
              url: "/",
              matchContext: { league: match.league || match.competition || "", country: match.country || match.countryName || null, home: match.home || match.homeTeam || "", away: match.away || match.awayTeam || "", minute: formatPushMinute(match), score: { home: currentHomeScore, away: currentAwayScore } }
            });
            sent += Number(pushResult?.sent || 0);
          } catch (pushError) {
            console.warn("AI alert push delivery failed; in-app alert remains saved:", pushError.message);
          }
          candidates++;
          } catch (triggerDispatchError) {
            console.error("Independent AI trigger dispatch failed:", JSON.stringify({ eventId: id, triggerId, error: String(triggerDispatchError.message || triggerDispatchError).slice(0, 180) }));
            continue;
          }
        }
      }
      // Each map value is an array of snapshots; inspect the newest snapshot when pruning stale matches.
      for (const [id, snapshots] of pushScanSnapshots) {
        const latest = Array.isArray(snapshots) && snapshots.length ? snapshots[snapshots.length - 1] : null;
        if (!latest || now - latest.at > 15 * 60 * 1000) {
          pushScanSnapshots.delete(id);
          pushScanSotConfirmations.delete(String(id));
          for (const confirmationKey of pushScanSotConfirmations.keys()) {
            if (confirmationKey.startsWith(String(id) + "::")) pushScanSotConfirmations.delete(confirmationKey);
          }
          pushScanRedCardSince.delete(id);
          pushScanPowerRankingAlerts.delete(id);
          pushScanAutonomousPowerRankingAlerts.delete(id);
          for (const hunterKey of pushScanPressureHunterAlerts) if (hunterKey.startsWith(id + ":")) pushScanPressureHunterAlerts.delete(hunterKey);
        }
      }
      const liveMatches = Number(metrics.totalLive || 0);
      const statsMatches = (metrics.matches || []).filter(match => match.statsAvailable).length;
      let subscribers = pushSubscriptions.size;
      if (await ensurePushDb()) {
        try {
          const subscriberResult = await analyticsPool.query("SELECT COUNT(*)::int AS count FROM push_subscriptions");
          subscribers = subscriberResult.rows[0].count;
        } catch {}
      }
      const liveMatchSamples = (metrics.matches || []).filter(match => match.statsAvailable).slice(0, 5).map(match => ({ home: match.home || "", away: match.away || "", minute: match.minute ?? match.elapsed ?? match.liveMinute ?? match.live_minute ?? match.time?.elapsed ?? match.time?.minute ?? null, status: String(match.statusText || match.status || match.status_text || ""), homeScore: match.homeScore ?? null, awayScore: match.awayScore ?? null }));
      // Read-only AI scan funnel: aggregate the existing per-match diagnostics without changing eligibility or dispatch.
      const aiFunnel = (() => {
        try {
          return aiSignalDiagnostics.reduce((funnel, sample) => {
            funnel.samples++;
            if (sample.statsAvailable) funnel.statsAvailable++;
            if (sample.scoreAvailable) funnel.scoreAvailable++;
            if (sample.qualifies) funnel.qualified++;
            const reason = String(sample.rejection || "not_reported");
            funnel.rejections[reason] = (funnel.rejections[reason] || 0) + 1;
            for (const triggerId of Array.isArray(sample.qualifiedTriggerIds) ? sample.qualifiedTriggerIds : []) funnel.triggerMatches[triggerId] = (funnel.triggerMatches[triggerId] || 0) + 1;
            return funnel;
          }, { samples: 0, statsAvailable: 0, scoreAvailable: 0, qualified: 0, rejections: {}, triggerMatches: {} });
        } catch (error) {
          console.warn("AI scan funnel diagnostics unavailable:", String(error.message || error).slice(0, 160));
          return { error: "funnel_unavailable" };
        }
      })();
      return send(res, 200, { ok: true, liveMatches, statsMatches, checked, candidates, deliveries: sent, subscribers, date, pushConfigured: Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY), diagnostics: { oddsProviderConfigured: Boolean(getOddsPapiApiKey()), powerRankingAlerts, scoreboardJoinedMatches, scoreboardJoinSamples, liveMatchSamples, aiFunnel, statsDiagnostics: (metrics.matches || []).filter(match => match.statsAvailable).slice(0, 8).map(match => ({ home: match.home || "", away: match.away || "", minute: getMatchMinute(match), statsSource: match.statsSource || "unknown", statsAvailable: Boolean(match.statsAvailable), teams: (match.teams || []).map(team => ({ team: team.team || "", shotsOnTarget: team.shotsOnTarget ?? null, xG: team.xG ?? null })) })),  statsMissingSOT: (metrics.matches || []).filter(match => match.statsAvailable && (!Array.isArray(match.teams) || match.teams.length < 2 || match.teams.some(team => team.shotsOnTarget == null))).length, secondHalfEligible, strongSignals, aiSignalDiagnostics, firstHalfOddsChecks, oddsVerified: oddsVerifiedCount, oddsMissing: oddsMissingCount, oddsErrors } });
    } catch (error) {
      console.error("Background push scan failed:", error.message);
      return send(res, 503, { error: "Background scan failed", detail: error.message });
    } finally {
      pushScanInFlight = false;
    }
  }

  if (url.pathname === "/api/health") {
    let databaseConnected = false;
    if (analyticsPool) {
      try { await analyticsPool.query("SELECT 1"); databaseConnected = true; }
      catch (error) { console.error("Health check database query failed:", error.code || error.message); }
    }
    return send(res, databaseConnected ? 200 : 503, {
      ok: databaseConnected,
      pitchApiConfigured: Boolean(process.env.PITCH_API_KEY),
      persistentAnalyticsConfigured: Boolean(analyticsPool),
      databaseConnected,
      pushConfigured: Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY),
      oddsProviderConfigured: Boolean(getOddsPapiApiKey()),
      oddsPapiKeyConfigured: Boolean(getOddsPapiApiKey()),
      pushScannerEnabled: Boolean(PUSH_SCAN_TOKEN && process.env.PUSH_SCAN_INTERVAL_ENABLED !== "false")
    });
  }

  if (url.pathname === "/api/league-standings" && req.method === "GET") {
    const league = String(url.searchParams.get("league") || "");
    const season = Math.round(Number(url.searchParams.get("season") || new Date().getUTCFullYear()));
    if (!SCOREBOARD_LEAGUES.includes(league)) return send(res, 400, { error: "Unsupported league", standings: [] });
    if (!Number.isInteger(season) || season < 2000 || season > new Date().getUTCFullYear() + 1) return send(res, 400, { error: "Invalid season", standings: [] });
    const key = "league-standings:" + league + ":" + season;
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return send(res, 200, cached.body);
    try {
      const response = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(league) + "/standings?season=" + season, {
        headers: ESPN_HEADERS,
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error("Standings provider unavailable");
      const body = await response.json();
      const allGroups = [];
      const walk = node => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node.entries)) allGroups.push({ name: node.name || node.abbreviation || "", entries: node.entries });
        if (Array.isArray(node.children)) node.children.forEach(walk);
        if (node.standings && typeof node.standings === "object") walk(node.standings);
        if (Array.isArray(node.groups)) node.groups.forEach(walk);
      };
      walk(body);
      const getStat = (entry, names) => {
        const stats = Array.isArray(entry.stats) ? entry.stats : [];
        const item = stats.find(stat => names.includes(String(stat.name || "").toLowerCase()) || names.includes(String(stat.abbreviation || "").toLowerCase()));
        return item ? (item.value ?? item.displayValue ?? null) : null;
      };
      const standings = allGroups.flatMap(group => group.entries.map(entry => {
        const team = entry.team || {};
        const rank = getStat(entry, ["rank", "playoffseed", "seed"]);
        return {
          group: group.name,
          rank: rank == null ? null : Number(rank),
          team: team.displayName || team.name || "—",
          played: getStat(entry, ["gamesplayed", "played", "gp"]),
          wins: getStat(entry, ["wins", "w"]),
          draws: getStat(entry, ["ties", "draws", "d"]),
          losses: getStat(entry, ["losses", "l"]),
          goalsFor: getStat(entry, ["pointsfor", "goalsfor", "gf"]),
          goalsAgainst: getStat(entry, ["pointsagainst", "goalsagainst", "ga"]),
          goalDiff: getStat(entry, ["pointdifferential", "goaldifference", "gd"]),
          points: getStat(entry, ["points", "pts"]),
          form: getStat(entry, ["form", "streak"])
        };
      })).filter(item => item.team && item.team !== "—");
      const result = { league, season, standings, fetchedAt: new Date().toISOString() };
      cache.set(key, { at: Date.now(), body: result });
      return send(res, 200, result);
    } catch (error) {
      return send(res, 502, { error: "Standings temporarily unavailable", standings: [] });
    }
  }

  if (url.pathname === "/api/competition-fixtures" && req.method === "GET") {
    const league = String(url.searchParams.get("league") || "");
    const startRaw = String(url.searchParams.get("start") || "");
    const endRaw = String(url.searchParams.get("end") || "");
    const validDate = value => {
      if (!/^\d{8}$/.test(value)) return false;
      const year = Number(value.slice(0,4)), month = Number(value.slice(4,6)), day = Number(value.slice(6,8));
      const parsed = new Date(Date.UTC(year, month - 1, day));
      return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
    };
    if (!SCOREBOARD_LEAGUES.includes(league)) return send(res, 400, { error: "Unsupported league", matches: [] });
    if (!validDate(startRaw) || !validDate(endRaw)) return send(res, 400, { error: "start and end must be YYYYMMDD", matches: [] });
    const startDate = new Date(Date.UTC(Number(startRaw.slice(0,4)),Number(startRaw.slice(4,6))-1,Number(startRaw.slice(6,8))));
    const endDate = new Date(Date.UTC(Number(endRaw.slice(0,4)),Number(endRaw.slice(4,6))-1,Number(endRaw.slice(6,8))));
    const days = Math.round((endDate-startDate)/86400000);
    if (days < 0 || days > 31) return send(res, 400, { error: "Date range must be within 32 days", matches: [] });
    try {
      const pitchLeague = process.env.PITCH_API_KEY ? await findPitchLeague(league) : null;
      if (pitchLeague && pitchLeague.id) {
        const seasonYear = Number(startRaw.slice(0,4));
        const pitchSeason = pitchSeasonForCode(league, seasonYear, pitchLeague.seasons);
        const pitchData = await pitchGet("/v1/leagues/" + encodeURIComponent(pitchLeague.id) + "/matches?season=" + encodeURIComponent(pitchSeason) + "&status=all");
        const sourceMatches = pitchData?.data?.matches || [];
        if (sourceMatches.length) {
          const matches = sourceMatches.map(event => {
            const status = String(event.status || "").toLowerCase();
            const state = /finished|full.?time|ft/.test(status) ? "post" : /live|in.?play|half.?time|paused/.test(status) ? "in" : "pre";
            const hs = event.score_home == null ? null : Number(event.score_home);
            const as = event.score_away == null ? null : Number(event.score_away);
            return { id:String(event.id||""), leagueCode:league, league:pitchLeague.name, state, clock:event.minute!=null?String(event.minute)+"'":(event.status||""), date:event.time_utc||event.date||"", home:{name:event.home_team?.name||"Home",teamId:String(event.home_team?.id||""),score:Number.isFinite(hs)?hs:null}, away:{name:event.away_team?.name||"Away",teamId:String(event.away_team?.id||""),score:Number.isFinite(as)?as:null} };
          }).filter(match => {
            const day = String(match.date||"").slice(0,10).replace(/-/g,"");
            return day >= startRaw && day <= endRaw && match.id && match.home.name !== "Home" && match.away.name !== "Away";
          }).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
          if (matches.length) return send(res, 200, { league, start:startRaw, end:endRaw, matches, fetchedAt:new Date().toISOString(), source:"PitchAPI" });
        }
      }
    } catch (providerError) {
      console.error("PitchAPI competition fixtures fallback:", league, providerError.message);
    }
    const key = "competition-fixtures:" + league + ":" + startRaw + ":" + endRaw;
    const cached = cache.get(key);
    if (cached && Date.now()-cached.at < 5*60*1000) return send(res, 200, cached.body);
    try {
      const response = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(league) + "/scoreboard?limit=1000&dates=" + startRaw + "-" + endRaw, {
        headers: ESPN_HEADERS, signal: AbortSignal.timeout(18000)
      });
      if (!response.ok) throw new Error("Fixtures provider unavailable");
      const body = await response.json();
      const matches = (Array.isArray(body.events) ? body.events : []).map(event => {
        const competition = (event.competitions || [])[0] || {};
        const teams = competition.competitors || [];
        const home = teams.find(team => team.homeAway === "home") || teams[0] || {};
        const away = teams.find(team => team.homeAway === "away") || teams[1] || {};
        const status = (competition.status && competition.status.type) || (event.status && event.status.type) || {};
        const hs = home.score == null ? null : Number(home.score);
        const as = away.score == null ? null : Number(away.score);
        return {
          id: String(event.id || ""), leagueCode: league, league: event.league && event.league.name || league,
          state: status.state || "pre", clock: status.shortDetail || status.detail || "",
          date: event.date || "", home: { name: home.team && (home.team.displayName || home.team.name) || "Home", teamId: String(home.team?.id || ""), score: Number.isFinite(hs) ? hs : null },
          away: { name: away.team && (away.team.displayName || away.team.name) || "Away", teamId: String(away.team?.id || ""), score: Number.isFinite(as) ? as : null }
        };
      }).filter(match => match.id && match.home.name !== "Home" && match.away.name !== "Away")
        .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
      const result = { league, start: startRaw, end: endRaw, matches, fetchedAt: new Date().toISOString() };
      cache.set(key, { at: Date.now(), body: result });
      return send(res, 200, result);
    } catch (error) {
      return send(res, 502, { error: "Competition fixtures temporarily unavailable", matches: [] });
    }
  }

  if (url.pathname === "/api/competition-history" && req.method === "GET") {
    const league = String(url.searchParams.get("league") || "");
    const seasonRaw = Number(url.searchParams.get("season") || new Date().getUTCFullYear());
    const season = Math.round(seasonRaw);
    if (!isHistoryLeagueSupported(league, SCOREBOARD_LEAGUES, { allowExternal: Boolean(process.env.PITCH_API_KEY) })) return send(res, 400, { error: "Invalid or unsupported competition code", matches: [] });
    if (!Number.isInteger(season) || season < 2000 || season > new Date().getUTCFullYear() + 1) return send(res, 400, { error: "Invalid season", matches: [] });
    const historyKey = "competition-history:" + league + ":" + season;
    const isDynamicPitchLeague = /^pitch\.[a-z0-9_-]+$/i.test(league);

    // Reuse verified history before contacting providers. A complete PostgreSQL
    // snapshot fetched within the 24-hour freshness window remains valid evidence
    // and avoids repeated full-season requests timing out.
    const memoryHistory = cache.get(historyKey);
    if (memoryHistory && memoryHistory.body && Array.isArray(memoryHistory.body.matches) && Date.now() - memoryHistory.at < 30 * 60 * 1000) {
      return send(res, 200, memoryHistory.body);
    }
    let persistedHistory = null;
    try {
      persistedHistory = await competitionHistoryStore.load(league, season);
      if (persistedHistory && persistedHistory.body && Array.isArray(persistedHistory.body.matches) && persistedHistory.body.matches.length > 0 && persistedHistory.body.partial !== true) {
        const persistedAt = Date.parse(persistedHistory.fetchedAt || persistedHistory.body.fetchedAt || "");
        const ageMs = Date.now() - persistedAt;
        if (Number.isFinite(persistedAt) && ageMs >= 0 && ageMs <= 24 * 60 * 60 * 1000) {
          const verifiedSnapshot = { ...persistedHistory.body, fetchedAt: new Date(persistedAt).toISOString(), stale: false };
          cache.set(historyKey, { at: Date.now(), body: verifiedSnapshot });
          console.info("[GoalMatrix competition history] serving verified PostgreSQL cache:", JSON.stringify({ league, season, matches: verifiedSnapshot.matches.length, ageMinutes: Math.round(ageMs / 60000) }));
          return send(res, 200, verifiedSnapshot);
        }
      }
    } catch (storeError) {
      console.warn("[GoalMatrix competition history] persistent cache lookup failed:", league, season, storeError.message || storeError);
    }
    try {
      const pitchLeague = process.env.PITCH_API_KEY ? await findPitchLeague(league) : null;
      if (pitchLeague && pitchLeague.id) {
        const pitchSeason = pitchSeasonForCode(league, season, pitchLeague.seasons);
        const pitchData = await pitchGet("/v1/leagues/" + encodeURIComponent(pitchLeague.id) + "/matches?season=" + encodeURIComponent(pitchSeason) + "&status=all");
        const sourceMatches = pitchData?.data?.matches || [];
        if (sourceMatches.length) {
          const matches = sourceMatches.map(event => {
            const status = String(event.status || "").toLowerCase();
            const state = /finished|full.?time|ft/.test(status) ? "post" : /live|in.?play|half.?time|paused/.test(status) ? "in" : "pre";
            const hs = event.score_home == null ? null : Number(event.score_home);
            const as = event.score_away == null ? null : Number(event.score_away);
            return { id:String(event.id||""), leagueCode:league, season, state, date:event.time_utc||event.date||"", home:{name:event.home_team?.name||"Home",score:Number.isFinite(hs)?hs:null}, away:{name:event.away_team?.name||"Away",score:Number.isFinite(as)?as:null} };
          }).filter(match => match.state === "post" && match.home.score !== null && match.away.score !== null && match.home.name !== "Home" && match.away.name !== "Away");
          // Only accept PitchAPI as the history source when it actually contains
          // completed, scored matches. A season response containing only scheduled
          // fixtures must fall through to the ESPN historical fallback.
          if (matches.length) {
            const result = { league, season, seasonStart: "", seasonEnd: "", matches, fetchedAt: new Date().toISOString(), source: "PitchAPI" };
            cache.set(historyKey, { at: Date.now(), body: result });
            await competitionHistoryStore.save(league, season, result).catch(storeError => {
              console.warn("[GoalMatrix competition history] persistent cache write failed:", league, season, storeError.message || storeError);
            });
            return send(res, 200, result);
          }
        }
      }
    } catch (providerError) {
      console.error("PitchAPI competition history fallback:", league, season, providerError.message);
      if (isDynamicPitchLeague) return send(res, 502, { error: "PitchAPI dynamic competition history unavailable", matches: [] });
    }
    // A pitch.<id> code is a provider-native competition, not an ESPN slug.
    // If exact PitchAPI lookup yielded no verified completed results, fail closed.
    if (isDynamicPitchLeague) {
      if (persistedHistory && persistedHistory.body && Array.isArray(persistedHistory.body.matches) && persistedHistory.body.matches.length) {
        return send(res, 200, { ...persistedHistory.body, fetchedAt: persistedHistory.fetchedAt, stale: true, staleSince: persistedHistory.fetchedAt, staleSource: "postgres" });
      }
      return send(res, 502, { error: "PitchAPI dynamic competition has no verified completed history", matches: [] });
    }
    const calendarSeason = ["bra.1", "arg.1", "usa.1", "bra.copa_do_brazil", "arg.copa", "conmebol.libertadores", "conmebol.sudamericana"].includes(league);
    const splitSeason = ["mex.1", "aus.1"].includes(league);
    const start = calendarSeason ? new Date(Date.UTC(season, 0, 1)) : splitSeason ? new Date(Date.UTC(season, 6, 1)) : new Date(Date.UTC(season, 7, 1));
    const end = calendarSeason ? new Date(Date.UTC(season, 11, 31)) : splitSeason ? new Date(Date.UTC(season + 1, 5, 30)) : new Date(Date.UTC(season + 1, 5, 30));
    const compactDate = date => date.toISOString().slice(0, 10).replace(/-/g, "");
    try {
      // ESPN can return incomplete/empty results for a full-season date range.
      // Fetch bounded monthly windows and merge by event id instead.
      const windows = [];
      let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      while (cursor <= end) {
        const monthEnd = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0));
        const windowStart = cursor < start ? start : cursor;
        const windowEnd = monthEnd > end ? end : monthEnd;
        windows.push({ start: windowStart, end: windowEnd });
        cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
      }
      // Fetch month windows concurrently and tolerate isolated provider failures.
      // A single bad month must not erase every completed result for the season.
      const windowResults = await Promise.allSettled(windows.map(async window => {
        // ESPN scoreboard season-month selectors use YYYYMM. Date-range
        // selectors (YYYYMMDD-YYYYMMDD) are rejected with HTTP 400 by ESPN.
        const month = formatEspnMonth(window.start);
        const endpoint = "https://site.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(league) + "/scoreboard?dates=" + month + "&limit=500";
        const fallbackEndpoint = "https://site.web.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(league) + "/scoreboard?dates=" + month + "&limit=500";
        // Bound concurrent history requests across all leagues and retry the
        // alternate ESPN hostname even when the primary request times out or
        // fails at the network layer.
        return competitionHistoryLimiter(() => fetchCompetitionHistoryWindow({
          endpoint,
          fallbackEndpoint,
          headers: ESPN_HEADERS,
          timeoutMs: 15000
        }));
      }));
      const successfulWindows = windowResults.filter(result => result.status === "fulfilled");
      const failedWindows = windowResults
        .map((result, index) => result.status === "rejected"
          ? { range: compactDate(windows[index].start) + "-" + compactDate(windows[index].end), error: String(result.reason && result.reason.message || result.reason || "unknown provider error") }
          : null)
        .filter(Boolean);
      if (!successfulWindows.length) {
        throw new Error("No competition history windows available; " + failedWindows.map(item => item.range + ": " + item.error).join(" | "));
      }
      const events = successfulWindows.flatMap(result => result.value);
      const uniqueEvents = new Map(events.map(event => [String(event.id || event.date + ":" + event.name), event]));
      const matches = [...uniqueEvents.values()].map(event => {
        const competition = (event.competitions || [])[0] || {};
        const teams = competition.competitors || [];
        const home = teams.find(team => team.homeAway === "home") || teams[0] || {};
        const away = teams.find(team => team.homeAway === "away") || teams[1] || {};
        const state = (competition.status && competition.status.type && competition.status.type.state) || (event.status && event.status.type && event.status.type.state) || "pre";
        const hs = home.score == null ? null : Number(home.score);
        const as = away.score == null ? null : Number(away.score);
        return {
          id: String(event.id || ""),
          leagueCode: league,
          season,
          state,
          date: event.date || "",
          home: { name: home.team && (home.team.displayName || home.team.name) || "Home", teamId: String(home.team?.id || ""), score: Number.isFinite(hs) ? hs : null },
          away: { name: away.team && (away.team.displayName || away.team.name) || "Away", teamId: String(away.team?.id || ""), score: Number.isFinite(as) ? as : null },
          halfTime: {
            home: (() => { const row = home.linescores?.find(item => Number(item.period) === 1) || home.linescores?.[0]; const raw = row?.value ?? row?.displayValue; const n = raw == null || raw === "" ? null : Number(raw); return Number.isInteger(n) && n >= 0 ? n : null; })(),
            away: (() => { const row = away.linescores?.find(item => Number(item.period) === 1) || away.linescores?.[0]; const raw = row?.value ?? row?.displayValue; const n = raw == null || raw === "" ? null : Number(raw); return Number.isInteger(n) && n >= 0 ? n : null; })()
          }
        };
      }).filter(match => match.state === "post" && match.home.score !== null && match.away.score !== null && match.home.name !== "Home" && match.away.name !== "Away");
      const result = { league, season, seasonStart: start.toISOString().slice(0,10), seasonEnd: end.toISOString().slice(0,10), matches, fetchedAt: new Date().toISOString(), source: "ESPN public scoreboard", partial: successfulWindows.length < windows.length, successfulWindows: successfulWindows.length, totalWindows: windows.length };
      cache.set(historyKey, { at: Date.now(), body: result });
      // Persist only non-empty verified history. Database failures never turn a
      // successful provider response into an API failure.
      await competitionHistoryStore.save(league, season, result).catch(storeError => {
        console.warn("[GoalMatrix competition history] persistent cache write failed:", league, season, storeError.message || storeError);
      });
      return send(res, 200, result);
    } catch (error) {
      // Prefer the in-process verified cache, then recover the last verified
      // season from PostgreSQL so a restart does not erase the fallback.
      const lastKnownHistory = cache.get(historyKey);
      if (lastKnownHistory && lastKnownHistory.body && Array.isArray(lastKnownHistory.body.matches)) {
        console.warn("Competition history serving stale in-memory cache:", league, season, error.message || "provider unavailable");
        return send(res, 200, {
          ...lastKnownHistory.body,
          stale: true,
          staleSince: new Date(lastKnownHistory.at).toISOString(),
          staleSource: "memory"
        });
      }
      if (persistedHistory && persistedHistory.body && Array.isArray(persistedHistory.body.matches)) {
        console.warn("Competition history serving stale PostgreSQL cache:", league, season, error.message || "provider unavailable");
        return send(res, 200, { ...persistedHistory.body, fetchedAt: persistedHistory.fetchedAt, stale: true, staleSince: persistedHistory.fetchedAt, staleSource: "postgres" });
      }
      console.error("[GoalMatrix competition history] ESPN season fetch failed:", league, season, error.message || "unknown provider error");
      return send(res, 502, { error: "Competition season request failed", matches: [] });
    }
  }

  try {
    if (url.pathname === "/api/scoreboard") {
      const date = url.searchParams.get("date") || "";
      if (!isRealYyyymmdd(date)) return send(res, 400, { error: "date must be YYYYMMDD" });
      const cached = scoreboardCache.get(date);
      // Cache past Athens dates longer without changing live scoreboard freshness.
      const scoreboardTtlMs = getScoreboardCacheTtl(date);
      if (cached && Date.now() - cached.at < scoreboardTtlMs) {
        res.setHeader("X-Goal-Pulse-Cache", "HIT");
        return send(res, 200, cached.body);
      }

      let sharedRequest = scoreboardInflight.get(date);
      if (!sharedRequest) {
        sharedRequest = (async () => {
          const feeds = [];
          const espnLeagues = SCOREBOARD_LEAGUES.filter(code => !ESPN_UNSUPPORTED_LEAGUES.has(code));
          // Bound concurrency: the previous nested Promise.all launched every
          // league request at once (up to ~150 simultaneous calls), which can trigger
          // provider throttling and leave the scoreboard with almost no successful feeds.
          // Run groups of 50 in sequence so no more than 50 ESPN requests are in flight.
          const espnBatchSize = 50;
          const espnBatches = Array.from({ length: Math.ceil(espnLeagues.length / espnBatchSize) }, (_, index) =>
            espnLeagues.slice(index * espnBatchSize, (index + 1) * espnBatchSize)
          );
          const batchResults = [];
          for (const batch of espnBatches) {
            const results = await Promise.all(batch.map(async code => {
              try {
                let response = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(code) + "/scoreboard?dates=" + date, {
                  headers: { "Accept": "application/json" },
                  signal: AbortSignal.timeout(6000)
                });
                // ESPN may reject one public hostname from a hosting region. Retry the
                // equivalent public scoreboard endpoint on its web API hostname before
                // marking this competition unavailable.
                if (response.status === 403 || response.status === 429 || response.status >= 500) {
                  response = await fetch("https://site.web.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(code) + "/scoreboard?dates=" + date, {
                    headers: { "Accept": "application/json" },
                    signal: AbortSignal.timeout(6000)
                  });
                }
                if (!response.ok) { if (response.status === 400) ESPN_UNSUPPORTED_LEAGUES.add(code); return { code, events: [], ok: false, error: "HTTP " + response.status }; }
                const body = await response.json();
                const observedAt = Date.now();
                const events = Array.isArray(body.events) ? body.events : [];
                for (const event of events) { event._goalMatrixSource = "ESPN"; event._goalMatrixObservedAt = observedAt; }
                return { code, events, ok: true, observedAt };
              } catch (error) {
                return { code, events: [], ok: false, error: error.message || "request failed" };
              }
            }));
            batchResults.push(results);
          }
          feeds.push(...batchResults.flat());
          let finalFeeds = feeds;
          let successfulFeeds = feeds.filter(feed => feed.ok).length;
          if (process.env.PITCH_API_KEY && process.env.PITCH_API_SCOREBOARD_FALLBACK_ENABLED !== "false") {
            // Supplement partial ESPN coverage with PitchAPI fixtures; merge by team pair to avoid duplicates.
            try {
              const isoDate = date.slice(0,4) + "-" + date.slice(4,6) + "-" + date.slice(6,8);
              const directory = (await pitchGet("/v1/leagues"))?.data?.leagues || [];
              const normal = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
              const countryCodes = {
                eng:["ENG","GB","GBR","UK"],esp:["ESP"],ita:["ITA"],ger:["DEU","GER","DE"],fra:["FRA"],
                por:["PRT","POR","PT"],ned:["NLD","NED","NL"],sco:["SCO","GB","GBR","UK"],gre:["GRC","GRE","GR"],
                tur:["TUR"],bra:["BRA"],arg:["ARG"],usa:["USA"],mex:["MEX"],aus:["AUS"],bel:["BEL"],aut:["AUT"],
                sui:["CHE","SUI","CH"],den:["DNK","DEN","DK"],nor:["NOR"],swe:["SWE"],pol:["POL"],jpn:["JPN"],
                kor:["KOR"],sau:["SAU"],irn:["IRN","IR"],irq:["IRQ","IQ"],aze:["AZE","AZ"],arm:["ARM","AM"],
                int:["INT","UKR","UA","UKRAINE"]
              };
              const idToCode = new Map();
              for (const code of SCOREBOARD_LEAGUES) {
                const aliases = pitchLeagueAliases(code).map(normal);
                if (!aliases.length) continue;
                const allowed = countryCodes[code.split(".")[0]] || [];
                const chosen = directory.find(item =>
                  aliases.includes(normal(item.name)) &&
                  allowed.length > 0 &&
                  allowed.includes(String(item.country_code || "").toUpperCase())
                );
                // No country match means no mapping; avoid assigning another country's league.
                if (chosen?.id) idToCode.set(String(chosen.id), code);
              }
              const pitchBody = await pitchGet("/v1/date/" + isoDate + "?status=all");
              const pitchObservedAt = Date.now();
              const sourceMatches = pitchBody?.data?.matches || [];
              const byCode = new Map();
              const aliasesByCode = new Map(SCOREBOARD_LEAGUES.map(code => [code, pitchLeagueAliases(code).map(normal)]));
              for (const match of sourceMatches) {
                const matchLeagueName = normal(match.league?.name || "");
                const matchCountry = String(match.league?.country_code || match.league?.country || "").toUpperCase();
                let code = idToCode.get(String(match.league?.id || ""));
                if (!code && matchLeagueName) {
                  const candidates = SCOREBOARD_LEAGUES.filter(candidate =>
                    (aliasesByCode.get(candidate) || []).includes(matchLeagueName)
                  );
                  code = candidates.find(candidate => {
                    const allowed = countryCodes[candidate.split(".")[0]] || [];
                    return allowed.length > 0 && matchCountry.length > 0 && allowed.some(value => matchCountry === value);
                  });
                }
                // Do not discard a real fixture just because its competition is not in our curated alias list.
                // The UI can display these as an additional PitchAPI competition instead of silently losing live games.
                if (!code) {
                  const leagueId = String(match.league?.id || "");
                  const leagueSlug = normal(match.league?.name || "other").replace(/\s+/g, "-").slice(0, 36) || "other";
                  code = formatDynamicPitchLeagueCode(leagueId || leagueSlug);
                }
                const rawStatus = match.status;
                const statusParts = typeof rawStatus === "string"
                  ? [rawStatus]
                  : rawStatus && typeof rawStatus === "object"
                    ? Object.entries(rawStatus).filter(([key, value]) => /status|name|description|short|long|type|state|period|phase|elapsed|minute|live|code|abbrev/i.test(key) && value != null).map(([, value]) => typeof value === "object" ? JSON.stringify(value) : String(value))
                    : [];
                const nestedStatus = rawStatus && typeof rawStatus === "object"
                  ? [rawStatus.code, rawStatus.short_name, rawStatus.shortName, rawStatus.abbreviation, rawStatus.description, rawStatus.name, rawStatus.state, rawStatus.type?.name, rawStatus.type?.shortName, rawStatus.type?.state]
                  : [];
                const statusText = [...statusParts, ...nestedStatus, match.status_name, match.status_short, match.status_long, match.status_code, match.period, match.phase, match.live_status, match.time?.status, match.time?.period]
                  .filter(value => value != null).map(value => typeof value === "object" ? JSON.stringify(value) : String(value)).join(" ").toLowerCase().replace(/[_-]+/g, " ");
                const isFinished = /finished|full\s*time|after\s*extra|ended|complete|\bft\b|\baet\b|\bpen\b/.test(statusText);
                const isNotStarted = /not\s*started|not\s*begin|scheduled|upcoming|fixture|to\s*be\s*played|kick\s*off|tbd|postponed|cancelled|abandoned/.test(statusText);
                const explicitLive = /live|in\s*play|inplay|in\s*progress|inprogress|playing|started|first\s*half|second\s*half|1st\s*half|2nd\s*half|half\s*time|half\s*ended|extra\s*time|penalt|\b1h\b|\b2h\b|\bht\b|\bint\b|\bperiod\s*[12]\b/.test(statusText);
                const minuteValue = match.minute ?? match.elapsed ?? match.time?.elapsed ?? match.time?.minute ?? null;
                const hasElapsedMinute = minuteValue != null && String(minuteValue).trim() !== "" && Number.isFinite(Number(minuteValue)) && Number(minuteValue) > 0;
                const truthyLive = value => value === true || value === 1 || /^(true|1|yes|live)$/i.test(String(value ?? "").trim());
                const liveFlag = truthyLive(match.is_live) || truthyLive(match.live) || truthyLive(match.in_play) || truthyLive(rawStatus?.is_live) || truthyLive(rawStatus?.live);
                // Explicit scheduled/not-started status must win over inconsistent live flags from the provider.
                const state = isFinished ? "post" : isNotStarted ? "pre" : (explicitLive || liveFlag || hasElapsedMinute) ? "in" : "pre";
                const status = { type: { state, completed: state === "post", name: statusText }, displayClock: match.minute != null ? String(match.minute) + "'" : String(match.status || "") };
                const homeName = match.home_team?.name || "";
                const awayName = match.away_team?.name || "";
                const event = {
                  _goalMatrixSource: "PitchAPI", _goalMatrixObservedAt: pitchObservedAt,
                  id: String(match.id || ""), date: match.time_utc || match.date || "",
                  name: homeName + " vs " + awayName, leagueName: String(match.league?.name || "Άλλη διοργάνωση"), status,
                  competitions: [{ status, competitors: [
                    { homeAway: "home", team: { displayName: homeName }, score: match.score_home == null ? undefined : String(match.score_home) },
                    { homeAway: "away", team: { displayName: awayName }, score: match.score_away == null ? undefined : String(match.score_away) }
                  ] }]
                };
                if (!event.id || !homeName || !awayName) continue;
                if (!byCode.has(code)) byCode.set(code, []);
                byCode.get(code).push(event);
              }
              if (sourceMatches.length) {
                const normalizeTeam = value => normal(value).replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/\s+/g, " ").trim();
                const teamPair = event => {
                  const comp = (event.competitions || [])[0] || {};
                  const teams = comp.competitors || [];
                  const home = teams.find(team => team.homeAway === "home") || teams[0] || {};
                  const away = teams.find(team => team.homeAway === "away") || teams[1] || {};
                  const homeName = normalizeTeam(home.team?.displayName || home.team?.name || "");
                  const awayName = normalizeTeam(away.team?.displayName || away.team?.name || "");
                  return homeName && awayName ? homeName + "||" + awayName : "";
                };
                const knownFeeds = SCOREBOARD_LEAGUES.map(code => {
                  const existing = feeds.find(feed => feed.code === code);
                  const events = [];
                  const ids = new Set();
                  const pairSources = new Map();
                  const add = event => {
                    const id = String(event.id || "");
                    const pair = teamPair(event);
                    const source = String(event._goalMatrixSource || "unknown");
                    const sources = pairSources.get(pair) || new Set();
                    if ((id && ids.has(id)) || (pair && sources.has(source))) return;
                    events.push(event);
                    if (id) ids.add(id);
                    if (pair) { sources.add(source); pairSources.set(pair, sources); }
                  };
                  for (const event of existing?.events || []) add(event);
                  for (const event of byCode.get(code) || []) add(event);
                  return { code, events, ok: Boolean(existing?.ok || events.length) };
                });
                const knownCodes = new Set(SCOREBOARD_LEAGUES);
                const extraFeeds = [...byCode.entries()]
                  .filter(([code, events]) => !knownCodes.has(code) && events.length)
                  .map(([code, events]) => ({ code, events, ok: true }));
                finalFeeds = knownFeeds.concat(extraFeeds);
                successfulFeeds = finalFeeds.filter(feed => feed.ok).length;
                const mappedMatches = finalFeeds.reduce((n, feed) => n + feed.events.length, 0);
                const mappedEvents = [...byCode.values()].flat();
                const rawStatusCounts = sourceMatches.reduce((acc, match) => { const raw = match.status; const key = typeof raw === "string" ? raw : raw == null ? "(missing)" : JSON.stringify(raw); const label = String(key).slice(0, 100); acc[label] = (acc[label] || 0) + 1; return acc; }, {});
                const mergedEvents = finalFeeds.flatMap(feed => feed.events || []);
                const scoreboardLogSource = feeds.some(feed => feed.ok && feed.events.length) ? "ESPN+PitchAPI" : sourceMatches.length ? "PitchAPI" : "unavailable";
                console.log("Scoreboard using " + scoreboardLogSource + ":", JSON.stringify({ date, espn: { requested: feeds.length, successful: feeds.filter(feed => feed.ok).length, nonEmpty: feeds.filter(feed => feed.ok && feed.events.length).length, eventCount: feeds.reduce((n, feed) => n + (feed.events || []).length, 0), sampleStates: feeds.flatMap(feed => (feed.events || []).map(event => ({ code: feed.code, name: event.name, state: event.status?.type?.state, detail: event.status?.type?.detail, clock: event.status?.displayClock, completed: event.status?.type?.completed }))).slice(0, 12), emptyCodes: feeds.filter(feed => feed.ok && !feed.events.length).slice(0, 20).map(feed => feed.code), failed: feeds.filter(feed => !feed.ok).slice(0, 12).map(feed => ({ code: feed.code, error: feed.error })) }, sourceMatches: sourceMatches.length, mappedMatches, pitchStates: mappedEvents.reduce((acc, event) => { const state = event.status?.type?.state || "unknown"; acc[state] = (acc[state] || 0) + 1; return acc; }, {}), mergedStates: mergedEvents.reduce((acc, event) => { const state = event.status?.type?.state || "unknown"; acc[state] = (acc[state] || 0) + 1; return acc; }, {}), rawStatusCounts, sample: sourceMatches.slice(0, 8).map(match => ({ league: match.league?.name, home: match.home_team?.name, away: match.away_team?.name, status: match.status, status_name: match.status_name, minute: match.minute, is_live: match.is_live, live: match.live, in_play: match.in_play })), mappedSample: mappedEvents.slice(0, 4).map(event => ({ name: event.name, state: event.status?.type?.state, clock: event.status?.displayClock })) }));
              }
            } catch (error) {
              console.error("PitchAPI scoreboard fallback failed:", error.message);
            }
          }

          // SportScore's documented fixtures endpoint supports explicit live/upcoming filters.
          // Use it for broader coverage; stats still must come from verified metrics providers.
          try {
            const requestedIsoDate = date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8);
            const isRequestedDateToday = requestedIsoDate === new Date().toISOString().slice(0, 10);
            // Keep the legacy fixture-enrichment request disabled, as in the verified
            // 11:05 Greece reference build. The dedicated live-only catalogue below
            // remains separate; do not add a second live-catalogue request here.
            const requestedStatuses = [];
            const sportScoreResponses = await Promise.all(requestedStatuses.map(async status => {
              const endpoint = "https://sportscore.com/api/v1/fixtures/?sport=football" +
                (status === "live" ? "" : "&date=" + encodeURIComponent(requestedIsoDate)) + "&status=" + status + "&limit=200&src=goal-pulse";
              try {
                const response = await fetch(endpoint, { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(9000) });
                if (!response.ok) return { status, ok: false, httpStatus: response.status, matches: [] };
                const body = await response.json();
                const matches = extractFixtureArray(body);
                return { status, ok: true, matches };
              } catch (error) {
                return { status, ok: false, error: error.message || "request failed", matches: [] };
              }
            }));
            const sportScoreEvents = [];
            const seenSportScore = new Set();
            for (const result of sportScoreResponses) {
              for (const match of result.matches) {
                const matchTime = match.time || match.start_time || match.starting_at || match.date || match.kickoff;
                let matchDate = matchTime ? new Date(matchTime) : null;
                const requestedDateIsToday = requestedIsoDate === new Date().toISOString().slice(0, 10);
                // Live-only provider responses can omit kickoff timestamps; do not discard a verified live fixture for that reason.
                // Only apply this fallback to the current UTC date, never to historical scoreboard requests.
                if (result.status === "live" && requestedDateIsToday && (!matchDate || !Number.isFinite(matchDate.getTime()))) matchDate = new Date();
                if (!matchDate || !Number.isFinite(matchDate.getTime())) continue;
                if (result.status !== "live" && matchDate.toISOString().slice(0, 10) !== requestedIsoDate) continue;
                const homeName = String(match.home?.name || match.home_team?.name || match.homeTeam?.name || match.home_name || (typeof match.home === "string" ? match.home : "") || match.participants?.find(p => p.meta?.location === "home")?.name || "").trim();
                const awayName = String(match.away?.name || match.away_team?.name || match.awayTeam?.name || match.away_name || (typeof match.away === "string" ? match.away : "") || match.participants?.find(p => p.meta?.location === "away")?.name || "").trim();
                if (!homeName || !awayName) continue;
                const rawStatus = String(match.status_text || match.status || match.state || result.status || "").toLowerCase();
                const state = result.status === "live" || /live|in play|in-play|playing|1st half|2nd half|half time|extra time|penalt|in_progress/.test(rawStatus)
                  ? "in"
                  : result.status === "finished" || /finished|full time|ended|complete|after extra|\bft\b|\baet\b|\bpen\b/.test(rawStatus)
                    ? "post" : "pre";
                if (result.status === "live" && state !== "in") continue;
                const toScore = value => value == null || value === "" || !Number.isFinite(Number(value)) ? undefined : String(Number(value));
                const homeScore = match.home_score ?? match.homeScore ?? match.scores?.home ?? match.score?.home;
                const awayScore = match.away_score ?? match.awayScore ?? match.scores?.away ?? match.score?.away;
                const normalizeSlugPart = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
                let matchSlug = match.slug || match.match_slug || match.matchSlug || "";
                if (!matchSlug && (match.url || match.match_url || match.href)) {
                  try {
                    const pathname = new URL(String(match.url || match.match_url || match.href), "https://sportscore.com").pathname;
                    const segments = pathname.split("/").filter(Boolean);
                    const matchIndex = segments.indexOf("match");
                    matchSlug = matchIndex >= 0 ? (segments[matchIndex + 2] || segments[matchIndex + 1] || "") : (segments[segments.length - 1] || "");
                  } catch {}
                }
                const slugOrId = matchSlug || match.id || match.fixture_id || (normalizeSlugPart(homeName) + "-vs-" + normalizeSlugPart(awayName));
                const eventId = "sportscore:" + String(slugOrId);
                if (seenSportScore.has(eventId)) continue;
                seenSportScore.add(eventId);
                const rawLiveMinute = match.minute ?? match.elapsed ?? match.liveMinute ?? match.live_minute ?? match.time?.elapsed ?? match.time?.minute;
                const normalizedLiveMinute = rawLiveMinute != null && /^(?:\d{1,3})(?:\s*[+’′]\s*\d{0,2})?$/.test(String(rawLiveMinute).trim()) ? String(rawLiveMinute).trim() : null;
                const liveTime = normalizedLiveMinute ?? match.status_text ?? match.statusText ?? (state === "in" ? "LIVE" : "");
                const status = { type: { state, completed: state === "post" }, displayClock: String(liveTime) };
                sportScoreEvents.push({
                  id: eventId, date: matchDate.toISOString(), name: homeName + " vs " + awayName,
                  leagueName: String((typeof match.competition === "string" ? match.competition : match.competition?.name) || (typeof match.league === "string" ? match.league : match.league?.name) || match.competition_name || match.league_name || "Football"),
                  country: match.country?.name || match.country?.code || (typeof match.country === "string" ? match.country : "") || match.country_name || match.competition?.country?.name || match.competition?.country?.code || (typeof match.competition?.country === "string" ? match.competition.country : "") || match.league?.country?.name || match.league?.country?.code || (typeof match.league?.country === "string" ? match.league.country : "") || "",
                  status, competitions: [{ status, competitors: [
                    { homeAway: "home", team: { displayName: homeName }, score: toScore(homeScore) },
                    { homeAway: "away", team: { displayName: awayName }, score: toScore(awayScore) }
                  ] }]
                });
              }
            }
            if (sportScoreEvents.length) {
              const normalizeSportScoreTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
              const existingPairs = new Set(finalFeeds.flatMap(feed => feed.events || []).map(event => {
                const teams = (event.competitions || [])[0]?.competitors || [];
                const home = teams.find(team => team.homeAway === "home") || teams[0] || {};
                const away = teams.find(team => team.homeAway === "away") || teams[1] || {};
                const h = normalizeSportScoreTeam(home.team?.displayName || home.team?.name);
                const a = normalizeSportScoreTeam(away.team?.displayName || away.team?.name);
                return h && a ? h + "||" + a : "";
              }).filter(Boolean));
              const missingSportScoreEvents = sportScoreEvents.filter(event => {
                const teams = event.competitions[0].competitors;
                const pair = normalizeSportScoreTeam(teams[0].team.displayName) + "||" + normalizeSportScoreTeam(teams[1].team.displayName);
                return pair !== "||" && !existingPairs.has(pair);
              });
              if (missingSportScoreEvents.length) {
                finalFeeds = finalFeeds.concat([{ code: "sportscore", events: missingSportScoreEvents, ok: true }]);
                successfulFeeds = finalFeeds.filter(feed => feed.ok).length;
              }
              console.log("SportScore live/upcoming/finished fixtures:", JSON.stringify({
                date, liveReceived: sportScoreResponses.find(x => x.status === "live")?.matches.length || 0,
                upcomingReceived: sportScoreResponses.find(x => x.status === "upcoming")?.matches.length || 0,
                finishedReceived: sportScoreResponses.find(x => x.status === "finished")?.matches.length || 0,
                mapped: sportScoreEvents.length, added: missingSportScoreEvents.length,
                errors: sportScoreResponses.filter(x => !x.ok).map(x => ({ status: x.status, httpStatus: x.httpStatus, error: x.error }))
              }));
            } else {              console.warn("SportScore returned no mappable fixtures:", JSON.stringify(sportScoreResponses.map(x => ({ status: x.status, ok: x.ok, received: x.matches.length, httpStatus: x.httpStatus, error: x.error }))));
            }          } catch (error) {
            console.warn("SportScore scoreboard unavailable; keeping existing feeds:", error.message || "request failed");
          }

          // Removed the redundant recent-match widget request: verified logs show it maps zero live fixtures and only adds up to 9 seconds of latency.

          // Dedicated live-only endpoint is useful only for today's live scoreboard.
          // Historical date pages must not spend another request on the live feed.
          if (date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8) === new Date().toISOString().slice(0, 10)) try {
            const liveDate = date.length === 8 ? date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8) : new Date().toISOString().slice(0, 10);
            const response = await fetchSportScoreLiveFixtureCatalog(liveDate);
            if (response.ok) {
              const payload = response.payload;
              const liveFixtures = extractFixtureArray(payload);
              const normalizeLiveTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
              const liveEventsFromApi = [];
              let replacedLive = 0;
              // Diagnostics only: records what the existing filters exclude. It never changes which fixtures are mapped.
              const skippedLive = { noName: 0, byStatus: 0, buckets: {}, samples: [] };
              let reconciledNonLive = 0;
              const skipStatusPattern = /finished|full time|ended|complete|not started|upcoming|scheduled|postponed|cancelled/;
              for (const match of liveFixtures) {
                const homeName = String(match.home?.name || match.home_team?.name || match.home_name || (typeof match.home === "string" ? match.home : "") || "").trim();
                const awayName = String(match.away?.name || match.away_team?.name || match.away_name || (typeof match.away === "string" ? match.away : "") || "").trim();
                if (!homeName || !awayName) { skippedLive.noName++; continue; }
                const statusValue = match.status;
                const statusText = [typeof statusValue === "object" ? JSON.stringify(statusValue) : statusValue, match.status_text, match.status_name, match.state, match.minute, match.elapsed].filter(v => v != null).map(String).join(" ").toLowerCase();
                const skipStatusMatch = statusText.match(skipStatusPattern);
                if (skipStatusMatch) {
                  skippedLive.byStatus++;
                  skippedLive.buckets[skipStatusMatch[0]] = (skippedLive.buckets[skipStatusMatch[0]] || 0) + 1;
                  if (skippedLive.samples.length < 30) skippedLive.samples.push({
                    home: homeName.slice(0, 40), away: awayName.slice(0, 40),
                    status: (typeof match.status === "object" ? JSON.stringify(match.status) : String(match.status ?? "")).slice(0, 60),
                    status_text: String(match.status_text ?? "").slice(0, 60),
                    minute: match.live_minute ?? match.minute ?? null,
                    elapsed: match.elapsed ?? null,
                    start: match.time_utc || match.time || match.date || null
                  });
                  // A newer authoritative SportScore non-live status must reconcile
                  // an older live row already present in an ESPN/PitchAPI feed.
                  // Match exact normalized home+away teams only; never guess.
                  const pair = normalizeLiveTeam(homeName) + "||" + normalizeLiveTeam(awayName);
                  let reconciled = false;
                  for (const feed of finalFeeds) {
                    const index = (feed.events || []).findIndex(existing => {
                      const teams = existing.competitions?.[0]?.competitors || [];
                      const home = teams.find(team => team.homeAway === "home") || teams[0] || {};
                      const away = teams.find(team => team.homeAway === "away") || teams[1] || {};
                      return normalizeLiveTeam(home.team?.displayName || home.team?.name) + "||" +
                        normalizeLiveTeam(away.team?.displayName || away.team?.name) === pair;
                    });
                    if (index < 0) continue;
                    const existing = feed.events[index];
                    const statusLower = statusText;
                    const isFinished = /finished|full time|ended|complete/.test(statusLower);
                    const status = {
                      type: { state: isFinished ? "post" : "pre", completed: isFinished },
                      displayClock: isFinished ? "FT" : (match.status_text || match.status_name || "Not live")
                    };
                    existing.status = status;
                    if (Array.isArray(existing.competitions) && existing.competitions[0]) {
                      existing.competitions[0].status = status;
                    }
                    const homeScore = match.home_score ?? match.score_home ?? match.home?.score ??
                      match.home_team?.score ?? match.scores?.home;
                    const awayScore = match.away_score ?? match.score_away ?? match.away?.score ??
                      match.away_team?.score ?? match.scores?.away;
                    const setScore = (team, value) => {
                      if (value == null || value === "" || !Number.isFinite(Number(value))) return;
                      team.score = String(Number(value));
                    };
                    if (Array.isArray(existing.competitions?.[0]?.competitors)) {
                      const sides = existing.competitions[0].competitors;
                      const home = sides.find(team => team.homeAway === "home") || sides[0];
                      const away = sides.find(team => team.homeAway === "away") || sides[1];
                      if (home) setScore(home, homeScore);
                      if (away) setScore(away, awayScore);
                    }
                    existing._goalMatrixStatusReconciledAt = Date.now();
                    reconciled = true;
                    reconciledNonLive++;
                    break;
                  }
                  if (!reconciled && skippedLive.samples.length <= 30) {
                    // Keep the diagnostic sample; no new non-live event is added to the live feed.
                  }
                  continue;
                }
                const matchUrlSlug = (() => { try { const segments = new URL(String(match.url || ""), "https://sportscore.com").pathname.split("/").filter(Boolean); const matchIndex = segments.indexOf("match"); return matchIndex >= 0 ? (segments[matchIndex + 2] || segments[matchIndex + 1] || "") : ""; } catch { return ""; } })();
                const slug = String(match.slug || match.match_slug || match.matchSlug || match.id || match.event_id || matchUrlSlug || (normalizeLiveTeam(homeName) + "-vs-" + normalizeLiveTeam(awayName)));
                const liveClock = match.live_minute ?? match.liveMinute ?? match.elapsed ?? match.time?.elapsed ?? match.minute ?? match.time?.minute;
                const status = { type: { state: "in", completed: false }, displayClock: String(liveClock ?? match.status_text ?? "LIVE") };
                const score = value => value == null || value === "" || !Number.isFinite(Number(value)) ? undefined : String(Number(value));
                const homeScore = score(match.home_score ?? match.score_home ?? match.home?.score ?? match.home_team?.score ?? match.scores?.home);
                const awayScore = score(match.away_score ?? match.score_away ?? match.away?.score ?? match.away_team?.score ?? match.scores?.away);
                const sportScoreMetadata = extractSportScoreCompetitionMetadata(match);
                const event = {
                  _goalMatrixSource: "SportScore", _goalMatrixObservedAt: Date.now(),
                  id: "sportscore:" + slug,
                  date: match.time_utc || match.time || match.date || new Date().toISOString(),
                  name: homeName + " vs " + awayName,
                  leagueName: sportScoreMetadata.competitionName,
                  country: sportScoreMetadata.countryName || undefined,
                  countryName: sportScoreMetadata.countryName || undefined,
                  status,
                  competitions: [{
                    name: sportScoreMetadata.competitionName,
                    ...(sportScoreMetadata.countryName ? { country: { name: sportScoreMetadata.countryName } } : {}),
                    status,
                    competitors: [
                      { homeAway: "home", team: { displayName: homeName }, score: homeScore },
                      { homeAway: "away", team: { displayName: awayName }, score: awayScore }
                    ]
                  }]
                };
                const pair = normalizeLiveTeam(homeName) + "||" + normalizeLiveTeam(awayName);
                let replaced = false;
                for (const feed of finalFeeds) {
                  const index = (feed.events || []).findIndex(existing => {
                    const teams = existing.competitions?.[0]?.competitors || [];
                    const home = teams.find(team => team.homeAway === "home") || teams[0] || {};
                    const away = teams.find(team => team.homeAway === "away") || teams[1] || {};
                    return normalizeLiveTeam(home.team?.displayName || home.team?.name) + "||" + normalizeLiveTeam(away.team?.displayName || away.team?.name) === pair;
                  });
                  if (index >= 0) {
                    const existing = feed.events[index];
                    // The dedicated SportScore live endpoint can omit competition country.
                    // Preserve it from the original scoreboard row so PitchAPI can resolve
                    // same-name competitions against the correct country catalogue.
                    const preservedMetadata = extractSportScoreCompetitionMetadata(match, existing);
                    event.leagueName = preservedMetadata.competitionName;
                    event.country = preservedMetadata.countryName || undefined;
                    event.countryName = preservedMetadata.countryName || undefined;
                    event.competitions[0].name = preservedMetadata.competitionName;
                    if (preservedMetadata.countryName) {
                      event.competitions[0].country = { name: preservedMetadata.countryName };
                    }
                    // Keep the ESPN event identity when the SportScore live fixture
                    // replaces its scoreboard row, so ESPN's independent boxscore
                    // can still be queried for missing live statistics.
                    if (existing?.id && !String(existing.id).startsWith("m_") &&
                        !String(existing.id).startsWith("sportscore:") &&
                        !String(existing.id).startsWith("sportscore-widget:") &&
                        SCOREBOARD_LEAGUES.includes(String(feed.code || ""))) {
                      event.espnEventId = String(existing.id);
                      event.espnLeagueCode = String(feed.code);
                    }
                    feed.events[index] = event;
                    replaced = true;
                    replacedLive++;
                    break;
                  }
                }
                if (!replaced) liveEventsFromApi.push(event);
              }
              if (liveEventsFromApi.length) {
                finalFeeds = finalFeeds.concat([{ code: "sportscore-v1-live", events: liveEventsFromApi, ok: true }]);
                successfulFeeds = finalFeeds.filter(feed => feed.ok).length;
              }
              console.log("SportScore dedicated live endpoint:", JSON.stringify({
                checkedAt: new Date().toISOString(), httpStatus: response.status, rootKeys: Object.keys(payload || {}),
                count: liveFixtures.length, mappedLive: liveEventsFromApi.length + replacedLive,
                addedLive: liveEventsFromApi.length, replacedLive,
                skipped: skippedLive, reconciledNonLive,
                sample: liveFixtures.slice(0, 3).map(match => ({ keys: Object.keys(match || {}), id: match.id, slug: match.slug, status: match.status, status_text: match.status_text, home: match.home, away: match.away, minute: match.minute, elapsed: match.elapsed, liveMinute: match.liveMinute, live_minute: match.live_minute, time: match.time, tracker: match.tracker }))
              }));
            } else console.warn("SportScore dedicated live endpoint HTTP:", response.status);
          } catch (error) { console.warn("SportScore dedicated live endpoint unavailable:", error.message || "request failed"); }

          const scoreboardSource = feeds.some(feed => feed.ok && feed.events.length)
            ? (finalFeeds.some(feed => feed.code === "sportscore" || feed.code === "sportscore-v1-live") ? "ESPN+PitchAPI+SportScore" : "ESPN+PitchAPI")
            : finalFeeds.some(feed => feed.events.length)
              ? (finalFeeds.some(feed => feed.code === "sportscore" || feed.code === "sportscore-v1-live") ? "PitchAPI+SportScore" : "PitchAPI")
              : "unavailable";
          if (successfulFeeds === 0) {
            console.error("All scoreboard feeds failed:", JSON.stringify(feeds.slice(0, 6).map(feed => ({ code: feed.code, error: feed.error || "unknown" }))));
          }
          // Read-only per-competition coverage audit. Does not alter feed selection or alert logic.
          console.log("[GoalMatrix ESPN competition coverage]", JSON.stringify({
            date,
            configured: SCOREBOARD_LEAGUES.length,
            attempted: feeds.length,
            skippedAfterHttp400: SCOREBOARD_LEAGUES.filter(code => ESPN_UNSUPPORTED_LEAGUES.has(code)),
            nonEmpty: feeds.filter(feed => feed.ok && (feed.events || []).length > 0).map(feed => ({ code: feed.code, events: feed.events.length })),
            empty: feeds.filter(feed => feed.ok && !(feed.events || []).length).map(feed => feed.code),
            failed: feeds.filter(feed => !feed.ok).map(feed => ({ code: feed.code, error: feed.error || "unknown" }))
          }));
          const body = { date, successfulFeeds, totalFeeds: SCOREBOARD_LEAGUES.length, feeds: finalFeeds.map(({code,events,ok,error,observedAt}) => ({code,events,ok,...(observedAt ? {observedAt} : {}),...(error ? {error} : {})})), source: successfulFeeds ? scoreboardSource : "unavailable" };
          if (successfulFeeds > 0) {
            scoreboardCache.set(date, { at: Date.now(), body });
            return { status: 200, body, cache: "MISS" };
          }
          if (cached && Date.now() - cached.at < scoreboardTtlMs + SCOREBOARD_STALE_TTL_MS) {
            return { status: 200, body: cached.body, cache: "STALE" };
          }
          return { status: 502, body, cache: "MISS" };
        })();
        scoreboardInflight.set(date, sharedRequest);
      }

      try {
        const result = await sharedRequest;
        const resultFeeds = Array.isArray(result.body?.feeds) ? result.body.feeds : [];
        console.log("Scoreboard response delivered:", JSON.stringify({
          date,
          status: result.status,
          cache: result.cache,
          successfulFeeds: result.body?.successfulFeeds || 0,
          totalEvents: resultFeeds.reduce((count, feed) => count + (Array.isArray(feed.events) ? feed.events.length : 0), 0),
          liveEvents: resultFeeds.reduce((count, feed) => count + (Array.isArray(feed.events) ? feed.events.filter(event => (event.status?.type?.state || event.competitions?.[0]?.status?.type?.state) === "in").length : 0), 0)
        }));
        res.setHeader("X-Goal-Pulse-Cache", result.cache);
        return send(res, result.status, result.body);
      } finally {
        if (scoreboardInflight.get(date) === sharedRequest) scoreboardInflight.delete(date);
      }
    }

    if (url.pathname === "/api/live-metrics") {
      const date = url.searchParams.get("date") || "";
      if (!isRealYyyymmdd(date)) return send(res, 400, { error: "date must be YYYYMMDD" });
      // Keep Hi Activity and Cloud Alert cache/history scopes isolated while reusing
      // the read-only live-state recognizer and provider metrics collection.
      const highActivityOnly = url.searchParams.get("scope") === "high-activity";
      const cloudAlertOnly = url.searchParams.get("scope") === "cloud-alert";
      const matrixAlertOnly = url.searchParams.get("scope") === "matrix-alert";
      const cachePrefix = cloudAlertOnly ? "cloud-alert-metrics:" : matrixAlertOnly ? "matrix-alert-metrics:" : highActivityOnly ? "high-activity-metrics:" : "live-metrics:";
      const cacheKey = cachePrefix + date;
      // Single-flight collection: default, HI, Cloud and Matrix scopes wait for and reuse
      // the same provider-normalized snapshot instead of spending separate quotas.
      const liveMetricsLease = await sharedLiveMetricsCoordinator.acquire(date);
      if (liveMetricsLease.role === "shared") {
        console.log("[GoalMatrix shared live-metrics collector]", JSON.stringify({ date, scope: url.searchParams.get("scope") || "default", cache: "shared" }));
        return send(res, 200, liveMetricsLease.value);
      }
      req._goalMatrixLiveMetricsLease = liveMetricsLease;
      let scoreboard = scoreboardCache.get(date);
      // Prime the scoreboard cache after a cold boot instead of returning 503 until the browser calls /api/scoreboard first.
      if (!scoreboard || !Array.isArray(scoreboard.body?.feeds)) {
        try {
          const primeResponse = await fetch("http://127.0.0.1:" + PORT + "/api/scoreboard?date=" + date, {
            headers: { "Accept": "application/json" },
            signal: AbortSignal.timeout(90_000)
          });
          if (primeResponse.ok) scoreboard = scoreboardCache.get(date);
        } catch (error) {
          console.error("Could not prime scoreboard for live metrics:", error.message);
        }
      }
      if (!scoreboard || !Array.isArray(scoreboard.body?.feeds)) {
        liveMetricsLease.fail();
        delete req._goalMatrixLiveMetricsLease;
        return send(res, 503, { error: "Live scoreboard feed unavailable; retry shortly", matches: [] });
      }
      // One shared live-state recognizer for AI Alerts, VIP and Hi Activity.
      const liveEvents = scoreboard.body.feeds.flatMap(feed => (feed.events || [])
        .filter(event => isLiveEvent(event))
        .map(event => ({ event, leagueCode: feed.code })));
      // Conservative SportScore -> ESPN live-event linking. Require exact normalized
      // home/away teams, a close kickoff timestamp, compatible competition names,
      // and one unique ESPN candidate. No fuzzy team-only links are accepted.
      const normalizeCrossFeedName = normalizeCrossFeedTeamName;
      const leagueTokens = value => normalizeCrossFeedName(value).split(" ")
        .filter(token => token && !["league","cup","championship","division","premier","national"].includes(token));
      const compatibleCompetitions = (left, right) => {
        const a = leagueTokens(left), b = leagueTokens(right);
        if (!a.length || !b.length) return false;
        const overlap = a.filter(token => b.includes(token)).length;
        return overlap / Math.min(a.length, b.length) >= 0.6;
      };
      const espnLiveCandidates = [];
      for (const feed of scoreboard.body.feeds) {
        if (!SCOREBOARD_LEAGUES.includes(String(feed.code || ""))) continue;
        for (const candidate of (feed.events || [])) {
          if (!isLiveEvent(candidate) || !candidate.id) continue;
          const sides = candidate.competitions?.[0]?.competitors || [];
          const home = sides.find(side => side.homeAway === "home") || sides[0] || {};
          const away = sides.find(side => side.homeAway === "away") || sides[1] || {};
          const league = candidate.competitions?.[0]?.name || candidate.league?.name || candidate.leagueName || "";
          espnLiveCandidates.push({ feedCode: String(feed.code), event: candidate,
            home: normalizeCrossFeedName(home.team?.displayName || home.team?.name),
            away: normalizeCrossFeedName(away.team?.displayName || away.team?.name),
            league, kickoff: Date.parse(candidate.date || "") });
        }
      }
      const usedEspnEvents = new Set(liveEvents.map(item =>
        item.event.espnEventId && item.event.espnLeagueCode
          ? String(item.event.espnLeagueCode) + ":" + String(item.event.espnEventId) : ""
      ).filter(Boolean));
      const espnLinkAudit = { attempted: 0, linked: 0, noCandidate: 0, ambiguous: 0 };
      for (const item of liveEvents) {
        const event = item.event;
        if (!/^sportscore(?::|-widget:)/.test(String(event.id || "")) ||
            (event.espnEventId && event.espnLeagueCode)) continue;
        espnLinkAudit.attempted++;
        const sides = event.competitions?.[0]?.competitors || [];
        const home = normalizeCrossFeedName((sides.find(side => side.homeAway === "home") || sides[0])?.team?.displayName || "");
        const away = normalizeCrossFeedName((sides.find(side => side.homeAway === "away") || sides[1])?.team?.displayName || "");
        const sportLeague = event.leagueName || event.competitions?.[0]?.name || event.league?.name || "";
        const kickoff = Date.parse(event.date || "");
        if (!home || !away || !sportLeague) { espnLinkAudit.noCandidate++; continue; }
        const match = findUniqueEspnLiveCandidate({
          home, away, league: sportLeague, kickoff, candidates: espnLiveCandidates,
          used: usedEspnEvents, normalizeTeam: normalizeCrossFeedName,
          compatibleCompetitions, maxKickoffDeltaMs: 8 * 60 * 60 * 1000
        });
        if (match.candidate) {
          event.espnEventId = String(match.candidate.event.id);
          event.espnLeagueCode = match.candidate.feedCode;
          usedEspnEvents.add(match.candidate.feedCode + ":" + String(match.candidate.event.id));
          espnLinkAudit.linked++;
        } else if (match.reason === "ambiguous") espnLinkAudit.ambiguous++;
        else espnLinkAudit.noCandidate++;
      }
      console.log("[GoalMatrix SportScore-ESPN fixture link]", JSON.stringify(espnLinkAudit));
      const sportScoreLiveExists = liveEvents.some(item => String(item.event.id).startsWith("sportscore:"));
      const sportScoreLiveStatsByPair = new Map();
      // Reuse one live-fixture response for both direct stats and the detail-slug map.
      let sportScoreLiveFixturesForSlugMap = null;
      let sportScoreLivePayloadForSlugMap = null;
      // Load direct live stats for every live scoreboard, not only SportScore-ID fixtures.
      // This is a fallback when another provider's summary omits SOT/corners.
      if (liveEvents.length) {
        try {
          const liveDate = date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8);
          const liveResponse = await fetchSportScoreLiveFixtureCatalog(liveDate);
          if (liveResponse.ok) {
            const livePayload = liveResponse.payload;
            const liveFixtures = extractFixtureArray(livePayload);
            sportScoreLivePayloadForSlugMap = livePayload;
            sportScoreLiveFixturesForSlugMap = liveFixtures;
            const normalizeDirectTeam = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
            const refreshedSlugMap = new Map();
            for (const fixture of liveFixtures) {
              const statusText = [fixture.status, fixture.status_text, fixture.status_name, fixture.state, fixture.minute, fixture.elapsed].filter(v => v != null).map(v => typeof v === "object" ? JSON.stringify(v) : String(v)).join(" ").toLowerCase();
              if (/finished|full time|ended|complete|not started|upcoming|scheduled|postponed|cancelled/.test(statusText)) continue;
              const home = fixture.home?.name || fixture.home_team?.name || fixture.home_name || (typeof fixture.home === "string" ? fixture.home : "");
              const away = fixture.away?.name || fixture.away_team?.name || fixture.away_name || (typeof fixture.away === "string" ? fixture.away : "");
              const h = normalizeDirectTeam(home), a = normalizeDirectTeam(away);
              if (!h || !a) continue;
              // Index the full fixture payload: SOT may be nested outside fixture.stats.
              // The shared parser decides whether it contains a complete, verified SOT pair.
              sportScoreLiveStatsByPair.set(h + "|" + a, fixture);
              sportScoreLiveStatsByPair.set(a + "|" + h, fixture);
              let slug = fixture.slug || fixture.match_slug || fixture.matchSlug || "";
              if (!slug && fixture.url) {
                try {
                  const segments = new URL(String(fixture.url), "https://sportscore.com").pathname.split("/").filter(Boolean);
                  const matchIndex = segments.indexOf("match");
                  slug = matchIndex >= 0 ? (segments[matchIndex + 1] || segments[matchIndex + 2] || "") : (segments[segments.length - 1] || "");
                } catch {}
              }
              if (!slug && !/^\d+$/.test(String(fixture.id || ""))) slug = String(fixture.id || "");
              if (!slug) slug = h.replace(/\s+/g, "-") + "-vs-" + a.replace(/\s+/g, "-");
              refreshedSlugMap.set(h + "|" + a, String(slug));
              refreshedSlugMap.set(a + "|" + h, String(slug));
            }
            // Reuse this same live-fixtures response for detail-slug resolution below.
            // The previous code fetched the identical endpoint a second time every scan,
            // doubling traffic and increasing the chance of SportScore HTTP 429 throttling.
            if (refreshedSlugMap.size) {
              sportScoreWidgetSlugCache.map = refreshedSlugMap;
              sportScoreWidgetSlugCache.at = Date.now();
            }
            console.log("SportScore direct live stats feed:", JSON.stringify({
              httpStatus: liveResponse.status,
              fixtures: liveFixtures.length,
              fixturesIndexedForSot: sportScoreLiveStatsByPair.size / 2,
              detailSlugs: refreshedSlugMap.size / 2,
              duplicateFixtureFetchAvoided: true
            }));
          }
        } catch (error) { console.warn("SportScore direct live stats feed unavailable:", error.message || "request failed"); }
      }
      if (liveEvents.length && Date.now() - sportScoreWidgetSlugCache.at > 45000) {
        try {
          // The direct-stats request above already fetched this exact live-fixtures
          // endpoint. Reuse it instead of issuing a duplicate request every scan.
          let payload = sportScoreLivePayloadForSlugMap;
          let liveSlugFixtures = sportScoreLiveFixturesForSlugMap;
          // Preserve the old independent fallback when the direct-stats request failed.
          if (!Array.isArray(liveSlugFixtures) || liveSlugFixtures.length === 0) {
            const liveDateForSlugMap = date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8);
            const response = await fetch("https://sportscore.com/api/v1/fixtures/?sport=football&date=" + liveDateForSlugMap + "&status=live&limit=200", {
              headers: { "Accept": "application/json" },
              signal: AbortSignal.timeout(8000)
            });
            if (response.ok) {
              payload = await response.json();
              liveSlugFixtures = extractFixtureArray(payload);
            }
          }
          if (Array.isArray(liveSlugFixtures)) {
            const normalizeTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
            const map = new Map();
            for (const match of liveSlugFixtures) {
              const homeName = match.home?.name || match.home_team?.name || match.home_name || (typeof match.home === "string" ? match.home : "");
              const awayName = match.away?.name || match.away_team?.name || match.away_name || (typeof match.away === "string" ? match.away : "");
              if (!homeName || !awayName) continue;
              let matchSlug = match.slug || match.match_slug || match.matchSlug || "";
              if (!matchSlug && match.url) {
                try {
                  const pathname = new URL(String(match.url), "https://sportscore.com").pathname;
                  const segments = pathname.split("/").filter(Boolean);
                  const matchIndex = segments.indexOf("match");
                  matchSlug = matchIndex >= 0 ? (segments[matchIndex + 1] || segments[matchIndex + 2] || "") : (segments[segments.length - 1] || "");
                } catch {}
              }
              if (!matchSlug) continue;
              const home = normalizeTeam(homeName), away = normalizeTeam(awayName);
              if (home && away) {
                map.set(home + "|" + away, String(matchSlug));
                map.set(away + "|" + home, String(matchSlug));
              }
            }
            sportScoreWidgetSlugCache.map = map;
            sportScoreWidgetSlugCache.at = Date.now();
            console.log("SportScore detail slug map refreshed:", JSON.stringify({ rootKeys: Object.keys(payload || {}), matches: liveSlugFixtures.length, slugs: map.size, firstMatchKeys: Object.keys(liveSlugFixtures[0] || {}), firstMatch: liveSlugFixtures.slice(0, 2).map(match => ({ home: match.home?.name || match.home, away: match.away?.name || match.away, slug: match.slug, id: match.id, url: match.url, status: match.status })) }));
          }
        } catch (error) {
          console.warn("SportScore detail slug map refresh failed:", error.message || "unknown error");
        }
      }
      // Rotate across the complete live scoreboard. A fixed first-60 slice
      // permanently excluded fixtures beyond that position from detail refreshes.
      const scheduleNow = Date.now();
      // Build the adaptive request budget from fixtures that really need SportScore detail.
      // Direct, verified SOT feeds and fixtures without a resolvable detail slug do not
      // consume this budget. Missing SOT remains unknown; it is never converted to zero.
      const sportScoreScheduleEntries = liveEvents.map((item, index) => {
        const event = item.event;
        const eventId = String(event.id || "");
        const sides = event.competitions?.[0]?.competitors || [];
        const homeName = (sides.find(side => side.homeAway === "home") || sides[0])?.team?.displayName || "";
        const awayName = (sides.find(side => side.homeAway === "away") || sides[1])?.team?.displayName || "";
        const homeKey = normalizeSportScoreTeam(homeName);
        const awayKey = normalizeSportScoreTeam(awayName);
        const pair = homeKey + "|" + awayKey;
        const reversePair = awayKey + "|" + homeKey;
        const direct = sportScoreLiveStatsByPair.get(pair) || sportScoreLiveStatsByPair.get(reversePair);
        const directSot = direct ? parseSportScoreSot(direct, homeName, awayName) : null;
        const suffix = eventId.replace(/^sportscore(?:-widget)?:/, "");
        const slug = sportScoreWidgetSlugCache.map.get(pair) || sportScoreWidgetSlugCache.map.get(reversePair) ||
          ((eventId.startsWith("sportscore:") || eventId.startsWith("sportscore-widget:")) &&
            !/^\d+$/.test(suffix) && !suffix.includes(":") ? suffix : "");
        const cached = slug ? sportScoreMatchDetailCache.get(slug) : null;
        const cachedSot = cached ? parseSportScoreSot(cached.payload, homeName, awayName) : null;
        const parsed = cachedSot && (cachedSot.home != null || cachedSot.away != null) ? cachedSot : directSot;
        const cacheStillFresh = cached && Date.now() - cached.at < SPORT_SCORE_DETAIL_CACHE_MS;
        const budgetParticipant = Boolean(slug) && !(directSot && directSot.available);
        const requestCandidate = budgetParticipant && !cacheStillFresh;
        const lastRequestAt = slug ? (sportScoreFixtureRequestState.get(slug) || 0) : 0;
        const cyclesWaiting = sportScoreDetailCycleWaits.get(eventId)?.cycles || 0;
        return {
          item, index, budgetParticipant, requestCandidate, slug, parsed, lastRequestAt,
          cyclesWaiting: requestCandidate ? cyclesWaiting : 0,
          priority: getSportScoreSotPriority(parsed),
          overdueMs: Number.NEGATIVE_INFINITY
        };
      });
      const adaptiveCandidates = sportScoreScheduleEntries.filter(entry => entry.budgetParticipant);
      const sportScoreAdaptiveRefreshScale = getSportScoreAdaptiveRefreshScale(
        adaptiveCandidates.map(entry => entry.parsed),
        SPORT_SCORE_DETAIL_MAX_REQUESTS_PER_WINDOW,
        SPORT_SCORE_DETAIL_RATE_WINDOW_MS
      );
      for (const entry of adaptiveCandidates) {
        const intervalMs = getSportScoreAdaptiveRefreshIntervalMs(entry.parsed, sportScoreAdaptiveRefreshScale);
        entry.overdueMs = entry.lastRequestAt
          ? scheduleNow - (entry.lastRequestAt + intervalMs)
          : Number.POSITIVE_INFINITY;
      }
      // Oldest overdue eligible fixture first prevents starvation; SOT priority
      // breaks ties and is reflected in the shorter adaptive interval for positive SOT.
      const liveWork = sortSportScoreRefreshCandidates(sportScoreScheduleEntries)
        .map(entry => entry.item);
      // Adaptive intervals keep aggregate planned demand within the unchanged
      // 12 requests / 60 seconds ceiling. A 429 cooldown still pauses all outbound calls.
      const work = liveWork;
      // Reserve the current rotation position until we know which fixture was
      // actually blocked. A provider 429 can arrive part-way through a batch.
      const detailBudgetUsed = sportScoreDetailRequestTimes.filter(at => Date.now() - at < SPORT_SCORE_DETAIL_RATE_WINDOW_MS).length;
      const detailBudgetAvailable = Math.max(0, SPORT_SCORE_DETAIL_MAX_REQUESTS_PER_WINDOW - detailBudgetUsed);
      let cursor = 0;
      let rotationBlockedIndex = null;
      const markRotationBlocked = index => {
        if (rotationBlockedIndex === null || index < rotationBlockedIndex) rotationBlockedIndex = index;
      };
      const matches = [];
      let espnProviderDiagnosticSample = null;
      const scannerScope = cloudAlertOnly ? "cloud-alert" : matrixAlertOnly ? "matrix-alert" : highActivityOnly ? "high-activity" : "default";
      const sportScoreDetailDiagnostics = { ok: 0, notFound: 0, otherErrors: 0, localBudgetLimited: 0, provider429: 0, providerCooldownSkipped: 0, cachedDetailHits: 0, newRequests: 0, cacheHits: 0, inflightHits: 0, statuses: {}, slugSamples: [], minuteSamples: [], sample: null, unmatchedLabels: [] };
      const sportScoreCycleFixtureAudits = [];
      const espnSummaryDiagnostics = { attempted: 0, httpOk: 0, httpErrors: {}, timeoutErrors: 0, missingBoxscoreTeams: 0, teamsFound: 0, teamsWithShotStats: 0, unmatchedSportScoreLabels: [] };
      const pitchSportScoreFallbackDiagnostics = { attempted: 0, fixtureMatched: 0, detailFetched: 0, supplied: 0, noMatch: 0 };
      const pitchApiSportScoreFallbackDiagnostics = { keyConfigured: Boolean(process.env.PITCH_API_KEY), attempted: 0, fixtureMatched: 0, liveFetched: 0, liveNotConfirmed: 0, supplied: 0, skippedRateLimit: 0, errors: 0, noCandidate: 0, ambiguousCandidates: 0, badIdFormat: 0, unmatchedSamples: [] };
      // Diagnostics only: one compact record per SportScore-path fixture, read at the end of the cycle.
      const sotFunnelRecords = [];
      const workers = Array.from({ length: Math.min(8, work.length) }, async () => {
        while (cursor < work.length) {
          const itemIndex = cursor++;
          const item = work[itemIndex];
          const event = item.event;
          try {
            const eventId = String(event.id);
            if (eventId.startsWith("sportscore:") || eventId.startsWith("sportscore-widget:")) {
              const suffix = eventId.startsWith("sportscore-widget:")
                ? eventId.slice("sportscore-widget:".length)
                : eventId.slice("sportscore:".length);
              const homeName = event.competitions?.[0]?.competitors?.find(team => team.homeAway === "home")?.team?.displayName || "";
              const awayName = event.competitions?.[0]?.competitors?.find(team => team.homeAway === "away")?.team?.displayName || "";
              const normalizeTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
              const pair = normalizeTeam(homeName) + "|" + normalizeTeam(awayName);
              const reversePair = normalizeTeam(awayName) + "|" + normalizeTeam(homeName);
              let slug = sportScoreWidgetSlugCache.map.get(pair) || sportScoreWidgetSlugCache.map.get(reversePair) || (/^\d+$/.test(suffix) || suffix.includes(":") ? "" : suffix);
              let detail;
              let staleDetailForDisplay = null;
              let staleDetailObservedAt = null;
              const directLiveMatch = sportScoreLiveStatsByPair.get(pair) || sportScoreLiveStatsByPair.get(reversePair);
              const directSot = parseSportScoreSot(directLiveMatch, homeName, awayName);
              if (directLiveMatch && directSot.available) {
                detail = directLiveMatch;
                sportScoreDetailDiagnostics.ok++;
              } else if (slug) {
                if (sportScoreDetailDiagnostics.slugSamples.length < 5) sportScoreDetailDiagnostics.slugSamples.push({ home: homeName, away: awayName, slug });
                const cachedForSchedule = sportScoreMatchDetailCache.get(slug);
                const cachedSotForSchedule = cachedForSchedule
                  ? parseSportScoreSot(cachedForSchedule.payload, homeName, awayName)
                  : null;
                const lastDetailRequestAt = sportScoreFixtureRequestState.get(slug) || 0;
                const parsedForRefresh = cachedSotForSchedule && (cachedSotForSchedule.home != null || cachedSotForSchedule.away != null)
                  ? cachedSotForSchedule
                  : directSot;
                const refreshIntervalMs = getSportScoreAdaptiveRefreshIntervalMs(parsedForRefresh, sportScoreAdaptiveRefreshScale);
                const cacheStillFresh = cachedForSchedule && Date.now() - cachedForSchedule.at < SPORT_SCORE_DETAIL_CACHE_MS;
                const refreshDue = shouldRefreshSportScoreDetail({ lastRequestAt: lastDetailRequestAt, now: Date.now(), parsed: parsedForRefresh, refreshIntervalMs, cacheFresh: Boolean(cacheStillFresh) });
                if (!refreshDue && !cacheStillFresh) {
                  if (cachedForSchedule) {
                    staleDetailForDisplay = cachedForSchedule.payload;
                    staleDetailObservedAt = cachedForSchedule.at;
                  }
                  sportScoreDetailDiagnostics.refreshIntervalSkipped =
                    (sportScoreDetailDiagnostics.refreshIntervalSkipped || 0) + 1;
                  sportScoreCycleFixtureAudits.push({
                    eventId, slug, home: homeName, away: awayName,
                    audit: { newRequests: 0, cacheHits: 0, inflightHits: 0, refreshSkipped: true }
                  });
                } else {
                  const fixtureCycleAudit = { newRequests: 0, cacheHits: 0, inflightHits: 0 };
                sportScoreCycleFixtureAudits.push({ eventId, slug, home: homeName, away: awayName, audit: fixtureCycleAudit });
                let detailResult = await fetchSportScoreMatchDetail(slug, fixtureCycleAudit, scannerScope);
                if (detailResult.cooldown || detailResult.rateLimited || detailResult.provider429) markRotationBlocked(itemIndex);
                if (detailResult.status === 404 && slug.includes("-vs-")) {
                  const parts = slug.split("-vs-");
                  if (parts.length === 2) {
                    const reverseSlug = parts[1] + "-vs-" + parts[0];
                    const reverseResult = await fetchSportScoreMatchDetail(reverseSlug, fixtureCycleAudit, scannerScope);
                    if (reverseResult.cooldown || reverseResult.rateLimited || reverseResult.provider429) markRotationBlocked(itemIndex);
                    if (reverseResult.ok) { slug = reverseSlug; detailResult = reverseResult; }
                    else {
                      if (reverseResult.stalePayload) { staleDetailForDisplay = reverseResult.stalePayload; staleDetailObservedAt = reverseResult.staleAt || null; }
                      const statusKey = String(reverseResult.status);
                      sportScoreDetailDiagnostics.statuses[statusKey] = (sportScoreDetailDiagnostics.statuses[statusKey] || 0) + 1;
                      if (reverseResult.rateLimited) sportScoreDetailDiagnostics.localBudgetLimited++;
                      if (reverseResult.provider429) sportScoreDetailDiagnostics.provider429++;
                      else if (reverseResult.cooldown) sportScoreDetailDiagnostics.providerCooldownSkipped++;
                    }
                  }
                }
                if (!detailResult.ok) {
                  if (detailResult.stalePayload) { staleDetailForDisplay = detailResult.stalePayload; staleDetailObservedAt = detailResult.staleAt || null; }
                  const statusKey = String(detailResult.status);
                  sportScoreDetailDiagnostics.statuses[statusKey] = (sportScoreDetailDiagnostics.statuses[statusKey] || 0) + 1;
                  if (detailResult.rateLimited) sportScoreDetailDiagnostics.localBudgetLimited++;
                  if (detailResult.provider429) sportScoreDetailDiagnostics.provider429++;
                  else if (detailResult.cooldown) sportScoreDetailDiagnostics.providerCooldownSkipped++;
                  if (detailResult.status === 404) sportScoreDetailDiagnostics.notFound++;
                  else sportScoreDetailDiagnostics.otherErrors++;
                } else {
                  detail = detailResult.payload;
                  sportScoreDetailDiagnostics.ok++;
                  if (detailResult.cached) sportScoreDetailDiagnostics.cachedDetailHits++;
                }
                }
              } else {
                sportScoreDetailDiagnostics.noSlug = (sportScoreDetailDiagnostics.noSlug || 0) + 1;
                sportScoreCycleFixtureAudits.push({ eventId, slug: null, home: homeName, away: awayName, audit: { newRequests: 0, cacheHits: 0, inflightHits: 0 } });
              }
              // Never drop a live fixture because a statistics provider is throttling
              // or cannot resolve its detail slug. Keep both teams in the API response
              // with explicitly unavailable metrics so independent fallbacks can still
              // match the fixture and supply real values; nulls are never treated as 0.
              if (!detail) {
                detail = {
                  home: { name: homeName },
                  away: { name: awayName },
                  stats: []
                };
              }
              const root = detail.match || detail.data || detail.fixture || detail;
              const sportScoreSot = parseSportScoreSot(detail, homeName, awayName);
              if (sportScoreDetailDiagnostics.minuteSamples.length < 8) sportScoreDetailDiagnostics.minuteSamples.push({ home: root.home || homeName, away: root.away || awayName, live_minute: root.live_minute ?? null, minute: root.minute ?? null, elapsed: root.elapsed ?? null, status_text: root.status_text ?? null, time: root.time ?? null, trackerKeys: root.tracker && typeof root.tracker === "object" ? Object.keys(root.tracker).slice(0, 10) : [], statsCount: Array.isArray(root.stats) ? root.stats.length : null, statsSample: Array.isArray(root.stats) ? root.stats.length : null });
              if (!sportScoreDetailDiagnostics.sample) {
                const paths = [];
                const inspect = (node, path = "", depth = 0) => {
                  if (!node || typeof node !== "object" || depth > 5 || paths.length >= 50) return;
                  if (Array.isArray(node)) {
                    if (node.length) inspect(node[0], path + "[0]", depth + 1);
                    return;
                  }
                  for (const [key, value] of Object.entries(node)) {
                    const next = path ? path + "." + key : key;
                    if (/stat|corner|attack|possession|expected|home|away|slug|match/i.test(key)) {
                      paths.push({ path: next, type: Array.isArray(value) ? "array" : typeof value, sample: value == null || typeof value !== "object" ? value : undefined });
                    }
                    if (value && typeof value === "object") inspect(value, next, depth + 1);
                  }
                };
                inspect(root);
                sportScoreDetailDiagnostics.sample = { eventId: String(event.id), rootKeys: Object.keys(root || {}), minuteCandidates: { live_minute: root.live_minute ?? null, minute: root.minute ?? null, elapsed: root.elapsed ?? null, status_text: root.status_text ?? null, time: root.time ?? null, trackerType: Array.isArray(root.tracker) ? "array" : typeof root.tracker, trackerKeys: root.tracker && typeof root.tracker === "object" ? Object.keys(root.tracker).slice(0, 20) : [], incidentKeys: Array.isArray(root.incidents) && root.incidents[0] && typeof root.incidents[0] === "object" ? Object.keys(root.incidents[0]).slice(0, 20) : [] }, paths: paths.slice(0, 40) };
              }
              const statsRows = [];
              const visited = new Set();
              const walk = (node, depth = 0) => {
                if (!node || typeof node !== "object" || depth > 8 || visited.has(node)) return;
                visited.add(node);
                if (Array.isArray(node)) {
                  for (const item of node) walk(item, depth + 1);
                  return;
                }
                const label = String(node.name || node.key || node.title || node.label || node.stat || node.type || node.stat_name || node.statName || node.short_name || node.shortName || node.abbreviation || node.abbr || node.display_name || node.displayName || node.description || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                const home = node.home ?? node.home_value ?? node.homeValue ?? node.home_team ?? node.homeTeam ?? node.value_home ?? node.home_score;
                const away = node.away ?? node.away_value ?? node.awayValue ?? node.away_team ?? node.awayTeam ?? node.value_away ?? node.away_score;
                const relevantLiveMetric = /^(shots_on_target|shots_on_goal|shots_on_target_total|sot|on_target|total_shots|shots_total|shot_attempts|shots_off_target|off_target_shots|shots_off_goal|shots_in_box|shots_inside_box|shots_in_penalty_area|shots_inside_penalty_area|total_shots_inside_box|total_shots_in_box|shots_on_target_inside_box|shots_on_target_in_box|shots_on_target_inside_penalty_area|shots_on_target_in_penalty_area|shots_on_target_from_inside_box|on_target_inside_box|big_chances|big_chance|big_chances_created|big_chance_created|corners|corner|corner_kicks|corner_kick|cornerkicks|cornerkick|won_corners|corners_won|corner_kicks_won|corner_kicks_total|total_corners|corners_total|total_corner_kicks|total_corner_kicks_won|attacks|total_attacks|attacks_for|total_attacks_for|dangerous_attacks|dangerous_attacks_for|dangerous_attacks_created|red_cards|red_card|red_cards_total|red_card_total|possession|ball_possession|possession_percentage|possession_pct|ball_possession_percentage|expected_goals|xg|x_goals|x_goal|xgoals|expected_goals_xg|expected_goals_for|expected_goals_total|expected_goals_scored)$/.test(label);
                if (relevantLiveMetric && home != null && away != null && (typeof home !== "object") && (typeof away !== "object")) statsRows.push({ label, home, away });
                else if (label && home != null && away != null && typeof home !== "object" && typeof away !== "object" &&
                  sportScoreDetailDiagnostics.unmatchedLabels.length < 40 &&
                  !sportScoreDetailDiagnostics.unmatchedLabels.includes(label)) {
                  // Diagnostic only: numeric stat labels dropped by the whitelist.
                  sportScoreDetailDiagnostics.unmatchedLabels.push(label);
                }
                for (const [key, value] of Object.entries(node)) {
                  if (["home","away","home_value","away_value","homeValue","awayValue","value_home","value_away"].includes(key)) continue;
                  walk(value, depth + 1);
                }
              };
              walk(root);
              if (sportScoreDetailDiagnostics.sample?.eventId === String(event.id)) {
                sportScoreDetailDiagnostics.sample.statLabels = statsRows.slice(0, 30).map(row => ({ label: row.label, home: row.home, away: row.away }));
              }
              const readStat = (side, aliases, exactOnly = false) => {
                                let found = null;
                for (const alias of aliases) {
                  found = statsRows.find(row => row.label === alias);
                  if (found) break;
                }
                // Providers often append qualifiers such as "(including penalties)" to a
                // stat label. Keep exact alias priority, then accept a qualified version
                // of a known label while rejecting percentages/rates.
                if (!found && !exactOnly) {
                  const qualifiedAliases = aliases.filter(alias => String(alias).length >= 5);
                  found = statsRows.find(row =>
                    qualifiedAliases.some(alias => row.label.startsWith(alias + "_")) &&
                    !/(percentage|percent|rate|per_game|average)/.test(row.label)
                  ) || null;
                }
                if (!found) return null;
                const raw = found[side];
                const n = Number.parseFloat(String(raw).replace("%", "").replace(",", "."));
                return Number.isFinite(n) ? n : null;
              };
              // SportScore exposes red cards in the match incident timeline as well as
              // (on some fixtures) a statistics row. Use the incident timeline as a
              // fallback so a card already present on the first scan is not missed.
              const redCardIncidents = (Array.isArray(root.incidents) ? root.incidents : [])
                .map(incident => {
                  const incidentType = String(incident?.type ?? incident?.name ?? incident?.description ?? "").toLowerCase();
                  const incidentTypeId = Number(incident?.type_id ?? incident?.typeId);
                  const isRedCard = /red.?card|second.?yellow|yellow.?red/.test(incidentType) || incidentTypeId === 418;
                  if (!isRedCard) return null;
                  const rawSide = String(incident?.side ?? "").toLowerCase().trim();
                  const sideIndex = incident?.is_home === true || /^(home|host|h|1)$/.test(rawSide) ? 0
                    : incident?.is_home === false || /^(away|guest|a|2)$/.test(rawSide) ? 1 : -1;
                  if (sideIndex < 0) return null;
                  const rawMinute = String(incident?.time ?? incident?.minute ?? incident?.elapsed ?? "").trim();
                  const minuteMatch = rawMinute.match(/^([0-9]{1,3})/);
                  const minute = minuteMatch ? Number(minuteMatch[1]) : NaN;
                  return { sideIndex, minute: Number.isFinite(minute) ? minute : null };
                })
                .filter(Boolean);
              const incidentRedCardCounts = [
                redCardIncidents.filter(incident => incident.sideIndex === 0).length,
                redCardIncidents.filter(incident => incident.sideIndex === 1).length
              ];
              const hasIncidentTimeline = Array.isArray(root.incidents);
              let statsSource = "SportScore";
              const values = [
                { team: homeName, homeAway: "home", shotsOnTarget: sportScoreSot.home, shotsInBox: readStat("home", ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]), totalShots: readStat("home", ["total_shots","shots_total","shots","shot_attempts","total_shots_for"]), shotsOffTarget: readStat("home", ["shots_off_target","off_target_shots","shots_off_goal","shots_off_target_total"]), shotsOnTargetInsideBox: readStat("home", ["shots_on_target_inside_box","shots_on_target_in_box","shots_on_target_inside_penalty_area","shots_on_target_in_penalty_area","shots_on_target_from_inside_box","on_target_inside_box"]), psxg: readStat("home", ["psxg","post_shot_xg","post_shot_expected_goals","expected_goals_on_target","xgot"]), boxEntries: readStat("home", ["box_entries","penalty_area_entries","entries_into_box","touches_in_opposition_box"]), keyPasses: readStat("home", ["key_passes","key_pass","keypasses"]), progressivePasses: readStat("home", ["progressive_passes","progressive_pass","progressivepasses"]), bigChances: readStat("home", ["big_chances","big_chance","big_chances_created","big_chance_created"]), corners: readStat("home", ["corners","corner","corner_kicks","corner_kick","cornerkicks","cornerkick","won_corners","corners_won","corner_kicks_won","corner_kicks_total","total_corners","corners_total","total_corner_kicks","total_corner_kicks_won"]), attacks: readStat("home", ["attacks","total_attacks","attacks_for","total_attacks_for"]), dangerousAttacks: readStat("home", ["dangerous_attacks","dangerous_attacks_for","dangerous_attacks_created"]), redCards: readStat("home", ["red_cards","red_card","red_cards_total","red_card_total"]) ?? (hasIncidentTimeline ? incidentRedCardCounts[0] : null), possession: readStat("home", ["possession","ball_possession","possession_percentage","possession_pct","ball_possession_percentage"]), xG: readStat("home", ["expected_goals","xg","x_goals","x_goal","xgoals","expected_goals_xg","expected_goals_for","expected_goals_total","expected_goals_scored"]) },
                { team: awayName, homeAway: "away", shotsOnTarget: sportScoreSot.away, shotsInBox: readStat("away", ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]), totalShots: readStat("away", ["total_shots","shots_total","shots","shot_attempts","total_shots_for"]), shotsOffTarget: readStat("away", ["shots_off_target","off_target_shots","shots_off_goal","shots_off_target_total"]), shotsOnTargetInsideBox: readStat("away", ["shots_on_target_inside_box","shots_on_target_in_box","shots_on_target_inside_penalty_area","shots_on_target_in_penalty_area","shots_on_target_from_inside_box","on_target_inside_box"]), psxg: readStat("away", ["psxg","post_shot_xg","post_shot_expected_goals","expected_goals_on_target","xgot"]), boxEntries: readStat("away", ["box_entries","penalty_area_entries","entries_into_box","touches_in_opposition_box"]), keyPasses: readStat("away", ["key_passes","key_pass","keypasses"]), progressivePasses: readStat("away", ["progressive_passes","progressive_pass","progressivepasses"]), bigChances: readStat("away", ["big_chances","big_chance","big_chances_created","big_chance_created"]), corners: readStat("away", ["corners","corner","corner_kicks","corner_kick","cornerkicks","cornerkick","won_corners","corners_won","corner_kicks_won","corner_kicks_total","total_corners","corners_total","total_corner_kicks","total_corner_kicks_won"]), attacks: readStat("away", ["attacks","total_attacks","attacks_for","total_attacks_for"]), dangerousAttacks: readStat("away", ["dangerous_attacks","dangerous_attacks_for","dangerous_attacks_created"]), redCards: readStat("away", ["red_cards","red_card","red_cards_total","red_card_total"]) ?? (hasIncidentTimeline ? incidentRedCardCounts[1] : null), possession: readStat("away", ["possession","ball_possession","possession_percentage","possession_pct","ball_possession_percentage"]), xG: readStat("away", ["expected_goals","xg","x_goals","x_goal","xgoals","expected_goals_xg","expected_goals_for","expected_goals_total","expected_goals_scored"]) }
              ];
              // Diagnostics only: which teams had SOT straight from SportScore, before any fallback.
              const funnelSs = values.slice(0, 2).map(team => team.shotsOnTarget != null);
              const funnelEspn = [false, false];
              // Reverse fallback: when SportScore recognizes a live fixture but has no stats,
              // look for the exact same fixture in PitchAPI's free live catalogue.
              // This is fill-only; SOT is read only from explicit SOT fields and is never
              // inferred from total shots or shot counts.
              if (process.env.PITCH_API_KEY && values.length >= 2 &&
                  values.some(team => ["shotsOnTarget","shotsInBox","bigChances","corners","possession","xG"].some(key => team[key] == null))) {
                pitchApiSportScoreFallbackDiagnostics.attempted++;
                try {
                  const isoDate = /^\d{8}$/.test(String(date || ""))
                    ? String(date).slice(0,4) + "-" + String(date).slice(4,6) + "-" + String(date).slice(6,8)
                    : new Date().toISOString().slice(0,10);
                  const pitchDay = await pitchGet("/v1/date/" + isoDate + "?status=all", 60000);
                  let pitchRows = Array.isArray(pitchDay?.data?.matches) ? pitchDay.data.matches : [];
                  const homeKey = normalizePitchApiTeamName(homeName);
                  const awayKey = normalizePitchApiTeamName(awayName);
                  const sportKickoff = Date.parse(event.date || "");
                  const sportLeagueName = event.leagueName || event.competitions?.[0]?.name || "";
                  const sportCountryName = event.countryName || event.country?.name || event.country ||
                    event.competitions?.[0]?.country?.name || event.competitions?.[0]?.country || "";
                  // First use the inexpensive UTC-date catalogue. If it does not
                  // contain this exact fixture, resolve only the exact competition
                  // and country from PitchAPI's league catalogue.
                  let candidates = findPitchApiFixtureCandidates(pitchRows, {
                    homeName, awayName, kickoff: sportKickoff, maxKickoffDeltaMs: 8 * 60 * 60 * 1000
                  });
                  let catalogueSource = "date";
                  let leagueLookupReason = "";
                  let sameCountryLeagueNames = [];
                  if (candidates.length === 0 && sportLeagueName) {
                    const leagueResult = await getPitchApiLeagueFixtureRows(sportLeagueName, sportCountryName);
                    leagueLookupReason = leagueResult.reason || "";
                    sameCountryLeagueNames = leagueResult.sameCountryLeagueNames || [];
                    if (leagueResult.rows.length) {
                      pitchRows = leagueResult.rows;
                      candidates = findPitchApiFixtureCandidates(pitchRows, {
                        homeName, awayName, kickoff: sportKickoff, maxKickoffDeltaMs: 8 * 60 * 60 * 1000
                      });
                      catalogueSource = "league";
                    }
                  }
                  // The subsequent PitchAPI /live response must independently
                  // confirm live=true and freshness <=60s before any stat is accepted.
                  // Diagnostics only: why a fixture did not reach the PitchAPI live fetch.
                  {
                    const unmatchedReason = candidates.length === 0 ? "noCandidate"
                      : candidates.length > 1 ? "ambiguousCandidates"
                      : !/^m_[A-Za-z0-9]{6}$/.test(String(candidates[0].id || "")) ? "badIdFormat" : "";
                    if (unmatchedReason) {
                      pitchApiSportScoreFallbackDiagnostics[unmatchedReason]++;
                      if (pitchApiSportScoreFallbackDiagnostics.unmatchedSamples.length < 10) {
                        const sample = {
                          home: String(homeName).slice(0, 40), away: String(awayName).slice(0, 40),
                          reason: unmatchedReason, candidates: candidates.length, catalogueSource, leagueLookupReason,
                          sameCountryLeagueNames
                        };
                        if (unmatchedReason === "noCandidate") {
                          // Observability only: rank names from the already-loaded daily catalogue.
                          // This does not participate in fixture matching and makes no API request.
                          const editDistance = (left, right) => {
                            const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
                            for (let i = 1; i <= left.length; i++) {
                              let diagonal = previous[0];
                              previous[0] = i;
                              for (let j = 1; j <= right.length; j++) {
                                const above = previous[j];
                                previous[j] = Math.min(
                                  previous[j] + 1,
                                  previous[j - 1] + 1,
                                  diagonal + (left[i - 1] === right[j - 1] ? 0 : 1)
                                );
                                diagonal = above;
                              }
                            }
                            return previous[right.length];
                          };
                          const similarity = (left, right) => {
                            if (!left || !right) return 0;
                            return 1 - editDistance(left, right) / Math.max(left.length, right.length);
                          };
                          const nearest = pitchRows.map(row => {
                            const pitchHome = normalizePitchApiTeamName(row?.home_team?.name);
                            const pitchAway = normalizePitchApiTeamName(row?.away_team?.name);
                            const direct = (similarity(homeKey, pitchHome) + similarity(awayKey, pitchAway)) / 2;
                            const reverse = (similarity(homeKey, pitchAway) + similarity(awayKey, pitchHome)) / 2;
                            return {
                              score: Number(Math.max(direct, reverse).toFixed(3)),
                              orientation: direct >= reverse ? "same" : "reversed",
                              id: row?.id == null ? null : String(row.id),
                              home: String(row?.home_team?.name || "").slice(0, 60),
                              away: String(row?.away_team?.name || "").slice(0, 60),
                              league: String(row?.league?.name || row?.competition?.name || "").slice(0, 60),
                              kickoff: row?.start_time ?? row?.startTime ?? row?.date ?? row?.kickoff ?? row?.time ?? null,
                              status: row?.status?.name || row?.status?.state || row?.status || row?.status_text || null
                            };
                          }).sort((a, b) => b.score - a.score).slice(0, 3);
                          sample.nearestPitchCandidates = nearest;
                          console.info("[GoalMatrix PitchAPI noCandidate nearest]", JSON.stringify({
                            eventId, requested: { home: homeName, away: awayName },
                            catalogueDate: isoDate, catalogueSource, leagueLookupReason, catalogueSize: pitchRows.length, nearest
                          }));
                        }
                        pitchApiSportScoreFallbackDiagnostics.unmatchedSamples.push(sample);
                      }
                    }
                  }
                  if (candidates.length === 1 && /^m_[A-Za-z0-9]{6}$/.test(String(candidates[0].id || ""))) {
                    const pitchFixture = candidates[0];
                    pitchApiSportScoreFallbackDiagnostics.fixtureMatched++;
                    const now = Date.now();
                    while (pitchApiSportScoreFallbackRequestTimes.length &&
                      now - pitchApiSportScoreFallbackRequestTimes[0] >= 60000) {
                      pitchApiSportScoreFallbackRequestTimes.shift();
                    }
                    if (pitchApiSportScoreFallbackRequestTimes.length < 6) {
                      pitchApiSportScoreFallbackRequestTimes.push(now);
                      const livePayload = await pitchGet("/v1/matches/" +
                        encodeURIComponent(String(pitchFixture.id)) + "/live", 15000);
                      const liveData = livePayload?.data || {};
                      const liveRows = Array.isArray(liveData.stats) ? liveData.stats : [];
                      if (isPitchLivePayloadFresh(liveData, liveRows, 60)) {
                        pitchApiSportScoreFallbackDiagnostics.liveFetched++;
                        const sameOrientation = getPitchApiFixtureOrientation(
                          pitchFixture?.home_team?.name,
                          pitchFixture?.away_team?.name,
                          homeName,
                          awayName
                        ) === "same";
                        const readPitchLiveStat = (side, aliases, exactOnly = false) => {
                          for (const alias of aliases) {
                            const found = liveRows.find(stat =>
                              String(stat?.key || "").toLowerCase() === alias ||
                              String(stat?.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") === alias
                            );
                            if (found) {
                              const raw = found[side];
                              const isPossession = ["ball_possession", "possession", "possession_percentage"].includes(alias);
                              const parsed = parsePitchLiveStat(raw, isPossession ? { max: 100 } : {});
                              if (parsed !== null) return parsed;
                            }
                          }
                          if (!exactOnly) return null;
                          return null;
                        };
                        let supplied = false;
                        for (const team of values.slice(0, 2)) {
                          const targetSide = team.homeAway === "away" ? "away" : "home";
                          const sourceSide = sameOrientation ? targetSide : (targetSide === "home" ? "away" : "home");
                          const fill = (key, value) => {
                            if (fillPitchLiveStatIfMissing(team, key, value)) supplied = true;
                          };
                          fill("shotsOnTarget", readExactSotStat(liveRows, sourceSide));
                          fill("psxg", readPitchLiveStat(sourceSide, ["psxg","post_shot_xg","post_shot_expected_goals","expected_goals_on_target","xgot"]));
                          fill("boxEntries", readPitchLiveStat(sourceSide, ["box_entries","penalty_area_entries","entries_into_box","touches_in_opposition_box"]));
                          fill("keyPasses", readPitchLiveStat(sourceSide, ["key_passes","key_pass","keypasses"]));
                          fill("progressivePasses", readPitchLiveStat(sourceSide, ["progressive_passes","progressive_pass","progressivepasses"]));
                          fill("shotsInBox", readPitchLiveStat(sourceSide, [
                            "shots_inside_box","shots_in_box","shots_in_penalty_area","shots_inside_penalty_area"
                          ]));
                          fill("bigChances", readPitchLiveStat(sourceSide, ["big_chances","big_chance"]));
                          fill("corners", readPitchLiveStat(sourceSide, ["corners","corner_kicks","won_corners"]));
                          fill("possession", readPitchLiveStat(sourceSide, ["ball_possession","possession","possession_percentage"]));
                          fill("xG", readPitchLiveStat(sourceSide, ["expected_goals","xg"]));
                        }
                        if (supplied) {
                          statsSource = "SportScore+PitchAPI";
                          pitchApiSportScoreFallbackDiagnostics.supplied++;
                          console.log("[GoalMatrix SportScore PitchAPI live fallback]", JSON.stringify({
                            eventId, pitchMatchId: pitchFixture.id, home: homeName, away: awayName,
                            fields: values.slice(0,2).map(team => ({
                              side: team.homeAway, shotsOnTarget: team.shotsOnTarget,
                              shotsInBox: team.shotsInBox, bigChances: team.bigChances,
                              corners: team.corners, possession: team.possession, xG: team.xG
                            }))
                          }));
                        }
                      } else {
                        pitchApiSportScoreFallbackDiagnostics.liveNotConfirmed++;
                      }
                    } else {
                      pitchApiSportScoreFallbackDiagnostics.skippedRateLimit++;
                    }
                  }
                } catch (error) {
                  pitchApiSportScoreFallbackDiagnostics.errors++;
                  console.warn("[GoalMatrix SportScore PitchAPI live fallback unavailable]", JSON.stringify({
                    eventId, status: error.status || null, code: error.code || null,
                    message: String(error.message || "request failed").slice(0, 160)
                  }));
                }
              }
              // Diagnostics only: the fallback above fills nulls only, so SOT present now but not before came from PitchAPI.
              const funnelPit = values.slice(0, 2).map((team, index) => team.shotsOnTarget != null && !funnelSs[index]);
              // Last-known SOT is carried in a display-only field. It is deliberately
              // not copied into shotsOnTarget, which remains the sole scanner input.
              if (staleDetailForDisplay && staleDetailObservedAt) {
                const staleRoot = staleDetailForDisplay.match || staleDetailForDisplay.data || staleDetailForDisplay.fixture || staleDetailForDisplay;
                const staleRows = [];
                const staleVisited = new Set();
                const walkStaleSot = (node, depth = 0) => {
                  if (!node || typeof node !== "object" || depth > 8 || staleVisited.has(node)) return;
                  staleVisited.add(node);
                  if (Array.isArray(node)) { for (const item of node) walkStaleSot(item, depth + 1); return; }
                  const label = String(node.name || node.key || node.title || node.label || node.stat || node.type || node.stat_name || node.statName || node.short_name || node.shortName || node.abbreviation || node.abbr || node.display_name || node.displayName || node.description || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                  const home = node.home ?? node.home_value ?? node.homeValue ?? node.home_team ?? node.homeTeam ?? node.value_home ?? node.home_score;
                  const away = node.away ?? node.away_value ?? node.awayValue ?? node.away_team ?? node.awayTeam ?? node.value_away ?? node.away_score;
                  if (/^(shots_on_target|shots_on_goal|shots_on_target_total|sot|on_target)$/.test(label) && home != null && away != null && typeof home !== "object" && typeof away !== "object") staleRows.push({ label, home, away });
                  for (const [key, value] of Object.entries(node)) if (!["home","away","home_value","away_value","homeValue","awayValue","value_home","value_away"].includes(key)) walkStaleSot(value, depth + 1);
                };
                walkStaleSot(staleRoot);
                const staleRead = side => {
                  for (const alias of ["shots_on_target","shots_on_goal","shots_on_target_total","sot","on_target"]) {
                    const found = staleRows.find(row => row.label === alias);
                    if (found) { const n = Number.parseFloat(String(found[side]).replace(",", ".")); if (Number.isFinite(n)) return n; }
                  }
                  return null;
                };
                const staleHome = staleRead("home"), staleAway = staleRead("away");
                if (values[0].shotsOnTarget == null && staleHome != null) values[0].displayShotsOnTarget = staleHome;
                if (values[1].shotsOnTarget == null && staleAway != null) values[1].displayShotsOnTarget = staleAway;
              }
              // If this SportScore fixture replaced an ESPN scoreboard event, use
              // the preserved ESPN identity to independently cross-check cumulative SOT.
              // For other metrics, ESPN remains a fill-only fallback; SOT uses the
              // higher valid cumulative provider value to avoid stale undercounts.
              if (event.espnEventId && event.espnLeagueCode &&
                  (values.some(team => ["shotsOnTarget","shotsInBox","bigChances","corners","possession","xG"].some(key => team[key] == null)) ||
                   values.slice(0, 2).length === 2 && values.slice(0, 2).every(team => team.shotsOnTarget != null))) {
                try {
                  espnSummaryDiagnostics.attempted++;
                  const espnResult = await fetchEspnSoccerSummary(event.espnLeagueCode, event.espnEventId);
                  if (espnResult.cached) espnSummaryDiagnostics.cachedHits = (espnSummaryDiagnostics.cachedHits || 0) + 1;
                  if (espnResult.ok) {
                    espnSummaryDiagnostics.httpOk++;
                    const espnPayload = espnResult.payload;
                    const espnTeams = espnPayload?.boxscore?.teams || [];
                    if (!espnTeams.length) espnSummaryDiagnostics.missingBoxscoreTeams++;
                    const normalizeEspnMetric = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
                    for (const espnTeam of espnTeams) {
                      const target = values.find(team => team.homeAway === espnTeam.homeAway) ||
                        values.find(team => normalizeEspnMetric(team.team) === normalizeEspnMetric(espnTeam.team?.displayName || espnTeam.team?.name));
                      if (!target) continue;
                      const stats = Array.isArray(espnTeam.statistics) ? espnTeam.statistics : [];
                      const readEspnMetric = (...aliases) => {
                        const found = stats.find(stat => aliases.some(alias =>
                          [stat.name, stat.abbreviation, stat.displayName, stat.shortDisplayName].filter(Boolean).some(value => normalizeEspnMetric(value) === normalizeEspnMetric(alias))
                        ));
                        if (!found) return null;
                        const parsed = Number.parseFloat(String(found.displayValue ?? found.value ?? "").replace("%", ""));
                        return Number.isFinite(parsed) ? parsed : null;
                      };
                      const fallback = {
                        shotsOnTarget: readEspnMetric("shotsontarget", "shotsongoal", "sog"), psxg: readEspnMetric("psxg", "postshotxg", "postshotexpectedgoals", "expectedgoalsontarget", "xgot"), boxEntries: readEspnMetric("boxentries", "penaltyareaentries", "touchesinoppositionbox"), keyPasses: readEspnMetric("keypasses", "keypass"), progressivePasses: readEspnMetric("progressivepasses", "progressivepass"),
                        shotsInBox: readEspnMetric("shotsinbox", "shotsinsidebox", "shotsinpenaltyarea", "totalshotsinsidebox"),
                        bigChances: readEspnMetric("bigchances", "bigchance", "bigchancescreated"),
                        corners: readEspnMetric("woncorners", "cornerkicks", "corners"),
                        possession: readEspnMetric("possessionpct", "possession"),
                        xG: readEspnMetric("expectedgoals", "xg", "expectedgoalsfor")
                      };
                      for (const [key, value] of Object.entries(fallback)) {
                        if (key === "shotsOnTarget" && value != null) {
                          funnelEspn[target.homeAway === "away" ? 1 : 0] = true;
                          const previous = target[key];
                          if (previous != null && Number(previous) !== Number(value)) {
                            console.warn("[GoalMatrix SOT provider disagreement]", JSON.stringify({
                              eventId: String(event.id), team: target.team,
                              sportScore: Number(previous), espn: Number(value),
                              selected: Math.max(Number(previous), Number(value)),
                              rule: "highest_cumulative_sot_to_avoid_stale_provider_undercount"
                            }));
                          }
                          target[key] = previous == null ? value : Math.max(Number(previous), Number(value));
                        } else if (target[key] == null && value != null) target[key] = value;
                      }
                    }
                  } else {
                    const statusKey = String(espnResult.status);
                    espnSummaryDiagnostics.httpErrors[statusKey] = (espnSummaryDiagnostics.httpErrors[statusKey] || 0) + 1;
                  }
                } catch (espnError) {
                  espnSummaryDiagnostics.timeoutErrors++;
                  console.warn("[GoalMatrix linked ESPN fallback]", JSON.stringify({ eventId: event.espnEventId, error: espnError.message || "request failed" }));
                }
              }
                            const scoreboardCompetition = event.competitions?.[0] || {};
              const scoreboardCompetitors = Array.isArray(scoreboardCompetition.competitors) ? scoreboardCompetition.competitors : [];
              const scoreboardHome = scoreboardCompetitors.find(team => team?.homeAway === "home") || null;
              const scoreboardAway = scoreboardCompetitors.find(team => team?.homeAway === "away") || null;
              const scoreValue = value => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);
              const liveMinute = root.live_minute ?? root.liveMinute ?? root.elapsed ?? root.time?.elapsed ??
                root.time?.minute ?? root.status?.minute ?? root.status?.elapsed ??
                event.live_minute ?? event.status?.displayClock ?? scoreboardCompetition.status?.displayClock ?? event.time ?? "";
              try {
                sotFunnelRecords.push({
                  id: String(event.id), home: String(homeName).slice(0, 40), away: String(awayName).slice(0, 40),
                  league: String(event.leagueName || item.leagueCode || "unknown").slice(0, 40),
                  ss: funnelSs, pit: funnelPit, espn: funnelEspn.slice(),
                  fin: values.slice(0, 2).map(team => team.shotsOnTarget != null)
                });
              } catch {}
              matches.push({
                eventId: String(event.id), home: homeName, away: awayName,
                league: String(event.leagueName || event.competitions?.[0]?.name || item.leagueName || item.leagueCode || "unknown"),
                country: String(event.country?.name || event.competitions?.[0]?.country?.name || item.countryName || item.country || ({eng:"England",esp:"Spain",ita:"Italy",ger:"Germany",fra:"France",por:"Portugal",ned:"Netherlands",sco:"Scotland",gre:"Greece",tur:"Turkey",bra:"Brazil",arg:"Argentina",usa:"United States",mex:"Mexico",aus:"Australia",bel:"Belgium",aut:"Austria",sui:"Switzerland",den:"Denmark",nor:"Norway",swe:"Sweden",pol:"Poland",jpn:"Japan",kor:"South Korea",sau:"Saudi Arabia",uefa:"Europe",fifa:"International",conmebol:"South America",concacaf:"North America",caf:"Africa",afc:"Asia"}[String(item.leagueCode || "").split(".")[0]] || "Country unavailable")),
                statsSource,
                minute: liveMinute,
                homeScore: scoreValue(event.home_score ?? event.homeScore ?? scoreboardHome?.score ?? scoreboardHome?.displayValue),
                awayScore: scoreValue(event.away_score ?? event.awayScore ?? scoreboardAway?.score ?? scoreboardAway?.displayValue),
                status: event.status?.type?.state ?? event.status ?? scoreboardCompetition.status?.type?.state ?? "",
                statusText: event.status_text ?? event.statusText ?? event.status?.type?.detail ?? event.status?.type?.shortDetail ?? "",
                homeHtScore: scoreValue(event.home_ht_score ?? scoreboardHome?.linescores?.[0]?.value ?? scoreboardHome?.linescores?.[0]?.displayValue),
                awayHtScore: scoreValue(event.away_ht_score ?? scoreboardAway?.linescores?.[0]?.value ?? scoreboardAway?.linescores?.[0]?.displayValue),
                statsAvailable: values.some(value => ["shotsOnTarget","shotsInBox","shotsOnTargetInsideBox","bigChances","corners","possession","xG"].some(key => value[key] !== null)),
                teams: values,
                displaySotObservedAt: values.some(value => value.displayShotsOnTarget != null) ? staleDetailObservedAt : null,
                redCardIncidents
              });
              continue;
            }
            if (String(event.id).startsWith("m_")) {
              const pitchMatchId = encodeURIComponent(event.id);
              // PitchAPI team stats and shot locations are both genuine live-source data.
              // Refresh these two live endpoints every 45s rather than inheriting the
              // five-minute cache used for historical lookups.
              const pitchStats = await pitchGet("/v1/matches/" + pitchMatchId + "/stats", 45000);
              const pitchStatsData = pitchStats?.data || {};
              let pitchShotsData = null;
              try {
                pitchShotsData = (await pitchGet("/v1/matches/" + pitchMatchId + "/shots", 45000))?.data || null;
              } catch (error) {
                console.warn("[PitchAPI live shots unavailable]:", event.id, error.status || error.message || "request failed");
              }
              const shotPeriods = pitchShotsData?.periods || [];
              const allShotPeriods = shotPeriods.filter(period => !period.period || String(period.period).trim().toLowerCase() === "all");
              const shotPeriodsToCount = allShotPeriods.length ? allShotPeriods : shotPeriods;
              const pitchShotRows = shotPeriodsToCount.flatMap(period => Array.isArray(period.shots) ? period.shots : []);
              const pitchHomeTeamId = pitchStatsData.home_team?.id || pitchShotsData?.home_team?.id || "";
              const pitchAwayTeamId = pitchStatsData.away_team?.id || pitchShotsData?.away_team?.id || "";
              const liveIntelligenceShotEvents = require("./live-intelligence").normalizePitchApiShotEvents(shotPeriods, {
                homeTeamId: pitchHomeTeamId, awayTeamId: pitchAwayTeamId, source: "PitchAPI"
              });
              const liveIntelligenceShotTotals = require("./live-intelligence").summarizeShotEventTotals(liveIntelligenceShotEvents);
              const shotsInBoxByTeam = new Map();
              for (const shot of pitchShotRows) {
                if (shot?.is_inside_box !== true || !shot?.team_id) continue;
                const teamId = String(shot.team_id);
                shotsInBoxByTeam.set(teamId, (shotsInBoxByTeam.get(teamId) || 0) + 1);
              }
              const periods = pitchStatsData.periods || [];
              const allPeriods = periods.filter(period => !period.period || String(period.period).trim().toLowerCase() === "all");
              // Some provider responses only expose half-by-half periods; do not silently drop all stats.
              const groups = (allPeriods.length ? allPeriods : periods).flatMap(period => period.groups || []);
              const items = groups.flatMap(group => group.items || []);
              const readStat = (side, aliases, exactOnly = false) => {
                // Resolve aliases in priority order (specific total first), not provider row order.
                let found = null;
                for (const alias of aliases) {
                  found = items.find(stat =>
                    String(stat.key || "").toLowerCase() === alias ||
                    String(stat.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") === alias
                  );
                  if (found) break;
                }
                if (!found && !exactOnly) {
                  const normalizedAliases = aliases.filter(alias => String(alias).length >= 5);
                  found = items.find(stat => {
                    const key = String(stat.key || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                    const title = String(stat.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                    return [key, title].some(label =>
                      normalizedAliases.some(alias => label.startsWith(alias + "_")) &&
                      !/(percentage|percent|rate|per_game|average)/.test(label)
                    );
                  }) || null;
                }
                if (!found) return null;
                const value = Number.parseFloat(String(found[side] ?? "").replace(",", "."));
                return Number.isFinite(value) ? value : null;
              };
              const homeName = event.competitions?.[0]?.competitors?.find(team => team.homeAway === "home")?.team?.displayName || "";
              const awayName = event.competitions?.[0]?.competitors?.find(team => team.homeAway === "away")?.team?.displayName || "";
              const values = [
                { team: homeName, homeAway: "home", shotsOnTarget: readExactSotStat(items, "home"), psxg: readStat("home", ["psxg","post_shot_xg","post_shot_expected_goals","expected_goals_on_target","xgot"]), boxEntries: readStat("home", ["box_entries","penalty_area_entries","entries_into_box","touches_in_opposition_box"]), keyPasses: readStat("home", ["key_passes","key_pass","keypasses"]), progressivePasses: readStat("home", ["progressive_passes","progressive_pass","progressivepasses"]), shotsInBox: readStat("home", ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]) ?? (pitchHomeTeamId ? (shotsInBoxByTeam.get(String(pitchHomeTeamId)) ?? null) : null), totalShots: readStat("home", ["total_shots","shots_total","shots","shot_attempts","total_shots_for"]), shotsOffTarget: readStat("home", ["shots_off_target","off_target_shots","shots_off_goal","shots_off_target_total"]), shotsOnTargetInsideBox: readStat("home", ["shots_on_target_inside_box","shots_on_target_in_box","shots_on_target_inside_penalty_area","shots_on_target_in_penalty_area","shots_on_target_from_inside_box","on_target_inside_box"]), bigChances: readStat("home", ["big_chances","big_chance","big_chances_created","big_chance_created"]), corners: readStat("home", ["corners","corner_kicks","won_corners","corner_kicks_total"]), attacks: readStat("home", ["attacks","total_attacks","attacks_for"]), dangerousAttacks: readStat("home", ["dangerous_attacks","dangerous_attacks_for","dangerous_attacks_created"]), redCards: readStat("home", ["red_cards","red_card","red_cards_total","red_card_total"]), possession: readStat("home", ["possession","possession_percentage","possession_pct","ball_possession"]), xG: readStat("home", ["expected_goals","expected_goals_xg","xg","expected_goals_for"]) },
                { team: awayName, homeAway: "away", shotsOnTarget: readExactSotStat(items, "away"), psxg: readStat("away", ["psxg","post_shot_xg","post_shot_expected_goals","expected_goals_on_target","xgot"]), boxEntries: readStat("away", ["box_entries","penalty_area_entries","entries_into_box","touches_in_opposition_box"]), keyPasses: readStat("away", ["key_passes","key_pass","keypasses"]), progressivePasses: readStat("away", ["progressive_passes","progressive_pass","progressivepasses"]), shotsInBox: readStat("away", ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]) ?? (pitchAwayTeamId ? (shotsInBoxByTeam.get(String(pitchAwayTeamId)) ?? null) : null), totalShots: readStat("away", ["total_shots","shots_total","shots","shot_attempts","total_shots_for"]), shotsOffTarget: readStat("away", ["shots_off_target","off_target_shots","shots_off_goal","shots_off_target_total"]), shotsOnTargetInsideBox: readStat("away", ["shots_on_target_inside_box","shots_on_target_in_box","shots_on_target_inside_penalty_area","shots_on_target_in_penalty_area","shots_on_target_from_inside_box","on_target_inside_box"]), bigChances: readStat("away", ["big_chances","big_chance","big_chances_created","big_chance_created"]), corners: readStat("away", ["corners","corner_kicks","won_corners","corner_kicks_total"]), attacks: readStat("away", ["attacks","total_attacks","attacks_for"]), dangerousAttacks: readStat("away", ["dangerous_attacks","dangerous_attacks_for","dangerous_attacks_created"]), redCards: readStat("away", ["red_cards","red_card","red_cards_total","red_card_total"]), possession: readStat("away", ["possession","possession_percentage","possession_pct","ball_possession"]), xG: readStat("away", ["expected_goals","expected_goals_xg","xg","expected_goals_for"]) }
              ];
              // PitchAPI matches used to exit before the SportScore fallback was tried.
              // Reuse the already-loaded live fixture/slug maps so PitchAPI-only matches
              // can receive genuine provider stats without changing alert criteria.
              pitchSportScoreFallbackDiagnostics.attempted++;
              const normalizeFallbackTeam = value => String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
              const homeKey = normalizeFallbackTeam(homeName);
              const awayKey = normalizeFallbackTeam(awayName);
              const pair = homeKey + "|" + awayKey;
              const reversePair = awayKey + "|" + homeKey;
              let direct = sportScoreLiveStatsByPair.get(pair) || sportScoreLiveStatsByPair.get(reversePair);
              if (direct && Array.isArray(direct.stats) && direct.stats.length) pitchSportScoreFallbackDiagnostics.fixtureMatched++;
              if (!direct || !Array.isArray(direct.stats) || !direct.stats.length) {
                const fallbackSlug = sportScoreWidgetSlugCache.map.get(pair) || sportScoreWidgetSlugCache.map.get(reversePair);
                if (fallbackSlug) {
                  const detailResult = await fetchSportScoreMatchDetail(fallbackSlug);
                  if (detailResult.ok) {
                    const payload = detailResult.payload || {};
                    direct = payload.match || payload.data || payload.fixture || payload;
                    if (Array.isArray(direct?.stats) && direct.stats.length) pitchSportScoreFallbackDiagnostics.detailFetched++;
                  }
                }
              }
              let fallbackSupplied = false;
              if (direct && Array.isArray(direct.stats) && direct.stats.length) {
                const directRoot = direct.match || direct.data || direct.fixture || direct;
                const directHomeName = directRoot.home?.name || directRoot.home_team?.name || directRoot.home_name || (typeof directRoot.home === "string" ? directRoot.home : "");
                const sameOrientation = normalizeFallbackTeam(directHomeName) === homeKey;
                const homeSide = sameOrientation ? "home" : "away";
                const awaySide = sameOrientation ? "away" : "home";
                const rows = [];
                const visited = new Set();
                const walkFallback = (node, depth = 0) => {
                  if (!node || typeof node !== "object" || depth > 7 || visited.has(node)) return;
                  visited.add(node);
                  if (Array.isArray(node)) { for (const child of node) walkFallback(child, depth + 1); return; }
                  const label = String(node.name || node.key || node.title || node.label || node.stat || node.type || node.stat_name || node.statName || node.short_name || node.shortName || node.abbreviation || node.abbr || node.display_name || node.displayName || node.description || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                  const home = node.home ?? node.home_value ?? node.homeValue ?? node.home_team ?? node.homeTeam ?? node.value_home ?? node.home_score;
                  const away = node.away ?? node.away_value ?? node.awayValue ?? node.away_team ?? node.awayTeam ?? node.value_away ?? node.away_score;
                  if (/^(shots_on_target|shots_on_goal|shots_on_target_total|sot|on_target|shots_in_box|shots_inside_box|shots_in_penalty_area|shots_inside_penalty_area|total_shots_inside_box|total_shots_in_box|shots_on_target_inside_box|shots_on_target_in_box|shots_on_target_inside_penalty_area|shots_on_target_in_penalty_area|shots_on_target_from_inside_box|on_target_inside_box|big_chances|big_chance|big_chances_created|big_chance_created|corners|corner|corner_kicks|corner_kick|cornerkicks|cornerkick|won_corners|corners_won|corner_kicks_won|corner_kicks_total|total_corners|corners_total|total_corner_kicks|total_corner_kicks_won|possession|ball_possession|possession_percentage|possession_pct|ball_possession_percentage|expected_goals|xg|x_goals|x_goal|xgoals|expected_goals_xg|expected_goals_for|expected_goals_total|expected_goals_scored)$/.test(label) && home != null && away != null && typeof home !== "object" && typeof away !== "object") rows.push({ label, home, away });
                  for (const [key, child] of Object.entries(node)) if (!["home","away","home_value","away_value","homeValue","awayValue","value_home","value_away"].includes(key)) walkFallback(child, depth + 1);
                };
                walkFallback(directRoot.stats);
                const readFallback = (side, aliases) => {
                  const row = rows.find(item => aliases.includes(item.label));
                  if (!row) return null;
                  const number = Number.parseFloat(String(row[side]).replace("%", "").replace(",", "."));
                  return Number.isFinite(number) ? number : null;
                };
                const getFallback = side => ({
                  shotsOnTarget: readFallback(side, ["shots_on_target","shots_on_goal","shots_on_target_total","sot","on_target"]),
                  shotsInBox: readFallback(side, ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]),
                  shotsOnTargetInsideBox: readFallback(side, ["shots_on_target_inside_box","shots_on_target_in_box","shots_on_target_inside_penalty_area","shots_on_target_in_penalty_area","shots_on_target_from_inside_box","on_target_inside_box"]),
                  bigChances: readFallback(side, ["big_chances","big_chance","big_chances_created","big_chance_created"]),
                  corners: readFallback(side, ["corners","corner","corner_kicks","corner_kick","cornerkicks","cornerkick","won_corners","corners_won","corner_kicks_won","corner_kicks_total","total_corners","corners_total","total_corner_kicks","total_corner_kicks_won"]),
                  possession: readFallback(side, ["possession","ball_possession","possession_percentage","possession_pct","ball_possession_percentage"]),
                  xG: readFallback(side, ["expected_goals","xg","x_goals","x_goal","xgoals","expected_goals_xg","expected_goals_for","expected_goals_total","expected_goals_scored"])
                });
                const fallbackValues = [getFallback(homeSide), getFallback(awaySide)];
                const keys = ["shotsOnTarget","shotsInBox","shotsOnTargetInsideBox","bigChances","corners","possession","xG"];
                values.forEach((value, index) => {
                  for (const key of keys) {
                    if (value[key] == null && fallbackValues[index][key] != null) {
                      value[key] = fallbackValues[index][key];
                      fallbackSupplied = true;
                    }
                  }
                });
              }
              if (fallbackSupplied) pitchSportScoreFallbackDiagnostics.supplied++;
              else if (!direct || !Array.isArray(direct.stats) || !direct.stats.length) pitchSportScoreFallbackDiagnostics.noMatch++;
              matches.push({
                eventId: String(event.id), home: homeName, away: awayName,
                league: String(event.leagueName || event.competitions?.[0]?.name || item.leagueCode || "unknown"),
                statsSource: fallbackSupplied ? "PitchAPI+SportScore" : "PitchAPI",
                minute: event.status?.displayClock || "",
                status: event.status?.type?.state ?? event.status?.state ?? "",
                statusText: event.status?.type?.name ?? event.status?.type?.detail ??
                  event.status?.type?.shortDetail ?? event.status_text ?? event.statusText ?? "",
                statsAvailable: values.some(value => ["shotsOnTarget","shotsOnTargetInsideBox","bigChances","corners","possession","xG"].some(key => value[key] !== null)),
                liveIntelligenceShotEvents,
                liveIntelligenceShotCoverage: require("./live-intelligence").hasPitchApiShotCoverage(shotPeriods, { homeTeamId: pitchHomeTeamId, awayTeamId: pitchAwayTeamId }),
                liveIntelligenceShotTotals,
                teams: values
              });
              continue;
            }
            espnSummaryDiagnostics.attempted++;
            let response = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(item.leagueCode) + "/summary?event=" + encodeURIComponent(event.id), {
              headers: { "Accept": "application/json" },
              signal: AbortSignal.timeout(8000)
            });
            // Match the proven scoreboard fallback: ESPN can deny the site.api hostname
            // from this hosting region while its equivalent site.web.api endpoint works.
            // Retry only explicit HTTP denial/throttling/server errors; do not alter
            // provider selection, match parsing, or any alert/protocol behavior.
            if (response.status === 403 || response.status === 429 || response.status >= 500) {
              response = await fetch("https://site.web.api.espn.com/apis/site/v2/sports/soccer/" + espnLeagueSlug(item.leagueCode) + "/summary?event=" + encodeURIComponent(event.id), {
                headers: { "Accept": "application/json" },
                signal: AbortSignal.timeout(8000)
              });
            }
            if (!response.ok) {
              const statusKey = String(response.status);
              espnSummaryDiagnostics.httpErrors[statusKey] = (espnSummaryDiagnostics.httpErrors[statusKey] || 0) + 1;
              continue;
            }
            espnSummaryDiagnostics.httpOk++;
            const summary = await response.json();
            const teams = summary?.boxscore?.teams || [];
            if (!espnRawStatsShapeLogged && teams.some(team => Array.isArray(team.statistics) && team.statistics.length)) {
              const relevantStatPattern = /shot|chance|expected|\bxg\b|attack|corner|possession|goal/i;
              const rawStatsShape = {
                eventId: String(event.id),
                leagueCode: String(item.leagueCode || ""),
                teams: teams.slice(0, 2).map(team => {
                  const stats = Array.isArray(team.statistics) ? team.statistics : [];
                  return {
                    team: team.team?.displayName || team.team?.name || "",
                    homeAway: team.homeAway || team.team?.homeAway || "",
                    statisticsType: Array.isArray(team.statistics) ? "array" : typeof team.statistics,
                    statisticsCount: stats.length,
                    firstStatKeys: stats[0] && typeof stats[0] === "object" ? Object.keys(stats[0]) : [],
                    relevantStats: stats.filter(stat => relevantStatPattern.test([stat.name, stat.abbreviation, stat.displayName, stat.shortDisplayName].filter(Boolean).join(" "))).slice(0, 30).map(stat => ({
                      name: stat.name ?? null,
                      abbreviation: stat.abbreviation ?? null,
                      displayName: stat.displayName ?? null,
                      shortDisplayName: stat.shortDisplayName ?? null,
                      displayValue: stat.displayValue ?? null,
                      value: stat.value ?? null
                    }))
                  };
                })
              };
              console.log("[GoalMatrix ESPN raw stats shape] " + JSON.stringify(rawStatsShape));
              espnProviderDiagnosticSample = rawStatsShape;
              espnRawStatsShapeLogged = true;
            }
            if (!teams.length) espnSummaryDiagnostics.missingBoxscoreTeams++;
            espnSummaryDiagnostics.teamsFound += teams.length;
            const values = teams.map(team => {
              const stats = team.statistics || [];
              const get = (...names) => {
                                let found = null;
                for (const name of names) {
                  const normalizedName = String(name).toLowerCase().replace(/[^a-z]/g, "");
                  found = stats.find(stat => [stat.name, stat.abbreviation, stat.displayName, stat.shortDisplayName].filter(Boolean).some(value => String(value).toLowerCase().replace(/[^a-z]/g, "") === normalizedName));
                  if (found) break;
                }
                if (!found) return null;
                const n = Number(String(found.displayValue ?? found.value ?? "").replace("%", ""));
                return Number.isFinite(n) ? n : null;
              };
              return {
                team: team.team?.displayName || team.team?.name || "",
                homeAway: team.homeAway || team.team?.homeAway || "",
                    shotsOnTarget: get("shotsontarget", "shotsongoal", "sog"), psxg: get("psxg", "postshotxg", "postshotexpectedgoals", "expectedgoalsontarget", "xgot"), boxEntries: get("boxentries", "penaltyareaentries", "touchesinoppositionbox"), keyPasses: get("keypasses", "keypass"), progressivePasses: get("progressivepasses", "progressivepass"), shotsOffTarget: get("shotsofftarget", "offtargetshots", "shotsoffgoal"), shotsInBox: get("shotsinbox", "shotsinsidebox", "shotsinpenaltyarea", "shotsinsidepenaltyarea", "totalshotsinsidebox", "totalshotsinbox"), totalShots: get("totalshots", "shotstotal", "shots", "shotattempts", "shotsattempted", "totalshotattempts"),
                shotsOnTargetInsideBox: get("shotsontargetinsidebox", "shotsontargetinbox", "shotsontargetinsidepenaltyarea", "shotsontargetinpenaltyarea", "shotsontargetfrominsidebox", "ontargetinsidebox"),
                bigChances: get("bigchances", "bigchance", "bigchancescreated", "bigchancecreated"),
                corners: get("woncorners", "cornerkicks", "corners"),
                attacks: get("attacks", "totalattacks", "attacksfor", "totalattacksfor"),
                dangerousAttacks: get("dangerousattacks", "dangerousattacksfor", "dangerousattackscreated", "dangerousattackswon"),
                possession: get("possessionpct", "possession"),
                xG: get("expectedgoals", "xg", "expectedgoalsfor")
              };
            });
            // Ensure both scoreboard sides exist, even when ESPN omits its boxscore teams.
            const eventHomeName = event.competitions?.[0]?.competitors?.find(team => team.homeAway === "home")?.team?.displayName || "";
            const eventAwayName = event.competitions?.[0]?.competitors?.find(team => team.homeAway === "away")?.team?.displayName || "";
            const normalizeBoxscoreTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
            const emptyTeamStats = { totalShots: null, shotsOnTarget: null, shotsOffTarget: null, shotsInBox: null, shotsOnTargetInsideBox: null, psxg: null, boxEntries: null, keyPasses: null, progressivePasses: null, bigChances: null, corners: null, attacks: null, dangerousAttacks: null, possession: null, xG: null };
            if (eventHomeName && !values.some(value => value.homeAway === "home" || normalizeBoxscoreTeam(value.team) === normalizeBoxscoreTeam(eventHomeName))) values.unshift({ ...emptyTeamStats, team: eventHomeName, homeAway: "home" });
            if (eventAwayName && !values.some(value => value.homeAway === "away" || normalizeBoxscoreTeam(value.team) === normalizeBoxscoreTeam(eventAwayName))) values.push({ ...emptyTeamStats, team: eventAwayName, homeAway: "away" });
            // Keep ESPN boxscore teams in home/away order before pairing them with SportScore fallback values.
            const homeTeamIndex = values.findIndex(value => value.homeAway === "home" || normalizeBoxscoreTeam(value.team) === normalizeBoxscoreTeam(eventHomeName));
            const awayTeamIndex = values.findIndex(value => value.homeAway === "away" || normalizeBoxscoreTeam(value.team) === normalizeBoxscoreTeam(eventAwayName));
            if (homeTeamIndex >= 0 && awayTeamIndex >= 0 && homeTeamIndex > awayTeamIndex) values.reverse();
            const espnHasShotStats = values.some(v => ["shotsOnTarget", "corners"].some(key => v[key] != null));
            if (espnHasShotStats) espnSummaryDiagnostics.teamsWithShotStats += values.length;
            // Try the SportScore fallback for missing core metrics and also when
            // ESPN already has both SOT values, so cumulative SOT can be cross-checked.
            // PitchAPI is the independent live-statistics partner for ESPN fixtures.
            // Match by both team names and reuse the PitchAPI fixture already present
            // in the merged scoreboard; fill missing fields only (never substitute total shots for SOT).
            let pitchApiSupplemented = false;
            if (process.env.PITCH_API_KEY && values.length >= 2) {
              const normalizePitchPair = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
              const pitchHomeKey = normalizePitchPair(eventHomeName);
              const pitchAwayKey = normalizePitchPair(eventAwayName);
              const pitchFixture = liveEvents.find(candidate => {
                const candidateEvent = candidate.event;
                if (candidateEvent?._goalMatrixSource !== "PitchAPI") return false;
                const competitors = candidateEvent.competitions?.[0]?.competitors || [];
                const candidateHome = competitors.find(team => team.homeAway === "home")?.team?.displayName || "";
                const candidateAway = competitors.find(team => team.homeAway === "away")?.team?.displayName || "";
                return normalizePitchPair(candidateHome) === pitchHomeKey && normalizePitchPair(candidateAway) === pitchAwayKey;
              });
              if (pitchFixture) {
                try {
                  const pitchId = encodeURIComponent(String(pitchFixture.event.id));
                  const pitchPayload = await pitchGet("/v1/matches/" + pitchId + "/stats", 45000);
                  const pitchData = pitchPayload?.data || {};
                  const pitchPeriods = Array.isArray(pitchData.periods) ? pitchData.periods : [];
                  const pitchAllPeriods = pitchPeriods.filter(period => !period.period || String(period.period).trim().toLowerCase() === "all");
                  const pitchItems = (pitchAllPeriods.length ? pitchAllPeriods : pitchPeriods).flatMap(period => period.groups || []).flatMap(group => group.items || []);
                  const pitchRead = (side, aliases, exactOnly = false) => {
                    let found = null;
                    for (const alias of aliases) {
                      found = pitchItems.find(stat =>
                        String(stat.key || "").toLowerCase() === alias ||
                        String(stat.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") === alias
                      );
                      if (found) break;
                    }
                    if (!found && !exactOnly) {
                      found = pitchItems.find(stat => {
                        const key = String(stat.key || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                        const title = String(stat.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                        return [key, title].some(label => aliases.some(alias => alias.length >= 5 && label.startsWith(alias + "_")) && !/(percentage|percent|rate|per_game|average)/.test(label));
                      }) || null;
                    }
                    if (!found) return null;
                    const number = Number.parseFloat(String(found[side] ?? "").replace(",", "."));
                    return Number.isFinite(number) ? number : null;
                  };
                  const pitchFallback = {
                    home: {
                      shotsOnTarget: pitchRead("home", ["shots_on_target","shots_on_goal","shots_on_target_total","sot","on_target"], true),
                      shotsInBox: pitchRead("home", ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]),
                      bigChances: pitchRead("home", ["big_chances","big_chance","big_chances_created","big_chance_created"]),
                      corners: pitchRead("home", ["corners","corner_kicks","won_corners","corner_kicks_total"]),
                      possession: pitchRead("home", ["possession","possession_percentage","possession_pct","ball_possession"]),
                      xG: pitchRead("home", ["expected_goals","expected_goals_xg","xg","expected_goals_for"])
                    },
                    away: {
                      shotsOnTarget: pitchRead("away", ["shots_on_target","shots_on_goal","shots_on_target_total","sot","on_target"], true),
                      shotsInBox: pitchRead("away", ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]),
                      bigChances: pitchRead("away", ["big_chances","big_chance","big_chances_created","big_chance_created"]),
                      corners: pitchRead("away", ["corners","corner_kicks","won_corners","corner_kicks_total"]),
                      possession: pitchRead("away", ["possession","possession_percentage","possession_pct","ball_possession"]),
                      xG: pitchRead("away", ["expected_goals","expected_goals_xg","xg","expected_goals_for"])
                    }
                  };
                  for (const value of values.slice(0, 2)) {
                    const side = value.homeAway === "away" ? "away" : "home";
                    for (const key of ["shotsOnTarget","shotsInBox","bigChances","corners","possession","xG"]) {
                      if (value[key] == null && pitchFallback[side][key] != null) {
                        value[key] = pitchFallback[side][key];
                        pitchApiSupplemented = true;
                      }
                    }
                  }
                  if (pitchApiSupplemented) console.log("[GoalMatrix PitchAPI ESPN supplement]", JSON.stringify({ espnEventId: String(event.id), pitchEventId: String(pitchFixture.event.id), home: eventHomeName, away: eventAwayName, supplied: values.slice(0, 2).map(value => ({ team: value.team, shotsOnTarget: value.shotsOnTarget, corners: value.corners })) }));
                } catch (pitchError) {
                  console.warn("[GoalMatrix PitchAPI ESPN supplement unavailable]", JSON.stringify({ espnEventId: String(event.id), pitchEventId: String(pitchFixture.event.id), error: pitchError.message || "request failed" }));
                }
              }
            }
            const espnNeedsFallback = values.length < 2 ||
              values.slice(0, 2).some(v => ["shotsOnTarget", "shotsInBox", "bigChances", "corners"].some(key => v[key] == null)) ||
              values.slice(0, 2).length === 2 && values.slice(0, 2).every(v => v.shotsOnTarget != null);
            if (espnNeedsFallback) {
              const normFallbackTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
              const homeName = event.competitions?.[0]?.competitors?.find(t => t.homeAway === "home")?.team?.displayName || "";
              const awayName = event.competitions?.[0]?.competitors?.find(t => t.homeAway === "away")?.team?.displayName || "";
              let direct = sportScoreLiveStatsByPair.get(normFallbackTeam(homeName) + "|" + normFallbackTeam(awayName))
                || sportScoreLiveStatsByPair.get(normFallbackTeam(awayName) + "|" + normFallbackTeam(homeName));
              // The fixtures list may not include stats. For ESPN matches, use its
              // mapped SportScore slug to request the actual match-detail payload.
              if (!direct || !Array.isArray(direct.stats) || !direct.stats.length) {
                const fallbackSlug = sportScoreWidgetSlugCache.map.get(normFallbackTeam(homeName) + "|" + normFallbackTeam(awayName))
                  || sportScoreWidgetSlugCache.map.get(normFallbackTeam(awayName) + "|" + normFallbackTeam(homeName));
                if (fallbackSlug) {
                  try {
                    // Reuse the shared detail cache, in-flight deduplication, concurrency
                    // slots, and rolling provider budget. This ESPN fallback previously
                    // fetched the same detail endpoint directly for every live match,
                    // bypassing all throttling and causing the provider to reject the
                    // requests needed by the live-stat boxes.
                    const detailResult = await fetchSportScoreMatchDetail(fallbackSlug);
                    if (detailResult.ok) {
                      const detailPayload = detailResult.payload || {};
                      direct = detailPayload.match || detailPayload.data || detailPayload.fixture || detailPayload;
                    }
                  } catch (fallbackError) {
                    console.warn("SportScore per-match fallback unavailable:", JSON.stringify({ eventId: String(event.id), error: fallbackError.message || "request failed" }));
                  }
                }
              }
              if (direct && Array.isArray(direct.stats)) {
                const directHomeName = direct.home?.name || direct.home_team?.name || direct.home_name || (typeof direct.home === "string" ? direct.home : "");
                const sameOrientation = normFallbackTeam(directHomeName) === normFallbackTeam(homeName);
                const homeSide = sameOrientation ? "home" : "away";
                const awaySide = sameOrientation ? "away" : "home";
                const rows = [];
                const visited = new Set();
                const walkDirect = (node, depth = 0) => {
                  if (!node || typeof node !== "object" || depth > 7 || visited.has(node)) return;
                  visited.add(node);
                  if (Array.isArray(node)) { for (const item of node) walkDirect(item, depth + 1); return; }
                  const label = String(node.name || node.key || node.title || node.label || node.stat || node.type || node.stat_name || node.statName || node.short_name || node.shortName || node.abbreviation || node.abbr || node.display_name || node.displayName || node.description || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
                  const home = node.home ?? node.home_value ?? node.homeValue ?? node.home_team ?? node.homeTeam ?? node.value_home ?? node.home_score;
                  const away = node.away ?? node.away_value ?? node.awayValue ?? node.away_team ?? node.awayTeam ?? node.value_away ?? node.away_score;
                  const relevantLiveMetric = /^(shots_on_target|shots_on_goal|shots_on_target_total|sot|on_target|total_shots|shots_total|shot_attempts|shots_off_target|off_target_shots|shots_off_goal|shots_in_box|shots_inside_box|shots_in_penalty_area|shots_inside_penalty_area|total_shots_inside_box|total_shots_in_box|big_chances|big_chance|big_chances_created|big_chance_created|corners|corner|corner_kicks|corner_kick|cornerkicks|cornerkick|won_corners|corners_won|corner_kicks_won|corner_kicks_total|total_corners|corners_total|total_corner_kicks|total_corner_kicks_won|dangerous_attacks|dangerous_attacks_for|dangerous_attacks_created|red_cards|red_card|red_cards_total|red_card_total|possession|ball_possession|possession_percentage|possession_pct|ball_possession_percentage)$/.test(label);
                  if (home != null && away != null && typeof home !== "object" && typeof away !== "object") {
                    if (relevantLiveMetric) rows.push({label, home, away});
                    else if (label && espnSummaryDiagnostics.unmatchedSportScoreLabels.length < 40 &&
                      !espnSummaryDiagnostics.unmatchedSportScoreLabels.includes(label)) {
                      espnSummaryDiagnostics.unmatchedSportScoreLabels.push(label);
                    }
                  }
                  for (const [key, value] of Object.entries(node)) {
                    if (!["home","away","home_value","away_value","homeValue","awayValue","value_home","value_away"].includes(key)) walkDirect(value, depth + 1);
                  }
                };
                walkDirect(direct.stats);
                const readDirect = (side, aliases) => {
                  let row = null;
                  for (const alias of aliases) { row = rows.find(item => item.label === alias); if (row) break; }
                  if (!row) return null;
                  const n = Number.parseFloat(String(row[side]).replace("%", "").replace(",", "."));
                  return Number.isFinite(n) ? n : null;
                };
                const getDirect = side => ({
                  shotsOnTarget: readDirect(side, ["shots_on_target","shots_on_goal","shots_on_target_total","sot","on_target"]),
                  totalShots: readDirect(side, ["total_shots","shots_total","shots","shot_attempts","total_shots_for"]),
                  shotsOffTarget: readDirect(side, ["shots_off_target","off_target_shots","shots_off_goal","shots_off_target_total"]),
                  dangerousAttacks: readDirect(side, ["dangerous_attacks","dangerous_attacks_for","dangerous_attacks_created"]),
                  shotsInBox: readDirect(side, ["shots_in_box","shots_inside_box","shots_in_penalty_area","shots_inside_penalty_area","total_shots_inside_box","total_shots_in_box"]),
                  bigChances: readDirect(side, ["big_chances","big_chance","big_chances_created","big_chance_created"]),
                  corners: readDirect(side, ["corners","corner","corner_kicks","corner_kick","cornerkicks","cornerkick","won_corners","corners_won","corner_kicks_won","corner_kicks_total","total_corners","corners_total","total_corner_kicks","total_corner_kicks_won"]),
                  possession: readDirect(side, ["possession","ball_possession","possession_percentage","possession_pct","ball_possession_percentage"])
                });
                const fallbackValues = [getDirect(homeSide), getDirect(awaySide)];
                if (fallbackValues.some(v => ["shotsOnTarget","totalShots","shotsOffTarget","dangerousAttacks","shotsInBox","bigChances","corners","possession"].some(key => v[key] != null))) {
                  values.forEach((v, i) => {
                    const fallback = fallbackValues[i];
                    for (const key of ["shotsOnTarget","totalShots","shotsOffTarget","dangerousAttacks","shotsInBox","bigChances","corners","possession"]) {
                      if (key === "shotsOnTarget" && fallback[key] != null) {
                        const previous = v[key];
                        if (previous != null && Number(previous) !== Number(fallback[key])) {
                          console.warn("[GoalMatrix SOT provider disagreement]", JSON.stringify({
                            eventId: String(event.id), team: v.team,
                            espn: Number(previous), sportScore: Number(fallback[key]),
                            selected: Math.max(Number(previous), Number(fallback[key])),
                            rule: "highest_cumulative_sot_to_avoid_stale_provider_undercount"
                          }));
                        }
                        v[key] = previous == null ? fallback[key] : Math.max(Number(previous), Number(fallback[key]));
                      } else if (v[key] == null && fallback[key] != null) v[key] = fallback[key];
                    }
                  });
                  console.log("SportScore fallback supplied missing ESPN live stats:", JSON.stringify({eventId:String(event.id),home:homeName,away:awayName,stats:values.map(v=>({team:v.team,shotsOnTarget:v.shotsOnTarget,shotsInBox:v.shotsInBox,bigChances:v.bigChances,corners:v.corners}))}));
                }
              }
            }
            const eventCompetitors = event.competitions?.[0]?.competitors || [];
            const homeScoreRaw = eventCompetitors.find(t => t.homeAway === "home")?.score;
            const awayScoreRaw = eventCompetitors.find(t => t.homeAway === "away")?.score;
            const validScore = value => value == null || String(value).trim() === "" || !Number.isInteger(Number(value))
              ? null : Number(value);
            const eventStatus = event.status || {};
            const competitionStatus = event.competitions?.[0]?.status || {};
            const liveStatusText = String(
              eventStatus.type?.detail || competitionStatus.type?.detail ||
              eventStatus.type?.shortDetail || competitionStatus.type?.shortDetail ||
              eventStatus.type?.name || competitionStatus.type?.name ||
              eventStatus.detail || competitionStatus.detail || ""
            );
            const liveStatus = String(
              eventStatus.type?.state || competitionStatus.type?.state ||
              eventStatus.type?.name || competitionStatus.type?.name || ""
            );
            matches.push({
              eventId: String(event.id),
              league: String(event.competitions?.[0]?.name || event.leagueName || item.leagueName || item.leagueCode || "unknown"),
              country: String(event.country?.name || event.competitions?.[0]?.country?.name || item.countryName || item.country || "Country unavailable"),
              statsSource: (pitchApiSupplemented ? "ESPN+PitchAPI" : "ESPN") + (values.some(v => ["shotsOnTarget","totalShots","shotsOffTarget","dangerousAttacks","shotsInBox","bigChances","corners"].some(key => v[key] != null)) && !pitchApiSupplemented ? "+SportScore" : ""),
              home: eventCompetitors.find(t => t.homeAway === "home")?.team?.displayName || "",
              away: eventCompetitors.find(t => t.homeAway === "away")?.team?.displayName || "",
              homeScore: validScore(homeScoreRaw),
              awayScore: validScore(awayScoreRaw),
              statusText: liveStatusText,
              status: liveStatus,
              minute: normalizeLiveMinute(
                event.status?.displayClock,
                event.competitions?.[0]?.status?.displayClock,
                event.status?.shortDetail,
                event.competitions?.[0]?.status?.shortDetail,
                event.status?.detail,
                event.competitions?.[0]?.status?.detail
              ) || "",
              statsAvailable: values.length >= 2 && values.slice(0, 2).some(v => ["shotsOnTarget", "totalShots", "shotsOffTarget", "shotsInBox", "shotsOnTargetInsideBox", "bigChances", "corners", "attacks", "dangerousAttacks", "possession", "xG"].some(key => v[key] !== null)),
              teams: values
            });
          } catch (error) {
            if (!String(event.id || "").startsWith("m_") && !String(event.id || "").startsWith("sportscore:") && !String(event.id || "").startsWith("sportscore-widget:") && /abort|timeout/i.test(String(error.message || ""))) espnSummaryDiagnostics.timeoutErrors++;
            console.error("Live stats fetch failed:", JSON.stringify({ eventId: String(event.id || ""), leagueCode: item.leagueCode, provider: String(event.id || "").startsWith("m_") ? "PitchAPI" : "ESPN", error: error.message || "unknown error" }));
          }
        }
      });
      await Promise.all(workers);
      // Diagnostics only: per-cycle SOT coverage funnel, built from data already in memory.
      try {
        const origin = (record, index) => record.ss[index] ? "SportScore" : record.pit[index] ? "PitchAPI" : record.espn[index] ? "ESPN" : null;
        const funnel = { total: sotFunnelRecords.length, bothTeamsSot: 0, onlyOneTeam: 0, noSotAnySource: 0,
          bothFromSingleSource: { SportScore: 0, PitchAPI: 0, ESPN: 0 }, bothFromMixedSources: 0,
          rawSportScoreBoth: 0, rawEspnBoth: 0, pitchApiSuppliedAnySot: 0 };
        const missing = [];
        for (const record of sotFunnelRecords) {
          const have = record.fin.filter(Boolean).length;
          if (record.ss[0] && record.ss[1]) funnel.rawSportScoreBoth++;
          if (record.espn[0] && record.espn[1]) funnel.rawEspnBoth++;
          if (record.pit[0] || record.pit[1]) funnel.pitchApiSuppliedAnySot++;
          if (have === 2) {
            funnel.bothTeamsSot++;
            const origins = [origin(record, 0), origin(record, 1)];
            if (origins[0] && origins[0] === origins[1]) funnel.bothFromSingleSource[origins[0]]++;
            else funnel.bothFromMixedSources++;
          } else {
            if (have === 1) funnel.onlyOneTeam++; else funnel.noSotAnySource++;
            if (missing.length < 40) missing.push({ id: record.id, home: record.home, away: record.away, league: record.league, sot: record.fin.map(Boolean) });
          }
        }
        console.log("[GoalMatrix SOT source funnel]", JSON.stringify({
          scope: scannerScope, ...funnel,
          otherPathMatches: Math.max(0, matches.length - sotFunnelRecords.length),
          missingShown: missing.length, missing
        }));
      } catch (funnelError) {
        console.warn("[GoalMatrix SOT source funnel unavailable]", String(funnelError?.message || funnelError).slice(0, 120));
      }
      // Observability only: count actual outbound detail requests and consecutive cycles
      // each eligible fixture has gone without one. This does not affect scheduling.
      try {
        let fixturesWithNewRequest = 0;
        let fixturesWithoutNewRequest = 0;
        for (const fixture of sportScoreCycleFixtureAudits) {
          const previous = sportScoreDetailCycleWaits.get(fixture.eventId) || { cycles: 0, slug: fixture.slug, home: fixture.home, away: fixture.away };
          if (fixture.audit.newRequests > 0) {
            fixturesWithNewRequest++;
            sportScoreDetailCycleWaits.set(fixture.eventId, { cycles: 0, slug: fixture.slug, home: fixture.home, away: fixture.away, lastFreshRequestAt: Date.now() });
          } else {
            fixturesWithoutNewRequest++;
            sportScoreDetailCycleWaits.set(fixture.eventId, { ...previous, slug: fixture.slug, home: fixture.home, away: fixture.away, cycles: previous.cycles + 1 });
          }
        }
        const activeFixtureIds = new Set(sportScoreCycleFixtureAudits.map(fixture => fixture.eventId));
        for (const id of sportScoreDetailCycleWaits.keys()) if (!activeFixtureIds.has(id) && sportScoreDetailCycleWaits.size > 5000) sportScoreDetailCycleWaits.delete(id);
        const waitingMatches = [...sportScoreDetailCycleWaits.entries()]
          .filter(([id, state]) => activeFixtureIds.has(id) && state.cycles > 0)
          .sort((a, b) => b[1].cycles - a[1].cycles)
          .slice(0, 40)
          .map(([eventId, state]) => ({ eventId, home: state.home, away: state.away, cyclesWaiting: state.cycles, slug: state.slug }));
        const waitingOver2Cycles = [...sportScoreDetailCycleWaits.entries()]
          .filter(([id, state]) => activeFixtureIds.has(id) && state.cycles > 2).length;
        console.log("[GoalMatrix SportScore detail request-cycle audit]", JSON.stringify({
          scope: scannerScope, liveSportScoreFixtures: sportScoreCycleFixtureAudits.length,
          newRequests: sportScoreCycleFixtureAudits.reduce((sum, fixture) => sum + fixture.audit.newRequests, 0),
          fixturesWithNewRequest, fixturesWithoutNewRequest,
          cacheHits: sportScoreCycleFixtureAudits.reduce((sum, fixture) => sum + fixture.audit.cacheHits, 0),
          inflightHits: sportScoreCycleFixtureAudits.reduce((sum, fixture) => sum + fixture.audit.inflightHits, 0),
          waitingOver2Cycles, waitingMatchesShown: waitingMatches.length, waitingMatches,
          adaptiveRefreshScale: Number(sportScoreAdaptiveRefreshScale.toFixed(3)),
          adaptiveTargetRequestsPerMinute: Number((adaptiveCandidates.reduce((sum, entry) => sum + 60_000 / getSportScoreSotRefreshIntervalMs(entry.parsed), 0) / sportScoreAdaptiveRefreshScale).toFixed(2)),
          adaptiveCandidateFixtures: adaptiveCandidates.length
        }));
      } catch (cycleAuditError) {
        console.warn("[GoalMatrix SportScore detail request-cycle audit unavailable]", String(cycleAuditError?.message || cycleAuditError).slice(0, 120));
      }
      // No cursor rotation: each scan recomputes SOT priority and oldest-request age.
      console.log("[PitchAPI SportScore fallback audit]", JSON.stringify(pitchSportScoreFallbackDiagnostics));
      console.log("[SportScore PitchAPI reverse fallback audit]", JSON.stringify(pitchApiSportScoreFallbackDiagnostics));
      // Soccer Data is an opt-in supplemental canary. Its free plan is limited to
      // 50 requests/day; the durable 40/day guard leaves a 10-request safety
      // margin (up to 12 catalogue + 28 stats calls at the configured cadence).
      if (process.env.SOCCER_DATA_CANARY_ENABLED === "true" && process.env.SOCCER_DATA_API_KEY && matches.length) {
        const now = Date.now();
        const liveDate = date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8);
        const utcDay = new Date(now).toISOString().slice(0, 10);
        if (soccerDataBudget.day !== utcDay) soccerDataBudget = { day: utcDay, requests: 0 };
        const budgetLimit = SOCCER_DATA_DAILY_REQUEST_LIMIT;
        const catalogTtl = soccerDataFixtureCatalog.rows.length
          ? SOCCER_DATA_CATALOG_REFRESH_MS
          : SOCCER_DATA_CATALOG_EMPTY_RETRY_MS;
        if (soccerDataFixtureCatalog.date !== liveDate || !soccerDataFixtureCatalog.at ||
            now - soccerDataFixtureCatalog.at >= catalogTtl) {
          const catalogQuota = await soccerDataRequestBudget.consume({ day: utcDay });
          soccerDataBudget = { day: utcDay, requests: catalogQuota.used ?? soccerDataBudget.requests };
          if (!catalogQuota.allowed) {
            console.warn("[SoccerData canary] catalog request blocked by durable daily quota:", JSON.stringify({
              reason: catalogQuota.reason, dailyRequests: catalogQuota.used, dailyLimit: budgetLimit
            }));
          }
          if (catalogQuota.allowed) {
            try {
              // Ask for live fixtures directly; a date-wide page is dominated by
              // scheduled/finished matches and can omit currently live fixtures.
              const query = new URLSearchParams({ status: "live", per_page: "100" });
              const response = await fetch("https://api.soccer-data.co/v1/matches?" + query.toString(), {
                headers: { "Accept": "application/json", "X-Api-Key": process.env.SOCCER_DATA_API_KEY },
                signal: AbortSignal.timeout(10000)
              });
              if (response.ok) {
                const payload = await response.json();
                soccerDataFixtureCatalog = { at: now, date: liveDate, rows: extractFixtureArray(payload) };
                console.log("[SoccerData canary] live fixture catalogue:", JSON.stringify({
                  status: response.status, fixtures: soccerDataFixtureCatalog.rows.length,
                  total: payload?.meta?.total ?? null, pages: payload?.meta?.total_pages ?? null
                }));
              } else {
                soccerDataFixtureCatalog = { at: now, date: liveDate, rows: [] };
                console.warn("[SoccerData canary] fixture catalog unavailable:", JSON.stringify({ status: response.status }));
              }
            } catch (error) {
              soccerDataFixtureCatalog = { at: now, date: liveDate, rows: [] };
              console.warn("[SoccerData canary] fixture catalog failed:", error.message || "request failed");
            }
          }
        }
        const normalize = normalizeSoccerDataTeamName;
        const normalizeLabel = value => normalize(value).replace(/\b(reserves?|u\s?\d{1,2}|women|youth)\b/g, " ").replace(/\s+/g, " ").trim();
        const fixtureRows = soccerDataFixtureCatalog.rows || [];
        const matched = matches.map(match => {
          const home = normalize(match.home);
          const away = normalize(match.away);
          const candidates = fixtureRows.filter(fixture => {
            const fixtureHome = normalize(fixture.home_team?.name || fixture.home_team || fixture.home?.name || fixture.home);
            const fixtureAway = normalize(fixture.away_team?.name || fixture.away_team || fixture.away?.name || fixture.away);
            return fixture.id != null && ((fixtureHome === home && fixtureAway === away) || (fixtureHome === away && fixtureAway === home));
          });
          const matchCompetition = normalizeLabel(match.league);
          const scoped = candidates.filter(fixture => {
            const fixtureCompetition = normalizeLabel(fixture.competition?.name || fixture.competition_name || fixture.league?.name || fixture.league_name);
            return !matchCompetition || !fixtureCompetition || matchCompetition === fixtureCompetition ||
              matchCompetition.includes(fixtureCompetition) || fixtureCompetition.includes(matchCompetition);
          });
          return { match, fixture: scoped.length === 1 ? scoped[0] : null, ambiguous: scoped.length > 1 };
        }).filter(item => item.fixture);
        for (const item of matched) {
          const cached = soccerDataFixtureStatsCache.get(String(item.fixture.id));
          if (cached?.stats) applySoccerDataLiveStats(item.match, item.fixture, cached.stats);
        }
        const candidates = matched
          .filter(item => hasMissingSoccerDataStats(item.match))
          .filter(item => shouldRefreshSoccerDataStatsCache(
            soccerDataFixtureStatsCache.get(String(item.fixture.id)), now, SOCCER_DATA_STATS_CACHE_MS
          ))
          .sort((a, b) => String(a.fixture.id).localeCompare(String(b.fixture.id)));
        // Rotate eligible fixtures so an empty response for one match cannot starve the rest.
        const candidate = selectNextSoccerDataFixture(candidates, soccerDataLastStatsFixtureId);
        if (candidate && now - soccerDataLastStatsRequestAt >= SOCCER_DATA_STATS_REQUEST_GAP_MS) {
          const statsQuota = await soccerDataRequestBudget.consume({ day: utcDay });
          soccerDataBudget = { day: utcDay, requests: statsQuota.used ?? soccerDataBudget.requests };
          if (statsQuota.allowed) {
            soccerDataLastStatsRequestAt = now;
            const fixtureId = String(candidate.fixture.id);
            soccerDataLastStatsFixtureId = fixtureId;
            try {
            const response = await fetch("https://api.soccer-data.co/v1/matches/" + encodeURIComponent(fixtureId) + "/live-stats", {
              headers: { "Accept": "application/json", "X-Api-Key": process.env.SOCCER_DATA_API_KEY },
              signal: AbortSignal.timeout(10000)
            });
            if (response.ok) {
              const payload = await response.json();
              const stats = extractSoccerDataLiveStats(payload);
              if (!shouldRefreshSoccerDataStatsCache({ at: now, stats }, now, SOCCER_DATA_STATS_CACHE_MS)) {
                soccerDataFixtureStatsCache.set(fixtureId, { at: now, stats });
              }
              const supplied = applySoccerDataLiveStats(candidate.match, candidate.fixture, stats);
              console.log("[SoccerData canary] live stats response:", JSON.stringify({
                fixtureId, home: candidate.match.home, away: candidate.match.away,
                suppliedFields: supplied.suppliedFields, suppliedSot: supplied.suppliedSot,
                elapsedMinutes: stats?.elapsedMinutes ?? null,
                dailyRequests: soccerDataBudget.requests
              }));
            } else {
              // Do not negative-cache failures: transient errors and not-yet-live
              // fixtures remain eligible for a later retry.
              console.warn("[SoccerData canary] live stats unavailable:", JSON.stringify({ fixtureId, status: response.status, dailyRequests: soccerDataBudget.requests }));
            }
            } catch (error) {
              // Keep the fixture eligible for a later cycle after network/timeouts.
              console.warn("[SoccerData canary] live stats request failed:", JSON.stringify({ fixtureId, error: error.message || "request failed" }));
            }
          } else {
            console.warn("[SoccerData canary] stats request blocked by durable daily quota:", JSON.stringify({ reason: statsQuota.reason, dailyRequests: statsQuota.used, dailyLimit: budgetLimit }));
          }
        }
        console.log("[SoccerData canary] cycle diagnostic:", JSON.stringify({
          keyConfigured: true, catalogFixtures: soccerDataFixtureCatalog.rows.length,
          matchedFixtures: matched.length, statsCached: soccerDataFixtureStatsCache.size,
          candidate: candidate ? { home: candidate.match.home, away: candidate.match.away } : null,
          dailyRequests: soccerDataBudget.requests, dailyLimit: budgetLimit
        }));
      } else if (process.env.SOCCER_DATA_CANARY_ENABLED === "true" && !process.env.SOCCER_DATA_API_KEY) {
        console.warn("[SoccerData canary] enabled but SOCCER_DATA_API_KEY is missing");
      }
      // GOAL API is an independent, budget-capped source for measured live match stats.
      // It fills missing fields only; absent SOT stays null and no alert protocol is changed.
      const goalApiKey = process.env.GOAL_API_KEY || "";
      if (goalApiKey && matches.length) {
        const now = Date.now();
        const utcDay = new Date(now).toISOString().slice(0, 10);
        if ((!goalApiLiveCatalog.at || now - goalApiLiveCatalog.at >= GOAL_API_CATALOG_REFRESH_MS) &&
            now >= goalApiBackoffUntil) {
          const quota = await goalApiRequestBudget.consume({ day: utcDay });
          if (quota.allowed) {
            try {
              const response = await fetch("https://api.goal-api.com/v1/fixtures/live", {
                headers: { "Accept": "application/json", "Authorization": "Bearer " + goalApiKey },
                signal: AbortSignal.timeout(10000)
              });
              if (response.ok) {
                const payload = await response.json();
                const rows = extractGoalApiLiveFixtures(payload);
                goalApiLiveCatalog = {
                  at: rows.length ? now : now - GOAL_API_CATALOG_REFRESH_MS + GOAL_API_EMPTY_CATALOG_RETRY_MS,
                  rows
                };
                goalApiConsecutiveFailures = 0;
                goalApiBackoffUntil = 0;
                console.log("[GOAL API] live catalogue:", JSON.stringify({
                  httpStatus: response.status, fixtures: rows.length,
                  dailyRequests: quota.used, dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
                }));
              } else {
                const delay = getGoalApiRetryDelayMs(response.headers.get("retry-after"), ++goalApiConsecutiveFailures);
                if (response.status === 429 || response.status >= 500) goalApiBackoffUntil = now + delay;
                goalApiLiveCatalog = { at: now, rows: [] };
                console.warn("[GOAL API] live catalogue unavailable:", JSON.stringify({
                  status: response.status, backoffMs: goalApiBackoffUntil > now ? delay : 0,
                  dailyRequests: quota.used
                }));
              }
            } catch (error) {
              const delay = getGoalApiRetryDelayMs("", ++goalApiConsecutiveFailures);
              goalApiBackoffUntil = now + delay;
              goalApiLiveCatalog = { at: now, rows: [] };
              console.warn("[GOAL API] live catalogue failed:", JSON.stringify({
                error: error.message || "request failed", backoffMs: delay
              }));
            }
          } else {
            console.warn("[GOAL API] catalogue blocked by durable quota:", JSON.stringify({
              reason: quota.reason, used: quota.used, dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
            }));
          }
        }

        // Some accounts/coverage windows return a partial /fixtures/live catalogue.
        // If none of GoalMatrix's current matches are represented, make one bounded
        // same-day catalogue fallback. Only explicitly live rows are admitted, and
        // the normal strict team/competition/kickoff matcher remains authoritative.
        const hasCurrentMatch = matches.some(match =>
          Boolean(matchGoalApiFixture(match, goalApiLiveCatalog.rows).fixture)
        );
        if (!hasCurrentMatch && now - goalApiLastDateFallbackAt >= GOAL_API_EMPTY_CATALOG_RETRY_MS &&
            now >= goalApiBackoffUntil) {
          goalApiLastDateFallbackAt = now;
          const datePath = new Date(now).toISOString().slice(0, 10);
          const quota = await goalApiRequestBudget.consume({ day: utcDay });
          if (quota.allowed) {
            try {
              const response = await fetch("https://api.goal-api.com/v1/fixtures/date/" +
                datePath + "?limit=100", {
                headers: { "Accept": "application/json", "Authorization": "Bearer " + goalApiKey },
                signal: AbortSignal.timeout(10000)
              });
              if (response.ok) {
                const payload = await response.json();
                const dateRows = extractGoalApiLiveFixtures(payload);
                const liveRows = dateRows.filter(fixture => {
                  const rawPeriod = fixture?.matchPeriod || fixture?.match_period || "";
                  const rawStatus = fixture?.matchStatus || fixture?.match_status || fixture?.status || "";
                  const normalize = value => String(value).trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
                  const period = normalize(rawPeriod);
                  const status = normalize(rawStatus);
                  const livePeriods = new Set([
                    "first half", "second half", "half time", "extra time", "penalties"
                  ]);
                  const liveStatuses = new Set([
                    "live", "in play", "1h", "2h", "ht", "half time", "extra time", "penalties"
                  ]);
                  return livePeriods.has(period) || liveStatuses.has(status);
                });
                const merged = new Map(goalApiLiveCatalog.rows.map(fixture => [String(fixture.id), fixture]));
                for (const fixture of liveRows) {
                  if (fixture?.id != null) merged.set(String(fixture.id), fixture);
                }
                goalApiLiveCatalog = { at: now, rows: [...merged.values()] };
                console.log("[GOAL API] same-day live fallback:", JSON.stringify({
                  date: datePath, httpStatus: response.status,
                  dateFixtures: dateRows.length, explicitlyLiveFixtures: liveRows.length,
                  totalLiveCatalogue: goalApiLiveCatalog.rows.length,
                  dailyRequests: quota.used, dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
                }));
              } else {
                console.warn("[GOAL API] same-day fallback unavailable:", JSON.stringify({
                  status: response.status, dailyRequests: quota.used
                }));
              }
            } catch (error) {
              console.warn("[GOAL API] same-day fallback failed:", JSON.stringify({
                error: error.message || "request failed", dailyRequests: quota.used
              }));
            }
          } else {
            console.warn("[GOAL API] same-day fallback blocked by durable quota:", JSON.stringify({
              reason: quota.reason, used: quota.used, dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
            }));
          }
        }

        const matched = matches.map(match => {
          const result = matchGoalApiFixture(match, goalApiLiveCatalog.rows);
          return { match, fixture: result.fixture, ambiguous: result.ambiguous };
        }).filter(item => item.fixture);

        for (const item of matched) {
          const cached = goalApiLiveStatsCache.get(String(item.fixture.id));
          if (cached?.stats) applyGoalApiFixtureStats(item.match, item.fixture, cached.stats);
        }

        const candidates = matched.filter(item => {
          const sides = item.match.teams || [];
          const missingSot = sides.length >= 2 && sides.slice(0, 2).some(team => team.shotsOnTarget == null);
          const cached = goalApiLiveStatsCache.get(String(item.fixture.id));
          return missingSot && !isGoalApiStatsCacheFresh(cached, now, GOAL_API_STATS_CACHE_MS);
        }).sort((a, b) => {
          const aAt = goalApiLiveStatsCache.get(String(a.fixture.id))?.at ?? 0;
          const bAt = goalApiLiveStatsCache.get(String(b.fixture.id))?.at ?? 0;
          return aAt - bAt || String(a.fixture.id).localeCompare(String(b.fixture.id));
        });

        const candidate = candidates.find(item =>
          String(item.fixture.id).localeCompare(goalApiLastStatsFixtureId) > 0
        ) || candidates[0] || null;

        if (candidate && now - goalApiLastStatsRequestAt >= GOAL_API_STATS_REQUEST_GAP_MS &&
            now >= goalApiBackoffUntil) {
          const quota = await goalApiRequestBudget.consume({ day: utcDay });
          if (quota.allowed) {
            const fixtureId = String(candidate.fixture.id);
            goalApiLastStatsRequestAt = now;
            goalApiLastStatsFixtureId = fixtureId;
            try {
              const response = await fetch("https://api.goal-api.com/v1/fixtures/" +
                encodeURIComponent(fixtureId) + "/statistics", {
                headers: { "Accept": "application/json", "Authorization": "Bearer " + goalApiKey },
                signal: AbortSignal.timeout(10000)
              });
              if (response.ok) {
                const payload = await response.json();
                const stats = extractGoalApiFixtureStats(payload);
                setGoalApiStatsCacheEntry(goalApiLiveStatsCache, fixtureId, stats, now);
                goalApiConsecutiveFailures = 0;
                goalApiBackoffUntil = 0;
                const supplied = stats ? applyGoalApiFixtureStats(candidate.match, candidate.fixture, stats) :
                  { suppliedFields: 0, suppliedSot: false };
                console.log("[GOAL API] fixture statistics:", JSON.stringify({
                  fixtureId, home: candidate.match.home, away: candidate.match.away,
                  statsPresent: Boolean(stats), suppliedFields: supplied.suppliedFields,
                  suppliedSot: supplied.suppliedSot,
                  responseShape: describeGoalApiFixtureStatsPayload(payload),
                  dailyRequests: quota.used,
                  dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
                }));
              } else {
                const delay = getGoalApiRetryDelayMs(response.headers.get("retry-after"), ++goalApiConsecutiveFailures);
                if (response.status === 429 || response.status >= 500) goalApiBackoffUntil = now + delay;
                console.warn("[GOAL API] fixture statistics unavailable:", JSON.stringify({
                  fixtureId, status: response.status, backoffMs: goalApiBackoffUntil > now ? delay : 0,
                  dailyRequests: quota.used
                }));
              }
            } catch (error) {
              const delay = getGoalApiRetryDelayMs("", ++goalApiConsecutiveFailures);
              goalApiBackoffUntil = now + delay;
              console.warn("[GOAL API] fixture statistics failed:", JSON.stringify({
                fixtureId, error: error.message || "request failed", backoffMs: delay
              }));
            }
          } else {
            console.warn("[GOAL API] stats blocked by durable quota:", JSON.stringify({
              reason: quota.reason, used: quota.used, dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
            }));
          }
        }

        console.log("[GOAL API] cycle diagnostic:", JSON.stringify({
          keyConfigured: true, catalogueFixtures: goalApiLiveCatalog.rows.length,
          matchedFixtures: matched.length,
          ambiguousMatches: matches.filter(match => matchGoalApiFixture(match, goalApiLiveCatalog.rows).ambiguous).length,
          statsCached: countGoalApiStatsCached(goalApiLiveStatsCache),
          candidate: candidate ? { home: candidate.match.home, away: candidate.match.away } : null,
          // Bounded samples make zero-match cycles diagnosable without changing fixture matching.
          liveMatchSample: matches.slice(0, 8).map(match => ({
            home: match.home, away: match.away,
            competition: match.competition || match.league || match.tournament ||
              match.competitionName || match.competition_name || match.leagueName || match.league_name || null,
            kickoff: match.kickoff || match.kickoffTime || match.kickoff_time ||
              match.startTime || match.start_time || match.utcDate || match.date || null
          })),
          catalogueSample: goalApiLiveCatalog.rows.slice(0, 8).map(fixture => ({
            id: fixture.id,
            home: fixture.homeTeam?.name || fixture.home_team?.name || fixture.homeTeam || fixture.home || null,
            away: fixture.awayTeam?.name || fixture.away_team?.name || fixture.awayTeam || fixture.away || null,
            competition: fixture.competition?.name || fixture.competition || fixture.league?.name ||
              fixture.league || fixture.tournament?.name || fixture.tournament || null,
            kickoff: fixture.kickoff || fixture.kickoffTime || fixture.kickoff_time ||
              fixture.startTime || fixture.start_time || fixture.utcDate || fixture.date || null
          })),
          dailyLimit: GOAL_API_DAILY_REQUEST_LIMIT
        }));
      } else if (!goalApiKey) {
        // Do not log or expose the secret; only report configuration state.
      }

      // SportAPI canary: supplement only missing cumulative match statistics.
      // It deliberately does not replace the scoreboard/clock and does not change
      // rolling-window, AI Alert, HI Activity, VIP, or settlement protocol logic.
      if (SPORTAPI_API_KEY && matches.length) {
        const now = Date.now();
        const liveDate = date.slice(0, 4) + "-" + date.slice(4, 6) + "-" + date.slice(6, 8);
        let sportApiFixtures = sportApiDateFixturesCache.get(liveDate);
        if (!sportApiFixtures || now - sportApiFixtures.at >= SPORTAPI_FIXTURE_CACHE_MS) {
          try {
            const response = await fetch("https://sportapi.ai/api/fixtures/date/" + liveDate, {
              headers: { "Accept": "application/json", "X-Api-Key": SPORTAPI_API_KEY },
              signal: AbortSignal.timeout(10000)
            });
            if (response.ok) {
              const payload = await response.json();
              const rows = Array.isArray(payload?.data) ? payload.data : extractFixtureArray(payload);
              sportApiFixtures = { at: now, rows };
              sportApiDateFixturesCache.set(liveDate, sportApiFixtures);
              console.log("[SportAPI canary] fixture list:", JSON.stringify({ date: liveDate, status: response.status, fixtures: rows.length }));
            } else {
              sportApiFixtures = { at: now, rows: [] };
              sportApiDateFixturesCache.set(liveDate, sportApiFixtures);
              console.warn("[SportAPI canary] fixture list unavailable:", JSON.stringify({ status: response.status }));
            }
          } catch (error) {
            sportApiFixtures = { at: now, rows: [] };
            sportApiDateFixturesCache.set(liveDate, sportApiFixtures);
            console.warn("[SportAPI canary] fixture list request failed:", error.message || "request failed");
          }
        }
        // The date endpoint has returned only a small partial fixture set for some
        // countries. Recover Israeli league fixtures through the documented league
        // catalogue/detail endpoints, without changing any alert or SOT rules.
        let israelLeagueFixtures = sportApiIsraelLeagueFixturesCache.get(liveDate);
        if (!israelLeagueFixtures || now - israelLeagueFixtures.at >= SPORTAPI_ISRAEL_LEAGUE_CACHE_MS) {
          try {
            const leaguesResponse = await fetch("https://sportapi.ai/api/leagues", {
              headers: { "Accept": "application/json", "X-Api-Key": SPORTAPI_API_KEY },
              signal: AbortSignal.timeout(10000)
            });
            if (leaguesResponse.ok) {
              const leaguesPayload = await leaguesResponse.json();
              const countryGroups = Array.isArray(leaguesPayload?.data) ? leaguesPayload.data : [];
              const israelGroup = countryGroups.find(group => /^(israel|il)$/i.test(String(group.country || group.name || group.geo || "")));
              const israelLeagues = Array.isArray(israelGroup?.leagues) ? israelGroup.leagues : [];
              const targetedLeagues = israelLeagues
                .filter(league => /women|female|ladies|national/i.test(String(league.name || "")))
                .slice(0, 12);
              const selectedLeagues = targetedLeagues.length ? targetedLeagues : israelLeagues.slice(0, 12);
              const detailResults = await Promise.all(selectedLeagues.map(async league => {
                if (league.id == null) return { league, fixtures: [] };
                try {
                  const detailResponse = await fetch("https://sportapi.ai/api/leagues/" + encodeURIComponent(String(league.id)), {
                    headers: { "Accept": "application/json", "X-Api-Key": SPORTAPI_API_KEY },
                    signal: AbortSignal.timeout(10000)
                  });
                  if (!detailResponse.ok) return { league, fixtures: [] };
                  const detail = await detailResponse.json();
                  const body = detail?.data && !Array.isArray(detail.data) ? detail.data : detail;
                  const arrays = ["fixtures", "matches", "upcoming_fixtures", "recent_results"];
                  const fixtures = arrays.flatMap(key => Array.isArray(body?.[key]) ? body[key] : []);
                  const todayFixtures = fixtures.filter(fixture => {
                    const fixtureDate = String(fixture.date || fixture.local_date || fixture.datetime || "").slice(0, 10);
                    const live = /^(live|ht|in play|1h|2h)$/i.test(String(fixture.status || ""));
                    return fixtureDate === liveDate || (!fixtureDate && live);
                  });
                  return { league, fixtures: todayFixtures };
                } catch (error) {
                  console.warn("[SportAPI canary] Israel league detail unavailable:", JSON.stringify({ leagueId: league.id, error: error.message || "request failed" }));
                  return { league, fixtures: [] };
                }
              }));
              const recovered = detailResults.flatMap(result => result.fixtures.map(fixture => ({
                ...fixture,
                league_name: fixture.league_name || result.league.name || "Israel"
              })));
              israelLeagueFixtures = { at: now, rows: recovered };
              sportApiIsraelLeagueFixturesCache.set(liveDate, israelLeagueFixtures);
              console.log("[SportAPI canary] Israel league recovery:", JSON.stringify({
                leaguesChecked: selectedLeagues.length,
                targetedWomenLeagues: targetedLeagues.length,
                fixturesRecovered: recovered.length,
                leagueNames: selectedLeagues.map(league => league.name).slice(0, 12)
              }));
            } else {
              israelLeagueFixtures = { at: now, rows: [] };
              sportApiIsraelLeagueFixturesCache.set(liveDate, israelLeagueFixtures);
              console.warn("[SportAPI canary] Israel league catalogue unavailable:", JSON.stringify({ status: leaguesResponse.status }));
            }
          } catch (error) {
            israelLeagueFixtures = { at: now, rows: [] };
            sportApiIsraelLeagueFixturesCache.set(liveDate, israelLeagueFixtures);
            console.warn("[SportAPI canary] Israel league recovery failed:", error.message || "request failed");
          }
        }
        const baseFixtureRows = sportApiFixtures?.rows || [];
        const mergedFixtureRows = [...baseFixtureRows, ...(israelLeagueFixtures?.rows || [])];
        const uniqueFixtureRows = Array.from(new Map(mergedFixtureRows.filter(fixture => fixture?.id != null).map(fixture => [String(fixture.id), fixture])).values());
        sportApiFixtures = { ...(sportApiFixtures || {}), rows: uniqueFixtureRows };
        const matched = matches.map(match => {
          const result = matchSportApiFixture(match, sportApiFixtures?.rows || []);
          return { match, fixture: result.fixture, orientation: result.orientation, ambiguous: result.ambiguous };
        }).filter(item => item.fixture);
        const applySportApiStats = (match, fixture, cached, orientation) =>
          applySportApiFixtureStats(match, fixture, cached, orientation).suppliedFields > 0;
        // Reuse cached samples for every matching fixture without extra API calls.
        for (const item of matched) {
          const cached = sportApiFixtureStatsCache.get(String(item.fixture.id));
          if (isSportApiStatsCacheFresh(cached, now, SPORTAPI_STATS_REFRESH_MS)) {
            applySportApiStats(item.match, item.fixture, cached, item.orientation);
          }
        }
        // Canary budget: one fixture's stats endpoint at most every five minutes.
        // This intentionally tests real provider coverage before scaling beyond the
        // free monthly allowance. Missing values remain null; none are fabricated.
        // Rotate through fixtures with missing SOT instead of repeatedly selecting
        // the first eligible match. Unqueried fixtures (no cache entry) go first;
        // once all have been checked, the oldest cached sample is refreshed first.
        const candidate = matched
          .filter(item => {
            const sides = item.match.teams || [];
            const missingSot = sides.length >= 2 && sides.slice(0, 2).some(team => team.shotsOnTarget == null);
            const cached = sportApiFixtureStatsCache.get(String(item.fixture.id));
            return missingSot && !isSportApiStatsCacheEntryFresh(cached, now, SPORTAPI_STATS_REFRESH_MS);
          })
          .sort((a, b) => {
            const aCached = sportApiFixtureStatsCache.get(String(a.fixture.id));
            const bCached = sportApiFixtureStatsCache.get(String(b.fixture.id));
            return (aCached?.at ?? 0) - (bCached?.at ?? 0);
          })[0] || null;
        console.log("[SportAPI canary] fixture matching diagnostic:", JSON.stringify({
          fixtureCount: (sportApiFixtures?.rows || []).length,
          fixtureSamples: (sportApiFixtures?.rows || []).slice(0, 10).map(fixture => ({
            id: fixture.id ?? null,
            home: fixture.home_team || fixture.home || fixture.home_short || null,
            away: fixture.away_team || fixture.away || fixture.away_short || null,
            status: fixture.status ?? null,
            date: fixture.date ?? null
          })),
          liveMatchCount: matches.length,
          matchedLiveFixtures: matched.length,
          unmatchedLiveSamples: matches.filter(match => !matched.some(item => item.match === match)).slice(0, 6).map(match => ({home: match.home, away: match.away})),
          matchedSamples: matched.slice(0, 6).map(item => ({home: item.match.home, away: item.match.away, fixtureHome: item.fixture.home_team || item.fixture.home || item.fixture.home_short, fixtureAway: item.fixture.away_team || item.fixture.away || item.fixture.away_short})),
          cachedFixtureStats: sportApiFixtureStatsCache.size,
          matchesMissingSot: matched.filter(item => (item.match.teams || []).slice(0, 2).some(team => team.shotsOnTarget == null)).length,
          statsRequestCandidate: candidate ? {home: candidate.match.home, away: candidate.match.away} : null,
          statsRequestBudgetAvailable: now - sportApiLastStatsRequestAt >= SPORTAPI_STATS_REQUEST_GAP_MS
        }));
        if (candidate && now - sportApiLastStatsRequestAt >= SPORTAPI_STATS_REQUEST_GAP_MS) {
          sportApiLastStatsRequestAt = now;
          const fixtureId = String(candidate.fixture.id);
          try {
            const response = await fetch("https://sportapi.ai/api/fixtures/" + encodeURIComponent(fixtureId) + "/stats", {
              headers: { "Accept": "application/json", "X-Api-Key": SPORTAPI_API_KEY },
              signal: AbortSignal.timeout(10000)
            });
            if (response.ok) {
              const payload = await response.json();
              const extracted = extractSportApiFixtureStats(payload);
              const cached = { at: now, available: extracted.available, values: extracted.values };
              sportApiFixtureStatsCache.set(fixtureId, cached);
              const supplied = applySportApiStats(candidate.match, candidate.fixture, cached, candidate.orientation);
              console.log("[SportAPI canary] stats response:", JSON.stringify({
                fixtureId,
                home: candidate.match.home,
                away: candidate.match.away,
                available: cached.available,
                suppliedMissingFields: supplied,
                homeSot: cached.values.home.shotsOnTarget,
                awaySot: cached.values.away.shotsOnTarget
              }));
            } else {
              sportApiFixtureStatsCache.set(fixtureId, { at: now, available: false, values: null });
              console.warn("[SportAPI canary] stats endpoint unavailable:", JSON.stringify({ fixtureId, status: response.status }));
            }
          } catch (error) {
            console.warn("[SportAPI canary] stats request failed:", JSON.stringify({ fixtureId, error: error.message || "request failed" }));
          }
        }
      } else if (!SPORTAPI_API_KEY) {
        // Do not expose the key; this is only a configuration-presence diagnostic.
        console.log("[SportAPI canary] disabled: SPORTAPI_API_KEY is not configured");
      }
      if (espnProviderDiagnosticSample) {
        const normalizeDiagnosticTeam = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
        const sampleHome = espnProviderDiagnosticSample.teams.find(team => team.homeAway === "home")?.team || espnProviderDiagnosticSample.teams[0]?.team || "";
        const sampleAway = espnProviderDiagnosticSample.teams.find(team => team.homeAway === "away")?.team || espnProviderDiagnosticSample.teams[1]?.team || "";
        const homeKey = normalizeDiagnosticTeam(sampleHome);
        const awayKey = normalizeDiagnosticTeam(sampleAway);
        const pitchApiMatch = liveEvents.find(candidate => {
          if (candidate.event?._goalMatrixSource !== "PitchAPI") return false;
          const competitors = candidate.event.competitions?.[0]?.competitors || [];
          const home = competitors.find(team => team.homeAway === "home")?.team?.displayName || "";
          const away = competitors.find(team => team.homeAway === "away")?.team?.displayName || "";
          return normalizeDiagnosticTeam(home) === homeKey && normalizeDiagnosticTeam(away) === awayKey;
        });
        const sportScoreDirectMatch = sportScoreLiveStatsByPair.get(homeKey + "|" + awayKey) || sportScoreLiveStatsByPair.get(awayKey + "|" + homeKey) || null;
        console.log("[GoalMatrix ESPN provider match sample]", JSON.stringify({
          sample: espnProviderDiagnosticSample,
          providers: {
            pitchApi: { matched: Boolean(pitchApiMatch), eventId: pitchApiMatch ? String(pitchApiMatch.event.id) : null },
            sportScoreDirect: { matched: Boolean(sportScoreDirectMatch), hasStats: Boolean(sportScoreDirectMatch?.stats?.length) },
          }
        }));
      }
      console.log("[GoalMatrix ESPN summary audit]", JSON.stringify(espnSummaryDiagnostics));
      const isSportScoreEvent = value => String(value || "").startsWith("sportscore:") || String(value || "").startsWith("sportscore-widget:");
      if (work.some(item => isSportScoreEvent(item.event.id))) {
        console.log("SportScore live metrics detail diagnostic:", JSON.stringify({
          scope: scannerScope,
          attemptedMatches: work.filter(item => isSportScoreEvent(item.event.id)).length,
          ...sportScoreDetailDiagnostics,
          statsAvailable: matches.filter(match => isSportScoreEvent(match.eventId) && match.statsAvailable).length
        }));
      }
      // One shared, persistent SOT snapshot history feeds every scanner scope.
      // One provider collection feeds all scanners. PostgreSQL remains the primary
      // shared history; if it is unavailable, seed every scope from this same sample.
      const persisted = await persistRollingTrends(matches, date, scannerScope);
      if (!persisted) {
        addRollingTrends(matches, liveHistory);
        addRollingTrends(matches, highActivityLiveHistory);
        addRollingTrends(matches, cloudAlertLiveHistory);
      }
      const hasPersistableSamples = matches.some(match => Array.isArray(match.teams) && match.teams.some(team =>
        team.team && ["shotsOnTarget", "corners", "attacks", "dangerousAttacks"]
          .some(key => team[key] != null && Number.isFinite(Number(team[key])))
      ));
      const trendHistory = persisted
        ? (hasPersistableSamples ? "shared PostgreSQL rolling history across AI/VIP/HI/Cloud scopes; duplicate samples deduplicated" : "PostgreSQL ready; waiting for real live-stat samples")
        : "shared in-memory rolling history across AI/VIP/HI/Cloud scopes; resets on service restart";
      // Read-only diagnostic summary for blank live-stat tiles. No scoring or protocol logic.
      const diagnosticFields = ["shotsOnTarget","shotsInBox","bigChances","dangerousAttacks","corners","possession","xG"];
      // Read-only competition coverage: reuse the already-fetched live catalogue and stats.
      // This is diagnostic only; it never filters fixtures, changes provider budgets, or affects alerts.
      const workEventIds = new Set(work.map(item => String(item.event?.id || "")));
      const matchByEventId = new Map(matches.map(match => [String(match.eventId || ""), match]));
      const competitionCoverage = (() => {
        const groups = new Map();
        for (const item of liveEvents) {
          const event = item.event || {};
          const competition = event.competitions?.[0] || {};
          const competitionName = String(
            competition.name || competition.shortName || competition.abbreviation ||
            event.league?.name || item.leagueCode || "unknown competition"
          ).trim();
          const youthMatch = competitionName.match(/\bU[\s-]?(16|17|18|19|20|21)\b/i) ||
            String(event.name || "").match(/\bU[\s-]?(16|17|18|19|20|21)\b/i);
          const ageGroup = youthMatch ? "U" + youthMatch[1] :
            (/\bU[\s-]?\d{1,2}\b|youth|junior|academy|reserve/i.test(competitionName + " " + String(event.name || "")) ? "other-youth" : "senior-or-unspecified");
          const key = competitionName + "|" + ageGroup;
          if (!groups.has(key)) groups.set(key, {
            competition: competitionName, ageGroup, liveFixtures: 0, checkedFixtures: 0,
            returnedMatches: 0, bothTeamsSot: 0, oneOrMoreTeamsSot: 0,
            noTeamSot: 0, notReturned: 0
          });
          const row = groups.get(key);
          row.liveFixtures++;
          const eventId = String(event.id || "");
          if (!workEventIds.has(eventId)) continue;
          row.checkedFixtures++;
          const match = matchByEventId.get(eventId);
          if (!match || !Array.isArray(match.teams) || match.teams.length < 2) {
            row.notReturned++;
            continue;
          }
          row.returnedMatches++;
          const sotSides = match.teams.slice(0, 2).filter(team =>
            team.shotsOnTarget != null && Number.isFinite(Number(team.shotsOnTarget))
          ).length;
          if (sotSides === 2) row.bothTeamsSot++;
          else if (sotSides === 1) row.oneOrMoreTeamsSot++;
          else row.noTeamSot++;
        }
        return [...groups.values()].sort((a, b) =>
          a.competition.localeCompare(b.competition) || a.ageGroup.localeCompare(b.ageGroup)
        );
      })();
      const liveMetricsAudit = {
        scope: scannerScope,
        competitionCoverage,

        totalLiveEvents: liveEvents.length,
        checkedEvents: work.length,
        returnedMatches: matches.length,
        matchesWithTwoTeams: matches.filter(match => Array.isArray(match.teams) && match.teams.length >= 2).length,
        matchesWithAnyStats: matches.filter(match => match.statsAvailable).length,
        providers: matches.reduce((counts, match) => {
          const provider = match.statsSource || "unknown";
          counts[provider] = (counts[provider] || 0) + 1;
          return counts;
        }, {}),
        fieldCoverage: Object.fromEntries(diagnosticFields.map(field => [field,
          matches.filter(match => Array.isArray(match.teams) && match.teams.length >= 2
            && match.teams.slice(0, 2).every(team => team[field] != null && Number.isFinite(Number(team[field])))).length
        ])),
        sample: matches.slice(0, 8).map(match => ({
          eventId: match.eventId, home: match.home, away: match.away,
          statsSource: match.statsSource || "unknown", statsAvailable: Boolean(match.statsAvailable),
          teamCount: Array.isArray(match.teams) ? match.teams.length : 0
        }))
      };
      console.log("[GoalMatrix live-metrics audit]", JSON.stringify(liveMetricsAudit));
      const body = { date, checked: work.length, totalLive: liveEvents.length, matches, updatedAt: new Date().toISOString(), trendHistory };
      cache.set(cacheKey, { at: Date.now(), body });
      liveMetricsLease.publish(body);
      delete req._goalMatrixLiveMetricsLease;
      console.log("[GoalMatrix shared live-metrics collector]", JSON.stringify({ date, scope: scannerScope, cache: "refreshed", liveMatches: liveEvents.length, statsMatches: matches.filter(match => match.statsAvailable).length }));
      return send(res, 200, body);
    }

    if (url.pathname === "/api/live-intelligence/history" && req.method === "GET") {
      const history = await liveIntelligenceRuntime.listHistory(Number(url.searchParams.get("limit") || 50));
      return send(res, 200, {
        protocol: "GOALMATRIX LIVE INTELLIGENCE",
        independent: true,
        ...history,
        pushConfigured: Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY),
        scanner: liveIntelligenceRuntime.status()
      });
    }

    if (url.pathname === "/api/live-intelligence" && req.method === "GET") {
      const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10).replace(/-/g, "");
      if (!/^\d{8}$/.test(date)) return send(res, 400, { error: "date must be YYYYMMDD" });
      const base = "http://127.0.0.1:" + PORT;
      const response = await fetch(base + "/api/live-metrics?date=" + date, {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(50000)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return send(res, response.status, { error: payload.error || "Live metrics unavailable", matches: [] });
      const read = (team, keys, source, updatedAt) => {
        for (const key of keys) {
          const raw = team?.[key];
          if (raw === null || raw === undefined || typeof raw === "boolean" || typeof raw === "object") continue;
          if (typeof raw === "string" && !/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw.trim())) continue;
          const parsed = Number(typeof raw === "string" ? raw.trim().replace(",", ".") : raw);
          if (Number.isFinite(parsed) && parsed >= 0) {
            return { available: true, value: parsed, source: source || null, updatedAt: updatedAt || null };
          }
        }
        return { available: false, value: null, source: source || null, updatedAt: updatedAt || null };
      };
      const metricKeys = {
        shotsOnTarget: ["shotsOnTarget", "displayShotsOnTarget"],
        xg: ["xG", "xg"],
        psxg: ["psxG", "PSxG", "psxg"],
        bigChances: ["bigChances", "big_chances"],
        boxEntries: ["boxEntries", "box_entries"],
        dangerousAttacks: ["dangerousAttacks", "dangerous_attacks"],
        finalThirdEntries: ["finalThirdEntries", "final_third_entries"],
        progressivePasses: ["progressivePasses", "progressive_passes"],
        keyPasses: ["keyPasses", "key_passes"],
        defensivePressures: ["defensivePressures", "pressures"],
        pressureRecoveries: ["pressureRecoveries", "pressure_recoveries"]
      };
      const snapshot = team => Object.fromEntries(
        Object.entries(metricKeys).map(([metric, keys]) => [
          metric, read(team, keys, source, updatedAt)
        ])
      );
      const matches = (Array.isArray(payload.matches) ? payload.matches : []).map(match => {
        const teams = Array.isArray(match.teams) ? match.teams : [];
        const home = teams.find(team => team?.homeAway === "home") || teams[0] || {};
        const away = teams.find(team => team?.homeAway === "away") || teams[1] || {};
        const source = match.statsSource || null;
        const updatedAt = payload.updatedAt || null;
        const homeSnapshot = snapshot(home);
        const awaySnapshot = snapshot(away);
        const shotTotals = match.liveIntelligenceShotCoverage === true ? (match.liveIntelligenceShotTotals || {}) : {};
        for (const [side, teamSnapshot] of [["home", homeSnapshot], ["away", awaySnapshot]]) {
          for (const metric of ["shotsOnTarget", "xg", "psxg"]) {
            const current = teamSnapshot[metric];
            const eventValue = shotTotals[side]?.[metric];
            if (!current?.available && Number.isFinite(eventValue)) {
              teamSnapshot[metric] = { available: true, value: eventValue, source: "PitchAPI /shots event totals", updatedAt };
            }
          }
        }
        const unavailableWindow = { home: {}, away: {} };
        for (const metric of Object.keys(metricKeys)) {
          unavailableWindow.home[metric] = { available: false, value: null, source: null };
          unavailableWindow.away[metric] = { available: false, value: null, source: null };
        }
        // Normalize provider clocks such as 45:00 and 90+3 before building minute windows.
        const currentMatchMinute = getLiveMinuteNumber(match.minute);
        const shotCoverage = match.liveIntelligenceShotCoverage === true;
        const shotEvents = Array.isArray(match.liveIntelligenceShotEvents) ? match.liveIntelligenceShotEvents : [];
        const makeMinuteWindow = durationMinutes => {
          const derived = buildShotDerivedMinuteWindow(shotEvents, {
            currentMinute: currentMatchMinute,
            durationMinutes,
            coverage: { available: shotCoverage }
          });
          const window = { home: { ...unavailableWindow.home }, away: { ...unavailableWindow.away } };
          for (const side of ["home", "away"]) {
            for (const metric of ["shotsOnTarget", "xg", "psxg"]) {
              const value = derived[side][metric];
              window[side][metric] = {
                available: derived.available && value !== null,
                value: derived.available ? value : null,
                source: derived.available ? "PitchAPI /shots (match-minute precision)" : "PitchAPI /shots"
              };
            }
          }
          return window;
        };
        const last5Window = makeMinuteWindow(5);
        const last10Window = makeMinuteWindow(10);
        const analysis = buildLiveIntelligenceAnalysis({
          source: source || (shotCoverage ? "PitchAPI /shots" : null),
          generatedAt: updatedAt,
          windows: { last5: last5Window, last10: last10Window },
          totals: { home: homeSnapshot, away: awaySnapshot },
          gameState: {
            score: { home: match.homeScore, away: match.awayScore },
            minute: match.minute,
            period: match.period || null,
            redCards: { home: home.redCards, away: away.redCards }
          },
          events: []
        });
        return {
          eventId: match.eventId || null,
          home: match.home || home.team || "Μη διαθέσιμο",
          away: match.away || away.team || "Μη διαθέσιμο",
          league: match.league || "Μη διαθέσιμο",
          country: match.country || "Μη διαθέσιμο",
          score: { home: match.homeScore ?? null, away: match.awayScore ?? null },
          minute: match.minute ?? null,
          statusText: match.statusText || null,
          source,
          statsAvailable: match.statsAvailable === true,
          windowPrecision: shotCoverage ? "match-minute" : "unavailable",
          analysis
        };
      });
      return send(res, 200, {
        protocol: "GOALMATRIX LIVE INTELLIGENCE",
        independent: true,
        generatedAt: payload.updatedAt || new Date().toISOString(),
        windowPolicy: "PitchAPI shot windows use provider match-minute precision; they are explicitly not second-precision. Box-entry pressure remains unavailable without verified rolling box-entry data.",
        matches
      });
    }

    if (url.pathname === "/api/pitch/date") {
      const date = url.searchParams.get("date") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 400, { error: "date must be YYYY-MM-DD" });
      return send(res, 200, await pitchGet("/v1/date/" + date));
    }

    const matchRoute = url.pathname.match(/^\/api\/pitch\/matches\/(m_[A-Za-z0-9]{6})\/(stats|momentum|shots|events)$/);
    if (matchRoute) {
      const [, id, endpoint] = matchRoute;
      return send(res, 200, await pitchGet("/v1/matches/" + id + "/" + endpoint));
    }

    if (url.pathname.startsWith("/api/pregames-260/provider/")) {
      if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
      if (getPregames260Mode() === "OFF") return send(res, 503, { error: "PRE-GAMES 2.60+ is OFF", mode: "OFF" });
      const expectedToken = String(process.env.PREGAMES_260_ADMIN_TOKEN || "");
      const suppliedToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      const crypto = require("node:crypto");
      const authorized = expectedToken.length > 0 && suppliedToken.length === expectedToken.length &&
        crypto.timingSafeEqual(Buffer.from(suppliedToken), Buffer.from(expectedToken));
      if (!authorized) return send(res, expectedToken ? 401 : 503, { error: expectedToken ? "Unauthorized" : "PREGAMES_260_ADMIN_TOKEN is not configured" });
      const apiKey = String(process.env.ODDSPAPI_API_KEY || "");
      if (!apiKey) return send(res, 503, { error: "ODDSPAPI_API_KEY is not configured", providerConfigured: false });
      try {
        const client = createPregameOddsPapiClient({ apiKey });
        if (url.pathname === "/api/pregames-260/provider/fixtures") {
          const now = Date.now();
          const from = new Date(now).toISOString();
          const to = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
          const fixtures = await client.listUpcomingFixtures({ from, to, limit: 50 });
          return send(res, 200, { source: "OddsPapi", mode: "READ_ONLY", publicAlertsCreated: false, fixtures });
        }
        const oddsRoute = url.pathname.match(/^\/api\/pregames-260\/provider\/fixtures\/(id[A-Za-z0-9_-]+)\/odds$/);
        if (oddsRoute) {
          const odds = await client.getFixtureOdds(oddsRoute[1]);
          return send(res, 200, { source: "OddsPapi", mode: "READ_ONLY", publicAlertsCreated: false, ...odds });
        }
        return send(res, 404, { error: "Unknown PRE-GAMES 2.60+ provider route" });
      } catch (error) {
        return send(res, Number(error.status) || 502, { error: error.message, code: error.code || null, source: "OddsPapi" });
      }
    }

    if (url.pathname.startsWith("/api/pregames-260/ledger/")) {
      const pregames260Mode = getPregames260Mode();
      if (pregames260Mode === "OFF") return send(res, 503, { error: "PRE-GAMES 2.60+ Shadow Ledger is OFF", mode: "OFF" });
      const expectedToken = String(process.env.PREGAMES_260_ADMIN_TOKEN || "");
      const suppliedToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      const crypto = require("node:crypto");
      const authorized = expectedToken.length > 0 && suppliedToken.length === expectedToken.length &&
        crypto.timingSafeEqual(Buffer.from(suppliedToken), Buffer.from(expectedToken));
      if (!authorized) return send(res, expectedToken ? 401 : 503, { error: expectedToken ? "Unauthorized" : "PREGAMES_260_ADMIN_TOKEN is not configured" });
      const service = await getPregames260DurableService();
      if (req.method === "GET" && url.pathname === "/api/pregames-260/ledger/metrics") {
        return send(res, 200, await service.queryMetrics({
          marketFamily: url.searchParams.get("market_family") || undefined,
          leagueId: url.searchParams.get("league_id") || undefined,
          thresholdVersion: url.searchParams.get("threshold_version") || undefined,
          leagueProfileVersion: url.searchParams.get("league_profile_version") || undefined,
          limit: Number(url.searchParams.get("limit")) || 1000
        }));
      }
      if (req.method === "GET" && url.pathname === "/api/pregames-260/ledger/events") {
        return send(res, 200, { events: await service.listEvents({
          decisionKey: url.searchParams.get("decision_key") || undefined,
          limit: Number(url.searchParams.get("limit")) || 1000
        }) });
      }
      if (req.method === "POST" && ["/api/pregames-260/ledger/snapshot", "/api/pregames-260/ledger/closing-odds", "/api/pregames-260/ledger/settlement", "/api/pregames-260/ledger/budget-skip", "/api/pregames-260/ledger/audit/flush", "/api/pregames-260/ledger/audit/rebuild", "/api/pregames-260/ledger/audit/prune"].includes(url.pathname)) {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk.toString("utf8");
          if (raw.length > 65536) return send(res, 413, { error: "Request body too large" });
        }
        let body;
        try { body = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "Invalid JSON" }); }
        try {
          if (url.pathname.endsWith("/snapshot")) {
            if (!body.record || typeof body.record !== "object") return send(res, 400, { error: "record is required" });
            return send(res, 201, { mode: "SHADOW", publicAlertCreated: false, result: await service.recordSnapshot(body.record) });
          }
          if (url.pathname.endsWith("/closing-odds")) {
            if (!body.decisionKey || body.closingOdds === undefined) return send(res, 400, { error: "decisionKey and closingOdds are required" });
            return send(res, 200, await service.recordClosingOdds(body));
          }
          if (url.pathname.endsWith("/settlement")) {
            if (!body.decisionKey || !body.outcome) return send(res, 400, { error: "decisionKey and outcome are required" });
            return send(res, 200, await service.settle(body));
          }
          if (url.pathname.endsWith("/budget-skip")) {
            if (!body.record || typeof body.record !== "object") return send(res, 400, { error: "record is required" });
            return send(res, 201, { mode: "SHADOW", publicAlertCreated: false, result: await service.recordBudgetSkip({ record: body.record, rollingWindows: body.rollingWindows }) });
          }
          if (url.pathname.endsWith("/audit/rebuild")) return send(res, 200, await service.rebuildAudit());
          if (url.pathname.endsWith("/audit/prune")) return send(res, 200, await service.pruneAuditFiles({ retentionDays: Number(body.retentionDays) || 365 }));
          return send(res, 200, await service.flushAudit());
        } catch (error) {
          return send(res, Number(error.status) || 400, { error: error.message, code: error.code || null });
        }
      }
      return send(res, 404, { error: "Unknown PRE-GAMES 2.60+ ledger route" });
    }

    if (url.pathname === "/api/pregames-260/health" && req.method === "GET") {
      const mode = getPregames260Mode();
      return send(res, 200, {
        enabled: mode === "SHADOW", mode, publicAlertsEnabled: false,
        version: PREGAMES_260_VERSION, marketFamilies: ["DRAW_1X2", "DC_AND_BTTS", "TOTAL_GOALS", "OUTSIDER_ML", "CORNERS_OVER"],
        ledgerConfigured: Boolean(analyticsPool), authConfigured: Boolean(process.env.PREGAMES_260_ADMIN_TOKEN)
      });
    }
    if (url.pathname === "/api/pregames-260/shadow-ledger" && ["GET", "POST"].includes(req.method)) {
      // Legacy JSONL ledger remains independent of the PostgreSQL feature flag.
      const expectedToken = String(process.env.PREGAMES_260_ADMIN_TOKEN || "");
      const suppliedToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      const crypto = require("node:crypto");
      const authorized = expectedToken.length > 0 && suppliedToken.length === expectedToken.length &&
        crypto.timingSafeEqual(Buffer.from(suppliedToken), Buffer.from(expectedToken));
      if (!authorized) return send(res, expectedToken ? 401 : 503, { error: expectedToken ? "Unauthorized" : "PREGAMES_260_ADMIN_TOKEN is not configured" });
      if (req.method === "GET") {
        return send(res, 200, { mode: "SHADOW", rows: await pregames260Ledger.list({ limit: Number(url.searchParams.get("limit")) || 100 }) });
      }
      let raw = "";
      for await (const chunk of req) {
        raw += chunk.toString("utf8");
        if (raw.length > 32768) return send(res, 413, { error: "Request body too large" });
      }
      let body;
      try { body = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "Invalid JSON" }); }
      if (!body.input || typeof body.input !== "object" || !body.input.decisionId || !body.input.fixtureId) {
        return send(res, 400, { error: "input.decisionId and input.fixtureId are required" });
      }
      let policy;
      try { policy = getMarketPolicy(body.input.marketFamily); }
      catch (error) { return send(res, 400, { error: error.message }); }
      const gate = gateDecision(body.input, policy);
      const evaluation = evaluateFamily({ ...body.input, minEV: policy.minEV, minConfidence: policy.minConfidence });
      try {
        const row = await pregames260Ledger.record({
          input: body.input, gate, evaluation,
          thresholdVersion: policy.version,
          leagueProfileVersion: body.input.leagueProfile?.version || null
        });
        return send(res, 201, { mode: "SHADOW", publicAlertCreated: false, row });
      } catch (error) {
        return send(res, error.code === "duplicate_decision" ? 409 : 400, { error: error.message, code: error.code || null });
      }
    }
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "Unknown API route" });

    const requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    const filePath = path.resolve(ROOT, "." + requested);
    if (!filePath.startsWith(ROOT + path.sep) && filePath !== path.join(ROOT, "index.html")) {
      return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    }
    fs.readFile(filePath, (err, data) => {
      if (err) return send(res, 404, "Not found", "text/plain; charset=utf-8");
      const ext = path.extname(filePath).toLowerCase();
      const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
      res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
      res.end(data);
    });
  } catch (err) {
    if (typeof req._goalMatrixLiveMetricsLease?.fail === "function") {
      req._goalMatrixLiveMetricsLease.fail();
      delete req._goalMatrixLiveMetricsLease;
    }
    const status = Number(err.status) || 502;
    send(res, status, { error: err.message, code: err.code || null });
  }
});

const analyticsDatabaseHost = (() => { try { return resolvedDatabaseUrl ? new URL(resolvedDatabaseUrl).hostname : "unset"; } catch { return resolvedDatabaseUrl ? "invalid-url" : "unset"; } })();
const rawDatabaseUrl = process.env.DATABASE_URL || "";
const databaseUrlShape = {
  length: rawDatabaseUrl.length,
  hasScheme: /^[a-z][a-z0-9+.-]*:\/\//i.test(rawDatabaseUrl),
  hasAt: rawDatabaseUrl.includes("@"),
  hasBaseHost: /(?:@|:\/\/)base(?=[:/?#]|$)/i.test(rawDatabaseUrl),
  prefix: (rawDatabaseUrl.match(/^[a-z][a-z0-9+.-]*:\/\//i) || [rawDatabaseUrl.slice(0, Math.min(8, rawDatabaseUrl.length))])[0]
};
console.log("Push scanner configuration:", JSON.stringify({ enabled: Boolean(PUSH_SCAN_TOKEN && process.env.PUSH_SCAN_INTERVAL_ENABLED !== "false"), pitchApiKeyConfigured: Boolean(process.env.PITCH_API_KEY), pushConfigured: Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY), databaseConfigured: Boolean(analyticsPool), databaseTlsVerification: isLocalDatabase ? "not_applicable_local" : aivenCaCertificate ? "aiven_ca_verified" : "encrypted_unverified_fallback", databaseHost: analyticsDatabaseHost, databaseUrlShape, databaseCredentialEnvKeys: Object.keys(process.env).filter(key => /^(DATABASE|POSTGRES|PGHOST|PGUSER|PGDATABASE|PGPASSWORD)/i.test(key)) }));
// The dedicated CI boot mode imports the real HTTP router without starting any
// production background timers, scanners, scheduled jobs, or network callbacks.
if (ISOLATED_TEST_BOOT) {
  module.exports = { server, analyticsPool, cloudAlertPool };
} else {
  if (PUSH_SCAN_TOKEN && process.env.PUSH_SCAN_INTERVAL_ENABLED !== "false") {
    console.log("Background push scanner scheduled every 60 seconds.");
    // Run once shortly after startup so the live pipeline is tested immediately after every deploy.
    setTimeout(async () => {
      try {
        const response = await fetch("http://127.0.0.1:" + PORT + "/api/push/scan", {
          method: "POST",
          headers: { Authorization: "Bearer " + PUSH_SCAN_TOKEN },
          signal: AbortSignal.timeout(90_000)
        });
        const result = await response.json().catch(() => ({}));
        if (result.skipped) console.log("Startup push scan skipped: another scan is already in progress.");
        else if (!response.ok) console.error("Startup push scan returned HTTP " + response.status + ": " + (result.detail || result.error || "unknown error"));
        else console.log("Startup push scan completed:", JSON.stringify({
          liveMatches: Number(result.liveMatches || 0), statsMatches: Number(result.statsMatches || 0),
          checked: Number(result.checked || 0), candidates: Number(result.candidates || 0),
          deliveries: Number(result.deliveries || 0), subscribers: Number(result.subscribers || 0), date: result.date || null,
          diagnostics: result.diagnostics || null
        }));
      } catch (error) {
        console.error("Startup push scan request failed:", error.message || "unknown error");
      }
    }, 5000);
    const backgroundScanTimer = setInterval(async () => {
      try {
        const response = await fetch("http://127.0.0.1:" + PORT + "/api/push/scan", {
          method: "POST",
          headers: { Authorization: "Bearer " + PUSH_SCAN_TOKEN },
          signal: AbortSignal.timeout(90_000)
        });
        const result = await response.json().catch(() => ({}));
        if (result.skipped) {
          console.log("Scheduled push scan skipped: another scan is already in progress.");
        } else if (!response.ok) {
          console.error("Scheduled push scan returned HTTP " + response.status + ": " + (result.detail || result.error || "unknown error"));
        } else {
          console.log("Scheduled push scan completed:", JSON.stringify({
            liveMatches: Number(result.liveMatches || 0),
            statsMatches: Number(result.statsMatches || 0),
            checked: Number(result.checked || 0),
            candidates: Number(result.candidates || 0),
            deliveries: Number(result.deliveries || 0),
            subscribers: Number(result.subscribers || 0),
            date: result.date || null,
            diagnostics: result.diagnostics || null
          }));
        }
      } catch (error) {
        console.error("Scheduled push scan request failed:", error.message);
      }
    }, 60000);
    backgroundScanTimer.unref();
  }
  // Re-evaluate settled AI alert performance hourly; the report recommends tests but never mutates live rules.
  const protocolAnalystTimer = setInterval(() => { runProtocolAnalyst().catch(() => {}); }, 60 * 60 * 1000);
  let eliteFiveBotLastScheduledDate = "";
  const eliteFiveBotDailyTimer = setInterval(async () => {
    const today = athensDateKey();
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(new Date());
    if (local < "00:05" || eliteFiveBotLastScheduledDate === today) return;
    eliteFiveBotLastScheduledDate = today;
    await runEliteFiveBotDailyReport(previousAthensDateKey());
  }, 60 * 1000);
  eliteFiveBotDailyTimer.unref();
  setTimeout(() => {
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(new Date());
    if (local >= "00:05") runEliteFiveBotDailyReport(previousAthensDateKey()).catch(() => {});
  }, 20000).unref?.();
  protocolAnalystTimer.unref();
  setTimeout(() => { runProtocolAnalyst().catch(() => {}); }, 15000).unref?.();
  
  server.listen(PORT, "0.0.0.0", () => {
    console.log("Goal Pulse listening on " + PORT);
    // Pregame is a proposal-producing runtime, not a browser-only preview.
    // Run once after startup and then refresh proposals/settlements every 30 minutes.
    let pregameScheduledRunInProgress = false;
    const runScheduledPregame = async () => {
      if (!pregameRuntime || !pregameStore || pregameScheduledRunInProgress) return;
      pregameScheduledRunInProgress = true;
      try {
        const result = await pregameRuntime.run({ date: athensDateKey().replace(/-/g, "") });
        console.log("[Pregame] scheduled runtime completed:", JSON.stringify({
          date: result.summary?.date || null,
          fixtures: result.summary?.fixtures || 0,
          selected: result.summary?.selected || 0,
          saved: result.summary?.saved || 0,
          duplicates: result.summary?.duplicates || 0,
          rejected: result.summary?.rejected || 0,
          diagnostics: summarizeEvaluations(result.evaluations),
          settlement: result.settlement || null
        }));
      } catch (error) {
        console.error("[Pregame] scheduled runtime failed:", error.message || error);
      } finally {
        pregameScheduledRunInProgress = false;
      }
    };
    setTimeout(() => { runScheduledPregame().catch(() => {}); }, 12000).unref?.();
    const pregameScheduledTimer = setInterval(() => {
      runScheduledPregame().catch(() => {});
    }, 30 * 60 * 1000);
    pregameScheduledTimer.unref();
    if (CLOUD_ALERT_SCANNER_ENABLED) cloudAlertScanner.start();
    matrixAlertScanner.start();
    liveIntelligenceRuntime.start();
    // Daily full-coupon Pre-Match preparation at/after 06:00 Greece time.
    // Per-league persisted freshness prevents duplicate season downloads.
    const preMatchDailyTimer = setInterval(() => {
      runScheduledPreMatchCollection().catch(() => {});
    }, 60 * 1000);
    preMatchDailyTimer.unref();
    setTimeout(() => { runScheduledPreMatchCollection().catch(() => {}); }, 8000).unref?.();
    // Run a read-only audit against the same live database path and log the actual result.
    // This avoids changing the Postgres IP allowlist just to perform verification.
    setTimeout(async () => {
      try {
        const response = await fetch(`http://127.0.0.1:${PORT}/api/alerts/history/verify`, {
          headers: { Origin: "https://goal-pulse.onrender.com" }
        });
        const audit = await response.json();
        if (!response.ok || !audit.ok) throw new Error(audit.error || ("HTTP " + response.status));
        const issueCodes = {};
        for (const issue of (audit.integrity?.issues || [])) {
          issueCodes[issue.issue] = (issueCodes[issue.issue] || 0) + 1;
        }
        console.log("Goal Pulse history integrity audit:", JSON.stringify({
          generatedAt: audit.generatedAt,
          windowDays: audit.windowDays,
          scanned: audit.scanned,
          settled: audit.settled,
          pending: audit.pending,
          pendingAge: audit.pendingAge,
          pendingSample: audit.pendingSample,
          settledWinLossSample: audit.settledWinLossSample,
          wins: audit.wins,
          losses: audit.losses,
          successRate: audit.successRate,
          byOutcome: audit.byOutcome,
          byPeriod: audit.byPeriod,
          issueCount: audit.integrity?.issueCount,
          issueCodes,
          sampleIssues: (audit.integrity?.issues || []).slice(0, 15),
          note: audit.note
        }));
      } catch (error) {
        console.error("Goal Pulse history integrity audit failed:", String(error.message || error));
      }
    }, 25000).unref?.();
  });
}
