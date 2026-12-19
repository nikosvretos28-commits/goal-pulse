CREATE TABLE IF NOT EXISTS pregames_260_shadow_ledger (
  decision_key TEXT PRIMARY KEY,
  match_key TEXT NOT NULL,
  league_id TEXT NOT NULL,
  league_tier TEXT NOT NULL,
  league_profile_version TEXT NOT NULL,
  market_family TEXT NOT NULL,
  market_code TEXT NOT NULL,
  market_line NUMERIC(8,3),
  market_scope TEXT NOT NULL,
  threshold_version TEXT NOT NULL,
  model_id TEXT NOT NULL,
  model_version TEXT NOT NULL,
  source_type TEXT NOT NULL,
  calibration_status TEXT NOT NULL,
  is_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  sample_size INTEGER NOT NULL DEFAULT 0,
  window_coverage NUMERIC(7,5) NOT NULL DEFAULT 0,
  field_ages_ms_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  clock_skew_ms INTEGER,
  bookmaker TEXT NOT NULL,
  odds_at_capture NUMERIC(10,4) NOT NULL,
  overround NUMERIC(8,5),
  implied_prob NUMERIC(8,6),
  no_vig_prob NUMERIC(8,6),
  model_prob NUMERIC(8,6) NOT NULL,
  edge NUMERIC(8,6),
  ev NUMERIC(8,6) NOT NULL,
  confidence NUMERIC(7,5) NOT NULL,
  decision_status TEXT NOT NULL CHECK (decision_status IN ('ACCEPTED','REJECTED','SKIPPED')),
  rejections_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  skipped_reason TEXT,
  captured_at_utc TIMESTAMPTZ NOT NULL,
  closing_odds NUMERIC(10,4),
  closing_no_vig_prob NUMERIC(8,6),
  closing_captured_at_utc TIMESTAMPTZ,
  clv_odds_delta NUMERIC(10,4),
  clv_pct NUMERIC(10,6),
  outcome TEXT,
  pnl_units NUMERIC(10,5),
  settlement_source TEXT,
  settled_at_utc TIMESTAMPTZ,
  brier_score NUMERIC(10,7),
  updated_at_utc TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_family_time ON pregames_260_shadow_ledger (market_family, captured_at_utc DESC);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_league_status ON pregames_260_shadow_ledger (league_id, decision_status);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_versions ON pregames_260_shadow_ledger (threshold_version, league_profile_version);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_family_versions ON pregames_260_shadow_ledger (market_family, threshold_version, league_profile_version);

CREATE TABLE IF NOT EXISTS pregames_260_shadow_ledger_events (
  event_id TEXT PRIMARY KEY,
  decision_key TEXT NOT NULL REFERENCES pregames_260_shadow_ledger(decision_key),
  event_type TEXT NOT NULL CHECK (event_type IN ('DECISION_SNAPSHOT','CLOSING_ODDS','SETTLEMENT','BUDGET_SKIP')),
  event_payload JSONB NOT NULL,
  created_at_utc TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  audit_written_at_utc TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_pg260_ledger_events_pending ON pregames_260_shadow_ledger_events (created_at_utc) WHERE audit_written_at_utc IS NULL;
