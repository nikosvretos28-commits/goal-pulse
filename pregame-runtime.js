"use strict";

const { evaluateFixture, filterHistoryAsOf, venueStats, normalizeTeam, MIN_SAMPLE } = require("./preview/pregame/pregame-domain");
const { canonicalFixtureIdentity } = require("./pregame-store");

const MODEL_VERSION = "pregame-v1";
const DOMESTIC_LEAGUE_CODE = /^[a-z]{3}\.(?:w\.)?\d+$/i;
const DOMESTIC_LEAGUE_EXCEPTIONS = new Set(["usa.nwsl"]);

function isDomesticLeagueCode(value) {
  const code = String(value || "").trim();
  return DOMESTIC_LEAGUE_EXCEPTIONS.has(code.toLowerCase()) || DOMESTIC_LEAGUE_CODE.test(code);
}

const MARKET_MAP = Object.freeze({
  full_time_over_1_5: "over_1_5",
  full_time_over_2_5: "over_2_5",
  first_half_over_0_5: "first_half_over_0_5",
  both_teams_to_score: "btts_yes"
});

function compactDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Invalid date");
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

function eventParts(feed, event) {
  const competition = (event.competitions || [])[0] || {};
  const competitors = competition.competitors || [];
  const home = competitors.find(item => item.homeAway === "home") || competitors[0];
  const away = competitors.find(item => item.homeAway === "away") || competitors[1];
  const status = competition.status?.type || event.status?.type || {};
  const homeScore = home?.score == null ? null : Number(home.score);
  const awayScore = away?.score == null ? null : Number(away.score);
  const sourceValue = String(event._goalMatrixSource || event.source || feed.source || "").toLowerCase();
  const source = sourceValue.includes("espn") ? "ESPN public scoreboard"
    : sourceValue.includes("pitchapi") ? "PitchAPI"
    : sourceValue.includes("goal api") ? "Goal API" : null;
  const linescore = team => {
    const rows = Array.isArray(team?.linescores) ? team.linescores : [];
    const first = rows.find(row => Number(row.period) === 1 && row.value != null);
    return first ? Number(first.value) : null;
  };
  return {
    id: String(event.id || ""),
    leagueCode: String(feed.code || event.leagueCode || ""),
    kickoffAt: event.date || "",
    homeTeam: home?.team?.displayName || home?.team?.name || "",
    homeTeamId: String(home?.team?.id || ""),
    awayTeam: away?.team?.displayName || away?.team?.name || "",
    awayTeamId: String(away?.team?.id || ""),
    state: String(status.state || "").toLowerCase(),
    source,
    finalScore: {
      home: Number.isInteger(homeScore) && homeScore >= 0 ? homeScore : null,
      away: Number.isInteger(awayScore) && awayScore >= 0 ? awayScore : null,
      halfTime: { home: linescore(home), away: linescore(away) }
    }
  };
}

function extractFixtures(scoreboard, now = Date.now(), { domesticOnly = false } = {}) {
  const output = [];
  const seenIds = new Set();
  const seenFixtures = new Set();
  for (const feed of scoreboard?.feeds || []) {
    for (const event of feed.events || []) {
      const fixture = eventParts(feed, event);
      if (fixture.leagueCode === "sportscore" || fixture.leagueCode.startsWith("sportscore-")) continue;
      if (domesticOnly && !isDomesticLeagueCode(fixture.leagueCode)) continue;
      const kickoff = Date.parse(fixture.kickoffAt);
      if (!fixture.id || !fixture.leagueCode || !fixture.homeTeam || !fixture.awayTeam ||
          !Number.isFinite(kickoff) || fixture.state !== "pre" || kickoff <= now ||
          seenIds.has(fixture.id)) continue;
      const identity = canonicalFixtureIdentity({
        fixtureId: fixture.id, homeTeam: fixture.homeTeam,
        awayTeam: fixture.awayTeam, kickoffAt: fixture.kickoffAt
      });
      if (seenFixtures.has(identity)) continue;
      seenIds.add(fixture.id);
      seenFixtures.add(identity);
      output.push(fixture);
    }
  }
  return output.sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt));
}

