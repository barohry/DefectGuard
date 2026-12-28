import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {getRanks} from './ranks.mjs';
import {decide,initial,metrics,paired,checklist} from './engine.mjs';
import {render} from './render.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url),'utf8');
const db=Object.fromEntries(['edition','measurements','observations','examples'].map(k=>[k,JSON.parse(read(k+'.json'))]));
db.measure=db.measurements;db.obs=db.observations;
const rank=getRanks(db.edition,Date.parse('2026-12-28'));
const keys=Object.keys(db.measure.tools).filter(k=>k!=='original');
const expected=['캔바-canva','darktable-2','rawtherapee-2'];
const choose=s=>decide(rank,db.measure,{...initial,...s});
assert.deepEqual([3,5,10].map(scope=>choose({scope}).winner),expected);
assert.equal(choose({goal:'rmse'}).winner,'photopea-2');
assert.equal(choose({goal:'boundary_mae'}).winner,expected[2]);
assert.deepEqual(paired(db.obs,'PNG','photopea-2',expected[2]),{wins:78,ties:7,losses:6,recovered:[1,114],lost:[]});
assert.equal(keys.length,5);
assert.deepEqual(db.measure.tools['캔바-canva'].PNG.miss_ids,db.measure.tools['photopea-2'].PNG.miss_ids);
assert.equal(choose({scope:3,excluded:['캔바-canva']}).winner,'photopea-2');
assert.ok(render(rank,db,{...initial,scope:3}).includes('같은 6장'));
let tested=0;
for(const localOnly of [false,true])for(const input of ['small','original'])for(const codec of ['PNG','JPEG-30'])for(const goal of Object.keys(metrics))for(const scope of [3,5,10])for(let i=0;i<(1<<keys.length);i++){
 const excluded=keys.filter((k,j)=>i&(1<<j));
 const state={...initial,localOnly,input,codec,scope,goal,excluded};
 const allowed=rank.rows.slice(0,scope).filter(r=>!excluded.includes(r.slug)&&(!localOnly||!['photopea-2','캔바-canva'].includes(r.slug))&&db.measure.tools[r.slug]?.[codec].demo_pass);
 for(const {slug:focus} of rank.rows){
   const s={...state,focus};const result=choose(s);tested++;
   assert.equal(result.chosen.slug,focus);assert.equal(result.candidates.length,scope);
   if(codec==='JPEG-30'){assert.equal(result.winner,null);assert.equal(result.reason,'compression')}
   else if(input==='original'){assert.equal(result.winner,'original');assert.equal(result.reason,'keep')}
   else if(allowed.length===0){assert.equal(result.winner,null);assert.equal(result.reason,'none')}
   else{
     assert.ok(allowed.some(r=>r.slug===result.winner));assert.notEqual(result.winner,'gimp-2');
     const vals=allowed.map(r=>db.measure.tools[r.slug][codec][goal]);
     assert.equal(result.recommendation[codec][goal],goal==='recall'?Math.max(...vals):Math.min(...vals));
   }
   assert.ok(result.benchmark!==result.comparison);
 }
 const ui=render(rank,db,state);
 assert.ok(!ui.includes('undefined'));
 const publicWinner=['photopea-2','캔바-canva'].includes(choose(state).winner);
 assert.equal(ui.includes('class="why web-alert"'),publicWinner);
 assert.equal(ui.includes('class="local-lock"'),localOnly);
 if(localOnly)assert.ok(!publicWinner);
 const lines=checklist(rank,db.measure,state,choose(state));
 assert.ok(lines.includes('출처 GenRank.com')&&lines.includes(rank.week)&&lines.includes('현장 판정 보류'));
}
// Sensitivity only. Drop each of the 125 cases from every method and recalculate the gate.
// 0 and 1 false alarms are the only counts in this PNG cohort.
function emptyUpper(fp,n){
 assert.ok(fp===0||fp===1);
 if(!fp)return 1-Math.pow(.05,1/n);
 let lo=0,hi=1;for(let j=0;j<60;j++){
   const p=(lo+hi)/2,q=1-p;if(q**n+n*p*q**(n-1)>.05)lo=p;else hi=p;
 }return hi
}
const changes=[];
for(let i=0;i<125;i++){
 const evidence=structuredClone(db.measure);
 for(const k of keys){
  const rows=db.obs.PNG[k].filter((_,j)=>i!==j),positive=rows.filter(v=>v[0]!==null),empty=rows.filter(v=>v[0]===null);
  const t=evidence.tools[k].PNG;
  const positiveMean=idx=>positive.reduce((s,r)=>s+r[idx],0)/positive.length;
  t.recall=positiveMean(0);t.iou=positiveMean(1);
  const fp=empty.filter(v=>v[2]).length;
  t.demo_pass=t.recall>=.85&&t.iou>=.65&&fp/empty.length<=.1&&emptyUpper(fp,empty.length)<=.1;
 }
 for(const scope of [3,5,10]){
  const k=decide(rank,evidence,{...initial,scope}).winner;
  if(k!==choose({scope}).winner)changes.push([i+1,scope,k])
 }
}
assert.deepEqual(changes,[[103,3,'gimp-2']]);
assert.deepEqual([3,5,10].map(scope=>choose({scope,localOnly:true}).winner),[null,'darktable-2','rawtherapee-2']);
console.log('PASS 375 leave-one-out comparisons; only case 103 changes top three. Personal-file mode suppresses external recommendations.');
assert.throws(()=>decide({ok:false},db.measure,initial));
assert.throws(()=>choose({scope:20}));
const fresh=structuredClone(rank);
fresh.rows[8].rank=3;fresh.rows[2].rank=9;
fresh.rows.sort((a,b)=>(a.rank??99)-(b.rank??99));
assert.equal(decide(fresh,db.measure,{...initial,scope:3}).winner,'rawtherapee-2');
const newRank=structuredClone(rank);
newRank.rows[0].slug='never-seen';
const html=render(newRank,db,initial,'web');
assert.ok(!html.includes('href="/tools/never-seen/')&&html.includes('data-view="never-seen"'));
for(const row of rank.rows.slice(0,10)){
 const html=read('public/tools/'+row.slug+'/index.html');
 assert.ok(html.includes('data-focus="'+row.slug+'"')&&html.includes('name="description"')&&html.includes('property="og:image"'));
 assert.ok(html.includes('출처 GenRank.com')&&html.includes('2026-12-27')&&!html.includes('noindex'));
}
console.log('PASS',tested,'combinations of settings × inspected tool, changed ranks, 10 source pages, paired counts, abstentions and settings export.');
