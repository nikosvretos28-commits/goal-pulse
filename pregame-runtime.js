"use strict";

const { evaluateFixture, filterHistoryAsOf, venueStats, MIN_SAMPLE } = require("./preview/pregame/pregame-domain");
const { canonicalFixtureIdentity } = require("./pregame-store");

const MODEL_VERSION = "pregame-v1";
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
    awayTeam: away?.team?.displayName || away?.team?.name || "",
    state: String(status.state || "").toLowerCase(),
    source,
    finalScore: {
      home: Number.isInteger(homeScore) && homeScore >= 0 ? homeScore : null,
      away: Number.isInteger(awayScore) && awayScore >= 0 ? awayScore : null,
      halfTime: { home: linescore(home), away: linescore(away) }
    }
  };
}

function extractFixtures(scoreboard, now = Date.now()) {
  const output = [];
  const seenIds = new Set();
  const seenFixtures = new Set();
  for (const feed of scoreboard?.feeds || []) {
    for (const event of feed.events || []) {
      const fixture = eventParts(feed, event);
      if (fixture.leagueCode === "sportscore" || fixture.leagueCode.startsWith("sportscore-")) continue;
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

function createPregameRuntime({ store, fetchScoreboard, fetchHistory, clock = () => new Date() } = {}) {
  if (!store || typeof store.saveProposal !== "function" ||
      typeof store.listPendingProposals !== "function" ||
      typeof store.settleProposal !== "function" ||
      typeof fetchScoreboard !== "function" || typeof fetchHistory !== "function") {
    throw new TypeError("Pregame runtime dependencies are required");
  }

  async function scan({ date } = {}) {
    const dateKey = /^\d{8}$/.test(String(date || "")) ? String(date) : compactDate(clock());
    const scoreboard = await fetchScoreboard(dateKey);
    const fixtures = extractFixtures(scoreboard, clock().getTime());
    const leagueCounts = new Map();
    for (const fixture of fixtures) leagueCounts.set(fixture.leagueCode, (leagueCounts.get(fixture.leagueCode) || 0) + 1);
    const selectedLeagues = [...leagueCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code);
    const histories = new Map();
    // Keep requests bounded while checking every competition in the scoreboard.
    for (let offset = 0; offset < selectedLeagues.length; offset += 4) {
      const batch = selectedLeagues.slice(offset, offset + 4);
      const results = await Promise.all(batch.map(async leagueCode => {
        const fixture = fixtures.find(item => item.leagueCode === leagueCode);
        try {
          const kickoffDate = compactDate(fixture.kickoffAt);
          const current = await fetchHistory(leagueCode, kickoffDate);
          const currentMatches = filterHistoryAsOf(current?.matches || [], fixture.kickoffAt);
          const homeSample = venueStats(currentMatches, fixture.homeTeam, "home").sample;
          const awaySample = venueStats(currentMatches, fixture.awayTeam, "away").sample;
          if (homeSample >= MIN_SAMPLE && awaySample >= MIN_SAMPLE) {
            return [leagueCode, { ...current, matches: currentMatches, seasonUsage: { current: currentMatches.length, previous: 0 } }];
          }
          // Fetch the immediately previous season only when at least one venue sample is short.
          const previous = await fetchHistory(leagueCode, kickoffDate, { seasonOffset: -1 });
          if (!previous || previous.error || previous.partial === true || previous.stale === true ||
              current?.partial === true || current?.stale === true ||
              !Array.isArray(previous.matches) || !Array.isArray(current?.matches)) {
            return [leagueCode, current];
          }
          const previousMatches = filterHistoryAsOf(previous.matches, fixture.kickoffAt);
          const seen = new Set();
          const combined = [];
          for (const [seasonLabel, rows] of [["current", currentMatches], ["previous", previousMatches]]) {
            for (const match of rows) {
              const eventId = String(match?.id || match?.eventId || match?.event_id || "").trim();
              const identity = eventId || [match?.date, match?.home?.name, match?.away?.name].join("|").toLowerCase();
              if (!identity || seen.has(identity)) continue;
              seen.add(identity);
              combined.push({ ...match, historySeason: seasonLabel, historySource: seasonLabel === "current" ? current.source : previous.source });
            }
          }
          return [leagueCode, {
            ...current,
            matches: combined,
            seasonUsage: { current: currentMatches.length, previous: combined.length - currentMatches.length },
            previousSeasonFetchedAt: previous.fetchedAt || null,
            previousSeasonSource: previous.source || null
          }];
        } catch (error) {
          return [leagueCode, { error: String(error.message || error) }];
        }
      }));
      for (const [leagueCode, history] of results) histories.set(leagueCode, history);
    }

    const summary = { date: dateKey, fixtures: fixtures.length, competitionsAvailable: leagueCounts.size, competitionsChecked: histories.size, selected: 0, saved: 0, duplicates: 0, rejected: 0, skippedUnscannedCompetitions: Math.max(0, leagueCounts.size - histories.size) };
    for (const fixture of fixtures) {
      const history = histories.get(fixture.leagueCode);
      if (!history || history.error) { summary.rejected++; continue; }
      const decision = evaluateFixture({
        home: fixture.homeTeam, away: fixture.awayTeam, kickoffAt: fixture.kickoffAt,
        history: history.matches || [],
        historyMeta: {
          source: history.source || "ESPN public scoreboard",
          fetchedAt: history.fetchedAt || null,
          partial: history.partial === true,
          stale: history.stale === true
        },
        now: clock().getTime()
      });
      if (decision.status !== "selected" || !decision.primary) { summary.rejected++; continue; }
      const source = String(history.source || "");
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
        sourceFetchedAt: history.fetchedAt,
        evidence: {
          policy: decision.policy,
          primary: decision.primary,
          homeStats: decision.homeStats,
          awayStats: decision.awayStats,
          historyMatches: decision.historyMatches,
          historySource: source,
          historyFetchedAt: history.fetchedAt,
          seasonUsage: history.seasonUsage || { current: history.matches?.length || 0, previous: 0 },
          previousSeasonFetchedAt: history.previousSeasonFetchedAt || null,
          previousSeasonSource: history.previousSeasonSource || null,
          fixtureSource: fixture.source,
          fixtureId: fixture.id
        }
      });
      if (saved.created) summary.saved++; else summary.duplicates++;
    }
    return { ok: true, modelVersion: MODEL_VERSION, summary };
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

module.exports = { createPregameRuntime, extractFixtures, eventParts, MODEL_VERSION, MARKET_MAP };
