"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildLiveIntelligenceAnalysis, buildShotDerivedWindow, buildShotDerivedMinuteWindow, normalizePitchApiShotEvents, hasPitchApiShotCoverage, summarizeShotEventTotals, sumAvailableTeamMetric, readMetric, METRICS, selectLiveIntelligenceTrigger, buildLiveIntelligencePushPayload } = require("./live-intelligence");

function metric(value, extra = {}) { return { available: true, value, source: "test-provider", ...extra }; }
function team({ sot=0, xg=0, box=0 } = {}) {
  return {
    shotsOnTarget: metric(sot), xg: metric(xg), psxg: metric(0),
    bigChances: metric(0), boxEntries: metric(box),
    dangerousAttacks: metric(0), finalThirdEntries: metric(0),
    progressivePasses: metric(0), keyPasses: metric(0),
    matchMomentum: metric(0), defensivePressures: metric(0),
    pressureRecoveries: metric(0), score: metric(0), minute: metric(72),
    numericalAdvantage: metric(0)
  };
}
function window(home, away) { return { home, away }; }

test("exposes an independent 15-metric analysis protocol", () => {
  const result = buildLiveIntelligenceAnalysis({});
  assert.equal(result.protocol, "GOALMATRIX LIVE INTELLIGENCE");
  assert.equal(result.independent, true);
  assert.equal(METRICS.length, 15);
  assert.equal(result.alertDelivery, "not_configured");
});

test("does not convert missing or stale provider data into zero", () => {
  assert.deepEqual(readMetric(null), { status: "unavailable", value: null, source: null, updatedAt: null });
  assert.equal(readMetric({ available: true, value: 0 }).value, 0);
  assert.equal(readMetric({ available: true, value: 4, stale: true }).status, "pending");
  assert.equal(readMetric({ available: true, value: 4, stale: true }).value, null);
});

test("compares last 5, last 10 and match totals team by team", () => {
  const result = buildLiveIntelligenceAnalysis({
    windows: {
      last5: window(team({sot:2,xg:0.4,box:4}), team({sot:0,xg:0.05,box:1})),
      last10: window(team({sot:3,xg:0.7,box:7}), team({sot:0,xg:0.1,box:2}))
    },
    totals: window(team({sot:6,xg:1.2,box:15}), team({sot:2,xg:0.4,box:7}))
  });
  assert.equal(result.windows.last5.comparisons.shotsOnTarget.leader, "home");
  assert.equal(result.windows.last10.comparisons.xg.difference, 0.6);
  assert.equal(result.windows.totals.matchSot, 8);
  assert.equal(result.pressure.status, "sustained_attacking_superiority");
  assert.equal(result.windows.last5.momentum.leader, "home");
});

test("missing coverage remains unavailable and blocks unsupported conclusions", () => {
  const home = team({box:3});
  const away = team({box:1});
  home.xg = null;
  away.xg = null;
  const result = buildLiveIntelligenceAnalysis({
    windows: { last5: window(home, away), last10: window(team(), team()) }
  });
  assert.equal(result.windows.last5.comparisons.xg.status, "unavailable");
  assert.equal(result.windows.last5.teams.home.xg.value, null);
  assert.equal(result.pressure.status, "insufficient_data");
});

test("game-state changes are ordered and unconfirmed events are not described as confirmed", () => {
  const result = buildLiveIntelligenceAnalysis({
    gameState: { score: {home:1,away:0}, minute:72, period:"2H", redCards:{home:0,away:1} },
    events: [
      {type:"red_card",team:"away",timestampSeconds:4000,minute:67,confirmed:true},
      {type:"goal",team:"home",timestampSeconds:4200,minute:70,confirmed:false}
    ],
    windowStartSeconds:3900
  });
  assert.equal(result.gameState.leader, "home");
  assert.equal(result.gameState.numericalAdvantage, "home");
  assert.equal(result.recentGameStateChanges[0].type, "red_card");
  assert.equal(result.recentGameStateChanges[1].description, "Αναμένεται επιβεβαίωση");
});

