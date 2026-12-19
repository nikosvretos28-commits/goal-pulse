"use strict";
const crypto=require("node:crypto");
const SCHEMA="shadow_ledger";
const LEDGER=SCHEMA+".pregames_260_shadow_ledger";
const EVENTS=SCHEMA+".pregames_260_shadow_events";
const FAMILIES=new Set(["DRAW_1X2","DC_AND_BTTS","TOTAL_GOALS","OUTSIDER_ML","CORNERS_OVER"]);
const hash=value=>crypto.createHash("sha256").update(String(value)).digest("hex");
function stableStringify(value){if(value===null||typeof value!=="object")return JSON.stringify(value);if(Array.isArray(value))return "["+value.map(stableStringify).join(",")+"]";return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+stableStringify(value[k])).join(",")+"}";}
function buildDecisionKey({matchKey,marketFamily,marketLine=null,marketScope,snapshotBucket}={}) {
  const family=String(marketFamily??"").trim();
  if(!String(matchKey??"").trim()||!FAMILIES.has(family)||!String(marketScope??"").trim()||!String(snapshotBucket??"").trim()) throw new TypeError("matchKey, valid marketFamily, marketScope and stable snapshotBucket are required");
  const line=marketLine===null||marketLine===undefined||String(marketLine).trim()===""?"NONE":(Number.isFinite(Number(marketLine))?String(Number(marketLine)):String(marketLine).trim());
  const parts=[String(matchKey).trim(),family,line,String(marketScope).trim(),String(snapshotBucket).trim()];
  if(parts.some(part=>part.includes("|")))throw new TypeError("Decision key components must not contain the | delimiter");
  return hash(parts.join("|"));
}
function outcomeToBrierTarget(outcome){if(outcome==="WIN")return 1;if(outcome==="LOSS")return 0;return null;}
function computeClvMetrics(capture,closing){
  const a=Number(capture),b=Number(closing);
  if(!Number.isFinite(a)||a<=0||!Number.isFinite(b)||b<=0)return{clvOddsDelta:null,clvPct:null};
  return{clvOddsDelta:Number((b-a).toFixed(4)),clvPct:Number((a/b-1).toFixed(5))};
}
function createPregames260LedgerPg(pool,{clock=()=>new Date()}={}){
 if(!pool||typeof pool.query!=="function"||typeof pool.connect!=="function")throw new TypeError("PostgreSQL pool required");
 async function tx(fn){const c=await pool.connect();try{await c.query("BEGIN");const v=await fn(c);await c.query("COMMIT");return v;}catch(e){try{await c.query("ROLLBACK");}catch{}throw e;}finally{c.release();}}
 async function appendEvent(c,{decisionKey,eventType,idempotencyKey,payload}){
  await c.query("SELECT pg_advisory_xact_lock(hashtext('pregames-260-shadow-ledger-events'))");
  const eventId=hash([decisionKey,eventType,idempotencyKey].join("|"));
  const normalizedPayload=JSON.parse(JSON.stringify(payload));
  const duplicate=await c.query("SELECT event_id,event_hash FROM "+EVENTS+" WHERE event_id=$1",[eventId]);
  if(duplicate.rows.length)return{inserted:false,eventId,eventHash:duplicate.rows[0].event_hash};
  const last=await c.query("SELECT event_hash FROM "+EVENTS+" ORDER BY event_seq DESC LIMIT 1");
  const prevHash=last.rows[0]?.event_hash||"GENESIS";
  const recordedAt=clock().toISOString();
  const canonical=stableStringify({eventId,decisionKey,eventType,idempotencyKey,payload:normalizedPayload,recordedAt,prevHash});
  const eventHash=hash(canonical);
  await c.query("INSERT INTO "+EVENTS+"(event_id,decision_key,event_type,idempotency_key,payload_json,prev_hash,event_hash,recorded_at_utc) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8)",
   [eventId,decisionKey,eventType,idempotencyKey,JSON.stringify(normalizedPayload),prevHash,eventHash,recordedAt]);
  return{inserted:true,eventId,eventHash};
 }
 async function upsertDecisionSnapshot(record){
  const key=buildDecisionKey(record);
  if(record.decisionKey&&record.decisionKey!==key)throw new TypeError("Supplied decisionKey does not match deterministic decision identity");
  const skipped=record.skippedReason==="QUOTA_BUDGET_ZERO";
  const status=skipped?"SKIPPED":record.decisionStatus;
  if(!["ACCEPTED","REJECTED","SKIPPED"].includes(status))throw new TypeError("Invalid decisionStatus");
  const clientRecord={...record,decisionKey:key,decisionStatus:status,skippedReason:skipped?"QUOTA_BUDGET_ZERO":record.skippedReason??null};
  return tx(async c=>{
   const cols=["decision_key","match_key","league_id","league_tier","league_profile_version","market_family","market_code","market_line","market_scope","threshold_version","model_id","model_version","source_type","calibration_status","is_fallback","sample_size","window_coverage","field_ages_ms_json","clock_skew_ms","bookmaker","odds_at_capture","overround","implied_prob","no_vig_prob","model_prob","edge","ev","confidence","decision_status","rejections_json","skipped_reason","captured_at_utc"];
   const vals=[key,record.matchKey,record.leagueId,record.leagueTier??null,record.leagueProfileVersion??null,record.marketFamily,record.marketCode||record.marketFamily,record.marketLine??null,record.marketScope,record.thresholdVersion,record.modelId??null,record.modelVersion??null,record.sourceType??null,record.calibrationStatus??null,Boolean(record.isFallback),Number(record.sampleSize??0),Number(record.windowCoverage??0),JSON.stringify(record.fieldAgesMs??{}),record.clockSkewMs??null,record.bookmaker??null,record.oddsAtCapture==null?null:Number(record.oddsAtCapture),record.overround??null,record.impliedProb??null,record.noVigProb??null,record.modelProb==null?null:Number(record.modelProb),record.edge??null,record.ev==null?null:Number(record.ev),record.confidence==null?null:Number(record.confidence),status,JSON.stringify(record.rejections??[]),clientRecord.skippedReason,record.capturedAtUtc];
   const sql="INSERT INTO "+LEDGER+"("+cols.join(",")+") VALUES("+vals.map((_,i)=>"$"+(i+1)).join(",")+") ON CONFLICT(decision_key) DO NOTHING RETURNING *";
   const inserted=await c.query(sql,vals);
   const eventType=skipped?"BUDGET_SKIP":"DECISION_SNAPSHOT";
   const idem=key;
   await appendEvent(c,{decisionKey:key,eventType,idempotencyKey:idem,payload:{...clientRecord,oddsAtCapture:record.oddsAtCapture==null?null:Number(record.oddsAtCapture)}});
   const current=inserted.rows[0]|| (await c.query("SELECT * FROM "+LEDGER+" WHERE decision_key=$1",[key])).rows[0];
   return{inserted:inserted.rowCount===1,row:current};
  });
 }
 async function recordClosingOdds({decisionKey,closingOdds,closingNoVigProb=null,closingCapturedAtUtc,idempotencyKey="closing-odds-v1"}){
  const odds=Number(closingOdds);if(!Number.isFinite(odds)||odds<=1)throw new TypeError("Valid closingOdds required");
  return tx(async c=>{
   const found=await c.query("SELECT odds_at_capture,closing_odds FROM "+LEDGER+" WHERE decision_key=$1 FOR UPDATE",[decisionKey]);
   if(!found.rows.length)return{updated:false,reason:"DECISION_NOT_FOUND",row:null};
   const row=found.rows[0],already=row.closing_odds!==null;
   const event=await appendEvent(c,{decisionKey,eventType:"CLOSING_ODDS",idempotencyKey,payload:{closingOdds:odds,closingNoVigProb,closingCapturedAtUtc,applied:!already}});
   if(!already){
    const clv=computeClvMetrics(row.odds_at_capture,odds);
    await c.query("UPDATE "+LEDGER+" SET closing_odds=$2,closing_no_vig_prob=$3,closing_captured_at_utc=$4,clv_odds_delta=$5,clv_pct=$6,updated_at_utc=NOW() WHERE decision_key=$1",
     [decisionKey,odds,closingNoVigProb,closingCapturedAtUtc||clock().toISOString(),clv.clvOddsDelta,clv.clvPct]);
   }
   const final=(await c.query("SELECT * FROM "+LEDGER+" WHERE decision_key=$1",[decisionKey])).rows[0];
   return{updated:!already&&event.inserted,row:final,eventId:event.eventId};
  });
 }
 async function recordSettlement({decisionKey,outcome,pnlUnits=null,settlementSource=null,settledAtUtc,idempotencyKey="settlement-v1"}){
  if(!["WIN","LOSS","PUSH","HALF_WIN","HALF_LOSS","VOID"].includes(outcome))throw new TypeError("Invalid settlement outcome");
  return tx(async c=>{
   const found=await c.query("SELECT model_prob,outcome FROM "+LEDGER+" WHERE decision_key=$1 FOR UPDATE",[decisionKey]);
   if(!found.rows.length)return{updated:false,reason:"DECISION_NOT_FOUND",row:null};
   const current=found.rows[0];
   if(current.outcome&&current.outcome!==outcome)throw new Error("Conflicting settlement: decision already settled");
   const idem=idempotencyKey;
   const event=await appendEvent(c,{decisionKey,eventType:"SETTLEMENT",idempotencyKey:idem,payload:{outcome,pnlUnits,settlementSource,settledAtUtc:settledAtUtc||clock().toISOString()}});
   const updated=!current.outcome;
   if(updated){
    const target=outcomeToBrierTarget(outcome);
    const brier=target===null?null:Math.pow(Number(current.model_prob)-target,2);
    await c.query("UPDATE "+LEDGER+" SET outcome=$2,pnl_units=$3,settlement_source=$4,settled_at_utc=$5,brier_score=$6,updated_at_utc=NOW() WHERE decision_key=$1 AND outcome IS NULL",
     [decisionKey,outcome,pnlUnits,settlementSource,settledAtUtc||clock().toISOString(),brier]);
   }
   const final=(await c.query("SELECT * FROM "+LEDGER+" WHERE decision_key=$1",[decisionKey])).rows[0];
   return{updated:updated&&event.inserted,row:final,eventId:event.eventId};
  });
 }
 async function queryMetrics({marketFamily,leagueId,thresholdVersion,leagueProfileVersion,limit=1000}={}){
  const clauses=[],params=[];
  for(const [v,col] of [[marketFamily,"market_family"],[leagueId,"league_id"],[thresholdVersion,"threshold_version"],[leagueProfileVersion,"league_profile_version"]])if(v){params.push(v);clauses.push(col+"=$"+params.length);}
  params.push(Math.max(1,Math.min(5000,Number(limit)||1000)));
  const rows=(await pool.query("SELECT * FROM "+LEDGER+(clauses.length?" WHERE "+clauses.join(" AND "):"")+" ORDER BY captured_at_utc DESC LIMIT $"+params.length,params)).rows;
  const clv=rows.filter(r=>r.clv_pct!==null&&r.clv_pct!==undefined).map(r=>Number(r.clv_pct));
  const brier=rows.filter(r=>r.brier_score!==null&&r.brier_score!==undefined).map(r=>Number(r.brier_score));
  return{totalRecords:rows.length,acceptedCount:rows.filter(r=>r.decision_status==="ACCEPTED").length,rejectedCount:rows.filter(r=>r.decision_status==="REJECTED").length,skippedCount:rows.filter(r=>r.decision_status==="SKIPPED").length,budgetZeroSkips:rows.filter(r=>r.decision_status==="SKIPPED"&&r.skipped_reason==="QUOTA_BUDGET_ZERO").length,clvSampleCount:clv.length,avgClvPct:clv.length?Number((clv.reduce((a,b)=>a+b,0)/clv.length).toFixed(5)):null,brierSampleCount:brier.length,brierScore:brier.length?Number((brier.reduce((a,b)=>a+b,0)/brier.length).toFixed(6)):null,rows};
 }
 async function pendingAuditEvents(limit=250){return(await pool.query("SELECT e.event_seq,e.event_id,e.decision_key,e.event_type,e.idempotency_key,e.payload_json,e.prev_hash,e.event_hash,e.recorded_at_utc FROM "+EVENTS+" e LEFT JOIN "+SCHEMA+".pregames_260_shadow_event_exports x USING(event_seq) WHERE x.event_seq IS NULL ORDER BY e.event_seq LIMIT $1",[Math.max(1,Math.min(1000,Number(limit)||250))])).rows;}
 async function withPendingAuditEvent(eventSeq,fn){
  return tx(async c=>{const r=await c.query("SELECT e.event_seq,e.event_id,e.decision_key,e.event_type,e.idempotency_key,e.payload_json,e.prev_hash,e.event_hash,e.recorded_at_utc FROM "+EVENTS+" e LEFT JOIN "+SCHEMA+".pregames_260_shadow_event_exports x USING(event_seq) WHERE e.event_seq=$1 AND x.event_seq IS NULL FOR UPDATE OF e",[eventSeq]);if(!r.rows.length)return false;await fn(r.rows[0]);await c.query("INSERT INTO "+SCHEMA+".pregames_260_shadow_event_exports(event_seq) VALUES($1) ON CONFLICT(event_seq) DO NOTHING",[eventSeq]);return true;});
 }
 async function listEvents({decisionKey,afterEventSeq=0,limit=1000}={}){const p=[],w=[];if(decisionKey){p.push(decisionKey);w.push("decision_key=$"+p.length);}p.push(Number(afterEventSeq)||0);w.push("event_seq>$"+p.length);p.push(Math.max(1,Math.min(5000,Number(limit)||1000)));return(await pool.query("SELECT * FROM "+EVENTS+" WHERE "+w.join(" AND ")+" ORDER BY event_seq LIMIT $"+p.length,p)).rows;}
 return{buildDecisionKey,upsertDecisionSnapshot,recordClosingOdds,recordSettlement,queryMetrics,pendingAuditEvents,withPendingAuditEvent,listEvents};
}
module.exports={buildDecisionKey,outcomeToBrierTarget,computeClvMetrics,createPregames260LedgerPg};
