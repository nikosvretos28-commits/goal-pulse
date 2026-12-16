"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const domainSource = fs.readFileSync(path.join(__dirname, "preview", "pregame", "pregame-domain.js"), "utf8");

function loadEvaluator() {
  const sandbox = { window: {}, module: { exports: {} } };
  sandbox.self = sandbox.window;
  vm.runInNewContext(domainSource, sandbox);
  return sandbox.window.GoalMatrixPregame || sandbox.module.exports;
}

test("the evaluator rejects a display date such as 16/12 as a kickoff", () => {
  const { evaluateFixture } = loadEvaluator();
  const result = evaluateFixture({ home: "A", away: "B", kickoffAt: "16/12", history: [], historyMeta: {} });
  assert.equal(result.reason, "invalid_fixture_identity_or_kickoff");
});

test("the evaluator accepts the ISO kickoff built from kickoffAt", () => {
  const { evaluateFixture } = loadEvaluator();
  const iso = new Date(Date.UTC(2026, 11, 16, 20, 0)).toISOString();
  const result = evaluateFixture({ home: "A", away: "B", kickoffAt: iso, history: [], historyMeta: {} });
  assert.notEqual(result.reason, "invalid_fixture_identity_or_kickoff");
});

test("the Pregame loader passes the real kickoff and never the display date or an invented time", () => {
  assert.ok(html.includes("new Date(kickoffMs).toISOString()"));
  assert.ok(!html.includes("match.date||dateText+'T23:59:59Z'"));
  assert.ok(/evaluateFixture\(\{home:match\.home\.name,away:match\.away\.name,kickoffAt:kickoff,/.test(html));
});

const { createPregameRuntime } = require("./pregame-runtime");
function makeHistoryMatch(id, home, away, date, season) {
  return { id, leagueCode: "eng.1", season, state: "post", date, home: { name: home, score: 2 }, away: { name: away, score: 1 } };
}
function makeRuntimeStore() {
  const saved = [];
  return { saved, async saveProposal(value) { saved.push(value); return { created: true }; },
    async listPendingProposals() { return []; }, async settleProposal() { return { created: false }; } };
}
function makePregameScoreboard() {
  return { feeds: [{ code: "eng.1", source: "ESPN", events: [{ id: "future-1", date: "2026-12-20T15:00:00.000Z",
    status: { type: { state: "pre" } }, competitions: [{ status: { type: { state: "pre" } }, competitors: [
      { homeAway: "home", team: { displayName: "Home FC" } }, { homeAway: "away", team: { displayName: "Away FC" } }
    ] }] }] }] };
}
test("Pregame runtime requests prior season only for a short venue sample and records per-event provenance", async () => {
  const store = makeRuntimeStore(), calls = [], now = new Date("2026-12-16T12:00:00.000Z");
  const current = [
    ...Array.from({ length: 5 }, (_, i) => makeHistoryMatch("cur-h-"+i,"Home FC","Other "+i,"2026-10-"+String(i+1).padStart(2,"0")+"T12:00:00Z",2026)),
    ...Array.from({ length: 5 }, (_, i) => makeHistoryMatch("cur-a-"+i,"Other A"+i,"Away FC","2026-11-"+String(i+1).padStart(2,"0")+"T12:00:00Z",2026))
  ];
  const previous = [makeHistoryMatch("prev-h","Home FC","Other H","2025-05-10T12:00:00Z",2025),makeHistoryMatch("prev-a","Other B","Away FC","2025-05-11T12:00:00Z",2025)];
  const runtime = createPregameRuntime({ store, clock:()=>now, fetchScoreboard:async()=>makePregameScoreboard(),
    fetchHistory:async(_l,_d,offset=0)=>{ calls.push(offset); return { league:"eng.1",season:offset===-1?2025:2026,
      matches:offset===-1?previous:current,fetchedAt:now.toISOString(),source:"ESPN public scoreboard",partial:false,stale:false }; } });
  const result = await runtime.scan();
  assert.deepEqual(calls,[0,-1]); assert.equal(result.summary.saved,1); assert.equal(store.saved.length,1);
  assert.equal(store.saved[0].evidence.homeStats.sample,6); assert.equal(store.saved[0].evidence.awayStats.sample,6);
  assert.ok(store.saved[0].evidence.historyProvenance.some(row=>row.season===2025&&row.eventId==="prev-h"));
});
test("Pregame runtime does not request prior season when both current venue samples meet six", async () => {
  const store=makeRuntimeStore(), calls=[], now=new Date("2026-12-16T12:00:00.000Z");
  const current=[
    ...Array.from({length:6},(_,i)=>makeHistoryMatch("enough-h-"+i,"Home FC","Other "+i,"2026-10-"+String(i+1).padStart(2,"0")+"T12:00:00Z",2026)),
    ...Array.from({length:6},(_,i)=>makeHistoryMatch("enough-a-"+i,"Other A"+i,"Away FC","2026-11-"+String(i+1).padStart(2,"0")+"T12:00:00Z",2026))
  ];
  const runtime=createPregameRuntime({store,clock:()=>now,fetchScoreboard:async()=>makePregameScoreboard(),
    fetchHistory:async(_l,_d,offset=0)=>{calls.push(offset);return {season:2026,matches:current,fetchedAt:now.toISOString(),source:"ESPN public scoreboard",partial:false,stale:false};}});
  await runtime.scan(); assert.deepEqual(calls,[0]);
});
test("Pregame runtime fails closed when prior-season snapshot is partial or stale", async () => {
  const store=makeRuntimeStore(),now=new Date("2026-12-16T12:00:00.000Z");
  const current=[
    ...Array.from({length:5},(_,i)=>makeHistoryMatch("short-h-"+i,"Home FC","Other "+i,"2026-10-"+String(i+1).padStart(2,"0")+"T12:00:00Z",2026)),
    ...Array.from({length:5},(_,i)=>makeHistoryMatch("short-a-"+i,"Other A"+i,"Away FC","2026-11-"+String(i+1).padStart(2,"0")+"T12:00:00Z",2026))
  ];
  const runtime=createPregameRuntime({store,clock:()=>now,fetchScoreboard:async()=>makePregameScoreboard(),
    fetchHistory:async(_l,_d,offset=0)=>({season:offset===-1?2025:2026,
      matches:offset===-1?[makeHistoryMatch("prev","Home FC","Away FC","2025-05-10T12:00:00Z",2025)]:current,
      fetchedAt:now.toISOString(),source:"ESPN public scoreboard",partial:offset===-1,stale:false})});
  const result=await runtime.scan(); assert.equal(result.summary.saved,0); assert.equal(store.saved.length,0);
});
