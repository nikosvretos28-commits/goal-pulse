'use strict';

function scoreNumber(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function isFinished(status, statusText) {
  const state = String(status || '').trim().toLowerCase();
  const label = String(statusText || '').trim().toLowerCase();
  return state === 'post' || /finished|full.?time|ended|final|\bft\b/.test(label);
}

function getPeriodSettlementScore(input = {}) {
  const period = String(input.period || '').toLowerCase();
  const label = String(input.statusText || '').toLowerCase();
  const clock = String(input.minute || '').toLowerCase();
  const finished = isFinished(input.status, label);
  if (period === 'first_half') {
    const home = scoreNumber(input.homeHtScore);
    const away = scoreNumber(input.awayHtScore);
    const confirmedHalfTime = /half.?time|halftime|τέλος\s*(?:του\s*)?ημιχρόνου|^ημίχρονο$/.test(label) || /\bht\b/.test(clock);
    if (home === null || away === null || (!confirmedHalfTime && !finished)) return null;
    return { home, away, total: home + away, scope: 'first_half' };
  }
  if (period === 'second_half') {
    if (!finished) return null;
    const home = scoreNumber(input.homeScore);
    const away = scoreNumber(input.awayScore);
    if (home === null || away === null) return null;
    return { home, away, total: home + away, scope: 'full_time' };
  }
  return null;
}

function extractEspnHalfTimeScore(summary) {
  const competitors = summary?.header?.competitions?.[0]?.competitors;
  if (!Array.isArray(competitors)) return null;
  const home = competitors.find(team => String(team?.homeAway || "").toLowerCase() === "home");
  const away = competitors.find(team => String(team?.homeAway || "").toLowerCase() === "away");
  const readPeriodScore = team => {
    const firstPeriod = Array.isArray(team?.linescores) ? team.linescores[0] : null;
    const value = scoreNumber(firstPeriod?.value ?? firstPeriod?.displayValue);
    return Number.isInteger(value) ? value : null;
  };
  const homeHtScore = readPeriodScore(home);
  const awayHtScore = readPeriodScore(away);
  if (homeHtScore === null || awayHtScore === null) return null;
  return { homeHtScore, awayHtScore };
}

function extractEspnSummarySettlement(summary) {
  const competition = summary?.header?.competitions?.[0];
  const competitors = competition?.competitors;
  if (!Array.isArray(competitors)) return null;
  const home = competitors.find(team => String(team?.homeAway || "").toLowerCase() === "home");
  const away = competitors.find(team => String(team?.homeAway || "").toLowerCase() === "away");
  const homeName = String(home?.team?.displayName || home?.team?.name || "").trim();
  const awayName = String(away?.team?.displayName || away?.team?.name || "").trim();
  const homeScore = scoreNumber(home?.score);
  const awayScore = scoreNumber(away?.score);
  const halfTime = extractEspnHalfTimeScore(summary);
  const status = competition?.status?.type || competition?.status || summary?.header?.status?.type || {};
  const statusLabel = [status?.name, status?.detail, status?.shortDetail, competition?.status?.name]
    .filter(Boolean).join(" ").toLowerCase();
  const finished = status?.completed === true || String(status?.state || "").toLowerCase() === "post" ||
    /final|full.?time|finished|ended|\bft\b/.test(statusLabel);
  if (!finished || !homeName || !awayName || homeScore === null || awayScore === null || !halfTime) return null;
  return {
    home: homeName, away: awayName, homeScore, awayScore,
    homeHtScore: halfTime.homeHtScore, awayHtScore: halfTime.awayHtScore,
    date: String(competition?.date || summary?.header?.date || "").slice(0, 10),
    league: String(competition?.name || summary?.header?.league?.name || "")
  };
}

function parseScorePair(value) {
  if (typeof value === "string") {
    const match = value.trim().match(/^(\d+)\s*[-:]\s*(\d+)$/);
    if (!match) return null;
    return { home: scoreNumber(match[1]), away: scoreNumber(match[2]) };
  }
  if (Array.isArray(value) && value.length >= 2) {
    const home = scoreNumber(value[0]);
    const away = scoreNumber(value[1]);
    return home === null || away === null ? null : { home, away };
  }
  if (!value || typeof value !== "object") return null;
  const homeValue = value.home && typeof value.home === "object" ? value.home.score ?? value.home.goals : value.home;
  const awayValue = value.away && typeof value.away === "object" ? value.away.score ?? value.away.goals : value.away;
  const home = scoreNumber(homeValue ?? value.home_score ?? value.homeScore ?? value.home_goals ?? value.homeGoals);
  const away = scoreNumber(awayValue ?? value.away_score ?? value.awayScore ?? value.away_goals ?? value.awayGoals);
  return home === null || away === null ? null : { home, away };
}

function firstScorePair(values) {
  for (const value of values) {
    const parsed = parseScorePair(value);
    if (parsed) return parsed;
  }
  return null;
}

function extractSportScoreSummarySettlement(payload, options = {}) {
  const requireHalfTime = options.requireHalfTime !== false;
  const candidates = [
    payload?.match,
    payload?.data?.match,
    Array.isArray(payload?.data) ? payload.data[0] : payload?.data,
    payload?.fixture,
    payload?.result,
    payload?.event,
    payload
  ];
  const match = candidates.find(value => value && typeof value === "object" && !Array.isArray(value) &&
    (value.home || value.home_team || value.homeTeam || value.home_name || value.teams?.home));
  if (!match) return null;
  const readTeamName = value => typeof value === "string" ? value.trim() :
    String(value?.displayName || value?.display_name || value?.name || value?.team?.name || "").trim();
  const homeName = readTeamName(match.home || match.home_team || match.homeTeam || match.home_name || match.teams?.home);
  const awayName = readTeamName(match.away || match.away_team || match.awayTeam || match.away_name || match.teams?.away);
  const score = match.score || match.scores || {};
  const homeScorePair = firstScorePair([
    match.full_time_score, match.fulltime_score, match.fullTimeScore, score,
    score.fulltime, score.full_time, score.fullTime, score.ft,
    match.full_time, match.fullTime,
    { home: match.home_score ?? match.homeScore, away: match.away_score ?? match.awayScore },
    { home: score.home, away: score.away }
  ]);
  const halfTimePair = firstScorePair([
    match.half_time_score, match.halftime_score, match.halfTimeScore,
    match.half_time, match.halftime, match.ht_score,
    score.halftime, score.half_time, score.halfTime, score.half_time_score, score.halftime_score, score.halfTimeScore, score.ht,
    match.period_scores?.first_half, match.periodScores?.firstHalf,
    {
      home: match.home_half_time_score ?? match.home_ht_score ?? match.homeHalfTimeScore,
      away: match.away_half_time_score ?? match.away_ht_score ?? match.awayHalfTimeScore
    }
  ]);
  const statusValue = match.status;
  const statusText = (typeof statusValue === "string" ? statusValue : [
    statusValue?.state, statusValue?.name, statusValue?.short, statusValue?.long,
    statusValue?.type?.state, statusValue?.type?.name, match.status_text, match.statusText
  ].filter(Boolean).join(" ")).toLowerCase();
  const finished = match.finished === true || match.is_finished === true || match.completed === true ||
    statusValue?.completed === true || statusValue?.type?.completed === true ||
    /finished|full.?time|ended|\bft\b|\bpost\b/.test(statusText);
  if (!finished || !homeName || !awayName || !homeScorePair || (requireHalfTime && !halfTimePair)) return null;
  return {
    home: homeName, away: awayName,
    homeScore: homeScorePair.home, awayScore: homeScorePair.away,
    homeHtScore: halfTimePair?.home ?? null, awayHtScore: halfTimePair?.away ?? null,
    date: String(match.date || match.match_date || match.kickoff || match.start_time || match.utc_date || "").slice(0, 10),
    league: String(match.competition?.name || match.league?.name || match.competition || match.league || "")
  };
}

function parseOverLine(market) {
  const match = String(market || '').match(/\bover\s*(\d+(?:[.,]\d+)?)/i);
  if (!match) return null;
  const line = Number(match[1].replace(',', '.'));
  return Number.isFinite(line) && line >= 0 ? line : null;
}

function gradeOverMarket(totalGoals, line) {
  const total = scoreNumber(totalGoals);
  const target = scoreNumber(line);
  if (total === null || target === null) return null;
  if (total === target && Number.isInteger(target)) return 'push';
  return total > target ? 'won' : 'lost';
}

function canSettleOverWithoutStartScore(market) {
  const text = String(market || '');
  return /\bover\b/i.test(text) && !/corner|κόρνερ/i.test(text) && parseOverLine(text) !== null;
}

function getProviderFixtureId(match = {}) {
  for (const key of ['id', 'fixture_id', 'fixtureId', 'event_id', 'eventId', 'slug', 'match_slug', 'matchSlug']) {
    const value = match[key];
    if (value !== null && value !== undefined && String(value).trim()) return String(value).trim();
  }
  for (const key of ['url', 'match_url', 'href']) {
    const value = match[key];
    if (!value) continue;
    try {
      const pathname = new URL(String(value), 'https://sportscore.com').pathname;
      const segments = pathname.split('/').filter(Boolean);
      const matchIndex = segments.indexOf('match');
      if (matchIndex >= 0) {
        const slug = segments[matchIndex + 2] || segments[matchIndex + 1] || '';
        if (slug) return String(slug);
      }
    } catch {}
  }
  return '';
}

function normalizeFixtureName(value) {
  return String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:(?:cd|fc|cf|sc|ac|afc)\s+|club deportivo\s+|deportivo\s+)/, '').replace(/\s+(?:fc|cf|sc|ac|afc)$/, '').trim();
}