test("does not treat equal values as a team leader in match momentum inputs", () => {
  const result = buildLiveIntelligenceAnalysis({
    windows: { last5: window(team({sot:1,xg:0.2,box:2}), team({sot:1,xg:0.2,box:2})),
      last10: window(team({sot:2,xg:0.4,box:4}), team({sot:2,xg:0.4,box:4})) }
  });
  assert.equal(result.windows.last5.comparisons.boxEntries.leader, "level");
  assert.equal(result.pressure.status, "balanced_or_unclear");
  assert.equal(result.windows.last5.momentum.status, "neutral");
});

test("builds overlapping 5-minute and 10-minute shot windows from event timestamps", () => {
  const events = [
    {type:"shot",team:"home",timestampSeconds:4100,onTarget:true,xg:0.2,psxg:0.3,bigChance:false},
    {type:"shot",team:"home",timestampSeconds:3800,onTarget:true,xg:0.4,psxg:0.5,bigChance:true},
    {type:"shot",team:"away",timestampSeconds:3700,onTarget:true,xg:0.1,psxg:0.2,bigChance:false},
    {type:"shot",team:"away",timestampSeconds:3000,onTarget:true,xg:0.3,psxg:0.2,bigChance:false}
  ];
  const last5 = buildShotDerivedWindow(events,{nowSeconds:4200,durationSeconds:300,coverage:{available:true,eventTime:true}});
  const last10 = buildShotDerivedWindow(events,{nowSeconds:4200,durationSeconds:600,coverage:{available:true,eventTime:true}});
  assert.equal(last5.home.shotsOnTarget,1);
  assert.equal(last10.home.shotsOnTarget,2);
  assert.equal(last10.away.shotsOnTarget,1);
  assert.ok(Math.abs(last10.home.xg - 0.6) < 1e-9);
  assert.ok(Math.abs(last10.home.psxg - 0.8) < 1e-9);
  assert.equal(last10.home.bigChances,null);
});

test("does not fabricate zero values when shot-event coverage is unavailable", () => {
  const result = buildShotDerivedWindow([], {nowSeconds:4200,durationSeconds:300,coverage:{available:false}});
  assert.equal(result.available,false);
  assert.equal(result.home.shotsOnTarget,null);
  assert.equal(result.away.xg,null);
});


test("selects independent pressure, sustained dominance and confirmed game-state triggers", () => {
  const base = { independent: true, recentGameStateChanges: [], pressure: { status: "sustained_attacking_superiority", label: "Σταθερή υπεροχή", team: "home" } };
  assert.equal(selectLiveIntelligenceTrigger(base).type, "sustained_attacking_superiority");
  assert.equal(selectLiveIntelligenceTrigger({ ...base, pressure: { status: "box_entry_pressure_without_sot_or_xg_edge", label: "Πίεση χωρίς καθαρές ευκαιρίες" } }).type, "box_entry_pressure_without_sot_or_xg_edge");
  assert.equal(selectLiveIntelligenceTrigger({ ...base, recentGameStateChanges: [{ type: "goal", confirmed: true, minute: 69 }] }).type, "game_state_shift");
  assert.equal(selectLiveIntelligenceTrigger({ ...base, recentGameStateChanges: [{ type: "goal", confirmed: false }] }).type, "sustained_attacking_superiority");
});

