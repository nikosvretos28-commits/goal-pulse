"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Pregame preview embeds a valid browser script and uses the real read-only APIs", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  const scriptStart = html.indexOf("<script>");
  const scriptEnd = html.indexOf("</script>", scriptStart + 8);
  assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, "expected one embedded browser script");
  const source = html.slice(scriptStart + 8, scriptEnd);
  assert.doesNotThrow(() => new Function(source), "embedded browser script must parse");
  for (const value of [
    "https://goalmatrix-live.onrender.com",
    "/api/scoreboard?date=",
    "/api/competition-history?league=",
    "Over 1.5",
    "Over 2.5",
    "Over 0.5 · 1ο ημίχρονο",
    "Goal-Goal",
    "PREGAME PICK",
    "υποψήφιες προτάσεις Pregame",
    "selectedLeagues=[...leagueCounts.entries()]",
    "const uniqueRows=[],seen=new Set()",
    "const identity=norm(homeName)+'||'+norm(awayName)+'||'+kickoffAt",
    "const norm=v=>window.GoalMatrixPregame.normalizeTeam(v)",
    "const proposalNorm=v=>window.GoalMatrixPregame.normalizeTeam(v)",
    "./pregame-domain.js"
  ]) assert.ok(html.includes(value), "missing preview contract: " + value);

  const domain = require("../preview/pregame/pregame-domain");
  assert.equal(typeof domain.evaluateFixture, "function", "preview must load the tested qualification engine");
  assert.ok(html.includes("./pregame-domain.js"), "preview must load the shared qualification engine");
  assert.ok(html.includes("if(!m.code.startsWith('sportscore.'))"), "preview must include dynamic PitchAPI competitions in history lookup");
  assert.ok(!html.includes("!m.code.startsWith('pitch.')"), "preview must not exclude provider-native PitchAPI competitions");

  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const allowlistStart = server.indexOf("const ALLOWED_ORIGINS = new Set([");
  const allowlistEnd = server.indexOf("]);", allowlistStart);
  assert.ok(allowlistStart >= 0 && allowlistEnd > allowlistStart, "expected the trusted origin allowlist");
  const allowlist = server.slice(allowlistStart, allowlistEnd);
  assert.ok(!allowlist.includes("goalmatrix-pregame-preview.onrender.com"),
    "Pregame preview must not be trusted for arbitrary POST/admin requests");
  assert.ok(server.includes('const isPregamePreviewRead = origin === "https://goalmatrix-pregame-preview.onrender.com"'),
    "expected a dedicated Pregame preview CORS exception");
  assert.ok(server.includes('["GET", "OPTIONS"].includes(req.method)'));
  assert.ok(server.includes('["/api/scoreboard", "/api/competition-history", "/api/pregame/public"].includes(requestUrl.pathname)'),
    "Pregame preview must be limited to read-only scoreboard/history/public-proposal CORS");
  assert.ok(server.includes('url.pathname === "/api/pregame/public" && req.method === "GET"'),
    "saved Pregame proposals must have a public read-only endpoint");
  const mainPage = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const pregameUiStart = mainPage.indexOf('<script id="goalmatrix-pregame-ui">');
  const pregameUiEnd = mainPage.indexOf("</script>", pregameUiStart);
  assert.ok(pregameUiStart >= 0 && pregameUiEnd > pregameUiStart, "expected embedded Pregame UI script");
  const pregameUi = mainPage.slice(pregameUiStart, pregameUiEnd);
  assert.doesNotThrow(() => new Function(pregameUi.slice(pregameUi.indexOf(">") + 1)), "embedded Pregame UI must parse");
  assert.ok(pregameUi.includes("GoalMatrixPregame.evaluateFixture"), "embedded panel must use the shared conservative evaluator");
  assert.ok(pregameUi.includes("historyMeta:data.meta"), "embedded panel must pass verified source freshness metadata");
  assert.ok(!pregameUi.includes("evaluateAllowedMarkets") && !pregameUi.includes("selectPrimaryMarket"), "obsolete evaluator API must not be called");
  assert.ok(!pregameUi.includes(".slice(0,8)"), "embedded Pregame must not cap evaluation at eight competitions");
  assert.ok(pregameUi.includes("index+=4"), "embedded Pregame must fetch all competitions in bounded batches");
  assert.ok(pregameUi.includes("for(let index=0;index<selectedCodes.length;index+=4)"), "embedded Pregame must process all competitions in bounded batches");
  assert.ok(pregameUi.includes("renderRows();"), "embedded Pregame must render results after each completed competition");
  assert.ok(!pregameUi.includes("Promise.all(codes.map"), "embedded Pregame must not wait for every competition history request before rendering");
  assert.ok(mainPage.includes('id="pregameNavLink"'), "Pregame must be directly reachable from the primary product navigation");
  assert.ok(mainPage.includes("Ποσοστό επαλήθευσης: '+pct(candidate.supportRate)"),
    "main Pregame panel must display the observed verification percentage as information");
  assert.ok(!mainPage.includes("no_market_passed_policy") && !mainPage.includes("όριο 70%"),
    "main Pregame panel must not retain the obsolete percentage cutoff reason");
  assert.ok(mainPage.includes('id="pregamePanelToggle"'), "Pregame must retain its section control");
  assert.ok(mainPage.indexOf('id="pregamePanel"') > mainPage.indexOf('id="topTrends"'), "Pregame panel must be a separate section after Top Trends, not nested inside it");
  assert.ok(html.includes("API+'/api/pregame/public"),
    "public proposal feed must load without invoking the private PIN flow");
  assert.ok(mainPage.includes("isDomesticPregameLeagueCode(match.leagueCode)"),
    "embedded Pregame must exclude cup, continental and unclassified fixtures from its public candidate list");
  assert.ok(html.includes("fixturesFrom(payload).filter(m=>isDomesticPregameLeagueCode(m.code))"),
    "standalone Pregame preview must use the same domestic-only fixture scope");
  assert.ok(!html.includes("φτάνουν το 70%") && !html.includes("όριο 70%"),
    "Pregame preview must not describe a 70% selection threshold");
  assert.ok(html.includes("Το ποσοστό επαλήθευσης εμφανίζεται ενημερωτικά και δεν αποτελεί όριο επιλογής."),
    "Pregame preview must describe verification rate as informational only");
  assert.ok(html.includes("Ποσοστό επαλήθευσης: <b>'+esc(rateLabel)+'</b>"),
    "public persisted Pregame proposals must display the informational verification percentage");
  const serverSource = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.ok(serverSource.includes("verification_rate: row.evidence?.primary?.supportRate"),
    "public Pregame API must expose the persisted primary support rate without applying a cutoff");
  assert.ok(html.includes("Math.round(rate*100)+'%'"),
    "public verification percentage must be rendered as a percentage");
  assert.ok(html.includes("no_market_has_verified_historical_support"),
    "Pregame preview must map the no-market reason without mentioning a percentage cutoff");
});

