"use strict";
function createShadowLedgerService({ledger,auditWriter,clock=()=>new Date()}={}){
 if(!ledger||!auditWriter)throw new TypeError("Ledger and audit writer required");
 async function recordSnapshot(record){const result=await ledger.upsertDecisionSnapshot(record);await auditWriter.flush();return result;}
 async function recordClosingOdds(input){const result=await ledger.recordClosingOdds(input);await auditWriter.flush();return result;}
 async function settle(input){const result=await ledger.recordSettlement(input);await auditWriter.flush();return result;}
 async function recordBudgetSkip({record,rollingWindows}={}){
  const before=JSON.stringify(rollingWindows);
  const result=await ledger.upsertDecisionSnapshot({...record,decisionStatus:"SKIPPED",skippedReason:"QUOTA_BUDGET_ZERO",capturedAtUtc:record.capturedAtUtc||clock().toISOString()});
  if(before!==JSON.stringify(rollingWindows))throw new Error("rollingWindows mutated by quota guard");
  await auditWriter.flush();return result;
 }
 return{recordSnapshot,recordClosingOdds,settle,recordBudgetSkip,queryMetrics:ledger.queryMetrics,listEvents:ledger.listEvents,flushAudit:auditWriter.flush,rebuildAudit:auditWriter.rebuild,pruneAuditFiles:auditWriter.pruneAuditFiles};
}
module.exports={createShadowLedgerService};