function summarizeEvaluations(evaluations) {
  const rows = Array.isArray(evaluations) ? evaluations : [];
  const reasons = {};
  let venueSampleReady = 0;
  let insufficientVenueSample = 0;
  let currentHistoryMatches = 0;
  let previousHistoryMatches = 0;
  let fixturesUsingPreviousSeasons = 0;
  let missingHomeSamples = 0;
  let missingAwaySamples = 0;
  const insufficientFixtures = [];
  const staleFixtures = [];
  for (const row of rows) {
    const reason = String(row?.reason || "unknown");
    reasons[reason] = (reasons[reason] || 0) + 1;
    const home = Number(row?.home_stats?.sample || 0);
    const away = Number(row?.away_stats?.sample || 0);
    if (row?.home_stats || row?.away_stats) {
      if (home >= MIN_SAMPLE && away >= MIN_SAMPLE) venueSampleReady++;
      else insufficientVenueSample++;
      if (home < MIN_SAMPLE) missingHomeSamples++;
      if (away < MIN_SAMPLE) missingAwaySamples++;
    }
    const current = Number(row?.season_usage?.current || 0);
    const previous = Number(row?.season_usage?.previous || 0);
    currentHistoryMatches += Number.isFinite(current) ? current : 0;
    previousHistoryMatches += Number.isFinite(previous) ? previous : 0;
    if (previous > 0) fixturesUsingPreviousSeasons++;
    if (reason === "insufficient_venue_sample") {
      insufficientFixtures.push({
        league: row?.league_code || null,
        fixtureId: row?.fixture_id || null,
        home: row?.home_team || null,
        away: row?.away_team || null,
        homeSample: home,
        awaySample: away,
        homeAnyVenue: Number(row?.diagnostics?.home?.anyVenue || 0),
        awayAnyVenue: Number(row?.diagnostics?.away?.anyVenue || 0),
        homeAliases: row?.diagnostics?.home?.possibleOtherSpellings || [],
        awayAliases: row?.diagnostics?.away?.possibleOtherSpellings || [],
        historyMatches: Number(row?.history_matches || 0),
        previousMatches: Number(row?.season_usage?.previous || 0)
      });
    }
    if (reason === "history_is_stale" || reason === "history_is_partial" ||
        reason === "history_freshness_unverified_or_expired" || reason === "history_source_unverified") {
      staleFixtures.push({
        league: row?.league_code || null,
        fixtureId: row?.fixture_id || null,
        home: row?.home_team || null,
        away: row?.away_team || null,
        reason,
        historySource: row?.history_source || null,
        fetchedAt: row?.history_fetched_at || null,
        historyPartial: row?.history_partial === true,
        historyStale: row?.history_stale === true
      });
    }
  }
  return {
    evaluated: rows.length,
    insufficientFixtures,
    staleFixtures,
    reasons,
    venueSampleReady,
    insufficientVenueSample,
    missingHomeSamples,
    missingAwaySamples,
    currentHistoryMatches,
    previousHistoryMatches,
    fixturesUsingPreviousSeasons
  };
}

