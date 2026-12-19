"use strict";
const crypto = require("node:crypto");
const MARKET_FAMILIES = new Set(["DRAW_1X2","DC_AND_BTTS","TOTAL_GOALS","OUTSIDER_ML","CORNERS_OVER"]);
const hash = value => crypto.createHash("sha256").update(String(value)).digest("hex");
function buildDecisionKey({matchKey,marketFamily,marketLine=null,marketScope,snapshotBucket}={}) {
  if (!matchKey || !MARKET_FAMILIES.has(marketFamily) || !marketScope || !snapshotBucket) throw new TypeError("decision key fields are required");
  return hash([matchKey,marketFamily,marketLine ?? "",marketScope,snapshotBucket].join("|"));
}
function buildEventId(type, decisionKey, idempotencyKey="") { return hash([type,decisionKey,idempotencyKey].join("|")); }
function clvValues(capture, closing) {
  const a=Number(capture), b=Number(closing);
  if (!Number.isFinite(a)||!Number.isFinite(b)||a<=1||b<=1) return {delta:null,pct:null};
  return {delta:Number((b-a).toFixed(4)),pct:Number((a/b-1).toFixed(6))};
}
function createPostgresLedger({pool,clock=()=>new Date()}={}) {
  if (!pool || typeof pool.query!=="function" || typeof pool.connect!=="function") throw new TypeError("PostgreSQL pool required");
  async function transaction(fn) {
    const client=await pool.connect();
    try { await client.query("BEGIN"); const result=await fn(client); await client.query("COMMIT"); return result; }
    catch(error) { try { await client.query("ROLLBACK"); } catch {} throw error; }
    finally { client.release(); }
  }
  async function recordSnapshot(snapshot) {
    const decisionKey=snapshot.decisionKey || buildDecisionKey(snapshot);
    const p=snapshot.provenance||{}, pricing=snapshot.pricing||{}, decision=snapshot.decision||{};
    const values=[decisionKey,snapshot.matchKey,snapshot.leagueId,snapshot.leagueTier,snapshot.leagueProfileVersion,
      snapshot.marketFamily,snapshot.marketCode,snapshot.marketLine??null,snapshot.marketScope,snapshot.thresholdVersion,
      p.modelId,p.modelVersion,p.sourceType,p.calibrationStatus,p.isFallback===true,Number(p.sampleSize||0),Number(p.windowCoverage||0),
      JSON.stringify(snapshot.fieldAgesMs||{}),snapshot.clockSkewMs??null,pricing.bookmaker,pricing.oddsAtCapture,
      pricing.overround??null,pricing.impliedProb??null,pricing.noVigProb??null,pricing.modelProb,pricing.edge??null,
      pricing.ev,pricing.confidence,decision.status,JSON.stringify(decision.rejections||[]),decision.skippedReason??null,
      decision.capturedAtUtc||clock().toISOString()];
    return transaction(async c=>{
      const inserted=await c.query(`INSERT INTO pregames_260_shadow_ledger
      (decision_key,match_key,league_id,league_tier,league_profile_version,market_family,market_code,market_line,market_scope,threshold_version,
       model_id,model_version,source_type,calibration_status,is_fallback,sample_size,window_coverage,field_ages_ms_json,clock_skew_ms,
       bookmaker,odds_at_capture,overround,implied_prob,no_vig_prob,model_prob,edge,ev,confidence,decision_status,rejections_json,
       skipped_reason,captured_at_utc)
      VALUES (${values.map((_,i)=>"$"+(i+1)).join(",")}) ON CONFLICT(decision_key) DO NOTHING RETURNING *`,values);
      const eventId=buildEventId("DECISION_SNAPSHOT",decisionKey,decision.capturedAtUtc||"");
      await c.query("INSERT INTO pregames_260_shadow_ledger_events(event_id,decision_key,event_type,event_payload) VALUES($1,$2,'DECISION_SNAPSHOT',$3::jsonb) ON CONFLICT(event_id) DO NOTHING",
        [eventId,decisionKey,JSON.stringify(snapshot)]);
      if(inserted.rows[0]) return inserted.rows[0];
      const existing=await c.query("SELECT * FROM pregames_260_shadow_ledger WHERE decision_key=$1",[decisionKey]);
      return existing.rows[0]||null;
    });
  }
  async function recordEvent({decisionKey,eventType,eventPayload,idempotencyKey=""}) {
    if(!["CLOSING_ODDS","SETTLEMENT","BUDGET_SKIP"].includes(eventType)) throw new TypeError("Unsupported ledger event");
    return transaction(async c=>{
      const exists=await c.query("SELECT decision_key FROM pregames_260_shadow_ledger WHERE decision_key=$1 FOR UPDATE",[decisionKey]);
      if(!exists.rows.length && eventType!=="BUDGET_SKIP") throw new Error("Unknown decision_key");
      const eventId=buildEventId(eventType,decisionKey,idempotencyKey || JSON.stringify(eventPayload));
      const inserted=await c.query("INSERT INTO pregames_260_shadow_ledger_events(event_id,decision_key,event_type,event_payload) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(event_id) DO NOTHING RETURNING event_id",
        [eventId,decisionKey,eventType,JSON.stringify(eventPayload)]);
      if(!inserted.rows.length) return {duplicate:true,eventId};
      if(eventType==="CLOSING_ODDS") {
        const odds=Number(eventPayload.closingOdds);
        if(!Number.isFinite(odds)||odds<=1) throw new TypeError("Valid closingOdds required");
        await c.query(`UPDATE pregames_260_shadow_ledger SET
          closing_odds=COALESCE(closing_odds,$2),
          closing_no_vig_prob=COALESCE(closing_no_vig_prob,$3),
          closing_captured_at_utc=COALESCE(closing_captured_at_utc,$4),
          clv_odds_delta=CASE WHEN closing_odds IS NULL THEN $2-odds_at_capture ELSE clv_odds_delta END,
          clv_pct=CASE WHEN closing_odds IS NULL THEN (odds_at_capture/$2)-1 ELSE clv_pct END,
          updated_at_utc=NOW() WHERE decision_key=$1`,
          [decisionKey,odds,eventPayload.closingNoVigProb??null,eventPayload.capturedAtUtc||clock().toISOString()]);
      } else if(eventType==="SETTLEMENT") {
        const outcome=String(eventPayload.outcome||"");
        if(!["WIN","LOSS","PUSH","HALF_WIN","HALF_LOSS","VOID"].includes(outcome)) throw new TypeError("Invalid settlement outcome");
        const row=await c.query("SELECT model_prob FROM pregames_260_shadow_ledger WHERE decision_key=$1",[decisionKey]);
        const actual=outcome==="WIN"||outcome==="HALF_WIN"?1:outcome==="LOSS"||outcome==="HALF_LOSS"?0:null;
        const brier=actual===null?null:Math.pow(Number(row.rows[0].model_prob)-actual,2);
        await c.query(`UPDATE pregames_260_shadow_ledger SET outcome=$2,pnl_units=$3,settlement_source=$4,settled_at_utc=$5,brier_score=$6,updated_at_utc=NOW()
          WHERE decision_key=$1 AND settled_at_utc IS NULL`,
          [decisionKey,outcome,eventPayload.pnlUnits??null,eventPayload.settlementSource||null,eventPayload.settledAtUtc||clock().toISOString(),brier]);
      } else if(eventType==="BUDGET_SKIP") {
        await c.query("UPDATE pregames_260_shadow_ledger SET decision_status='SKIPPED',skipped_reason='QUOTA_BUDGET_ZERO',updated_at_utc=NOW() WHERE decision_key=$1 AND decision_status<>'ACCEPTED'",[decisionKey]);
      }
      return {duplicate:false,eventId};
    });
  }
  async function list(filters={}) {
    const clauses=[],values=[];
    for(const [key,column] of [["marketFamily","market_family"],["leagueId","league_id"],["thresholdVersion","threshold_version"],["leagueProfileVersion","league_profile_version"]]) {
      if(filters[key]) { values.push(filters[key]); clauses.push(column+"=$"+values.length); }
    }
    values.push(Math.max(1,Math.min(1000,Number(filters.limit)||100)));
    const result=await pool.query("SELECT * FROM pregames_260_shadow_ledger "+(clauses.length?"WHERE "+clauses.join(" AND "):"")+" ORDER BY captured_at_utc DESC LIMIT $"+values.length,values);
    return result.rows;
  }
  async function metrics(filters={}) {
    const rows=await list({...filters,limit:1000});
    const settled=rows.filter(r=>r.outcome && ["WIN","LOSS","PUSH","HALF_WIN","HALF_LOSS","VOID"].includes(r.outcome));
    const clv=rows.filter(r=>r.clv_pct!==null&&r.clv_pct!==undefined).map(r=>Number(r.clv_pct));
    const brier=settled.filter(r=>r.brier_score!==null&&r.brier_score!==undefined).map(r=>Number(r.brier_score));
    return {count:rows.length,settled:settled.length,clvCount:clv.length,averageClvPct:clv.length?clv.reduce((a,b)=>a+b,0)/clv.length:null,brierCount:brier.length,averageBrier:brier.length?brier.reduce((a,b)=>a+b,0)/brier.length:null};
  }
  async function pendingAuditEvents(limit=250) {
    const r=await pool.query("SELECT event_id,decision_key,event_type,event_payload,created_at_utc FROM pregames_260_shadow_ledger_events WHERE audit_written_at_utc IS NULL ORDER BY created_at_utc LIMIT $1",[Math.max(1,Math.min(1000,Number(limit)||250))]);
    return r.rows;
  }
  async function markAuditWritten(eventId) { await pool.query("UPDATE pregames_260_shadow_ledger_events SET audit_written_at_utc=NOW() WHERE event_id=$1",[eventId]); }
  return {recordSnapshot,recordEvent,list,metrics,pendingAuditEvents,markAuditWritten};
}
module.exports={buildDecisionKey,buildEventId,clvValues,createPostgresLedger};
