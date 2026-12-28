import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';
import {getRanks} from './ranks.mjs';

// In-memory release tests. Every upstream request is intercepted.
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const DB={prepare(sql){
  const stmt=db.prepare(sql);let args=[];
  return {bind(...v){args=v;return this},async first(){return stmt.get(...args)??null},
    async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}};
}};
const sentry=crypto.randomUUID(), key=crypto.randomUUID();
const question={slug:'free-photo-editing-programs-ko',status:'active',text:sentry};
const models=Array.from({length:6},(_,i)=>({model_id:'model'+i,name:sentry,weight:1/6}));
const entities=Array.from({length:10},(_,i)=>({id:'e'+i,name:'Fixture '+i,slug:i===0?'photopea-2':'mock-'+i}));
function fixtures(week){
  const date=j=>new Date(Date.parse(week)-j*604800000).toISOString().slice(0,10);
  const responses=models.map(({model_id})=>({status:'ok',model_id,week_start:week,
    citations:[{domain:sentry}],entities:entities.map((e,i)=>({...e,rank:i+1}))}));
  const cells=models.flatMap(({model_id})=>entities.map((e,i)=>({model_id,entity_id:e.id,trials:4,mentions:4,mean_rank:i+1})));
  const points=cells.flatMap(({model_id,entity_id,mean_rank})=>[0,1,2,3].map(j=>({model_id,entity_id,
    week_start:date(j),mentioned:true,rank:mean_rank})));
  return [{question,models,entities,responses,week_start:week,methodology_version:'7.3',
    cells_4w:{cells,from_week:date(3),to_week:week}}, {question,points,entities}];
}
let calls=0,week='2026-12-27',mode='';
const fetchMock=async(url,opts)=>{
  calls++;
  const history=url.endsWith('/history?language=ko&weeks=4');
  assert.equal(url,'https://www.genrank.com/api/v2/questions/'+question.slug+(history?'/history?language=ko&weeks=4':'/results?language=ko'));
  assert.equal(opts.headers.Authorization,'Bearer '+key);
  assert.equal(opts.redirect,'error');
  if(mode==='down')throw Error('fixture offline');
  if(mode==='quota')return new Response(null,{status:429});
  const out=fixtures(week)[history?1:0];
  if(mode==='secret'&&!history)out.question={...question,text:key};
  if(mode==='shape'&&history)out.points.pop();
  return Response.json(out,{headers:mode==='stale'?{'X-GenRank-Stale':'stale'}:{}});
};
const env={GENRANK_API_KEY:key,DB,readGenRank:fetchMock,SITE_URL:'https://example.com/',ASSETS:{async fetch(r){
  if(new URL(r.url).pathname==='/x.svg')return new Response('https://defectguard.invalid/',{headers:{'content-type':'image/svg+xml'}});
  return new Response('<link rel="canonical" href="https://defectguard.invalid/tools/test/">',
    {headers:{'content-type':'text/html; charset=utf-8','etag':'old'}});
}}};
const route=(path='/api/genrank',method='GET',bindings=env)=>worker.fetch(new Request('https://attacker.test'+path,{method}),bindings);
async function get(bindings=env){
  const res=await route('/api/genrank','GET',bindings);
  const raw=await res.text();
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert(!raw.includes(key)&&!raw.includes(sentry));
  return [res.status,JSON.parse(raw)];
}
const initialTime=Date.now,initialFetch=globalThis.fetch;
let now=Date.parse('2027-01-02T23:59:30+09:00');
Date.now=()=>now;globalThis.fetch=()=>{throw Error('Network disabled in test')};
try{
  assert.equal((await route('/api/genrank?override=1')).status,404);
  assert.equal((await route('/api/other')).status,404);
  assert.equal((await route('/api/genrank','POST')).status,405);
  assert.equal((await route('/api/genrank','HEAD')).status,405);
  assert.equal((await route('/','POST')).status,405);
  const html=await route('/tools/test/');
  assert.match(await html.text(),/https:\/\/example\.com\/tools\/test\//);
  assert.equal(html.headers.get('etag'),null);
  assert.equal(html.headers.get('x-frame-options'),'DENY');
  assert.equal((await route('/','HEAD')).body,null);
  assert.equal(await (await route('/x.svg')).text(),'https://defectguard.invalid/');
  assert(!/attacker/.test(await (await route('/','GET',{...env,SITE_URL:'http://attacker.test/'})).text()));
  assert.equal((await get({}))[1].status,'unconfigured');
  assert.equal((await get({GENRANK_API_KEY:key}))[1].status,'cache_unavailable');
  assert.equal(calls,0);
  const burst=await Promise.all(Array.from({length:20},()=>get()));
  assert.equal(calls,2);
  assert.equal(burst.filter(r=>r[1].status==='live').length,1);
  const before=(await get())[1];
  assert.equal(before.status,'cached');
  assert.equal(getRanks(before).rows[0].slug,'photopea-2');
  assert.equal(before.week,week);
  assert.equal(calls,2);
  const payload=()=>db.prepare('SELECT payload FROM genrank_snapshot').get().payload;
  assert(!payload().includes(key)&&!payload().includes(sentry)&&!payload().includes('ranks_by_model'));
  assert.equal(JSON.parse(payload()).schema,'DG-100');
  // Saturday cache 30 seconds old must not delay Sunday measurement.
  now+=30000;week='2027-01-03';
  const sunday=(await get())[1];
  assert.equal(sunday.status,'live');
  assert.equal(sunday.week,week);
  assert.equal(getRanks(sunday).ranked,10);
  assert.equal(calls,4);
  const clean=payload();
  now+=86400000;mode='down';
  const fallback=(await get())[1];
  assert.equal(fallback.status,'stale');
  assert(!getRanks(fallback).ok);
  assert.equal(calls,5);
  await Promise.all(Array.from({length:20},()=>get()));
  assert.equal(calls,5);
  for(const bad of ['quota','secret','stale','shape']){
    now+=3600000;mode=bad;
    const issue=(await get())[1];
    assert.equal(issue.status,'stale');
    assert.equal(issue.error_code,bad==='quota'?'HTTP_429':'SCHEMA');
    assert.equal(payload(),clean);
  }
  mode='';now+=3600000;
  assert.equal((await get())[1].status,'live');
  db.prepare('UPDATE genrank_snapshot SET payload=?').run(JSON.stringify({...JSON.parse(clean),hidden:key}));
  assert.deepEqual((await get())[1].candidates,[]);
  console.log('PASS Worker: private-field removal, two calls/20 concurrent reads, KST rollover, stale and API error cooldown, credentials, assets and canonical origin. Mock only.');
}finally{db.close();Date.now=initialTime;globalThis.fetch=initialFetch}
