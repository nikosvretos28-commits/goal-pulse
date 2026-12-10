#!/usr/bin/env node
"use strict";

// Leakage-free, read-only historical evaluation of the current Top Trends
// competitionProbabilities() model. Fetches public ESPN completed fixtures;
// never calls the production API or writes to the production database.

const LEAGUES = ["eng.1", "gre.1"];
const SEASONS = [2023, 2024, 2025]; // Aug-Jun seasons; 2025/26 is partial through Dec 2026.
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function normTeam(v) {
  return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\b(fc|cf|afc|sc|ac|club|de|the)\b/g, "").replace(/[^a-z0-9]/g, "");
}
function sameTeam(a, b) { const x = normTeam(a), y = normTeam(b); return !!x && !!y && x === y; }
function poisson(lambda, goals) { let p = Math.exp(-lambda); for (let i = 1; i <= goals; i++) p *= lambda / i; return p; }

function predict(home, away, finished) {
  if (finished.length < 4) return null;
  const hg = finished.filter(m => sameTeam(m.home.name, home) || sameTeam(m.away.name, home));
  const ag = finished.filter(m => sameTeam(m.home.name, away) || sameTeam(m.away.name, away));
  if (hg.length < 2 || ag.length < 2) return null;
  function rates(team, games) {
    let gf = 0, ga = 0;
    for (const m of games) {
      const ih = sameTeam(m.home.name, team);
      gf += Number((ih ? m.home : m.away).score || 0);
      ga += Number((ih ? m.away : m.home).score || 0);
    }
    return { gf: gf / games.length, ga: ga / games.length };
  }
  const h = rates(home, hg), a = rates(away, ag);
  const hv = finished.filter(m => sameTeam(m.home.name, home));
  const av = finished.filter(m => sameTeam(m.away.name, away));
  const venue = hv.length >= 2 && av.length >= 2;
  const hh = venue ? rates(home, hv) : h, aa = venue ? rates(away, av) : a;
  const lh = Math.max(.15, Math.min(4.5, (hh.gf + aa.ga) / 2));
  const la = Math.max(.15, Math.min(4.5, (aa.gf + hh.ga) / 2));
  let ph = 0, px = 0, pa = 0, mass = 0, best = { p: -1, h: 0, a: 0 }, top = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const p = poisson(lh, i) * poisson(la, j);
    mass += p; if (i > j) ph += p; else if (i === j) px += p; else pa += p;
    top.push({ h: i, a: j, p });
    if (p > best.p) best = { p, h: i, a: j };
  }
  top.sort((x, y) => y.p - x.p);
  return { probs: [ph / mass, px / mass, pa / mass], best, top: top.slice(0, 3), sample: finished.length, venue };
}

