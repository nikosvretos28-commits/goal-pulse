"use strict";
const {validateFieldStamp,validateProvenance,MARKET_FAMILIES}=require("./pregames-260-contracts");
const {validateLeagueProfile}=require("./pregames-260-registry");
const {undefinedGateReasons}=require("./pregames-260-gates");
const reject=(reason,details={})=>({accepted:false,reasons:[reason],reason,details});
function evaluateBudget({budgetRemaining,cooldown=false,rollingWindows}={}) {
 if(cooldown||budgetRemaining===0)return {allowed:false,skippedReason:"budget_cooldown",rollingWindows};
 return {allowed:true,rollingWindows};
}
function gateDecision(input,policy,nowMs=Date.now()) {
 if(!input||!policy||!MARKET_FAMILIES.includes(input.marketFamily))return reject("unsupported_market_family");
 const undefinedGates=undefinedGateReasons(policy);
 if(undefinedGates.length)return {accepted:false,skipped:true,status:"SKIPPED",reasons:undefinedGates,reason:undefinedGates[0],details:{undefinedGates}};
 if(!input.fields||typeof input.fields!=="object")return reject("missing_required_field",{field:"fields"});
 const required=policy.requiredFields||[];
 for(const name of required){
  const stamp=input.fields[name];
  if(!validateFieldStamp(stamp))return reject("missing_required_field",{field:name});
  const updated=Date.parse(stamp.updatedAt),age=nowMs-updated,ttl=policy.fieldTtlMs?.[name];
  if(updated>nowMs)return reject("future_field_timestamp",{field:name,age});
  if(age<0&&Number.isFinite(policy.maxClockSkewMs)&&Math.abs(age)>policy.maxClockSkewMs)return reject("clock_skew",{field:name,age});
  if(!Number.isFinite(ttl)||ttl<0||age>ttl)return reject("stale_required_field",{field:name,age,ttl});
 }
 const odds=input.fields.odds.value;
 if(typeof odds!=="number"||!Number.isFinite(odds)||odds<=1)return reject("invalid_odds");
 if(odds<(policy.oddsFloor??2.6))return reject("odds_below_floor",{odds,floor:policy.oddsFloor??2.6});
 if(input.provenance?.isFallback===true)return reject("fallback_model_forbidden");
 if(!validateProvenance(input.provenance))return reject("missing_provenance");
 if(policy.requireCalibratedModel&&input.provenance.calibrationStatus!=="calibrated")return reject("model_not_calibrated");
 if(input.provenance.sampleSize<policy.minSampleSize||input.provenance.windowCoverage<(policy.minWindowCoverage??0))return reject("insufficient_sample");
 if(!validateLeagueProfile(input.leagueProfile))return reject("league_coverage_insufficient",{field:"leagueProfile"});
 const coverage=input.leagueProfile.coverageByFamily[input.marketFamily];
 if(!coverage||coverage.tier==="DISABLED"||coverage.status!=="calibrated")return reject("league_family_disabled",{marketFamily:input.marketFamily,coverage});
 if(coverage.sampleSize<policy.minSampleSize)return reject("league_coverage_insufficient",{sampleSize:coverage.sampleSize});
 if(policy.enabled!==true||policy.mode!=="SHADOW"||policy.publicAlertsEnabled!==false)return reject("missing_required_field",{field:"safe_shadow_policy"});
 return {accepted:true,reasons:[],reason:"shadow_candidate",details:{marketFamily:input.marketFamily}};
}
module.exports={gateDecision,evaluateBudget};
