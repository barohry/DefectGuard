import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makePlan,toCSV,parseCSV,judge,maxErrors,upper95,vExample} from './verify.mjs';
for(const [k,n,t] of [[0,34,'8.43'],[1,34,'13.21'],[0,33,'8.68'],[60,60,'100.00']])assert.equal((100*upper95(k,n)).toFixed(2),t);
for(const [r,n,c] of [[10,28,-1],[10,29,0],[10,45,0],[10,46,1],[5,58,-1],[5,59,0],[20,13,-1],[20,14,0]])assert.equal(maxErrors(n,r),c);
const p=makePlan('2026-12-27','지난주-후보'),blank=toCSV(p);
const full=blank.trimEnd().split('\r\n').map((s,i)=>i?s.slice(0,-1)+(i>46?'1,1':'0,0'):s).join('\r\n');
const check=judge(full);
assert.deepEqual(check.plan,p);
assert.equal(check.verdict,'계획한 기준 충족');
for(const [label,column] of [['N',3],['D',3],['N',4],['D',4]]){
 const changed=full.split('\r\n').map(s=>{
  const f=s.split(',');
  if(f[2]===label&&+f[1].slice(1)<=2)f[column]^=1;
  return f.join(',');
 }).join('\n');
 const j=judge(changed);
 assert.equal(j.verdict,column===3?'원본부터 재점검':'이 도구 설정 보류');
 const item=j.metrics[+(label==='D')];
 assert.deepEqual([item.added,item.recovered],column===4?[2,0]:[0,2]);
}
for(const bad of [blank,full.replace('N0001','N0002'),full.replace('N0001','N0000'),full.replace('N0001,N','N0001,D'),full.replace(',N,0,0',',N,0,2'),full.replace(',N,0,0',',N,0,=1'),full.replace('|46|46','|47|46'),full.split('\n').slice(0,-1).join('\n'),full.replaceAll('|46|46','|46|47'),full.replace('DG21','DG22'),full.replace('original_alarm','alarm'),full.replace('N0001','N9999'),'x'.repeat(1048577)])assert.throws(()=>parseCSV(bad));
assert.throws(()=>parseCSV(blank),/2행/);
assert.throws(()=>makePlan('2026-12-27','x',5,5,0,1));
assert.throws(()=>makePlan('2026-12-27','x',5,5,1,5001));
const read=n=>JSON.parse(readFileSync(n+'.json'));
const demo=judge(vExample({validation:read('validation'),edition:read('edition')}));
assert.equal(demo.verdict,'원본부터 재점검');
assert.deepEqual(demo.metrics.map(x=>[x.original,x.processed,x.n]),[[1,1,34],[3,4,91]]);
console.log('PASS CSV plans, four endpoint failures, 13 invalid files, confidence limits and 125-case example');
