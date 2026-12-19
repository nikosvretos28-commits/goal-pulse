"use strict";
const fs=require("node:fs/promises");
const path=require("node:path");
const crypto=require("node:crypto");
const hash=value=>crypto.createHash("sha256").update(String(value)).digest("hex");
function stableStringify(value){if(value===null||typeof value!=="object")return JSON.stringify(value);if(Array.isArray(value))return "["+value.map(stableStringify).join(",")+"]";return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+stableStringify(value[k])).join(",")+"}";}
async function appendAuditEvent(filePath,event){
 await fs.mkdir(path.dirname(filePath),{recursive:true});
 const handle=await fs.open(filePath,"a",0o600);
 try{await handle.writeFile(JSON.stringify(event)+"\n","utf8");await handle.sync();}finally{await handle.close();}
}
async function createAuditWriter({ledger,rootDir}={}){
 if(!ledger||typeof ledger.pendingAuditEvents!=="function"||typeof ledger.withPendingAuditEvent!=="function"||!rootDir)throw new TypeError("PostgreSQL outbox ledger and audit rootDir required");
 let running=Promise.resolve();
 async function flush(limit=250){
  const run=async()=>{
   const pending=await ledger.pendingAuditEvents(limit);let written=0;
   for(const event of pending){
    const date=new Date(event.recorded_at_utc).toISOString().slice(0,10);
    const file=path.join(rootDir,date+".jsonl");
    await ledger.withPendingAuditEvent(event.event_seq,async locked=>{
     let exists=false;
     try{const raw=await fs.readFile(file,"utf8");exists=raw.split("\n").some(line=>{try{return JSON.parse(line).eventId===locked.event_id;}catch{return false;}});}
     catch(error){if(error.code!=="ENOENT")throw error;}
     if(!exists)await appendAuditEvent(file,{eventSeq:locked.event_seq,eventId:locked.event_id,decisionKey:locked.decision_key,eventType:locked.event_type,idempotencyKey:locked.idempotency_key,payload:locked.payload_json,recordedAtUtc:locked.recorded_at_utc,prevHash:locked.prev_hash,eventHash:locked.event_hash});
     written++;
    });
   }
   return{found:pending.length,written};
  };
  const current=running.then(run,run);running=current.catch(()=>{});return current;
 }
 return{flush};
}
function verifyHashChain(events){
 let previous="GENESIS";
 for(const event of events){
  if(event.prevHash!==previous)return{valid:false,eventId:event.eventId,reason:"previous_hash_mismatch"};
  const canonical=stableStringify({eventId:event.eventId,decisionKey:event.decisionKey,eventType:event.eventType,idempotencyKey:event.idempotencyKey,payload:event.payload,recordedAt:event.recordedAtUtc,prevHash:event.prevHash});
  if(hash(canonical)!==event.eventHash)return{valid:false,eventId:event.eventId,reason:"event_hash_mismatch"};
  previous=event.eventHash;
 }
 return{valid:true,count:events.length,lastHash:previous};
}
module.exports={appendAuditEvent,createAuditWriter,verifyHashChain};
