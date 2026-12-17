"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createMatrixAlertScanner,numericMinute,matchPeriod,getTeamSot}=require("./matrix-alert-scanner");
test("minute parsing and half detection",()=>{assert.equal(numericMinute("45+3′"),48);assert.equal(numericMinute("HT"),null);assert.equal(matchPeriod({statusText:"1st Half"},12),"1H");assert.equal(matchPeriod({statusText:"2nd Half"},68),"2H");assert.equal(matchPeriod({statusText:"Half Time"},45),null);assert.equal(matchPeriod({statusText:"Extra Time"},95),null);});
test("SOT parser ignores total shots and rejects blanks",()=>{assert.deepEqual(getTeamSot({teams:[{homeAway:"home",shotsOnTarget:19,totalShots:30},{homeAway:"away",shotsOnTarget:1,totalShots:12}]}),{home:19,away:1});assert.equal(getTeamSot({teams:[{shotsOnTarget:" "},{shotsOnTarget:2}]}),null);});
test("qualified Matrix candidate is routed to normal push",async()=>{let clock=Date.parse("2026-11-20T07:30:00Z"),pushes=0;const match={eventId:"matrix-1",home:"Home",away:"Away",minute:"35",statusText:"1st Half",statsSource:"ESPN",league:"Premier League",country:"England",homeScore:0,awayScore:0,teams:[{homeAway:"home",shotsOnTarget:11,xG:2,psxg:2,bigChances:2,boxEntries:15,keyPasses:5,progressivePasses:12,dangerousAttacks:25,corners:5,possession:51},{homeAway:"away",shotsOnTarget:9,xG:2,psxg:2,bigChances:2,boxEntries:15,keyPasses:5,progressivePasses:12,dangerousAttacks:25,corners:5,possession:49}]};const runtime={async recordSnapshot(){return {valid:true,value:4,recentSot10:6,recentSot10Valid:true};},async processCandidate(c){pushes++;assert.equal(c.country,"England");assert.equal(c.matrixScore,100);return {ok:true,pushed:true};}};const scanner=createMatrixAlertScanner({baseUrl:"http://127.0.0.1:3000",runtime,pushEnabled:true,fetchImpl:async()=>({ok:true,async json(){return {updatedAt:new Date(clock).toISOString(),matches:[match]};}}),now:()=>clock,logger:{info(){},warn(){}}});await scanner.runOnce();clock+=60000;const r=await scanner.runOnce();assert.equal(r.mode,"push-enabled");assert.equal(r.delivered,1);assert.equal(pushes,1);});
test("20 SOT are mandatory; total shots cannot substitute",async()=>{let clock=Date.parse("2026-11-20T07:30:00Z"),pushes=0;const match={eventId:"matrix-2",home:"H",away:"A",minute:"35",statusText:"1st Half",statsSource:"ESPN",teams:[{homeAway:"home",shotsOnTarget:10,totalShots:30},{homeAway:"away",shotsOnTarget:9,totalShots:30}]};const scanner=createMatrixAlertScanner({baseUrl:"http://127.0.0.1:3000",runtime:{async recordSnapshot(){return {valid:true,value:2};},async processCandidate(){pushes++;return {ok:true,pushed:true};}},pushEnabled:true,fetchImpl:async()=>({ok:true,async json(){return {updatedAt:new Date(clock).toISOString(),matches:[match]};}}),now:()=>clock,logger:{info(){},warn(){}}});await scanner.runOnce();clock+=60000;const r=await scanner.runOnce();assert.equal(r.delivered,0);assert.equal(pushes,0);});

test("Matrix scanner loads a pending historical scoreboard for settlement", async () => {
  const clock = Date.parse("2026-11-20T07:30:00Z");
  let reconciled = null;
  const requested = [];
  const scanner = createMatrixAlertScanner({
    baseUrl: "http://127.0.0.1:3000",
    runtime: { async recordSnapshot() { return { valid: true, value: 1 }; }, async recordShadowCandidate() { return { saved: true }; } },
    settlement: {
      async pendingFixtureDates() { return ["20261119"]; },
      async reconcileScoreboard(body) { reconciled = body; return { ok: true, processed: 1 }; }
    },
    fetchImpl: async url => {
      requested.push(String(url));
      if (String(url).includes("/api/live-metrics")) {
        return { ok: true, async json() { return { updatedAt: new Date(clock).toISOString(), matches: [] }; } };
      }
      if (String(url).endsWith("date=20261120")) {
        return { ok: true, async json() { return { feeds: [{ code: "today", events: [{ id: "today-fixture" }] }] }; } };
      }
      if (String(url).endsWith("date=20261119")) {
        return { ok: true, async json() { return { feeds: [{ code: "yesterday", events: [{ id: "old-fixture" }] }] }; } };
      }
      throw new Error("unexpected URL: " + url);
    },
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  await scanner.runOnce();
  assert.ok(requested.some(url => url.endsWith("date=20261119")));
  assert.deepEqual(reconciled.feeds.flatMap(feed => feed.events.map(event => event.id)),
    ["today-fixture", "old-fixture"]);
});


test("Matrix scanner paginates every pending historical date beyond 30 without skips", async () => {
  let clock = Date.parse("2026-11-20T07:30:00Z");
  const dates = Array.from({ length: 37 }, (_, index) => {
    const d = new Date(Date.UTC(2026, 10, 19 - index));
    return d.toISOString().slice(0, 10).replace(/-/g, "");
  });
  const visited = [];
  let reconciliations = 0;
  const scanner = createMatrixAlertScanner({
    baseUrl: "http://127.0.0.1:3000",
    runtime: { async recordSnapshot() { return { valid: true, value: 1 }; }, async recordShadowCandidate() { return { saved: true }; } },
    settlement: {
      async pendingFixtureDates(limit, beforeDate) {
        const remaining = dates.filter(value => !beforeDate || value < beforeDate);
        return remaining.slice(0, limit);
      },
      async reconcileScoreboard() { reconciliations++; return { ok: true, processed: 1 }; }
    },
    fetchImpl: async url => {
      const value = String(url);
      if (value.includes("/api/live-metrics")) {
        return { ok: true, async json() { return { updatedAt: new Date(clock).toISOString(), matches: [] }; } };
      }
      const match = value.match(/\/api\/scoreboard\?date=(\d{8})$/);
      if (match) {
        if (match[1] !== "20261120") visited.push(match[1]);
        return { ok: true, async json() { return { feeds: [{ code: "history", events: [{ id: match[1] }] }] }; } };
      }
      throw new Error("unexpected URL: " + value);
    },
    now: () => clock,
    logger: { info() {}, warn() {} }
  });
  for (let index = 0; index < dates.length; index++) {
    await scanner.runOnce();
    clock += 15 * 60 * 1000;
  }
  assert.equal(visited.length, 37);
  assert.deepEqual(visited, dates);
  assert.equal(new Set(visited).size, 37, "no historical date may be processed twice in one cycle");
  assert.equal(reconciliations, 37);
});