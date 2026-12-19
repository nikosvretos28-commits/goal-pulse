"use strict";
const fs=require("node:fs/promises");
const path=require("node:path");
async function appendAuditEvent(filePath,event) {
  await fs.mkdir(path.dirname(filePath),{recursive:true});
  const line=JSON.stringify(event)+"\n";
  const handle=await fs.open(filePath,"a",0o600);
  try { await handle.writeFile(line,{encoding:"utf8"}); await handle.sync(); }
  finally { await handle.close(); }
}
async function createAuditWriter({ledger,filePath}={}) {
  if(!ledger||typeof ledger.pendingAuditEvents!=="function"||typeof ledger.markAuditWritten!=="function"||!filePath) throw new TypeError("Durable ledger and audit path required");
  async function flush(limit=250) {
    const events=await ledger.pendingAuditEvents(limit); let written=0;
    for(const row of events) {
      // Event IDs are embedded in every line. A crash after fsync but before DB ack is safe:
      // the existing line is detected before appending again.
      let exists=false;
      try { const content=await fs.readFile(filePath,"utf8"); exists=content.split("\n").some(line=>{try{return JSON.parse(line).eventId===row.event_id;}catch{return false;}}); }
      catch(error) { if(error.code!=="ENOENT") throw error; }
      if(!exists) await appendAuditEvent(filePath,{eventId:row.event_id,decisionKey:row.decision_key,eventType:row.event_type,payload:row.event_payload,createdAtUtc:row.created_at_utc});
      await ledger.markAuditWritten(row.event_id); written++;
    }
    return {found:events.length,written};
  }
  return {flush};
}
module.exports={appendAuditEvent,createAuditWriter};
