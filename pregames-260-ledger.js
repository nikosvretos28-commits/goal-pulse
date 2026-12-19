"use strict";
const {MARKET_FAMILIES,REJECTION_REASONS}=require("./pregames-260-contracts");
function createLedger({store,clock=()=>new Date()}={}){
 if(!store||typeof store.append!=="function"||typeof store.list!=="function")throw new TypeError("Isolated shadow ledger store required");
 async function record({input={},gate={},evaluation={},thresholdVersion,leagueProfileVersion,rejectionReasons=[]}={}){
  const reasons=[...new Set([...rejectionReasons,...(gate.reasons||[]),...(evaluation.reasons||[])].filter(x=>REJECTION_REASONS.includes(x)))];
  if(gate.reason&&!gate.accepted)reasons.push(gate.reason);
  const family=input.marketFamily;if(!MARKET_FAMILIES.includes(family))throw new TypeError("Unsupported market family");
  const row={decisionId:input.decisionId||null,fixtureId:String(input.fixtureId||""),marketFamily:family,
   capturedAt:clock().toISOString(),oddsAtCapture:input.fields?.odds?.value??null,oddsSource:input.fields?.odds?.source??null,
   closingOdds:null,modelProbability:evaluation.modelProbability??null,marketProbability:evaluation.marketProbability??null,
   edge:evaluation.edge??null,ev:evaluation.ev??null,provenance:input.provenance??null,
   thresholdVersion:thresholdVersion||null,leagueProfileVersion:leagueProfileVersion||null,
   marketLine:input.line??null,settlementScope:input.settlementScope??null,settlementSource:null,outcome:null,
   status:gate.accepted&&evaluation.accepted?"shadow_candidate":"rejected",rejectionReasons:[...new Set(reasons)]};
  return store.append(row);
 }
 return {record,list:options=>store.list(options)};
}
module.exports={createLedger};
