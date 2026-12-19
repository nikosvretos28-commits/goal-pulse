"use strict";
const {MARKET_FAMILIES,finite}=require("./pregames-260-contracts");
const {undefinedGateReasons}=require("./pregames-260-gates");
function validP(p){return finite(p)&&p>=0&&p<=1}
function distributionOverProbability(distribution,line){
 if(!Array.isArray(distribution)||!distribution.length||!finite(line)||line<0)return null;
 let sum=0,over=0;
 for(let i=0;i<distribution.length;i++){const p=distribution[i];if(!validP(p))return null;sum+=p;if(i>line)over+=p;}
 if(sum<=0||Math.abs(sum-1)>0.02)return null;
 return over/sum;
}
function noVigProbability(oddsSet,selection){
 if(!Array.isArray(oddsSet)||oddsSet.length<2||!oddsSet.some(x=>x.selection===selection)||new Set(oddsSet.map(x=>x.selection)).size!==oddsSet.length)return {available:false,reason:"no_vig_unavailable"};
 const implied=oddsSet.map(x=>1/x.odds);
 if(oddsSet.some(x=>!finite(x.odds)||x.odds<=1))return {available:false,reason:"invalid_odds"};
 const overround=implied.reduce((a,b)=>a+b,0);
 if(!finite(overround)||overround<=1||overround>1.25)return {available:false,reason:"invalid_overround",overround};
 const index=oddsSet.findIndex(x=>x.selection===selection);
 return {available:true,probability:implied[index]/overround,overround};
}
function evaluateBinary({marketFamily,odds,modelProbability,marketProbability=null,minEV=null,minConfidence=null,confidence=null}={}){
 if(!MARKET_FAMILIES.includes(marketFamily))return {accepted:false,reasons:["unsupported_market_family"]};
 if(!finite(odds)||odds<=1)return {accepted:false,reasons:["invalid_odds"]};
 if(!validP(modelProbability))return {accepted:false,reasons:["invalid_probability"]};
 const ev=modelProbability*odds-1,edge=validP(marketProbability)?modelProbability-marketProbability:null,reasons=[];
 if(minEV!==null&&ev<minEV)reasons.push("ev_below_threshold");
 if(minConfidence!==null&&(!finite(confidence)||confidence<minConfidence))reasons.push("confidence_below_threshold");
 return {accepted:reasons.length===0,reasons,modelProbability,marketProbability:validP(marketProbability)?marketProbability:null,edge,ev,confidence:finite(confidence)?confidence:null};
}
function evaluateFamily(input={}){
 const undefinedGates=undefinedGateReasons(input);
 if(undefinedGates.length)return {accepted:false,skipped:true,reasons:undefinedGates};
 const f=input.marketFamily,fields=input.fields||{},odds=fields.odds?.value??input.odds;
 const confidence=input.confidence??fields.confidence?.value;
 if(!MARKET_FAMILIES.includes(f))return {accepted:false,reasons:["unsupported_market_family"]};
 let p=null;
 if(f==="DRAW_1X2"){if(!validP(fields.drawProbability?.value))return {accepted:false,reasons:["invalid_probability"]};p=fields.drawProbability.value;if(input.selection!=="draw")return {accepted:false,reasons:["invalid_settlement_scope"]};}
 if(f==="DC_AND_BTTS"){if(input.probabilityMethod!=="joint_scoreline_or_joint_model"||!validP(fields.jointProbability?.value))return {accepted:false,reasons:["missing_market_probability"]};p=fields.jointProbability.value;}
 if(f==="TOTAL_GOALS"){p=distributionOverProbability(fields.goalDistribution?.value,input.line??fields.line?.value);if(p===null)return {accepted:false,reasons:["invalid_market_line"]};}
 if(f==="CORNERS_OVER"){p=distributionOverProbability(fields.cornerDistribution?.value,input.line??fields.line?.value);if(p===null||!finite(input.line??fields.line?.value)||input.settlementScope!=="full_match")return {accepted:false,reasons:["invalid_market_line"]};}
 if(f==="OUTSIDER_ML"){if(!["home","away"].includes(input.selection))return {accepted:false,reasons:["invalid_settlement_scope"]};p=fields.selectionWinProbability?.value;if(!validP(p))return {accepted:false,reasons:["invalid_probability"]};}
 const nv=input.oddsSet?noVigProbability(input.oddsSet,input.noVigSelection||input.selection):{available:false};
 const result=evaluateBinary({marketFamily:f,odds,modelProbability:p,marketProbability:nv.available?nv.probability:null,minEV:input.minEV,minConfidence:input.minConfidence,confidence});
 return {...result,noVigAvailable:nv.available,noVigReason:nv.reason||null,overround:nv.overround??null};
}
function settleAsianOver({actual,line}={}){
 if(!finite(actual)||!finite(line)||line<=0||Math.abs(line*4-Math.round(line*4))>1e-9)throw new TypeError("actual and quarter-increment line required");
 const halves=line*2;
 if(Number.isInteger(halves)){if(actual>line)return "won";if(actual<line)return "lost";return "push";}
 const low=Math.floor(halves)/2,high=low+0.5;
 const a=actual>low?"won":actual<low?"lost":"push",b=actual>high?"won":actual<high?"lost":"push";
 if(a===b)return a;
 if((a==="won"&&b==="push")||(a==="push"&&b==="won"))return "half_won";
 if((a==="lost"&&b==="push")||(a==="push"&&b==="lost"))return "half_lost";
 return "half_lost";
}
module.exports={evaluateBinary,evaluateFamily,noVigProbability,distributionOverProbability,settleAsianOver};
