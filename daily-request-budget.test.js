"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createDailyRequestBudget } = require("./daily-request-budget");

function fakePersistentPool() {
  const rows = new Map();
  return {
    async query(sql, params = []) {
      if (sql.includes("CREATE TABLE")) return { rows: [] };
      if (sql.includes("INSERT INTO external_api_daily_budgets")) {
        const [provider, day, limit] = params;
        const key = provider + "|" + day;
        const used = rows.get(key) || 0;
        if (used >= limit) return { rows: [] };
        rows.set(key, used + 1);
        return { rows: [{ requests_used: used + 1 }] };
      }
      if (sql.includes("SELECT requests_used")) {
        const [provider, day] = params;
        return { rows: [{ requests_used: rows.get(provider + "|" + day) || 0 }] };
      }
      throw new Error("Unexpected SQL");
    }
  };
}

test("daily cap persists across budget instances (restart simulation)", async () => {
  const pool = fakePersistentPool();
  const firstProcess = createDailyRequestBudget({ pool, provider: "soccer-data", limit: 3 });
  assert.equal((await firstProcess.consume({ day: "2026-12-08" })).used, 1);
  assert.equal((await firstProcess.consume({ day: "2026-12-08" })).used, 2);

  const restartedProcess = createDailyRequestBudget({ pool, provider: "soccer-data", limit: 3 });
  assert.equal((await restartedProcess.consume({ day: "2026-12-08" })).used, 3);
  const blocked = await restartedProcess.consume({ day: "2026-12-08" });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.used, 3);
  assert.equal(blocked.reason, "daily_limit_reached");
});

test("concurrent consumers cannot exceed the persisted daily cap", async () => {
  const pool = fakePersistentPool();
  const budgets = Array.from({ length: 20 }, () =>
    createDailyRequestBudget({ pool, provider: "soccer-data", limit: 5 })
  );
  const results = await Promise.all(budgets.map(budget => budget.consume({ day: "2026-12-08" })));
  assert.equal(results.filter(result => result.allowed).length, 5);
  assert.equal(results.filter(result => !result.allowed).length, 15);
});

test("fails closed when durable storage is unavailable", async () => {
  const budget = createDailyRequestBudget({
    pool: null,
    provider: "soccer-data",
    limit: 40
  });
  const result = await budget.consume({ day: "2026-12-08" });
  assert.equal(result.allowed, false);
  assert.equal(result.reason, "persistent_budget_unavailable");
});

test("PostgreSQL enforces the daily quota across concurrent consumers and instances", {
  skip: !process.env.TEST_DATABASE_URL
}, async () => {
  const { Pool } = require("pg");
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 4 });
  const provider = "soccer-data-test-" + process.pid;
  const day = new Date().toISOString().slice(0, 10);
  try {
    const first = createDailyRequestBudget({ pool, provider, limit: 7 });
    const results = await Promise.all(Array.from({ length: 20 }, () => first.consume({ day })));
    assert.equal(results.filter(result => result.allowed).length, 7);
    assert.equal(results.filter(result => !result.allowed).length, 13);

    const afterRestart = createDailyRequestBudget({ pool, provider, limit: 7 });
    const blocked = await afterRestart.consume({ day });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.used, 7);
    assert.equal(blocked.reason, "daily_limit_reached");
  } finally {
    await pool.query("DELETE FROM external_api_daily_budgets WHERE provider = $1", [provider]).catch(() => {});
    await pool.end();
  }
});
