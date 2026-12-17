"use strict";

const { createHash } = require("node:crypto");
const { normalizeTeamIdentity } = require("./preview/pregame/pregame-domain");

const MARKETS = new Set(["over_1_5", "over_2_5", "first_half_over_0_5", "btts_yes"]);
const FINAL_STATES = new Set(["post", "final", "finished"]);
const VERIFIED_SOURCES = new Set(["ESPN public scoreboard", "PitchAPI", "Goal API"]);

function requiredString(value, field) {
  const result = String(value ?? "").trim();
  if (!result) throw new TypeError(field + " is required");
  return result;
}

function safeScore(value, field) {
  if (value === null || value === undefined || value === "") {
    throw new TypeError(field + " must be a verified non-negative integer score");
  }
  const score = Number(value);
  if (!Number.isInteger(score) || score < 0 || score > 30) {
    throw new TypeError(field + " must be a verified non-negative integer score");
  }
  return score;
}


function canonicalFixtureIdentity({ fixtureId, homeTeam, awayTeam, kickoffAt }) {
  const home = normalizeTeamIdentity(homeTeam);
  const away = normalizeTeamIdentity(awayTeam);
  const kickoff = new Date(kickoffAt).getTime();
  if (home && away && Number.isFinite(kickoff)) {
    return ["teams", home, away, new Date(kickoff).toISOString()].join("|");
  }
  return "id|" + String(fixtureId ?? "").trim();
}

function makeProposalKey({ fixtureId, homeTeam, awayTeam, kickoffAt, market, modelVersion }) {
  return createHash("sha256")
    .update([canonicalFixtureIdentity({ fixtureId, homeTeam, awayTeam, kickoffAt }), market, modelVersion].join("|"))
    .digest("hex");
}

function evaluateMarket(market, score) {
  const home = safeScore(score.home, "homeScore");
  const away = safeScore(score.away, "awayScore");
  if (market === "over_1_5") return home + away >= 2 ? "won" : "lost";
  if (market === "over_2_5") return home + away >= 3 ? "won" : "lost";
  if (market === "btts_yes") return home > 0 && away > 0 ? "won" : "lost";
  if (market === "first_half_over_0_5") {
    if (!score.halfTime || score.halfTime.home == null || score.halfTime.away == null) {
      throw new TypeError("Verified half-time scores are required for first_half_over_0_5");
    }
    const htHome = safeScore(score.halfTime.home, "halfTimeHomeScore");
    const htAway = safeScore(score.halfTime.away, "halfTimeAwayScore");
    return htHome + htAway >= 1 ? "won" : "lost";
  }
  throw new TypeError("Unsupported Pregame market");
}

