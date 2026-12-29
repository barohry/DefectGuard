import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validate,tasks} from '../scripts/fetch-genrank.mjs';
import {count} from '../src/lib/verdict.mjs';
const load=n=>JSON.parse(readFileSync('data/genrank/'+n+'.json'));
const s=validate(load('2026-12-27')),audit=load(s.week+'.audit');
assert.equal(audit.length,48);
assert.equal(new Set(audit.map(x=>x.week+x.slug+x.id)).size,48);
assert.equal(audit.filter(x=>x.listed!==x.body).length,1);
assert.deepEqual(tasks.map(t=>t.trialTools.length),[5,5]);
for(const [i,q] of s.questions.entries()){
 const expected=i?[4,0,0,0,6,0,4,6,4]:[4,2,2,2,0,4,0,1,1];
 assert.deepEqual(s.tools.map(t=>count(q,t.id).mentionCount),expected);
 assert.equal(audit.filter(x=>x.slug===q.slug&&x.listed).length,i?24:0);
 assert.equal(audit.filter(x=>x.slug===q.slug&&x.body).length,i?23:0);
}
console.log('PASS 18 counts, 48 checks');