function extractPitchApiHalfTime(events, finalHome, finalAway) {
  if (!Array.isArray(events) || events.length === 0) return null;
  if (finalHome == null || finalAway == null) return null;
  const finalScore = [Number(finalHome), Number(finalAway)];
  if (!finalScore.every(value => Number.isInteger(value) && value >= 0)) return null;
  const goals = events.filter(event => String(event?.event_type || "").trim().toLowerCase() === "goal");
  if (!goals.length) return finalScore[0] === 0 && finalScore[1] === 0 ? { home: 0, away: 0 } : null;
  const readScore = event => {
    if (event?.score_home == null || event?.score_away == null) return null;
    const home = Number(event.score_home), away = Number(event.score_away);
    return Number.isInteger(home) && home >= 0 && Number.isInteger(away) && away >= 0 ? { home, away } : null;
  };
  const lastGoalScore = readScore(goals[goals.length - 1]);
  if (!lastGoalScore || lastGoalScore.home !== finalScore[0] || lastGoalScore.away !== finalScore[1]) return null;
  let halfTime = { home: 0, away: 0 };
  for (const goal of goals) {
    const period = String(goal?.period || "").trim().toLowerCase();
    const minute = Number(goal?.minute);
    const score = readScore(goal);
    if (!score || !Number.isInteger(minute) || minute < 0) return null;
    if (period === "firsthalf") {
      if (minute > 45) return null;
      halfTime = score;
    } else if (period !== "secondhalf") {
      return null;
    }
  }
  if (halfTime.home > finalScore[0] || halfTime.away > finalScore[1]) return null;
  return halfTime;
}

