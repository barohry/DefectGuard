import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cohortStats,releaseDecision} from './reliability.mjs';
const read=n=>JSON.parse(readFileSync(n+'.json'));
const v=read('validation'),obs=read('observations').PNG;
assert.deepEqual(v.cohorts[0].data,obs);
const keys=Object.keys(obs);
assert.equal(v.cohorts.length,4);
for(const [i,c] of v.cohorts.entries()){
 assert.deepEqual(Object.keys(c.data).sort(),keys.slice().sort());
 for(const k of keys){
  const a=c.data[k];
  assert.equal(a.length,i===1?42:125);
  for(const [j,[r,u,f]] of a.entries()){
   assert.equal(typeof f,'boolean');
   if(i!==1)assert.equal(r===null,obs[k][j][0]===null);
   if(r===null)assert.equal(u,null);
   else assert.ok(Number.isFinite(r)&&Number.isFinite(u)&&u>=0&&u<=r&&r<=1&&!f);
  }
  const m=cohortStats(a);
  assert.equal(m.n,i===1?37:91);
  assert.equal(m.empty,i===1?5:34);
  assert.equal(m.pass,m.empty===34&&m.recall>=.85&&m.iou>=.65&&m.fp===0);
 }
}
const winner={winner:'rawtherapee-2',title:'RawTherapee'};
assert.equal(cohortStats(v.cohorts[1].data[winner.winner]).recall.toFixed(4),'0.8048');
assert.match(releaseDecision(v,{winner:null}),/보류/);
const changed=structuredClone(v);
for(const row of changed.cohorts[3].data.original)if(row[0]===null)row[2]=true;
assert.match(releaseDecision(changed,winner),/원본 대조군 기준 미달/);
assert.ok(readFileSync('public/index.html','utf8').includes(releaseDecision(v,winner)));
console.log('PASS validation cohorts, control failure and release decision');

import {initial,decide,checklist} from './engine.mjs';
import {getRanks} from './ranks.mjs';
const rank=getRanks(read('edition'),Date.parse('2026-12-28')),m=read('measurements');
assert.match(checklist(rank,m,initial,decide(rank,m,initial),v),/^추천 보류/);
for(const path of ['public/index.html','DefectGuard_Picker_v210.html']){
 const html=readFileSync(path,'utf8');
 assert.match(html,/<h2>추천 보류 · 기존 RawTherapee/);
 assert.match(html,/<summary>추천 보류 · 기존 후보 변화/);
 assert.match(html,/<small>보류 · Canva/);
}
console.log('PASS HOLD labels online, offline, scope, weekly panel and checklist');
