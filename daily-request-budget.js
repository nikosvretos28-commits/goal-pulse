"use strict";

function createDailyRequestBudget({ pool, provider, limit }) {
  if (!provider || !Number.isInteger(limit) || limit < 1) {
    throw new TypeError("provider and a positive integer limit are required");
  }
  let schemaPromise = null;

  async function ensureSchema() {
    if (!pool) return false;
    if (!schemaPromise) {
      schemaPromise = pool.query(`
        CREATE TABLE IF NOT EXISTS external_api_daily_budgets (
          provider TEXT NOT NULL,
          request_day DATE NOT NULL,
          requests_used INTEGER NOT NULL DEFAULT 0 CHECK (requests_used >= 0),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (provider, request_day)
        )
      `).then(() => true).catch(() => {
        schemaPromise = null;
        return false;
      });
    }
    return schemaPromise;
  }

  async function consume({ day = new Date().toISOString().slice(0, 10) } = {}) {
    // Fail closed: without durable storage, never send an upstream request.
    if (!await ensureSchema()) {
      return { allowed: false, used: null, limit, reason: "persistent_budget_unavailable" };
    }
    try {
      // Atomic upsert: concurrent workers/processes cannot exceed the daily cap.
      const result = await pool.query(`
        INSERT INTO external_api_daily_budgets (provider, request_day, requests_used)
        VALUES ($1, $2::date, 1)
        ON CONFLICT (provider, request_day) DO UPDATE
          SET requests_used = external_api_daily_budgets.requests_used + 1,
              updated_at = NOW()
          WHERE external_api_daily_budgets.requests_used < $3
        RETURNING requests_used
      `, [provider, day, limit]);
      if (result.rows?.length) {
        return { allowed: true, used: Number(result.rows[0].requests_used), limit, reason: null };
      }
      const current = await pool.query(
        "SELECT requests_used FROM external_api_daily_budgets WHERE provider=$1 AND request_day=$2::date",
        [provider, day]
      );
      return {
        allowed: false,
        used: Number(current.rows?.[0]?.requests_used ?? limit),
        limit,
        reason: "daily_limit_reached"
      };
    } catch {
      return { allowed: false, used: null, limit, reason: "persistent_budget_unavailable" };
    }
  }

  return { consume };
}

module.exports = { createDailyRequestBudget };
