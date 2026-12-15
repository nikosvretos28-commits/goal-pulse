-- Read-only diagnosis of unsettled AI/VIP alerts. Run with psql; it writes nothing.
BEGIN TRANSACTION READ ONLY;

-- 1. Backlog by period, market and source.
WITH pending_alerts AS (
  SELECT alert_id, event_id, created_at, updated_at, payload
    FROM alert_history
   WHERE lower(trim(COALESCE(payload->>'betOutcome',''))) NOT IN ('won','lost','void','push')
     AND COALESCE(payload->>'level','AI') IN ('AI','VIP')
)
SELECT COALESCE(payload->>'periodAtSignal','(none)') AS period,
       COALESCE(payload->>'market','(none)') AS market,
       COALESCE(payload->>'source','(none)') AS source,
       count(*) AS pending, min(created_at) AS oldest
  FROM pending_alerts GROUP BY 1,2,3 ORDER BY pending DESC;

-- 2. Every pending alert.
WITH pending_alerts AS (
  SELECT alert_id, event_id, created_at, updated_at, payload
    FROM alert_history
   WHERE lower(trim(COALESCE(payload->>'betOutcome',''))) NOT IN ('won','lost','void','push')
     AND COALESCE(payload->>'level','AI') IN ('AI','VIP')
)
SELECT alert_id, created_at, payload->>'home' AS home, payload->>'away' AS away,
       payload->>'league' AS league, payload->>'periodAtSignal' AS period,
       payload->>'market' AS market, payload->>'outcome' AS outcome,
       payload->>'betOutcome' AS bet_outcome
  FROM pending_alerts ORDER BY created_at;

-- 3. Possible duplicates: same fixture, level, trigger, market and half within 10 minutes.
SELECT a.alert_id, b.alert_id AS possible_duplicate, a.event_id, a.created_at, b.created_at AS duplicate_created_at
  FROM alert_history a
  JOIN alert_history b
    ON a.event_id = b.event_id AND a.alert_id < b.alert_id AND a.level = b.level
   AND COALESCE(a.payload->>'alertType','') = COALESCE(b.payload->>'alertType','')
   AND COALESCE(a.payload->>'market','') = COALESCE(b.payload->>'market','')
   AND COALESCE(a.payload->>'periodAtSignal','') = COALESCE(b.payload->>'periodAtSignal','')
   AND abs(extract(epoch FROM a.created_at - b.created_at)) <= 600
 ORDER BY a.created_at DESC;

-- 4. Contradictory states: the alert evaluation and the bet result disagree on being settled.
SELECT alert_id, created_at, payload->>'outcome' AS outcome, payload->>'betOutcome' AS bet_outcome
  FROM alert_history
 WHERE (lower(trim(COALESCE(payload->>'betOutcome',''))) IN ('won','lost','void','push'))
    <> (lower(trim(COALESCE(payload->>'outcome',''))) NOT IN ('','εκκρεμεί','pending','σε εκκρεμότητα','εκκρεμές'))
 ORDER BY created_at DESC;

ROLLBACK;