async function getMonth(league, month) {
  const urls = [
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/scoreboard?dates=${month}&limit=500`,
    `https://site.web.api.espn.com/apis/site/v2/sports/soccer/${league}/scoreboard?dates=${month}&limit=500`
  ];
  let last;
  for (const url of urls) {
    try {
      const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      return Array.isArray(body.events) ? body.events : [];
    } catch (e) { last = e; }
  }
  throw last || new Error("ESPN request failed");
}
async function loadSeason(league, season) {
  const months = [];
  const start = new Date(Date.UTC(season, 7, 1));
  const end = new Date(Date.UTC(season + 1, 5, 30));
  for (let d = new Date(start); d <= end; d.setUTCMonth(d.getUTCMonth() + 1)) {
    months.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const all = [];
  for (const month of months) {
    all.push(...await getMonth(league, month));
    await sleep(120);
  }
  const unique = new Map();
  for (const event of all) {
    const comp = event.competitions?.[0] || {};
    const teams = comp.competitors || [];
    const home = teams.find(t => t.homeAway === "home") || teams[0];
    const away = teams.find(t => t.homeAway === "away") || teams[1];
    const state = comp.status?.type?.state || event.status?.type?.state;
    const hs = home?.score == null ? NaN : Number(home.score);
    const as = away?.score == null ? NaN : Number(away.score);
    if (state !== "post" || !Number.isFinite(hs) || !Number.isFinite(as) || !home?.team?.displayName && !home?.team?.name || !away?.team?.displayName && !away?.team?.name) continue;
    const m = {
      id: String(event.id || ""),
      date: event.date || "",
      home: { name: home.team.displayName || home.team.name, score: hs },
      away: { name: away.team.displayName || away.team.name, score: as }
    };
    if (m.id) unique.set(m.id, m);
  }
  return [...unique.values()].sort((a, b) => a.date.localeCompare(b.date));
}
function outcome(m) { return m.home.score > m.away.score ? 0 : m.home.score === m.away.score ? 1 : 2; }
function baseline(history) {
  const counts = [1, 1, 1];
  for (const m of history) counts[outcome(m)]++;
  const sum = counts.reduce((a, b) => a + b, 0);
  return counts.map(x => x / sum);
}
function scoreMetrics(rows, key) {
  if (!rows.length) return null;
  let brier = 0, logloss = 0, correct = 0;
  for (const row of rows) {
    const p = row[key], y = row.actual;
    brier += p.reduce((s, v, i) => s + (v - (i === y ? 1 : 0)) ** 2, 0);
    logloss -= Math.log(Math.max(1e-12, p[y]));
    if (p.indexOf(Math.max(...p)) === y) correct++;
  }
  return { n: rows.length, accuracy: +(correct / rows.length).toFixed(4), brier: +(brier / rows.length).toFixed(4), logLoss: +(logloss / rows.length).toFixed(4) };
}
async function main() {
  const reports = [];
  for (const league of LEAGUES) for (const season of SEASONS) {
    let games;
    try { games = await loadSeason(league, season); }
    catch (e) { reports.push({ league, season, error: e.message }); continue; }
    const scored = [];
    for (let i = 0; i < games.length; i++) {
      const target = games[i];
      const prior = games.slice(0, i).filter(m => m.date < target.date);
      const model = predict(target.home.name, target.away.name, prior);
      if (!model) continue;
      const actual = outcome(target);
      scored.push({
        actual, model: model.probs, baseline: baseline(prior),
        exact: model.best.h === target.home.score && model.best.a === target.away.score,
        top3: model.top.some(s => s.h === target.home.score && s.a === target.away.score),
        date: target.date, sample: model.sample, venue: model.venue
      });
    }
    reports.push({
      league, season: `${season}/${String(season + 1).slice(-2)}`,
      completedMatches: games.length, evaluatedPredictions: scored.length,
      model: scoreMetrics(scored, "model"), leagueRateBaseline: scoreMetrics(scored, "baseline"),
      exactScoreHitRate: scored.length ? +(scored.filter(x => x.exact).length / scored.length).toFixed(4) : null,
      top3ScoreHitRate: scored.length ? +(scored.filter(x => x.top3).length / scored.length).toFixed(4) : null,
      venueAdjustedShare: scored.length ? +(scored.filter(x => x.venue).length / scored.length).toFixed(4) : null,
      meanPriorMatchSample: scored.length ? +(scored.reduce((s, x) => s + x.sample, 0) / scored.length).toFixed(1) : null
    });
  }
  const usable = reports.filter(r => r.model);
  const summary = {
    purpose: "Historical chronological backtest of current production Top Trends Poisson logic",
    dataSource: "ESPN public completed match scoreboards",
    leakageControl: "Each prediction uses only completed matches dated before the target fixture in the same league-season",
    leagues: LEAGUES, seasons: SEASONS, reports,
    aggregate: usable.length ? {
      seasonsWithPredictions: usable.length,
      totalPredictions: usable.reduce((s, r) => s + r.model.n, 0),
      model: scoreMetrics(usable.flatMap(r => r._rows || []), "model")
    } : null,
    caveats: ["ESPN coverage may be incomplete for some competitions/months.", "Team-name normalization is exact after removing common club suffixes; unresolved aliases can reduce sample size.", "The league-rate baseline is a simple prior-only reference, not a separately optimized model.", "No model parameters were tuned on these evaluation results."]
  };
  // Aggregate directly from per-season metrics, weighted by prediction count.
  if (usable.length) {
    const n = usable.reduce((s, r) => s + r.model.n, 0);
    summary.aggregate = {
      seasonsWithPredictions: usable.length, totalPredictions: n,
      model: Object.fromEntries(["accuracy", "brier", "logLoss"].map(k => [k, +(usable.reduce((s, r) => s + r.model[k] * r.model.n, 0) / n).toFixed(4)])),
      leagueRateBaseline: Object.fromEntries(["accuracy", "brier", "logLoss"].map(k => [k, +(usable.reduce((s, r) => s + r.leagueRateBaseline[k] * r.leagueRateBaseline.n, 0) / n).toFixed(4)])),
      exactScoreHitRate: +(usable.reduce((s, r) => s + r.exactScoreHitRate * r.model.n, 0) / n).toFixed(4),
      top3ScoreHitRate: +(usable.reduce((s, r) => s + r.top3ScoreHitRate * r.model.n, 0) / n).toFixed(4)
    };
  }
  console.log(JSON.stringify(summary, null, 2));
  if (!usable.length) process.exitCode = 1;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
