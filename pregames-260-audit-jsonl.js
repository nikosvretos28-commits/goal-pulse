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
 async function rebuild(){
  await fs.mkdir(rootDir,{recursive:true});
  const touched=new Set(),tempFiles=new Map();
  let afterEventSeq=0,total=0;
  try{
   while(true){
    const rows=await ledger.listEvents({afterEventSeq,limit:1000});
    if(!rows.length)break;
    for(const row of rows){
     const event={eventSeq:Number(row.event_seq),eventId:row.event_id,decisionKey:row.decision_key,eventType:row.event_type,idempotencyKey:row.idempotency_key,payload:row.payload_json,recordedAtUtc:new Date(row.recorded_at_utc).toISOString(),prevHash:row.prev_hash,eventHash:row.event_hash};
     const day=event.recordedAtUtc.slice(0,10),file=path.join(rootDir,day+".jsonl");
     if(!tempFiles.has(day)){const temp=file+".rebuild-"+process.pid;tempFiles.set(day,temp);await fs.writeFile(temp,"",{encoding:"utf8",mode:0o600});}
     await fs.appendFile(tempFiles.get(day),JSON.stringify(event)+"\\n","utf8");
     touched.add(day);total++;afterEventSeq=Number(row.event_seq);
    }
    if(rows.length<1000)break;
   }
   const ordered=[];
   for(const day of touched){const raw=await fs.readFile(tempFiles.get(day),"utf8");ordered.push(...raw.trimEnd().split("\\n").filter(Boolean).map(line=>JSON.parse(line)));}
   const integrity=verifyHashChain(ordered);
   if(!integrity.valid)throw new Error("Shadow Ledger audit hash chain verification failed at "+integrity.eventId);
   for(const day of touched)await fs.rename(tempFiles.get(day),path.join(rootDir,day+".jsonl"));
   return{events:total,days:touched.size,integrity};
  }catch(error){for(const temp of tempFiles.values())await fs.rm(temp,{force:true}).catch(()=>{});throw error;}
 }
 async function pruneAuditFiles({retentionDays=365,now=new Date()}={}){
  if(!Number.isInteger(retentionDays)||retentionDays<1)throw new TypeError("retentionDays must be a positive integer");
  const cutoff=new Date(now).getTime()-retentionDays*86400000;
  await fs.mkdir(rootDir,{recursive:true});
  const names=await fs.readdir(rootDir);let removed=0;
  for(const name of names){if(!/^\\d{4}-\\d{2}-\\d{2}\\.jsonl$/.test(name))continue;const day=Date.parse(name.slice(0,10)+"T00:00:00.000Z");if(Number.isFinite(day)&&day<cutoff){await fs.rm(path.join(rootDir,name),{force:true});removed++;}}
  return{removed,retentionDays,sourceOfTruth:"PostgreSQL"};
 }
 return{flush,rebuild,pruneAuditFiles};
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