function createPregameStore({ pool, clock = () => new Date() } = {}) {
  if (!pool || typeof pool.query !== "function") throw new TypeError("A PostgreSQL-compatible pool is required");
  let schemaPromise;

  async function ensureSchema() {
    if (!schemaPromise) {
      schemaPromise = (async () => {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS pregame_proposals (
            id BIGSERIAL PRIMARY KEY,
            proposal_key TEXT NOT NULL UNIQUE,
            fixture_id TEXT NOT NULL,
            league_code TEXT NOT NULL,
            kickoff_at TIMESTAMPTZ NOT NULL,
            home_team TEXT NOT NULL,
            away_team TEXT NOT NULL,
            market TEXT NOT NULL CHECK (market IN ('over_1_5','over_2_5','first_half_over_0_5','btts_yes')),
            model_version TEXT NOT NULL,
            source TEXT NOT NULL,
            source_fetched_at TIMESTAMPTZ,
            evidence JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (fixture_id, market, model_version)
          )
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS pregame_proposals_kickoff_idx
          ON pregame_proposals(kickoff_at DESC)
        `);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS pregame_settlements (
            id BIGSERIAL PRIMARY KEY,
            proposal_id BIGINT NOT NULL UNIQUE REFERENCES pregame_proposals(id),
            outcome TEXT NOT NULL CHECK (outcome IN ('won','lost')),
            final_home_score INTEGER NOT NULL CHECK (final_home_score >= 0),
            final_away_score INTEGER NOT NULL CHECK (final_away_score >= 0),
            half_time_home_score INTEGER,
            half_time_away_score INTEGER,
            result_source TEXT NOT NULL,
            result_fixture_id TEXT NOT NULL,
            settled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            evidence JSONB NOT NULL DEFAULT '{}'::jsonb
          )
        `);
        await pool.query(`
          CREATE INDEX IF NOT EXISTS pregame_settlements_settled_idx
          ON pregame_settlements(settled_at DESC)
        `);
        return true;
      })().catch(error => {
        schemaPromise = null;
        throw error;
      });
    }
    return schemaPromise;
  }

  async function refreshMissingHalfTimeEvidence(proposalId, evidence = {}) {
    const usable = stats => {
      const sample = Number(stats?.firstHalfSample);
      const rate = stats?.firstHalfOver05;
      return Number.isInteger(sample) && sample >= 6 && typeof rate === "number" &&
        Number.isFinite(rate) && rate >= 0 && rate <= 1 ? { sample, rate } : null;
    };
    const home = usable(evidence.homeStats);
    const away = usable(evidence.awayStats);
    if (!home && !away) return false;
    const result = await pool.query(
      `UPDATE pregame_proposals
          SET evidence = jsonb_set(
            jsonb_set(
              COALESCE(evidence, '{}'::jsonb),
              '{homeStats}',
              (CASE WHEN jsonb_typeof(evidence->'homeStats') = 'object'
                    THEN evidence->'homeStats' ELSE '{}'::jsonb END) ||
              CASE WHEN $2::int >= 6 AND $3::numeric IS NOT NULL AND (
                    COALESCE(NULLIF(evidence->'homeStats'->>'firstHalfSample', '')::int, 0) < $2::int OR
                    evidence->'homeStats'->>'firstHalfOver05' IS NULL
                   )
                   THEN jsonb_build_object('firstHalfOver05', $3::numeric, 'firstHalfSample', $2::int)
                   ELSE '{}'::jsonb END,
              true
            ),
            '{awayStats}',
            (CASE WHEN jsonb_typeof(evidence->'awayStats') = 'object'
                  THEN evidence->'awayStats' ELSE '{}'::jsonb END) ||
            CASE WHEN $4::int >= 6 AND $5::numeric IS NOT NULL AND (
                  COALESCE(NULLIF(evidence->'awayStats'->>'firstHalfSample', '')::int, 0) < $4::int OR
                  evidence->'awayStats'->>'firstHalfOver05' IS NULL
                 )
                 THEN jsonb_build_object('firstHalfOver05', $5::numeric, 'firstHalfSample', $4::int)
                 ELSE '{}'::jsonb END,
            true
          )
        WHERE id = $1
          AND (
            ($2::int >= 6 AND $3::numeric IS NOT NULL AND (
              COALESCE(NULLIF(evidence->'homeStats'->>'firstHalfSample', '')::int, 0) < $2::int OR
              evidence->'homeStats'->>'firstHalfOver05' IS NULL
            )) OR
            ($4::int >= 6 AND $5::numeric IS NOT NULL AND (
              COALESCE(NULLIF(evidence->'awayStats'->>'firstHalfSample', '')::int, 0) < $4::int OR
              evidence->'awayStats'->>'firstHalfOver05' IS NULL
            ))
          )
        RETURNING id`,
      [Number(proposalId), home?.sample ?? 0, home?.rate ?? null, away?.sample ?? 0, away?.rate ?? null]
    );
    return Boolean(result.rows?.[0]);
  }

  async function saveProposal(input) {
    await ensureSchema();
    const fixtureId = requiredString(input?.fixtureId, "fixtureId");
    const market = requiredString(input?.market, "market");
    if (!MARKETS.has(market)) throw new TypeError("Unsupported Pregame market");
    const modelVersion = requiredString(input?.modelVersion, "modelVersion");
    const source = requiredString(input?.source, "source");
    if (!VERIFIED_SOURCES.has(source)) throw new TypeError("Unverified proposal source");
    const kickoff = new Date(input.kickoffAt);
    if (!Number.isFinite(kickoff.getTime())) throw new TypeError("A valid kickoffAt is required");
    const homeTeam = requiredString(input.homeTeam, "homeTeam");
    const awayTeam = requiredString(input.awayTeam, "awayTeam");
    const kickoffAt = kickoff.toISOString();
    const proposalKey = makeProposalKey({ fixtureId, homeTeam, awayTeam, kickoffAt, market, modelVersion });

    // Reconcile legacy provider-ID duplicates before inserting the canonical key.
    const sameFixture = await pool.query(
      `SELECT id, proposal_key, fixture_id, home_team, away_team, kickoff_at, market, model_version, created_at
         FROM pregame_proposals
        WHERE kickoff_at = $1 AND market = $2 AND model_version = $3
        ORDER BY id ASC
        LIMIT 100`,
      [kickoffAt, market, modelVersion]
    );
    const canonicalIdentity = canonicalFixtureIdentity({ fixtureId, homeTeam, awayTeam, kickoffAt });
    const existingCanonical = (sameFixture.rows || []).find(row =>
      canonicalFixtureIdentity({
        fixtureId: row.fixture_id, homeTeam: row.home_team,
        awayTeam: row.away_team, kickoffAt: row.kickoff_at
      }) === canonicalIdentity
    );
    if (existingCanonical) {
      const halfTimeEvidenceUpdated = await refreshMissingHalfTimeEvidence(existingCanonical.id, input.evidence);
      return { created: false, proposal: existingCanonical, halfTimeEvidenceUpdated };
    }

    const values = [
      proposalKey, fixtureId, requiredString(input.leagueCode, "leagueCode"),
      kickoffAt, homeTeam, awayTeam, market, modelVersion, source,
      input.sourceFetchedAt ? new Date(input.sourceFetchedAt).toISOString() : null,
      JSON.stringify(input.evidence ?? {})
    ];
    const inserted = await pool.query(
      `INSERT INTO pregame_proposals
       (proposal_key,fixture_id,league_code,kickoff_at,home_team,away_team,market,model_version,source,source_fetched_at,evidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
       ON CONFLICT (proposal_key) DO NOTHING
       RETURNING id, proposal_key, fixture_id, market, model_version, created_at`,
      values
    );
    if (inserted.rows?.[0]) return { created: true, proposal: inserted.rows[0] };
    const existing = await pool.query(
      "SELECT id, proposal_key, fixture_id, market, model_version, created_at FROM pregame_proposals WHERE proposal_key=$1",
      [proposalKey]
    );
    if (!existing.rows?.[0]) throw new Error("Proposal insert conflicted but existing record was not found");
    const halfTimeEvidenceUpdated = await refreshMissingHalfTimeEvidence(existing.rows[0].id, input.evidence);
    return { created: false, proposal: existing.rows[0], halfTimeEvidenceUpdated };
  }

  async function settleProposal({ proposalId, fixtureId, state, finalScore, source, evidence = {} } = {}) {
    await ensureSchema();
    const id = Number(proposalId);
    if (!Number.isSafeInteger(id) || id < 1) throw new TypeError("A valid proposalId is required");
    if (!FINAL_STATES.has(String(state || "").toLowerCase())) {
      throw new TypeError("Only verified final fixture states can be settled");
    }
    const resultSource = requiredString(source, "source");
    if (!VERIFIED_SOURCES.has(resultSource)) throw new TypeError("Unverified settlement source");
    const resultFixtureId = requiredString(fixtureId, "fixtureId");
    const proposalResult = await pool.query(
      "SELECT id, fixture_id, market FROM pregame_proposals WHERE id=$1",
      [id]
    );
    const proposal = proposalResult.rows?.[0];
    if (!proposal) throw new Error("Pregame proposal not found");
    if (String(proposal.fixture_id) !== resultFixtureId) throw new Error("Settlement fixture does not match proposal");
    const home = safeScore(finalScore?.home, "homeScore");
    const away = safeScore(finalScore?.away, "awayScore");
    const outcome = evaluateMarket(proposal.market, {
      home, away,
      halfTime: finalScore?.halfTime
    });
    const htHome = finalScore?.halfTime?.home == null ? null : safeScore(finalScore.halfTime.home, "halfTimeHomeScore");
    const htAway = finalScore?.halfTime?.away == null ? null : safeScore(finalScore.halfTime.away, "halfTimeAwayScore");
    const inserted = await pool.query(
      `INSERT INTO pregame_settlements
       (proposal_id,outcome,final_home_score,final_away_score,half_time_home_score,half_time_away_score,result_source,result_fixture_id,evidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
       ON CONFLICT (proposal_id) DO NOTHING
       RETURNING id, proposal_id, outcome, settled_at`,
      [id, outcome, home, away, htHome, htAway, resultSource, resultFixtureId, JSON.stringify(evidence)]
    );
    if (inserted.rows?.[0]) return { created: true, settlement: inserted.rows[0] };
    const existing = await pool.query(
      "SELECT id, proposal_id, outcome, settled_at FROM pregame_settlements WHERE proposal_id=$1",
      [id]
    );
    return { created: false, settlement: existing.rows?.[0] ?? null };
  }

  async function listPendingProposals({ leagueCode, limit = 100 } = {}) {
    await ensureSchema();
    const boundedLimit = Math.max(1, Math.min(500, Number(limit) || 100));
    const code = String(leagueCode || "");
    const result = await pool.query(
      `SELECT p.id, p.fixture_id, p.league_code, p.kickoff_at, p.home_team, p.away_team,
              p.market, p.model_version, p.source, p.source_fetched_at, p.evidence, p.created_at
         FROM pregame_proposals p
        WHERE p.kickoff_at <= NOW()
          AND p.kickoff_at >= NOW() - INTERVAL '30 days'
          AND ($1 = '' OR p.league_code = $1)
          AND NOT EXISTS (SELECT 1 FROM pregame_settlements s WHERE s.proposal_id = p.id)
          AND NOT EXISTS (
            SELECT 1
              FROM pregame_proposals earlier
             WHERE earlier.id < p.id
               AND earlier.kickoff_at = p.kickoff_at
               AND earlier.market = p.market
               AND earlier.model_version = p.model_version
               AND lower(regexp_replace(earlier.home_team, '[^a-zA-Z0-9]', '', 'g')) =
                   lower(regexp_replace(p.home_team, '[^a-zA-Z0-9]', '', 'g'))
               AND lower(regexp_replace(earlier.away_team, '[^a-zA-Z0-9]', '', 'g')) =
                   lower(regexp_replace(p.away_team, '[^a-zA-Z0-9]', '', 'g'))
          )
        ORDER BY p.kickoff_at DESC
        LIMIT $2`,
      [code, boundedLimit]
    );
    return result.rows || [];
  }

  async function listProposals({ leagueCode, market, limit = 100 } = {}) {
    await ensureSchema();
    const boundedLimit = Math.max(1, Math.min(500, Number(limit) || 100));
    const clauses = [];
    const values = [];
    if (leagueCode) { values.push(String(leagueCode)); clauses.push("p.league_code = $" + values.length); }
    if (market) {
      if (!MARKETS.has(market)) throw new TypeError("Unsupported Pregame market");
      values.push(market); clauses.push("p.market = $" + values.length);
    }
    values.push(boundedLimit);
    const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";
    const result = await pool.query(
      `SELECT p.id, p.fixture_id, p.league_code, p.kickoff_at,
              p.home_team, p.away_team, p.market, p.model_version, p.source,
              p.source_fetched_at, p.evidence, p.created_at,
              s.outcome, s.final_home_score, s.final_away_score,
              s.result_source, s.settled_at
         FROM pregame_proposals p
         LEFT JOIN pregame_settlements s ON s.proposal_id=p.id
         ${where}
        ORDER BY p.kickoff_at DESC
        LIMIT $${values.length}`,
      values
    );
    return result.rows || [];
  }

  async function listHistory({ leagueCode, market, limit = 100 } = {}) {
    await ensureSchema();
    const boundedLimit = Math.max(1, Math.min(500, Number(limit) || 100));
    const clauses = [];
    const values = [];
    if (leagueCode) { values.push(String(leagueCode)); clauses.push("p.league_code = $" + values.length); }
    if (market) {
      if (!MARKETS.has(market)) throw new TypeError("Unsupported Pregame market");
      values.push(market); clauses.push("p.market = $" + values.length);
    }
    values.push(boundedLimit);
    const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";
    const result = await pool.query(
      `SELECT p.id AS proposal_id, p.fixture_id, p.league_code, p.kickoff_at,
              p.home_team, p.away_team, p.market, p.model_version, p.source,
              p.source_fetched_at, p.evidence AS proposal_evidence,
              s.outcome, s.final_home_score, s.final_away_score,
              s.half_time_home_score, s.half_time_away_score,
              s.result_source, s.settled_at, s.evidence AS settlement_evidence
         FROM pregame_settlements s
         JOIN pregame_proposals p ON p.id=s.proposal_id
         ${where}
        ORDER BY s.settled_at DESC
        LIMIT $${values.length}`,
      values
    );
    return result.rows || [];
  }

  async function getHistory({ from, to, leagueCode, market } = {}) {
    await ensureSchema();
    const clauses = [];
    const values = [];
    if (from) { values.push(new Date(from).toISOString()); clauses.push("s.settled_at >= $" + values.length); }
    if (to) { values.push(new Date(to).toISOString()); clauses.push("s.settled_at < $" + values.length); }
    if (leagueCode) { values.push(String(leagueCode)); clauses.push("p.league_code = $" + values.length); }
    if (market) {
      if (!MARKETS.has(market)) throw new TypeError("Unsupported Pregame market");
      values.push(market); clauses.push("p.market = $" + values.length);
    }
    const where = clauses.length ? "WHERE " + clauses.join(" AND ") : "";
    const result = await pool.query(
      `SELECT p.market, p.league_code, COUNT(*)::int AS settled,
              COUNT(*) FILTER (WHERE s.outcome='won')::int AS won,
              COUNT(*) FILTER (WHERE s.outcome='lost')::int AS lost,
              ROUND(100.0 * COUNT(*) FILTER (WHERE s.outcome='won') / NULLIF(COUNT(*),0), 2) AS hit_rate
       FROM pregame_settlements s
       JOIN pregame_proposals p ON p.id=s.proposal_id
       ${where}
       GROUP BY p.market, p.league_code
       ORDER BY p.market, p.league_code`,
      values
    );
    return result.rows ?? [];
  }

  return { ensureSchema, saveProposal, settleProposal, listPendingProposals, listProposals, listHistory, getHistory };
}

module.exports = { createPregameStore, makeProposalKey, canonicalFixtureIdentity, evaluateMarket, MARKETS };
