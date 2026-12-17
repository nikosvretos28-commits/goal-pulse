"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPregameStore, evaluateMarket, makeProposalKey, canonicalFixtureIdentity } = require("../pregame-store");

function fakePool() {
  const calls = [];
  let proposal = null;
  let settlement = null;
  return {
    calls,
    get proposal() { return proposal; },
    async query(sql, values = []) {
      calls.push({ sql, values });
      if (sql.includes("UPDATE pregame_proposals") && sql.includes("jsonb_set")) {
        if (!proposal || Number(values[0]) !== proposal.id) return { rows: [] };
        let changed = false;
        const apply = (key, sampleIndex, rateIndex) => {
          const sample = Number(values[sampleIndex]);
          const rate = values[rateIndex];
          if (sample >= 6 && rate != null) {
            const stats = proposal.evidence?.[key] && typeof proposal.evidence[key] === "object"
              ? proposal.evidence[key] : {};
            const oldSample = Number(stats.firstHalfSample || 0);
            if (oldSample < sample || stats.firstHalfOver05 == null) {
              proposal.evidence[key] = { ...stats, firstHalfOver05: Number(rate), firstHalfSample: sample };
              changed = true;
            }
          }
        };
        apply("homeStats", 1, 2);
        apply("awayStats", 3, 4);
        return { rows: changed ? [{ id: proposal.id }] : [] };
      }
      if (sql.includes("FROM pregame_proposals") && sql.includes("WHERE kickoff_at = $1 AND market = $2")) {
        if (!proposal || values[1] !== proposal.market || values[2] !== proposal.model_version) return { rows: [] };
        return { rows: [proposal] };
      }
      if (sql.includes("INSERT INTO pregame_proposals")) {
        if (proposal) return { rows: [] };
        proposal = {
          id: 7, proposal_key: values[0], fixture_id: values[1],
          kickoff_at: values[3], home_team: values[4], away_team: values[5],
          market: values[6], model_version: values[7], evidence: JSON.parse(values[10])
        };
        return { rows: [proposal] };
      }
      if (sql.includes("FROM pregame_proposals WHERE proposal_key")) return { rows: proposal ? [proposal] : [] };
      if (sql.includes("FROM pregame_proposals WHERE id=")) return { rows: proposal ? [proposal] : [] };
      if (sql.includes("INSERT INTO pregame_settlements")) {
        if (settlement) return { rows: [] };
        settlement = { id: 9, proposal_id: values[0], outcome: values[1] };
        return { rows: [settlement] };
      }
      if (sql.includes("FROM pregame_settlements WHERE proposal_id")) return { rows: settlement ? [settlement] : [] };
      if (sql.includes("GROUP BY p.market")) return { rows: [] };
      return { rows: [] };
    }
  };
}

const proposalInput = {
  fixtureId: "fixture-100",
  leagueCode: "eng.1",
  kickoffAt: "2026-12-20T15:00:00.000Z",
  homeTeam: "Home FC",
  awayTeam: "Away FC",
  market: "over_1_5",
  modelVersion: "pregame-v1",
  source: "ESPN public scoreboard",
  sourceFetchedAt: "2026-12-15T06:00:00.000Z",
  evidence: { homeSample: 10, awaySample: 11, support: 0.8 }
};

test("proposal key is deterministic and scoped to fixture, market and model", () => {
  assert.equal(makeProposalKey(proposalInput), makeProposalKey(proposalInput));
  assert.notEqual(makeProposalKey(proposalInput), makeProposalKey({ ...proposalInput, market: "btts_yes" }));
  assert.equal(
    makeProposalKey(proposalInput),
    makeProposalKey({ ...proposalInput, fixtureId: "provider-alias-900" }),
    "provider-specific IDs must not create a second proposal for the same teams and kickoff"
  );
});

