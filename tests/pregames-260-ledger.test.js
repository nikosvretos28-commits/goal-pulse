"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const crypto=require("node:crypto");
const {buildDecisionKey,outcomeToBrierTarget,computeClvMetrics}=require("../pregames-260-ledger-pg");
const {createAuditWriter,verifyHashChain}=require("../pregames-260-audit-jsonl");
const {createShadowLedgerService}=require("../pregames-260-ledger-service");

const stable=value=>value===null||typeof value!=="object"?JSON.stringify(value):Array.isArray(value)?"["+value.map(stable).join(",")+"]":"{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+stable(value[k])).join(",")+"}";
const digest=value=>crypto.createHash("sha256").update(value).digest("hex");

test("decision key is deterministic and changes with stable snapshot identity",()=>{
 const base={matchKey:"match-1",marketFamily:"DRAW_1X2",marketLine:"2.50",marketScope:"regulation_90m",snapshotBucket:"2026-12-19T10:00Z"};
 assert.equal(buildDecisionKey(base),buildDecisionKey({...base,marketLine:2.5}));
 assert.throws(()=>buildDecisionKey({...base,matchKey:"bad|match"}),/delimiter/);
 assert.notEqual(buildDecisionKey(base),buildDecisionKey({...base,snapshotBucket:"2026-12-19T10:01Z"}));
 assert.notEqual(buildDecisionKey(base),buildDecisionKey({...base,marketFamily:"TOTAL_GOALS"}));
});

test("CLV is NULL without a valid closing quote and calculated only with valid odds",()=>{
 assert.deepEqual(computeClvMetrics(2.8,null),{clvOddsDelta:null,clvPct:null});
 assert.deepEqual(computeClvMetrics(2.8,0),{clvOddsDelta:null,clvPct:null});
 assert.deepEqual(computeClvMetrics(2.8,3.0),{clvOddsDelta:0.2,clvPct:-0.06667});
});

test("Brier target excludes pushes, voids and half outcomes",()=>{
 assert.equal(outcomeToBrierTarget("WIN"),1);
 assert.equal(outcomeToBrierTarget("LOSS"),0);
 for(const outcome of ["PUSH","VOID","HALF_WIN","HALF_LOSS",null])assert.equal(outcomeToBrierTarget(outcome),null);
});

test("quota-zero service records SKIPPED and preserves rollingWindows",async()=>{
 const rollingWindows={DRAW_1X2:[1,2],TOTAL_GOALS:[3]};
 let recorded=null,flushed=0;
 const ledger={upsertDecisionSnapshot:async row=>(recorded=row,{inserted:true,row}),recordClosingOdds:async()=>({}),recordSettlement:async()=>({}),queryMetrics:async()=>({}),listEvents:async()=>[]};
 const auditWriter={flush:async()=>{flushed++;return{written:1};}};
 const service=createShadowLedgerService({ledger,auditWriter,clock:()=>new Date("2026-12-19T00:00:00.000Z")});
 await service.recordBudgetSkip({record:{matchKey:"m",marketFamily:"DRAW_1X2",marketScope:"regulation_90m",snapshotBucket:"bucket"},rollingWindows});
 assert.equal(recorded.decisionStatus,"SKIPPED");
 assert.equal(recorded.skippedReason,"QUOTA_BUDGET_ZERO");
 assert.deepEqual(rollingWindows,{DRAW_1X2:[1,2],TOTAL_GOALS:[3]});
 assert.equal(flushed,1);
});

test("JSONL outbox writer exports dated append-only events once and verifies hash chain",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"pg260-audit-"));
 const timestamp="2026-12-19T12:00:00.000Z";
 const payload={z:2,a:1};
 const event={event_seq:1,event_id:"evt-1",decision_key:"dec-1",event_type:"DECISION_SNAPSHOT",idempotency_key:"bucket-1",payload_json:payload,prev_hash:"GENESIS",recorded_at_utc:timestamp};
 const canonical=stable({eventId:event.event_id,decisionKey:event.decision_key,eventType:event.event_type,idempotencyKey:event.idempotency_key,payload,recordedAt:timestamp,prevHash:"GENESIS"});
 event.event_hash=digest(canonical);
 let written=false;
 const ledger={
  pendingAuditEvents:async()=>written?[]:[event],
  withPendingAuditEvent:async(seq,fn)=>{if(written)return false;await fn(event);written=true;return true;},
  listEvents:async({afterEventSeq=0}={})=>afterEventSeq===0?[event]:[]
 };
 const writer=await createAuditWriter({ledger,rootDir:root});
 assert.deepEqual(await writer.flush(),{found:1,written:1});
 assert.deepEqual(await writer.flush(),{found:0,written:0});
 const file=path.join(root,"2026-12-19.jsonl");
 const lines=(await fs.readFile(file,"utf8")).trim().split("\n");
 assert.equal(lines.length,1);
 const parsed=JSON.parse(lines[0]);
 assert.equal(parsed.eventId,"evt-1");
 assert.equal(verifyHashChain([parsed]).valid,true);
 const rebuilt=await writer.rebuild();
 assert.equal(rebuilt.events,1);
 assert.equal(rebuilt.integrity.valid,true);
 await fs.writeFile(path.join(root,"2020-01-01.jsonl"),"old\n");
 const pruned=await writer.pruneAuditFiles({retentionDays:365,now:new Date("2026-12-19T00:00:00.000Z")});
 assert.equal(pruned.removed,1);
 await fs.rm(root,{recursive:true,force:true});
});

test("audit hash chain rejects a broken previous hash",()=>{
 const event={eventId:"e",decisionKey:"d",eventType:"SETTLEMENT",idempotencyKey:"x",payload:{},recordedAtUtc:"2026-12-19T00:00:00.000Z",prevHash:"wrong",eventHash:"not-a-hash"};
 assert.equal(verifyHashChain([event]).valid,false);
});

test("migration isolates ledger tables in a dedicated schema and leaves legacy market tables untouched",async()=>{
 const sql=await fs.readFile(path.join(__dirname,"..","db","migrations","pregames_260_shadow_ledger.sql"),"utf8");
 assert.match(sql,/CREATE SCHEMA IF NOT EXISTS shadow_ledger/);
 assert.match(sql,/shadow_ledger\.pregames_260_shadow_ledger/);
 assert.match(sql,/pregames_260_shadow_event_exports/);
 assert.doesNotMatch(sql,/jsonl_written_at_utc/);
 assert.match(sql,/shadow_ledger\.pregames_260_shadow_events/);
 assert.doesNotMatch(sql,/pregame_store|pregame_runtime|over_1_5|over_2_5|first_half_over_0_5|btts_yes/i);
});