function createPregameRuntime({ store, fetchScoreboard, fetchHistory, fetchMatchEvents, clock = () => new Date() } = {}) {
  if (!store || typeof store.saveProposal !== "function" ||
      typeof store.listPendingProposals !== "function" ||
      typeof store.settleProposal !== "function" ||
      typeof fetchScoreboard !== "function" || typeof fetchHistory !== "function" ||
      (fetchMatchEvents != null && typeof fetchMatchEvents !== "function")) {
    throw new TypeError("Pregame runtime dependencies are required");
  }

  async function scan({ date } = {}) {
    const dateKey = /^\d{8}$/.test(String(date || "")) ? String(date) : compactDate(clock());
    const scoreboard = await fetchScoreboard(dateKey);
    const allFixtures = extractFixtures(scoreboard, clock().getTime());
    // Pregame historical evidence must come from the teams' domestic league.
    // Cup, continental, national-team and unclassified provider-native feeds are
    // deliberately excluded until each team can be mapped to its own league.
    const fixtures = extractFixtures(scoreboard, clock().getTime(), { domesticOnly: true });
    const leagueCounts = new Map();
    for (const fixture of fixtures) leagueCounts.set(fixture.leagueCode, (leagueCounts.get(fixture.leagueCode) || 0) + 1);
    const selectedLeagues = [...leagueCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code);
    const histories = new Map();
    // Fetch the current-season snapshot once per competition. Venue sufficiency
    // is fixture-specific, so the previous season is checked later per fixture.
    for (let offset = 0; offset < selectedLeagues.length; offset += 4) {
      const batch = selectedLeagues.slice(offset, offset + 4);
      const results = await Promise.all(batch.map(async leagueCode => {
        const fixture = fixtures.find(item => item.leagueCode === leagueCode);
        try {
          const current = await fetchHistory(leagueCode, compactDate(fixture.kickoffAt));
          return [leagueCode, current];
        } catch (error) {
          return [leagueCode, { error: String(error.message || error) }];
        }
      }));
      for (const [leagueCode, history] of results) histories.set(leagueCode, history);
    }

    const previousHistoryPromises = new Map();
    const getPreviousHistory = (leagueCode, kickoffAt, seasonOffset) => {
      const key = leagueCode + ":" + seasonOffset;
      if (!previousHistoryPromises.has(key)) {
        previousHistoryPromises.set(key,
          fetchHistory(leagueCode, compactDate(kickoffAt), { seasonOffset })
            .catch(error => ({ error: String(error.message || error) })));
      }
      return previousHistoryPromises.get(key);
    };
    const isFreshCompleteSnapshot = (snapshot, nowMs) => {
      const fetchedAt = Date.parse(snapshot?.fetchedAt || "");
      return Boolean(snapshot && !snapshot.error &&
        snapshot.partial !== true && snapshot.stale !== true &&
        Array.isArray(snapshot.matches) &&
        ["ESPN public scoreboard", "PitchAPI"].includes(String(snapshot.source || "")) &&
        Number.isFinite(fetchedAt) && fetchedAt <= nowMs &&
        nowMs - fetchedAt <= 24 * 60 * 60 * 1000);
    };

    const summary = { date: dateKey, fixtures: fixtures.length, ignoredNonDomesticFixtures: Math.max(0, allFixtures.length - fixtures.length), competitionsAvailable: leagueCounts.size, competitionsChecked: histories.size, selected: 0, saved: 0, duplicates: 0, rejected: 0, skippedUnscannedCompetitions: Math.max(0, leagueCounts.size - histories.size) };
    const evaluations = [];
    for (const fixture of fixtures) {
      const current = histories.get(fixture.leagueCode);
      if (!current || current.error || !Array.isArray(current.matches)) {
        evaluations.push({ fixture_id: String(fixture.id), season_usage: null, reason: "history_request_failed" });
        summary.rejected++; continue;
      }
      const nowMs = clock().getTime();
      const currentMatches = filterHistoryAsOf(current.matches, fixture.kickoffAt);
      let historyMatches = currentMatches.map(match => ({
        ...match, historySeason: Number.isInteger(Number(current.season)) ? Number(current.season) : "current", historySource: current.source || null
      }));
      let historyMeta = {
        source: current.source || null,
        fetchedAt: current.fetchedAt || null,
        partial: current.partial === true,
        stale: current.stale === true
      };
      let seasonUsage = { current: currentMatches.length, previous: 0 };
      let previousSeasonFetchedAt = null;
      let previousSeasonSource = null;
      let combinedSnapshotsTrusted = isFreshCompleteSnapshot(current, nowMs);
      let homeSample = venueStats(historyMatches, fixture.homeTeam, "home", fixture.homeTeamId).sample;
      let awaySample = venueStats(historyMatches, fixture.awayTeam, "away", fixture.awayTeamId).sample;

      // Build the minimum venue sample from successive verified seasons. Stop as soon
      // as both sides reach six; never weaken the sample or market thresholds.
      for (let seasonOffset = -1; (homeSample < MIN_SAMPLE || awaySample < MIN_SAMPLE) && seasonOffset >= -5; seasonOffset--) {
        const previous = await getPreviousHistory(fixture.leagueCode, fixture.kickoffAt, seasonOffset);
        if (!isFreshCompleteSnapshot(previous, nowMs)) {
          combinedSnapshotsTrusted = false;
          break;
        }
        const previousMatches = filterHistoryAsOf(previous.matches, fixture.kickoffAt);
        const seenEventIds = new Set(historyMatches.map(match => String(match.id)));
        const uniquePrevious = previousMatches.filter(match => {
          const eventId = String(match.id || "").trim();
          if (!eventId || seenEventIds.has(eventId)) return false;
          seenEventIds.add(eventId);
          return true;
        }).map(match => ({
          ...match,
          historySeason: Number.isInteger(Number(previous.season)) ? Number(previous.season) : (seasonOffset === -1 ? "previous" : seasonOffset),
          historySource: previous.source || null
        }));
        historyMatches = [...historyMatches, ...uniquePrevious];
        seasonUsage.previous += uniquePrevious.length;
        previousSeasonFetchedAt = [previousSeasonFetchedAt, previous.fetchedAt].filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b))[0] || null;
        previousSeasonSource = previous.source || previousSeasonSource;
        homeSample = venueStats(historyMatches, fixture.homeTeam, "home", fixture.homeTeamId).sample;
        awaySample = venueStats(historyMatches, fixture.awayTeam, "away", fixture.awayTeamId).sample;
      }

      if (seasonUsage.previous > 0) {
        const fetchedDates = [current.fetchedAt, previousSeasonFetchedAt].map(Date.parse).filter(Number.isFinite);
        historyMeta = {
          source: current.source,
          fetchedAt: fetchedDates.length ? new Date(Math.min(...fetchedDates)).toISOString() : current.fetchedAt || null,
          partial: !combinedSnapshotsTrusted,
          stale: !combinedSnapshotsTrusted
        };
      }

      // PitchAPI season listings contain final scores but omit half-time scores.
      // Lazily enrich only the exact home/away venue samples needed by this fixture.
      if (current.source === "PitchAPI" && typeof fetchMatchEvents === "function") {
        const homeIds = new Set(venueStats(historyMatches, fixture.homeTeam, "home", fixture.homeTeamId).matchIds);
        const awayIds = new Set(venueStats(historyMatches, fixture.awayTeam, "away", fixture.awayTeamId).matchIds);
        const requested = new Set();
        for (const match of historyMatches) {
          const needed = homeIds.has(String(match.id)) || awayIds.has(String(match.id));
          const hasHalfTime = Number.isInteger(match.halfTime?.home) && match.halfTime.home >= 0 &&
            Number.isInteger(match.halfTime?.away) && match.halfTime.away >= 0;
          if (!needed || hasHalfTime || !/^m_[A-Za-z0-9]{6}$/.test(String(match.id || "")) || requested.has(String(match.id))) continue;
          requested.add(String(match.id));
          try {
            const events = await fetchMatchEvents(String(match.id));
            const halfTime = extractPitchApiHalfTime(events, match.home?.score, match.away?.score);
            if (halfTime) match.halfTime = halfTime;
          } catch { /* Missing or unverifiable event timelines remain unavailable. */ }
        }
      }

      const decision = evaluateFixture({
        home: fixture.homeTeam, away: fixture.awayTeam, homeTeamId: fixture.homeTeamId, awayTeamId: fixture.awayTeamId, kickoffAt: fixture.kickoffAt,
        history: historyMatches,
        historyMeta,
        now: nowMs
      });
      // Display-only record of what this scan checked; it never feeds back into the decision.
      evaluations.push({
        fixture_id: String(fixture.id),
        league_code: String(fixture.leagueCode || ""),
        home_team: String(fixture.homeTeam || ""),
        away_team: String(fixture.awayTeam || ""),
        kickoff_at: fixture.kickoffAt || null,
        season_usage: { current: seasonUsage.current, previous: seasonUsage.previous },
        reason: decision.status === "selected" && decision.primary ? "selected" : String(decision.reason || "no_pick"),
        history_matches: decision.historyMatches || 0,
        history_source: historyMeta.source || null,
        history_fetched_at: historyMeta.fetchedAt || null,
        history_partial: historyMeta.partial === true,
        history_stale: historyMeta.stale === true,
        home_stats: decision.homeStats || null,
        away_stats: decision.awayStats || null,
        trends: decision.trends || null,
        diagnostics: decision.diagnostics || null,
        primary: decision.primary || null,
        candidates: decision.candidates || [],
        history_rows: historyMatches.flatMap(match => {
          const homeKey = normalizeTeam(match.home?.name);
          const awayKey = normalizeTeam(match.away?.name);
          const fixtureHomeKey = normalizeTeam(fixture.homeTeam);
          const fixtureAwayKey = normalizeTeam(fixture.awayTeam);
          const homeIsTarget = (fixture.homeTeamId && match.home?.teamId && String(fixture.homeTeamId) === String(match.home.teamId)) || homeKey === fixtureHomeKey || homeKey === fixtureAwayKey;
          const awayIsTarget = (fixture.awayTeamId && match.away?.teamId && String(fixture.awayTeamId) === String(match.away.teamId)) || awayKey === fixtureHomeKey || awayKey === fixtureAwayKey;
          if (!homeIsTarget && !awayIsTarget) return [];
          return [{
            id: String(match.id || ""),
            date: match.date || null,
            home: String(match.home?.name || ""),
            away: String(match.away?.name || ""),
            home_score: match.home?.score ?? null,
            away_score: match.away?.score ?? null,
            ht_home: match.halfTime?.home ?? null,
            ht_away: match.halfTime?.away ?? null,
            season: match.historySeason || null,
            source: match.historySource || null
          }];
        })
      });
      if (decision.status !== "selected" || !decision.primary) { summary.rejected++; continue; }
      const source = String(current.source || "");
      const market = MARKET_MAP[decision.primary.marketId];
      if (!market || !["ESPN public scoreboard", "PitchAPI"].includes(source)) { summary.rejected++; continue; }
      summary.selected++;
      const saved = await store.saveProposal({
        fixtureId: fixture.id,
        leagueCode: fixture.leagueCode,
        kickoffAt: fixture.kickoffAt,
        homeTeam: fixture.homeTeam,
        awayTeam: fixture.awayTeam,
        market,
        modelVersion: MODEL_VERSION,
        source,
        sourceFetchedAt: historyMeta.fetchedAt,
        evidence: {
          policy: decision.policy,
          primary: decision.primary,
          homeStats: decision.homeStats,
          awayStats: decision.awayStats,
          historyMatches: decision.historyMatches,
          historySource: source,
          historyFetchedAt: historyMeta.fetchedAt,
          seasonUsage,
          previousSeasonFetchedAt,
          previousSeasonSource,
          historyProvenance: historyMatches.map(match => ({
            eventId: String(match.id),
            season: match.historySeason,
            source: match.historySource
          })),
          fixtureSource: fixture.source,
          fixtureId: fixture.id
        }
      });
      if (saved.created) summary.saved++; else summary.duplicates++;
    }
    return { ok: true, modelVersion: MODEL_VERSION, summary, evaluations };
  }

  async function settlePending() {
    const pending = await store.listPendingProposals({ limit: 500 });
    const dates = [...new Set(pending.map(item => compactDate(item.kickoff_at)))];
    const scoreboards = new Map();
    for (const date of dates) {
      try { scoreboards.set(date, await fetchScoreboard(date)); }
      catch { scoreboards.set(date, null); }
    }
    const fixtures = new Map();
    for (const scoreboard of scoreboards.values()) {
      for (const feed of scoreboard?.feeds || []) {
        for (const event of feed.events || []) {
          const fixture = eventParts(feed, event);
          if (fixture.id) fixtures.set(fixture.id, fixture);
        }
      }
    }
    const summary = { pending: pending.length, settled: 0, skipped: 0, failed: 0 };
    for (const proposal of pending) {
      const fixture = fixtures.get(String(proposal.fixture_id));
      if (!fixture || !["post", "final", "finished"].includes(fixture.state) || !fixture.source ||
          fixture.finalScore.home === null || fixture.finalScore.away === null) {
        summary.skipped++;
        continue;
      }
      try {
        const result = await store.settleProposal({
          proposalId: proposal.id,
          fixtureId: fixture.id,
          state: fixture.state,
          finalScore: fixture.finalScore,
          source: fixture.source,
          evidence: {
            provider: fixture.source,
            fixtureId: fixture.id,
            leagueCode: fixture.leagueCode,
            verifiedFinalState: fixture.state,
            checkedAt: clock().toISOString()
          }
        });
        if (result.created) summary.settled++; else summary.skipped++;
      } catch (error) {
        summary.failed++;
      }
    }
    return summary;
  }

  async function run({ date } = {}) {
    const settlement = await settlePending();
    const scanResult = await scan({ date });
    return { ...scanResult, settlement };
  }

  return { scan, settlePending, run };
}

module.exports = { createPregameRuntime, extractFixtures, eventParts, extractPitchApiHalfTime, summarizeEvaluations, isDomesticLeagueCode, MODEL_VERSION, MARKET_MAP };