function calendarDayDistance(left, right) {
  const a = Date.parse(String(left || '').slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(String(right || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round(Math.abs(a - b) / 86400000);
}

function kickoffTimestamp(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value < 1e12 ? value * 1000 : value;
  const text = String(value).trim();
  // A calendar date is not a kickoff timestamp. Treat it as missing metadata,
  // rather than silently converting midnight into a false time comparison.
  if (!/[T ]\d{2}:\d{2}/.test(text)) return null;
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function findUniqueCompletedFixture(candidates, alert = {}) {
  const rows = Array.isArray(candidates) ? candidates : [];
  const home = normalizeFixtureName(alert.home);
  const away = normalizeFixtureName(alert.away);
  if (!home || !away) return null;
  const league = normalizeFixtureName(alert.league);
  const date = String(alert.date || '').slice(0, 10);
  const dateToleranceDays = Math.max(0, Math.min(1, Number(alert.dateToleranceDays) || 0));
  const alertKickoff = kickoffTimestamp(alert.kickoffAt ?? alert.matchKickoffAt ?? alert.scheduledAt ?? alert.matchDateTime);
  const kickoffToleranceHours = Math.max(0, Math.min(12, Number(alert.kickoffToleranceHours) || 4));
  const identityMatches = candidate => {
    if (normalizeFixtureName(candidate.home) !== home || normalizeFixtureName(candidate.away) !== away) return false;
    const candidateKickoff = kickoffTimestamp(candidate.kickoffAt ?? candidate.matchKickoffAt ?? candidate.scheduledAt ??
      candidate.raw?.date ?? candidate.raw?.match_date ?? candidate.raw?.fixture_date);
    // When both sides expose kickoff timestamps, require them to be within four hours.
    // If either provider omits the time, retain the strict team/date/league uniqueness checks.
    if (alertKickoff !== null && candidateKickoff !== null &&
        Math.abs(candidateKickoff - alertKickoff) > kickoffToleranceHours * 60 * 60 * 1000) return false;
    const candidateDate = String(candidate.date || '').slice(0, 10);
    if (date && candidateDate) {
      const distance = calendarDayDistance(date, candidateDate);
      if (distance === null || distance > dateToleranceDays) return false;
    } else if (date && !candidateDate) return false;
    const candidateLeague = normalizeFixtureName(candidate.league);
    if (league && candidateLeague && candidateLeague !== league) return false;
    return true;
  };
  if (alert.eventId != null && String(alert.eventId).trim()) {
    const idMatches = rows.filter(candidate => String(candidate.id ?? '') === String(alert.eventId));
    const exactById = idMatches.filter(identityMatches);
    if (exactById.length === 1) return exactById[0];
    // A provider ID may belong to another feed. If its identity does not match,
    // continue with the strict team/league/date fallback instead of stopping here.
  }
  if (!date) return null;
  const exact = rows.filter(identityMatches);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1 || !league) return null;
  // Provider league labels can differ while the exact ordered teams and date still
  // identify one fixture. Allow that fallback only when it is globally unambiguous.
  const sameTeamsAndDate = rows.filter(candidate => {
    if (normalizeFixtureName(candidate.home) !== home || normalizeFixtureName(candidate.away) !== away) return false;
    const candidateDate = String(candidate.date || '').slice(0, 10);
    if (!candidateDate) return false;
    const distance = calendarDayDistance(date, candidateDate);
    if (distance === null || distance > dateToleranceDays) return false;
    const candidateKickoff = kickoffTimestamp(candidate.kickoffAt ?? candidate.matchKickoffAt ?? candidate.scheduledAt ??
      candidate.raw?.date ?? candidate.raw?.match_date ?? candidate.raw?.fixture_date);
    // Apply the same kickoff guard to the league-label fallback; never let that
    // fallback re-admit a fixture rejected by the time check above.
    if (alertKickoff !== null && candidateKickoff !== null &&
        Math.abs(candidateKickoff - alertKickoff) > kickoffToleranceHours * 60 * 60 * 1000) return false;
    return true;
  });
  return sameTeamsAndDate.length === 1 ? sameTeamsAndDate[0] : null;
}


// Give newly-created pending alerts the first opportunity to use the globally
// rate-limited historical provider lookup. Rotation is applied afterwards, so
// older unresolved rows still receive a turn instead of being starved.
function prioritizeSettlementRows(rows) {
  return (Array.isArray(rows) ? rows : []).slice().sort((a, b) => {
    const left = Date.parse(a?.created_at ?? a?.createdAt ?? 0) || 0;
    const right = Date.parse(b?.created_at ?? b?.createdAt ?? 0) || 0;
    return right - left;
  });
}

// Rotate the first settlement candidate on each scan so a global provider
// rate limit cannot let the oldest row monopolize every lookup opportunity.
function rotateSettlementRows(rows, offset = 0) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length < 2) return list.slice();
  const start = ((Math.trunc(Number(offset) || 0) % list.length) + list.length) % list.length;
  return list.slice(start).concat(list.slice(0, start));
}

module.exports = {
  scoreNumber,
  extractEspnHalfTimeScore,
  extractEspnSummarySettlement,
  extractSportScoreSummarySettlement,
  getPeriodSettlementScore,
  parseOverLine,
  gradeOverMarket,
  canSettleOverWithoutStartScore,
  normalizeFixtureName,
  getProviderFixtureId,
  findUniqueCompletedFixture,
  rotateSettlementRows,
  prioritizeSettlementRows
};
