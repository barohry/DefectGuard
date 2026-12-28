import {verifyHTML} from './verify.mjs';
import {diagnosisHTML} from './diagnosis.mjs';
// Static first view, including the real result for every question/tool route.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {render} from './render.mjs';
import {initial,decide,paired} from './engine.mjs';
import {getRanks} from './ranks.mjs';
const here=n=>fileURLToPath(new URL(n,import.meta.url));
const read=n=>readFileSync(here(n),'utf8');
const write=(n,data)=>{
  if(process.argv.includes('--check')) assert.ok(readFileSync(here(n)).equals(Buffer.from(data)),n+' stale');
  else {mkdirSync(dirname(here(n)),{recursive:true});writeFileSync(here(n),data)}
};
const sha=b=>createHash('sha256').update(b).digest('hex');
// Pin the exact bytes used for publication. No unchecked second read.
const fingerprints={
 'validation.json':'27ee0dfb31a54086996b34f485922dbe49a4bc90a673e46954642c77ff2deccc',
 'edition.json':'947b3877c431def3bd1b4476bfc14f1e818904b31ec33ccbe1eedf755d4065f0',
 'resize.pp3':'b3d8df6395a7dea4f4fd17b09855164c60930ba80e6b6c087e5abebc78badff7',
 'measurements.json':'8b2636e325abd276cf2bf57b3d2655939d12dcfb17dd791f3f6b32436715b911',
 'observations.json':'db6963322b6c15baf7920fdc2df3a91f36a2e0b48ff0cc698a2305de13566153',
 'examples.json':'e8cd9c5e2296a2b7cd37ba55df8c2d3ad56b478ef4ab24836280177fced951bf'
};
// Reject extra keys at every depth, even if someone renews the digest.
// Never include rejected keys, values or input excerpts in build logs.
const sensitive=/(?:bearer\s+\S+|(?:authorization|cookie|(?:access|refresh)[_-]?token|(?:x[-_])?api[-_]?key)\s*[:=]|grk_|gh[pousr]_|github_pat_|sk-[a-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i;
const fieldType={
 text:v=>{assert.ok(typeof v==='string','edition.json invalid string');assert.ok(!sensitive.test(v),'edition.json secret pattern');return v},
 flag:v=>{assert.ok(typeof v==='boolean','edition.json invalid flag');return v},
 count:v=>{assert.ok(Number.isSafeInteger(v)&&v>=0,'edition.json invalid count');return v},
 rank:v=>v===null?null:fieldType.count(v),
 score:v=>{assert.ok(v===null||Number.isFinite(v),'edition.json invalid score');return v}
};
function project(value,fields){
 assert.ok(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===Object.keys(fields).length,'edition.json unexpected fields');
 return Object.fromEntries(Object.entries(fields).map(([key,validate])=>{
  assert.ok(Object.hasOwn(value,key),'edition.json unexpected fields');
  return [key,validate(value[key])];
 }));
}
function publicEdition(bytes){
 let raw;
 try{raw=JSON.parse(bytes)}catch{throw Error('edition.json invalid JSON')}
 const {text,flag,count,rank,score}=fieldType;
 return project(raw,{
  source:text,question_slug:text,week:text,status:text,comparison:text,comparison_complete:flag,
  score_check:v=>project(v,{scope:text,method:text}),
  stats:v=>project(v,{ok:count,models:count,empty:count,failed:count,history_model_points:count}),
  candidates:rows=>{
   assert.ok(Array.isArray(rows),'edition.json invalid candidates');
   return rows.map(row=>project(row,{name:text,slug:text,mentions:count,mentions_4w:count,trials_4w:count,rank,calculated_rank:rank,calculated_score:score}));
  }
 });
}
function checked(file){
 const bytes=readFileSync(here(file));
 const edition=file==='edition.json'?publicEdition(bytes):null;
 assert.ok(sha(bytes)===fingerprints[file],file+' SHA-256 mismatch');
 return edition??(file==='resize.pp3'?bytes.toString('utf8'):JSON.parse(bytes));
}
const db={validation:checked('validation.json'),profile:checked('resize.pp3'),edition:checked('edition.json'),measure:checked('measurements.json'),examples:checked('examples.json'),obs:checked('observations.json')};
const base=getRanks(db.edition,Date.parse(db.edition.week+'T00:00:00Z'));assert.ok(base.ok);
let rank=base;
if(process.argv.includes('--weekly')){
 const live=JSON.parse(read('.weekly.json'));
 rank=getRanks(live);
 assert.ok(rank.ok&&rank.status==='live'&&rank.ranked>=10&&rank.week>=base.week,'unverified week');
 // Only normalized fields can enter the bundle, never full API responses.
 if(existsSync(here('.prior.json'))){
  try{
   const old=JSON.parse(read('.prior.json'));
   const prev=getRanks(old,old.fetched_at);
   if(prev.ok&&old.status==='live'&&Date.parse(rank.week)-Date.parse(prev.week)===604800000&&!sensitive.test(JSON.stringify(prev.rows)))
    db.previous={week:prev.week,rows:prev.rows};
  }catch{console.warn('Previous snapshot unavailable')}
 }
 db.weekly={week:rank.week,at:live.fetched_at,source:rank.rank_source,rows:rank.rows};
 assert.ok(!sensitive.test(JSON.stringify(db.weekly)));
 rank={...rank,status:'weekly_snapshot'};
}
const modules=['engine','ranks','reliability','render','diagnosis','verify','app'].map(name=>read(name+'.mjs').replace(/^import .*?;[ \t]*\r?$/gm,'').replace(/^export /gm,'')).join('\n');
const js='(()=>{"use strict";\n'+modules+'\nstart('+JSON.stringify(db).replaceAll('<','\\u003c')+',document.body.dataset.mode,document.body.dataset.focus);})();';
new Function(js);
const css=read('app.css')+'\n'+read('diagnosis.css');
const assetVersion='v210';
const url='https://defectguard.invalid/';
const title='DefectGuard 2.1.0 · AI 사진 편집 추천과 실제 SEM 결함 검출 비교';
const icon='<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3"><path d="M2 14V3h11m14 0h11v11M2 26v11h11m14 0h11V26M3 22l9-1 5-9 4 16 5-10 4 3h7"/></svg>';
function page(mode,tool=null,i=0){
 const own=tool?.slug||'auto',name=tool?.name;
 const scope=tool&&tool.rank>10?10:initial.scope;
 const web=mode==='web',start={...initial,scope,focus:rank.rows.some(r=>r.slug===own)?own:'auto'};
 const content=render(rank,db,start,mode);
 const path=tool?'tools/'+encodeURIComponent(own)+'/':'';
 const t=tool?name+'의 AI 추천 순위와 SEM 전처리 실험 · DefectGuard 2.1.0':title;
 const desc=(tool?name+' · '+(tool.rank?tool.rank+'위':'순위 미확인')+' · '+(db.measure.tools[own]?'SEM 비교 자료 있음. ':'SEM 미검증. '):'')+'일반 사진 편집 AI 추천을 공개 SEM 125장으로 검증합니다. 결함과 밝기 보존, 저장 형식에 따라 도구와 작업 순서를 선택하세요.';
 const meta=web?'<link rel="canonical" href="'+url+path+'"><meta property="og:url" content="'+url+path+'"><meta property="og:image" content="'+url+'sample-'+(i%5)+'.png"><meta property="og:image:alt" content="공개 Carinthia-S 전자현미경 기준 영상"><link rel="stylesheet" href="/app-'+assetVersion+'.css">':'<style>'+css+'</style>';
 const status=web?'API 저장본 · '+rank.week+' 측정 주':'GenRank API 고정판 · '+rank.week+' · 자동 갱신 없음 · 링크의 현재 순위와 다를 수 있음';
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="generator" content="DefectGuard 2.1.0"><meta name="theme-color" content="#f8f8f3"><title>'+t+'</title><meta name="description" content="'+desc+'"><meta property="og:type" content="website"><meta property="og:title" content="'+t+'"><meta property="og:description" content="'+desc+'">'+meta+'</head><body data-mode="'+mode+'" data-focus="'+own+'">'+
 '<header><button id="home" title="처음 조건으로 돌아가기">'+icon+'DefectGuard</button><nav><a href="#pair">사례 비교</a><a href="#order">실측 근거</a><button id="saved">조건 불러오기</button><span id="status" role="status">'+status+'</span><button id="reload" hidden>갱신</button></nav></header>'+
 '<noscript>이 문서의 기본 추천과 근거를 읽을 수 있습니다. 조건 변경과 영역 표시는 자바스크립트가 필요합니다.</noscript>'+diagnosisHTML()+'<main id="root">'+content+'</main>'+verifyHTML()+'<footer><p>DefectGuard 2.1.0 · 연구용 시연　<a href="'+rank.source_url+'">출처 GenRank.com · 일반 사진 편집 질문 · '+rank.week+' 기준판</a>　'+(web?'<a href="/">처음 화면</a>':'인터넷 연결 없이 사용하는 고정 실험판')+'</p><p>공개 SEM 원본 및 정답　Kofler &amp; Hasić (2025) <a href="https://zenodo.org/records/16895427">Carinthia-S</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · 축소 후 재확대, 압축 및 검출 영역 시각화</p><p>실험은 같은 125장의 반복 관측입니다. 우측 3열은 채점에서 제외했습니다. 입력 이미지나 개인 파일을 수집하지 않습니다.</p></footer><dialog id="output" aria-labelledby="outtitle"><div class="line"><h2 id="outtitle">작업표</h2><button id="dismiss">닫기</button></div><textarea id="payload" readonly aria-label="저장할 내용"></textarea><p class="fine">파일 저장이 막힌 경우 내용을 복사할 수 있습니다.</p><div class="actions"><a class="cta" id="download" download>파일 저장</a><button id="selectall">전체 선택</button><button id="copypayload">내용 복사</button></div></dialog><div id="spoken" role="status"></div><div id="notice" role="status" hidden></div>'+
 (web?'<script src="/app-'+assetVersion+'.js" defer></script>':'<script>'+js+'</script>')+'</body></html>';
}
write('public/app-'+assetVersion+'.js',js);
write('public/app-'+assetVersion+'.css',css);
write('public/index.html',page('web'));
write('public/robots.txt','User-agent: *\nAllow: /\nDisallow: /api/\n');
const paths=base.rows.slice(0,10).map(t=>rank.rows.find(r=>r.slug===t.slug)||{...t,rank:null});
for(const [i,t] of paths.entries())write('public/tools/'+t.slug+'/index.html',page('web',t,i));
for(const [i,j] of Object.keys(db.examples).entries()) {
 const buf=readFileSync(here('samples/'+j.padStart(3,'0')+'.png'));
 assert.equal(sha(buf),db.examples[j].sha256);write('public/sample-'+i+'.png',buf);
}
write('DefectGuard_Picker_'+assetVersion+'.html',page('offline'));
console.log('Built',assetVersion,'standalone + 11 static pages',decide(rank,db.measure,initial).title,paired(db.obs,'PNG','photopea-2','rawtherapee-2'));