test("push payload freezes score, minute, league, country and teams from the alert-time snapshot", () => {
  const payload = buildLiveIntelligencePushPayload({
    analysis: {
      independent: true,
      pressure: { status: "sustained_attacking_superiority", label: "Σταθερή επιθετική υπεροχή", team: "home" },
      windows: { last10: { matchSot: 9, xgDifference: 0.75 } }
    },
    match: { fixtureId: "fixture-1", home: "Real", away: "Barcelona", score: { home: 2, away: 1 }, minute: 69, league: "La Liga", country: "Spain" },
    triggeredAt: "2026-11-21T13:15:00.000Z"
  });
  assert.equal(payload.ok, true);
  assert.equal(payload.snapshot.score, "2-1");
  assert.equal(payload.snapshot.minute, 69);
  assert.equal(payload.snapshot.league, "La Liga");
  assert.equal(payload.snapshot.country, "Spain");
  assert.match(payload.body, /2-1 · 69′ · La Liga · Spain/);
  assert.match(payload.body, /Real – Barcelona/);
  assert.equal(payload.body.split("\n").length, 4);
  assert.match(payload.body, /Σταθερή επιθετική υπεροχή/);
  assert.match(payload.body, /SOT σύνολο: 9/);
  assert.equal(payload.triggeredAt, "2026-11-21T13:15:00.000Z");
});

test("refuses to send a live alert without a complete verified match snapshot", () => {
  const payload = buildLiveIntelligencePushPayload({
    analysis: { independent: true, pressure: { status: "sustained_attacking_superiority", label: "Σταθερή υπεροχή" } },
    match: { home: "Real", away: "Barcelona", score: { home: 2, away: 1 }, minute: 69, league: "La Liga" }
  });
  assert.deepEqual(payload, { ok: false, reason: "incomplete_match_snapshot" });
});


test("normalizes PitchAPI on-target events with minute precision without inventing timestamps", () => {
  const events = normalizePitchApiShotEvents([
    { period: "all", shots: [
      { id: 1, team_id: "h", is_on_target: true, minute: 64, minute_added: 2, expected_goals: 0.31, expected_goals_on_target: 0.44 },
      { id: 2, team_id: "a", is_on_target: false, minute: 65, expected_goals: 0.08 },
      { id: 3, team_id: "a", is_on_target: true, minute: 68, expected_goals: 0.22, expected_goals_on_target: 0.19 }
    ]}
  ], {homeTeamId:"h",awayTeamId:"a"});
  assert.equal(events.length,3);
  assert.equal(events[0].team,"home");
  assert.equal(events[0].minute,64);
  assert.equal(events[0].minuteAdded,2);
  assert.equal(events[0].timestampSeconds,null);
  assert.equal(events[0].timePrecision,"match-minute");
  const totals=summarizeShotEventTotals(events);
  assert.equal(totals.home.shotsOnTarget,1);
  assert.equal(totals.away.shotsOnTarget,1);
  assert.ok(Math.abs(totals.home.xg-0.31)<1e-9);
  assert.ok(Math.abs(totals.away.psxg-0.19)<1e-9);
  assert.ok(Math.abs(totals.away.xg-0.30)<1e-9);
  assert.equal(totals.home.bigChances,null);
});

test("minute-resolution PitchAPI events are never misread as second-precision rolling windows", () => {
  const events = normalizePitchApiShotEvents([{ period:"all", shots:[
    {team_id:"h",is_on_target:true,minute:68,expected_goals:0.2,expected_goals_on_target:0.3}
  ]}],{homeTeamId:"h",awayTeamId:"a"});
  const window = buildShotDerivedWindow(events,{nowSeconds:68*60,durationSeconds:300,coverage:{available:true,eventTime:false}});
  assert.equal(window.available,false);
  assert.equal(window.home.shotsOnTarget,null);
  assert.equal(window.home.xg,null);
});


test("PitchAPI zero-shot coverage requires valid periods and both team identities", () => {
  assert.equal(hasPitchApiShotCoverage([], {homeTeamId:"h",awayTeamId:"a"}), false);
  assert.equal(hasPitchApiShotCoverage([{period:"all",shots:[]}], {homeTeamId:null,awayTeamId:"a"}), false);
  assert.equal(hasPitchApiShotCoverage([{period:"all",shots:[]}], {homeTeamId:"h",awayTeamId:"a"}), true);
  assert.equal(hasPitchApiShotCoverage([{period:"all",shots:[{team_id:"h",minute:null}]}], {homeTeamId:"h",awayTeamId:"a"}), false);
  assert.equal(hasPitchApiShotCoverage([{period:"all",shots:[{team_id:"unknown",minute:61}]}], {homeTeamId:"h",awayTeamId:"a"}), false);
  assert.equal(hasPitchApiShotCoverage([{period:"1H",shots:[]},{period:"2H",shots:[]}], {homeTeamId:"h",awayTeamId:"a"}), true);
});

