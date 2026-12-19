const test = require('node:test');
const assert = require('node:assert/strict');
const freshness = require('./live-metric-freshness');
const row=(home,away)=>({teams:[{team:'Home FC',homeAway:'home',shotsOnTarget:home},{team:'Away FC',homeAway:'away',shotsOnTarget:away}]});

test('timestamps each measured team metric independently',()=>{
 const now=1000000,attached=freshness.attach(row(3,2),null,now);
 assert.equal(attached._goalMatrixMetricObservedAt[0].metrics.shotsOnTarget,now);
 assert.equal(attached._goalMatrixMetricObservedAt[1].metrics.shotsOnTarget,now);
 assert.equal(freshness.isFreshForAllTeams(attached,'shotsOnTarget',now,120000),true);
});

test('keeps the previous field timestamp when a partial refresh omits that field',()=>{
 const first=freshness.attach(row(3,2),null,1000000);
 const partial={teams:[{team:'Home FC',homeAway:'home',shotsOnTarget:4},{team:'Away FC',homeAway:'away'}]};
 const next=freshness.attach(partial,first,1060000);
 assert.equal(next._goalMatrixMetricObservedAt[0].metrics.shotsOnTarget,1060000);
 assert.equal(next._goalMatrixMetricObservedAt[1].metrics.shotsOnTarget,1000000);
 const withOldValue={...next,teams:[partial.teams[0],{...partial.teams[1],shotsOnTarget:2}]};
 assert.equal(freshness.isFreshForAllTeams(withOldValue,'shotsOnTarget',1120000,120000),true);
 assert.equal(freshness.isFreshForAllTeams(withOldValue,'shotsOnTarget',1120001,120000),false);
});

test('matches previous observations by team identity when provider order changes',()=>{
 const first=freshness.attach(row(3,2),null,1000000);
 const reversed={teams:[{team:'Away FC',homeAway:'away'},{team:'Home FC',homeAway:'home',shotsOnTarget:4}]};
 const next=freshness.attach(reversed,first,1050000);
 assert.equal(next._goalMatrixMetricObservedAt[0].metrics.shotsOnTarget,1000000);
 assert.equal(next._goalMatrixMetricObservedAt[1].metrics.shotsOnTarget,1050000);
});

test('does not treat missing or invalid values as measured zeros',()=>{
 const first=freshness.attach({teams:[{team:'Home FC',shotsOnTarget:0},{team:'Away FC',shotsOnTarget:null}]},null,1000000);
 assert.equal(first._goalMatrixMetricObservedAt[0].metrics.shotsOnTarget,1000000);
 assert.equal(first._goalMatrixMetricObservedAt[1].metrics.shotsOnTarget,null);
 assert.equal(freshness.isFreshForAllTeams(first,'shotsOnTarget',1000000,120000),false);
});