test("market settlement uses final scores and does not fabricate half-time data", () => {
  assert.equal(evaluateMarket("over_1_5", { home: 1, away: 1 }), "won");
  assert.equal(evaluateMarket("over_2_5", { home: 1, away: 1 }), "lost");
  assert.equal(evaluateMarket("btts_yes", { home: 1, away: 0 }), "lost");
  assert.throws(() => evaluateMarket("first_half_over_0_5", { home: 1, away: 1 }), /half-time scores/i);
  assert.equal(evaluateMarket("first_half_over_0_5", { home: 1, away: 1, halfTime: { home: 0, away: 1 } }), "won");
});

test("proposal persistence is idempotent and keeps an evidence snapshot", async () => {
  const pool = fakePool();
  const store = createPregameStore({ pool });
  const first = await store.saveProposal(proposalInput);
  const second = await store.saveProposal({ ...proposalInput, fixtureId: "provider-alias-100" });
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(first.proposal.id, second.proposal.id);
  assert.ok(pool.calls.some(call => call.sql.includes("evidence JSONB NOT NULL")));
});


test("duplicate Pregame scans refresh only missing verified half-time evidence", async () => {
  const pool = fakePool();
  const store = createPregameStore({ pool });
  const first = await store.saveProposal({
    ...proposalInput,
    evidence: {
      homeStats: { over15: 0.75, firstHalfOver05: null, firstHalfSample: 0 },
      awayStats: { over15: 0.5, firstHalfOver05: null, firstHalfSample: 0 },
      historyMatches: 160
    }
  });
  const refreshed = await store.saveProposal({
    ...proposalInput,
    fixtureId: "provider-alias-200",
    evidence: {
      homeStats: { over15: 0.8, firstHalfOver05: 0.625, firstHalfSample: 8 },
      awayStats: { over15: 0.6, firstHalfOver05: 0.5, firstHalfSample: 8 },
      historyMatches: 161
    }
  });
  assert.equal(first.created, true);
  assert.equal(refreshed.created, false);
  assert.equal(refreshed.halfTimeEvidenceUpdated, true);
  assert.equal(pool.proposal.evidence.homeStats.firstHalfOver05, 0.625);
  assert.equal(pool.proposal.evidence.homeStats.firstHalfSample, 8);
  assert.equal(pool.proposal.evidence.awayStats.firstHalfOver05, 0.5);
  assert.equal(pool.proposal.evidence.awayStats.firstHalfSample, 8);
  assert.equal(pool.proposal.evidence.homeStats.over15, 0.75, "existing full-time evidence is preserved");
  assert.equal(pool.proposal.evidence.historyMatches, 160, "the saved history snapshot is not replaced");

  const lower = await store.saveProposal({
    ...proposalInput,
    fixtureId: "provider-alias-201",
    evidence: {
      homeStats: { firstHalfOver05: 0.2, firstHalfSample: 6 },
      awayStats: { firstHalfOver05: 0.3, firstHalfSample: 7 }
    }
  });
  assert.equal(lower.halfTimeEvidenceUpdated, false, "a smaller denominator cannot overwrite stronger saved evidence");
  assert.equal(pool.proposal.evidence.homeStats.firstHalfOver05, 0.625);
  assert.equal(pool.proposal.evidence.awayStats.firstHalfOver05, 0.5);
});

test("settlement rejects non-final, unverified, mismatched and invalid score inputs", async () => {
  const store = createPregameStore({ pool: fakePool() });
  const saved = await store.saveProposal(proposalInput);
  await assert.rejects(() => store.settleProposal({
    proposalId: saved.proposal.id, fixtureId: "fixture-100", state: "in", finalScore: { home: 1, away: 1 }, source: "ESPN public scoreboard"
  }), /final fixture states/i);
  await assert.rejects(() => store.settleProposal({
    proposalId: saved.proposal.id, fixtureId: "other-fixture", state: "post", finalScore: { home: 1, away: 1 }, source: "ESPN public scoreboard"
  }), /does not match/i);
  await assert.rejects(() => store.settleProposal({
    proposalId: saved.proposal.id, fixtureId: "fixture-100", state: "post", finalScore: { home: null, away: 1 }, source: "ESPN public scoreboard"
  }), /integer score/i);
  await assert.rejects(() => store.settleProposal({
    proposalId: saved.proposal.id, fixtureId: "fixture-100", state: "post", finalScore: { home: 1, away: 1 }, source: "unknown feed"
  }), /unverified settlement source/i);
});