test("refuses to send when provider context is only a placeholder", () => {
  const payload = buildLiveIntelligencePushPayload({
    analysis: { independent: true, pressure: { status: "sustained_attacking_superiority", label: "Υπεροχή" } },
    match: { home: "Real", away: "Barcelona", score: { home: 1, away: 0 }, minute: 70, league: "Μη διαθέσιμο", country: "Spain" }
  });
  assert.deepEqual(payload, { ok: false, reason: "incomplete_match_snapshot" });
});


test("builds clearly labeled match-minute SOT and xG windows without inventing second timestamps", () => {
  const events = [
    {type:"shot",team:"home",minute:68,minuteAdded:0,onTarget:true,xg:0.24,psxg:0.31},
    {type:"shot",team:"home",minute:64,minuteAdded:0,onTarget:false,xg:0.08,psxg:null},
    {type:"shot",team:"away",minute:63,minuteAdded:0,onTarget:true,xg:0.19,psxg:0.22},
    {type:"shot",team:"away",minute:60,minuteAdded:0,onTarget:true,xg:0.12,psxg:0.14},
    {type:"shot",team:"home",minute:45,minuteAdded:2,onTarget:true,xg:0.4,psxg:0.5}
  ];
  const last5=buildShotDerivedMinuteWindow(events,{currentMinute:68,durationMinutes:5,coverage:{available:true}});
  const last10=buildShotDerivedMinuteWindow(events,{currentMinute:68,durationMinutes:10,coverage:{available:true}});
  assert.equal(last5.available,true);
  assert.equal(last5.timePrecision,"match-minute");
  assert.equal(last5.home.shotsOnTarget,1);
  assert.equal(last5.away.shotsOnTarget,0);
  assert.equal(last5.home.xg,0.32);
  assert.equal(last10.home.shotsOnTarget,1);
  assert.equal(last10.away.shotsOnTarget,2);
  assert.ok(Math.abs(last10.away.xg-0.31)<1e-9);
  assert.equal(last10.home.psxg,0.31);
  assert.equal(buildShotDerivedMinuteWindow(events,{currentMinute:68,durationMinutes:5,coverage:{available:false}}).available,false);
});

test("minute-resolution windows include stoppage-time shots using minute plus minute_added", () => {
  const events=[{type:"shot",team:"home",minute:45,minuteAdded:2,onTarget:true,xg:0.3,psxg:0.4}];
  const result=buildShotDerivedMinuteWindow(events,{currentMinute:47,durationMinutes:5,coverage:{available:true}});
  assert.equal(result.home.shotsOnTarget,1);
  assert.equal(result.home.xg,0.3);
});

test("live intelligence rejects blank, malformed, non-finite and negative metrics without coercing to zero", () => {
  for (const value of [null, undefined, "", " ", "N/A", "-", "3abc", NaN, Infinity, -Infinity, -1, {}, [], true]) {
    const result = readMetric({ available: true, value });
    assert.equal(result.status, "unavailable", String(value));
    assert.equal(result.value, null, String(value));
  }
  assert.equal(readMetric({ available: true, value: 0 }).value, 0);
  assert.equal(readMetric({ available: true, value: "0" }).value, 0);
  assert.equal(readMetric({ available: true, value: "12,5" }).value, 12.5);
});

test("live team aggregation preserves missing values and genuine zero", () => {
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: 0 }, { shotsOnTarget: 2 }], "shotsOnTarget"), 2);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: null }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: undefined }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: "" }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: "N/A" }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: "3abc" }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: NaN }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: Infinity }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
  assert.equal(sumAvailableTeamMetric([{ shotsOnTarget: -1 }, { shotsOnTarget: 2 }], "shotsOnTarget"), null);
});
