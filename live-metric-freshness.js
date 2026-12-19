(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.GoalMatrixMetricFreshness=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const DEFAULT_KEYS=['shotsOnTarget','shotsInBox','shotsOnTargetInsideBox','bigChances','corners','attacks','dangerousAttacks','possession','xG'];
 const aliases={shotsOnTarget:['shotsOnTarget','shots_on_target','shots_on_goal','shotsOnGoal','onTargetShots'],shotsInBox:['shotsInBox','shots_in_box','shotsInsideBox','shots_inside_box','shots_in_penalty_area','total_shots_inside_box'],shotsOnTargetInsideBox:['shotsOnTargetInsideBox','shots_on_target_inside_box'],bigChances:['bigChances','big_chances','big_chance','big_chances_created'],corners:['corners','cornerKicks','corner_kicks'],attacks:['attacks','totalAttacks','total_attacks'],dangerousAttacks:['dangerousAttacks','dangerous_attacks'],possession:['possession','possessionPct','possessionPercentage'],xG:['xG','xg','expectedGoals']};
 const valid=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));
 const read=(team,key)=>{for(const name of (aliases[key]||[key]))if(valid(team?.[name]))return team[name];return null};
 const norm=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b(fc|cf|sc|afc|club|football|soccer)\b/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
 const side=team=>String(team?.homeAway||team?.side||'').toLowerCase();
 function attach(row,previous=null,now=Date.now(),keys=DEFAULT_KEYS){
  if(!row||!Array.isArray(row.teams))return row;
  const oldTeams=Array.isArray(previous?.teams)?previous.teams:[];
  const oldTimes=Array.isArray(previous?._goalMatrixMetricObservedAt)?previous._goalMatrixMetricObservedAt:[];
  const rowTimes=Array.isArray(row._goalMatrixMetricObservedAt)?row._goalMatrixMetricObservedAt:[];
  const observations=row.teams.slice(0,2).map((team,index)=>{
   const identity=norm(team?.team||team?.name||team?.teamName||team?.displayName);
   const teamSide=side(team);
   const oldIndex=oldTeams.findIndex(candidate=>identity&&norm(candidate?.team||candidate?.name||candidate?.teamName||candidate?.displayName)===identity);
   const sideIndex=(teamSide==='home'||teamSide==='away')?oldTeams.findIndex(candidate=>side(candidate)===teamSide):-1;
   const previousIndex=oldIndex>=0?oldIndex:sideIndex>=0?sideIndex:index;
   const prior=oldTimes[previousIndex]?.metrics||{};
   const current=rowTimes[index]?.metrics||{};
   const metrics={};
   for(const key of keys){
    const value=read(team,key);
    const existingTime=Number(current[key]);
    const priorTime=Number(prior[key]);
    metrics[key]=valid(value)
      ? (Number.isFinite(existingTime)&&existingTime>0?existingTime:Number(now))
      : Number.isFinite(existingTime)&&existingTime>0?existingTime
      : Number.isFinite(priorTime)&&priorTime>0?priorTime:null;
   }
   return {team:identity||teamSide||String(index),metrics};
  });
  return {...row,_goalMatrixMetricObservedAt:observations};
 }
 function getAgeMs(row,key,now=Date.now(),teamIndex=null){
  const observations=row?._goalMatrixMetricObservedAt;
  if(!Array.isArray(observations)||!observations.length)return null;
  const selected=teamIndex==null?observations:[observations[teamIndex]];
  const ages=selected.map(item=>Number(item?.metrics?.[key])).filter(at=>Number.isFinite(at)&&at>0).map(at=>Math.max(0,Number(now)-at));
  return ages.length?Math.max(...ages):null;
 }
 function isFreshForAllTeams(row,key,now=Date.now(),maxAgeMs=120000){
  if(!Array.isArray(row?.teams)||row.teams.length<2)return false;
  return row.teams.slice(0,2).every((team,index)=>valid(read(team,key))&&getAgeMs(row,key,now,index)!=null&&getAgeMs(row,key,now,index)<=maxAgeMs);
 }
 return {DEFAULT_KEYS,attach,getAgeMs,isFreshForAllTeams,read};
});