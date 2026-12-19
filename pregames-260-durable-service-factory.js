"use strict";

const SCHEMA_READINESS_SQL =
  "SELECT to_regclass('shadow_ledger.pregames_260_shadow_ledger') AS ledger, " +
  "to_regclass('shadow_ledger.pregames_260_shadow_events') AS events, " +
  "to_regclass('shadow_ledger.pregames_260_shadow_event_exports') AS exports";

function httpError(message, status, code) {
  return Object.assign(new Error(message), { status, code });
}

function createPregames260DurableServiceFactory({
  getMode,
  pool,
  createLedger,
  createAuditWriter,
  createService,
  rootDir
}) {
  if (typeof getMode !== "function") throw new TypeError("getMode is required");
  if (typeof createLedger !== "function") throw new TypeError("createLedger is required");
  if (typeof createAuditWriter !== "function") throw new TypeError("createAuditWriter is required");
  if (typeof createService !== "function") throw new TypeError("createService is required");

  let servicePromise = null;

  async function getPregames260DurableService() {
    const mode = getMode();
    if (mode === "OFF") {
      throw httpError("PRE-GAMES 2.60+ Shadow Ledger is OFF", 503, "SHADOW_LEDGER_OFF");
    }
    // ON is deliberately fail-closed until decision-pipeline integration exists.
    // SHADOW is the only mode currently implemented by this isolated PG service.
    if (mode !== "SHADOW") {
      throw httpError("PRE-GAMES 2.60+ ON mode is not implemented", 503, "SHADOW_LEDGER_ON_NOT_IMPLEMENTED");
    }
    if (!pool) {
      throw httpError("PostgreSQL is not configured for PRE-GAMES 2.60+ ledger", 503, "SHADOW_LEDGER_DB_UNAVAILABLE");
    }

    if (!servicePromise) {
      servicePromise = (async () => {
        // Read-only readiness check. DDL is only allowed through the explicit migration CLI.
        const schema = await pool.query(SCHEMA_READINESS_SQL);
        const row = schema.rows?.[0] || {};
        if (!row.ledger || !row.events || !row.exports) {
          throw httpError(
            "Shadow Ledger schema is missing; run the explicit staging migration before enabling the feature",
            503,
            "SHADOW_LEDGER_SCHEMA_MISSING"
          );
        }
        const ledger = createLedger(pool);
        const auditWriter = await createAuditWriter({ ledger, rootDir });
        return createService({ ledger, auditWriter });
      })().catch(error => {
        servicePromise = null;
        throw error;
      });
    }
    return servicePromise;
  }

  return { getPregames260DurableService };
}

module.exports = { SCHEMA_READINESS_SQL, createPregames260DurableServiceFactory };