test("Pregame displays observed rates from any verified sample without weakening proposal eligibility", () => {
  const main = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const preview = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  assert.ok(main.includes("const homeHasSample=Number(home.sample||0)>0"));
  assert.ok(main.includes("const homeHasHalfSample=Number(home.firstHalfSample||0)>0"));
  assert.ok(preview.includes("const homeHasSample=Number(hs.sample||0)>0"));
  assert.ok(preview.includes("const homeHasHalfSample=Number(hs.firstHalfSample||0)>0"));
  assert.ok(!main.includes("homeSampleReady?home.over15") && !preview.includes("venueSampleReady?hs.over15"));
});

test("Pregame preview falls back to locally verified venue stats when server stats are empty", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  assert.ok(html.includes("const mergeVerifiedStats=(persistedStats,serverStats,localStats)=>"), "stats must prefer saved proposal evidence before current server or local history");
  assert.ok(html.includes("if(persisted&&Number(persisted.sample||0)>0)return persisted"), "saved proposal rates must retain their original denominator");
  assert.ok(html.includes("if(server&&Number(server.sample||0)>0)return server"), "current server rates must be the next complete-object fallback");
  assert.ok(html.includes("if(local&&Number(local.sample||0)>0)return local"), "local verified stats must remain the final complete-object fallback");
  assert.ok(!html.includes("merged.sample=Math.max(Number(server.sample||0),Number(local.sample||0))"), "must not combine a rate with a different sample denominator");
  assert.ok(html.includes("Math.max(Number(serverEvaluation?.history_matches||0),Number(decision.historyMatches||0))"), "zero server history count must not hide locally loaded history");
});

test("Embedded Pregame cards explain an insufficient venue sample with counts and diagnostics", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(html.includes("const pregameVenueDiagnostics="), "embedded Pregame must define the venue diagnostics helper");
  assert.ok(html.includes("decision.reason==='insufficient_venue_sample'?'<br><small>'"), "diagnostics must be shown only for insufficient venue samples");
  assert.ok(html.includes("πιθανή άλλη γραφή"), "possible other spellings must be visible");
});


