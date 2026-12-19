"use strict";
function createShadowLedgerService({ledger,auditWriter,clock=()=>new Date()}={}) {
  if(!ledger||!auditWriter) throw new TypeError("Ledger and audit writer required");
  async function recordSnapshot(snapshot) {
    const row=await ledger.recordSnapshot(snapshot);
    await auditWriter.flush();
    return row;
  }
  async function recordClosingOdds(input) {
    const result=await ledger.recordEvent({decisionKey:input.decisionKey,eventType:"CLOSING_ODDS",eventPayload:input,idempotencyKey:input.idempotencyKey||""});
    await auditWriter.flush(); return result;
  }
  async function settle(input) {
    const result=await ledger.recordEvent({decisionKey:input.decisionKey,eventType:"SETTLEMENT",eventPayload:input,idempotencyKey:input.idempotencyKey||""});
    await auditWriter.flush(); return result;
  }
  async function recordBudgetSkip({snapshot,rollingWindows}) {
    const before=JSON.stringify(rollingWindows);
    const row=await ledger.recordSnapshot({...snapshot,decision:{...(snapshot.decision||{}),status:"SKIPPED",skippedReason:"QUOTA_BUDGET_ZERO",capturedAtUtc:(snapshot.decision?.capturedAtUtc||clock().toISOString())}});
    const after=JSON.stringify(rollingWindows);
    if(before!==after) throw new Error("rollingWindows mutated by quota guard");
    await auditWriter.flush(); return row;
  }
  return {recordSnapshot,recordClosingOdds,settle,recordBudgetSkip,list:ledger.list,metrics:ledger.metrics};
}
module.exports={createShadowLedgerService};
