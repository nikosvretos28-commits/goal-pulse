# PRE-GAMES 2.60+ — Defined and Undefined Gates

## Runtime status — documentation only

**IMPORTANT: PR #624 changed documentation only. The evaluator and gatekeeper were not modified.**

The current runtime is **not guaranteed** to enforce the `GATE_UNDEFINED:<name>` skips described below. Until a separate implementation PR is merged and its tests prove the behavior, a candidate processed by the current evaluator may follow existing runtime behavior. Do not interpret this document or PR #624 as evidence that fail-closed enforcement is already active.

The 30-day pilot remains **CLOSED**. Do not start it, enable public alerts, or enable PostgreSQL Shadow Ledger writes on the basis of this documentation.

## Defined gates

| Gate | Approved rule | Scope |
|---|---:|---|
| Market families | `DRAW_1X2`, `DC_AND_BTTS`, `TOTAL_GOALS`, `OUTSIDER_ML`, `CORNERS_OVER` | All PRE-GAMES 2.60+ |
| Minimum decimal odds | `2.60` | All five families |
| DRAW odds band | `2.65–4.40` | `DRAW_1X2`, Tier-1 only |
| Maximum overround | `0.10` (10%) | `DRAW_1X2`, Tier-1 only, using a valid complete 1X2 odds set |

The DRAW overround rule must not be inferred for combination markets or Asian lines. No-vig/overround values must not be fabricated when the required market odds are unavailable.

## Undefined gates — required runtime behavior

The following values or definitions have not been approved. They must never default to zero, negative infinity, an implicit pass, or a JavaScript comparison involving `undefined`/`NaN`.

| Gate | Configuration | Required rejection reason |
|---|---|---|
| `minEV` | `null` / undefined | `GATE_UNDEFINED:minEV` |
| `minConfidence` | `null` / undefined | `GATE_UNDEFINED:minConfidence` |
| `uncertaintyPenaltyFunction` | Not specified (function signature and behavior pending) | `GATE_UNDEFINED:uncertaintyPenaltyFunction` |
| `minSampleSize` | `null` / undefined | `GATE_UNDEFINED:minSampleSize` |

**Implementation requirement (not yet implemented by PR #624):** the evaluator must return an explicit skipped result with the exact reason for each undefined gate. It must not silently PASS. The implementation PR must test this behavior.

### Audit and PostgreSQL isolation

- Record `GATE_UNDEFINED:*` diagnostics only in the legacy JSONL audit stream or a dedicated `gate_undefined_log`.
- Do **not** write these diagnostics as rejected candidate rows to the PostgreSQL Shadow Ledger. They are not genuine candidate evaluations and would distort pilot denominators and skip-rate metrics.
- Keep `PREGAMES_260_SHADOW_LEDGER_PG=off` while these gates remain undefined.
- Preserve the exact reason per gate so reporting can distinguish an unconfigured gate from a configured gate that a candidate failed.
- The implementation PR must include an automated assertion proving zero PostgreSQL Shadow Ledger rows are written for a `GATE_UNDEFINED:*` skip, while the JSONL audit record is present.

## LOW_SAMPLE is a separate reporting rule

`LOW_SAMPLE` is not the undefined `minSampleSize` gate.

For headline reporting only, a bucket with `sample_size < 100` must not display headline ROI and should be labelled `LOW_SAMPLE`. This reporting label does not make the bucket evaluable, does not satisfy `minSampleSize`, and does not permit candidate acceptance. The independent minimum sample required to open a bucket as evaluable remains undefined.

The implementation PR must test both sides of this separation: `LOW_SAMPLE` affects headline ROI display only; it must not substitute for or satisfy the independent `minSampleSize` gate.

## Pilot entry criteria — CLOSED

The 30-day pilot remains **BLOCKED** until every blocker below is satisfied:

- [ ] `minEV`: approved value and authoritative source link recorded.
- [ ] `minConfidence`: approved value and authoritative source link recorded.
- [ ] `uncertaintyPenaltyFunction`: approved signature, inputs, and behavior recorded.
- [ ] `minSampleSize`: approved value/rule and scope (family/bucket/league) recorded.
- [ ] An implementation PR enforces fail-closed behavior and exact `GATE_UNDEFINED:<name>` reasons.
- [ ] Automated tests prove zero PostgreSQL Shadow Ledger writes for undefined-gate skips and confirm JSONL audit logging.
- [ ] Automated tests prove `LOW_SAMPLE` is headline-reporting-only and distinct from `minSampleSize`.
- [ ] CI is green and the final implementation SHA has been reviewed and signed off.

### Approval authority and record

The four gate definitions must be approved by the **designated PRE-GAMES protocol owner / product decision owner** (role, not an inferred individual). Approval must be recorded in a version-controlled `docs/gates/approved-values.yaml` with, for each gate, the approved value or function specification, approver role, approval timestamp, version, and authoritative source/reference.

A missing file, missing gate, missing value/specification, missing approver, missing timestamp, or missing source means **PILOT_GATE=CLOSED**. The future CI/pre-pilot check must exit non-zero (proposed exit code `42`) in those cases. A placeholder is not an approval. The check/script is a required implementation item; this document does not claim that it already exists.

## Explicit non-goals

This declaration does not change market definitions, providers, quotas, live alerts, AI/VIP/Matrix/Cloud alerts, Power Ranking, Top Trends, existing thresholds, database schema, or production behavior. It authorizes no merge or deployment.