test("shared Pregame team identity safely normalizes known ESPN and PitchAPI aliases", () => {
  const { normalizeTeam, normalizeTeamIdentity } = require("../preview/pregame/pregame-domain");
  const same = (a, b) => normalizeTeam(a) === normalizeTeam(b);
  assert.equal(same("Ajax Amsterdam", "Ajax"), true);
  assert.equal(same("AS Monaco", "Monaco"), true);
  assert.equal(same("KAA Gent", "Gent"), true);
  assert.equal(same("FK Kauno Žalgiris", "Kauno Zalgiris"), true);
  assert.equal(same("FK Crvena Zvezda", "Red Star Belgrade"), true);
  assert.equal(same("Sint-Truidense", "St.Truiden"), true);
  assert.equal(same("KuPS Kuopio", "KuPS"), true);
  assert.notEqual(normalizeTeamIdentity("Riga FC"), normalizeTeamIdentity("Rigas Futbola Skola"));
});

test("Pregame displays each observed rate with its matching verified venue sample", () => {
  const mainPage = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const previewPage = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  assert.ok(mainPage.includes("const observed=(rate,sample)=>rate==null?'Μη διαθέσιμο':pct(rate)+' ('+Number(sample||0)+' αγώνες)'"));
  assert.ok(previewPage.includes("const observed=(rate,sample)=>rate==null?'Μη διαθέσιμο':fmt(rate)+' ('+Number(sample||0)+' αγώνες)'"));
  assert.ok(mainPage.includes("observed(home.firstHalfOver05,home.firstHalfSample)"));
  assert.ok(previewPage.includes("observed(hs.firstHalfOver05,hs.firstHalfSample)"));
});

test("Pregame preview keeps each percentage paired with its own server or local verified sample", () => {
  const previewPage = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  assert.ok(previewPage.includes("if(server&&Number(server.sample||0)>0)return server"));
  assert.ok(previewPage.includes("if(local&&Number(local.sample||0)>0)return local"));
  assert.ok(!previewPage.includes("merged.sample=Math.max(Number(server.sample||0),Number(local.sample||0))"));
});


test("embedded Pregame uses server evidence only when fixture identity matches exactly", () => {
  const mainPage = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.ok(server.includes('home_team: String(item.home_team || "")'));
  assert.ok(server.includes('away_team: String(item.away_team || "")'));
  assert.ok(server.includes('kickoff_at: item.kickoff_at || null'));
  assert.ok(mainPage.includes("const exactFixture=(item)=>item&&"));
  assert.ok(mainPage.includes("Date.parse(item.kickoff_at||item.kickoffAt)===Number(match.kickoffAt)"));
  assert.ok(mainPage.includes("String(item.league_code||item.leagueCode||\"\")===String(match.leagueCode||\"\")"));
  assert.ok(mainPage.includes("exactServerCheck?.home_stats||decision.homeStats||{}"));
  assert.ok(mainPage.includes("exactServerCheck?.away_stats||decision.awayStats||{}"));
  assert.ok(mainPage.includes("const persistedProposal=exactFixture(persistedById)?persistedById:null"));
});


test("public Pregame proposal cards use the exact persisted venue evidence and preserve missing HT data", () => {
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const preview = fs.readFileSync(path.join(__dirname, "..", "preview", "pregame", "index.html"), "utf8");
  assert.ok(server.includes("function publicVenueStats(stats)"), "public API must expose a validated, whitelisted stats snapshot");
  assert.ok(server.includes("home_stats: publicVenueStats(row.evidence && row.evidence.homeStats)"));
  assert.ok(server.includes("away_stats: publicVenueStats(row.evidence && row.evidence.awayStats)"));
  assert.ok(preview.includes("mergeVerifiedStats(persistedProposal?.home_stats,serverEvaluation?.home_stats,decision.homeStats)"),
    "saved proposal evidence must take precedence over a fresh/current-season-only calculation");
  assert.ok(preview.includes("mergeVerifiedStats(persistedProposal?.away_stats,serverEvaluation?.away_stats,decision.awayStats)"));
  assert.ok(preview.includes("if(persisted&&Number(persisted.sample||0)>0)return persisted"),
    "rates and denominators must come from the same saved evidence object");
  assert.ok(preview.includes("observed(hs.firstHalfOver05,hs.firstHalfSample)"),
    "half-time rates must keep their own verified HT denominator");
  const domain = require("../preview/pregame/pregame-domain");
  const history = [{
    id: "missing-ht", date: "2026-12-01T12:00:00Z", state: "post",
    home: { name: "Home FC", score: 1 }, away: { name: "Opponent FC", score: 1 }
  }];
  const stats = domain.venueStats(history, "Home FC", "home");
  assert.equal(stats.sample, 1);
  assert.equal(stats.firstHalfSample, 0);
  assert.equal(stats.firstHalfOver05, null, "missing half-time scores must remain unavailable, never be treated as 0-0");
});