test("settlement is immutable and duplicate attempts return the original result", async () => {
  const store = createPregameStore({ pool: fakePool() });
  const saved = await store.saveProposal(proposalInput);
  const args = {
    proposalId: saved.proposal.id,
    fixtureId: "fixture-100",
    state: "post",
    finalScore: { home: 1, away: 1 },
    source: "ESPN public scoreboard",
    evidence: { verified: true }
  };
  const first = await store.settleProposal(args);
  const second = await store.settleProposal({ ...args, finalScore: { home: 0, away: 0 } });
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(second.settlement.outcome, "won");
});

test("pending settlement queue excludes legacy duplicate fixture aliases", async () => {
  const pool = fakePool();
  const store = createPregameStore({ pool });
  await store.listPendingProposals({ limit: 50 });
  const query = pool.calls.find(call => call.sql.includes("FROM pregame_proposals p"));
  assert.ok(query.sql.includes("earlier.id < p.id"));
  assert.ok(query.sql.includes("earlier.kickoff_at = p.kickoff_at"));
  assert.ok(query.sql.includes("earlier.market = p.market"));
});

test("history query only aggregates recorded settlements", async () => {
  const pool = fakePool();
  const store = createPregameStore({ pool });
  await store.getHistory({ leagueCode: "eng.1", market: "over_1_5" });
  assert.ok(pool.calls.some(call => call.sql.includes("FROM pregame_settlements")));
  assert.ok(pool.calls.some(call => call.sql.includes("GROUP BY p.market, p.league_code")));
});


test("proposal and settlement history queries bind the limit parameter", async () => {
  const pool = fakePool();
  const store = createPregameStore({ pool });
  await store.listProposals({ limit: 25 });
  await store.listHistory({ limit: 30, leagueCode: "eng.1", market: "over_1_5" });
  const proposalQuery = pool.calls.find(call => call.sql.includes("LEFT JOIN pregame_settlements"));
  const historyQuery = pool.calls.find(call => call.sql.includes("JOIN pregame_proposals p ON p.id=s.proposal_id"));
  assert.match(proposalQuery.sql, /LIMIT \$1/);
  assert.deepEqual(proposalQuery.values, [25]);
  assert.match(historyQuery.sql, /p\.league_code = \$1/);
  assert.match(historyQuery.sql, /p\.market = \$2/);
  assert.match(historyQuery.sql, /LIMIT \$3/);
  assert.deepEqual(historyQuery.values, ["eng.1", "over_1_5", 30]);
});


test("canonical fixture identity merges verified provider name aliases without merging different clubs", () => {
  const kickoffAt = "2026-12-17T15:00:00.000Z";
  const identity = (homeTeam, awayTeam) => canonicalFixtureIdentity({ fixtureId: "provider-id", homeTeam, awayTeam, kickoffAt });
  assert.equal(identity("Ajax Amsterdam", "Getafe"), identity("Ajax", "Getafe"));
  assert.equal(identity("AS Monaco", "Lincoln Red Imps"), identity("Monaco", "Lincoln Red Imps FC"));
  assert.equal(identity("KAA Gent", "SK Brann"), identity("Gent", "Brann"));
  assert.equal(identity("FK Kauno Žalgiris", "Freiburg"), identity("Kauno Zalgiris", "SC Freiburg"));
  assert.equal(identity("FK Crvena Zvezda", "Trabzonspor"), identity("Red Star Belgrade", "Trabzonspor"));
  assert.equal(identity("FC Lugano", "Sint-Truidense"), identity("Lugano", "St.Truiden"));
  assert.equal(identity("Nordsjælland", "KuPS Kuopio"), identity("FC Nordsjaelland", "KuPS"));
  assert.notEqual(identity("Riga FC", "Borac Banja Luka"), identity("Rigas Futbola Skola", "Borac Banja Luka"));
});
