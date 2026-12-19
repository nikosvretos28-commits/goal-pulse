-- PRE-GAMES 2.60+ isolated Shadow Ledger. PostgreSQL is the source of truth.
CREATE SCHEMA IF NOT EXISTS shadow_ledger;

CREATE TABLE IF NOT EXISTS shadow_ledger.pregames_260_shadow_ledger (
  decision_key TEXT PRIMARY KEY,
  match_key TEXT NOT NULL,
  league_id TEXT NOT NULL,
  league_tier TEXT NOT NULL CHECK (league_tier IN ('TIER_1','TIER_2','TIER_3','DISABLED')),
  league_profile_version TEXT NOT NULL,
  market_family TEXT NOT NULL CHECK (market_family IN ('DRAW_1X2','DC_AND_BTTS','TOTAL_GOALS','OUTSIDER_ML','CORNERS_OVER')),
  market_code TEXT NOT NULL,
  market_line NUMERIC(6,2),
  market_scope TEXT NOT NULL CHECK (market_scope IN ('regulation_90m','dnb','ot_included')),
  threshold_version TEXT NOT NULL,
  model_id TEXT NOT NULL,
  model_version TEXT NOT NULL,
  source_type TEXT NOT NULL,
  calibration_status TEXT NOT NULL CHECK (calibration_status IN ('CALIBRATED','UNCALIBRATED')),
  is_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  sample_size INTEGER NOT NULL DEFAULT 0 CHECK (sample_size >= 0),
  window_coverage NUMERIC(5,4) NOT NULL DEFAULT 0 CHECK (window_coverage BETWEEN 0 AND 1),
  field_ages_ms_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  clock_skew_ms INTEGER,
  bookmaker TEXT NOT NULL,
  odds_at_capture NUMERIC(8,4) NOT NULL CHECK (odds_at_capture >= 2.60),
  overround NUMERIC(7,4),
  implied_prob NUMERIC(7,5),
  no_vig_prob NUMERIC(7,5),
  model_prob NUMERIC(7,5) NOT NULL CHECK (model_prob BETWEEN 0 AND 1),
  edge NUMERIC(7,5),
  ev NUMERIC(7,5) NOT NULL,
  confidence NUMERIC(5,4) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  decision_status TEXT NOT NULL CHECK (decision_status IN ('ACCEPTED','REJECTED','SKIPPED')),
  rejections_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  skipped_reason TEXT CHECK (skipped_reason IS NULL OR skipped_reason IN ('QUOTA_BUDGET_ZERO','COOLDOWN_ACTIVE')),
  captured_at_utc TIMESTAMPTZ NOT NULL,
  closing_odds NUMERIC(8,4),
  closing_no_vig_prob NUMERIC(7,5),
  closing_captured_at_utc TIMESTAMPTZ,
  clv_odds_delta NUMERIC(8,4),
  clv_pct NUMERIC(8,5),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('WIN','LOSS','PUSH','HALF_WIN','HALF_LOSS','VOID')),
  pnl_units NUMERIC(9,4),
  settlement_source TEXT,
  settled_at_utc TIMESTAMPTZ,
  brier_score NUMERIC(9,6),
  updated_at_utc TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_family_time ON shadow_ledger.pregames_260_shadow_ledger (market_family,captured_at_utc DESC);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_league_status ON shadow_ledger.pregames_260_shadow_ledger (league_id,decision_status);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_versions ON shadow_ledger.pregames_260_shadow_ledger (threshold_version,league_profile_version);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_family_versions ON shadow_ledger.pregames_260_shadow_ledger (market_family,threshold_version,league_profile_version);

-- Transactional outbox: append-only, idempotent, hash chained and replayable to JSONL.
CREATE TABLE IF NOT EXISTS shadow_ledger.pregames_260_shadow_events (
  event_seq BIGSERIAL UNIQUE NOT NULL,
  event_id TEXT PRIMARY KEY,
  decision_key TEXT NOT NULL REFERENCES shadow_ledger.pregames_260_shadow_ledger(decision_key),
  event_type TEXT NOT NULL CHECK (event_type IN ('DECISION_SNAPSHOT','CLOSING_ODDS','SETTLEMENT','BUDGET_SKIP')),
  idempotency_key TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  prev_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  recorded_at_utc TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(decision_key,event_type,idempotency_key)
);

-- Export cursor is separate so event rows remain immutable.
CREATE TABLE IF NOT EXISTS shadow_ledger.pregames_260_shadow_event_exports (
  event_seq BIGINT PRIMARY KEY REFERENCES shadow_ledger.pregames_260_shadow_events(event_seq),
  exported_at_utc TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pg260_events_pending ON shadow_ledger.pregames_260_shadow_events (event_seq);
CREATE INDEX IF NOT EXISTS idx_pg260_events_decision ON shadow_ledger.pregames_260_shadow_events (decision_key,event_seq);
