import test from 'node:test';
import assert from 'node:assert/strict';
import * as v from '../src/lib/verdict.mjs';
import {request,question,validate,tasks,refresh,tools} from '../scripts/fetch-genrank.mjs';
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs';

import {join} from 'node:path';
const data=validate(JSON.parse(readFileSync('data/genrank/latest.json')));
const [batch,dark]=tasks;
const b={metric:'batch',images:10,maxSeconds:300},d={direction:'lower',metric:'deltaE2000',pass:{value:.5},maxSeconds:300,methods:['auto','brightness','exposure'],similarWithin:1};
const good={status:'done',completed:10,specOK:10,lightOK:10,clipOK:10,matchingOK:true,seconds:300,sameSettings:true,taskId:batch.id,toolId:'photopea'};
const pass=[good],fail=[{...good,seconds:301}],unsupported=[{status:'unsupported'}],pending=[{status:'pending'}];
const call=(m,trials,exception=false,n=6)=>v.getVerdict({mentionCount:m,availableSurfaces:n,trials,criterion:b,exception})?.code;
test('complete verdict table',()=>{
 for(const [m,expected] of [[0,['OUTSIDE',undefined,undefined,undefined]],[2,['HIDDEN','LOW','LOW','HOLD']],[3,['MATCH','RECHECK','RECHECK','HOLD']]]){
  assert.deepEqual([pass,fail,unsupported,pending].map(t=>call(m,t)),expected);
 }
 for(const [m,n] of [[0,3],[7,6],[-1,6],[1,7],[null,6],[1,null]])assert.equal(call(m,pass,false,n),undefined);
 assert.equal(call(1,pass,false,4),'HIDDEN');
 assert.deepEqual([pass,fail,unsupported,pending].map(t=>call(0,t,true)),['OUTSIDE','OUTSIDE_FAIL','OUTSIDE_FAIL','HOLD']);
 assert.equal(v.getVerdict({mentionCount:0,availableSurfaces:6,trials:unsupported,criterion:b,exception:true}).label,'기능 없음');
 for(const x of [{seconds:null},{sameSettings:null},{matchingOK:null},{seconds:-1}])assert.equal(v.outcome([{...good,...x}],b),'untested');
 for(const x of [{completed:9},{specOK:9},{lightOK:9},{sameSettings:false},{clipOK:9},{matchingOK:false}])assert.equal(v.outcome([{...good,...x}],b),'fail');
});
test('two distinct dark images, baseline, missing and similarity',()=>{
 const a={status:'done',metricValue:5,seconds:300,autoAvailable:true,adjustments:1,method:'auto',blind:true,baselineValue:10,imageId:'1'},z={...a,imageId:'2'};
 for(const x of [[a],[a,a],[a,{...z,status:'unknown'}],[a,{...z,imageId:''}],[a,{...z,baselineValue:null}],[a,{...z,metricValue:null}],[a,{...z,metricValue:-1}],unsupported.concat(pending)])assert.equal(v.outcome(x,d),'untested');
 assert.equal(v.outcome([a,z],d),'pass');assert.equal(v.outcome([a,{...z,metricValue:5.01}],d),'fail');
 for(const t of [{method:'unknown'},{seconds:null},{seconds:-1},{autoAvailable:null},{blind:null},{adjustments:null}])assert.equal(v.outcome([a,{...z,...t}],d),'untested');
 for(const t of [{seconds:301},{blind:false},{adjustments:2},{method:'brightness'}])assert.equal(v.outcome([a,{...z,...t}],d),'fail');
 const manual={...z,autoAvailable:false,method:'exposure'};
 assert.deepEqual(v.getVerdict({mentionCount:3,availableSurfaces:6,criterion:d,trials:[a,manual]}).methods,['자동','수동']);
 assert.equal(v.outcome([a,z],{}),'untested');
 assert.equal(v.similar(2,2,b),null);assert.equal(v.similar(2,3,d),'비슷함');for(const a of [[1,3],[null,1],[1,null]])assert.equal(v.similar(...a,d),null);
});
test('single question, exclusions, actual week and missing',()=>{
 const run=(s,t=batch,id='photopea',r=pass)=>v.decide(s,t,id,r,t===batch?b:d);
 assert.equal(run(null),null);assert.equal(run(data,{...batch,mappingApproved:false}),null);
 assert.equal(run(data,{...batch,questionSlugs:[]}),null);assert.equal(run({...data,questions:[]}),null);
 assert.equal(run(data).mentionCount,0);assert.equal(run(data,dark).mentionCount,6);
 assert.equal(run(data).verdict.code,'OUTSIDE');
 assert.equal(run(data,batch,'photopea',fail).verdict.code,'OUTSIDE_FAIL');
 assert.equal(run(data,batch,'darktable').verdict.text,'언급 0곳, 미시험');
 assert.equal(run(data,batch,'lightroom').verdict.text,'판정 보류: 유료 전환 조건으로 미시험');
 assert.equal(run(data,dark,'photopea',[good]).verdict.code,'HOLD');
 assert.equal(run({...data,questions:data.questions.slice(0,1)}).verdict.code,'OUTSIDE');
 const s=structuredClone(data),q=s.questions[0];
 q.surfaces[0].status='missing';assert.equal(run(s).coverage,'6곳 중 5곳 확인');
 q.surfaces[1].status=q.surfaces[2].status='missing';assert.equal(run(s).message,'이번 주 자료 부족');
 q.surfaces[1]=q.surfaces[0];assert.equal(v.count(q,'a'),null);assert.throws(()=>validate(s));
});
test('choice ties, direction, order and insufficient data',()=>{
 const pool=[4,4,2,1,0].map((m,i)=>({id:String(i),rank:i?i:null,hasOutput:true,availableSurfaces:6,mentionCount:m,mean:5-i}));
 const pick=(p,c=d)=>v.choose('week','task',p,c);
 assert.deepEqual(pick(pool).map(r=>r.id).sort(),['0','1','4']);assert.deepEqual(pick(pool),pick([...pool].reverse()));
 pick(pool,{ranking:false});assert.equal(pick(pool.slice(0,2)).length,2);assert.equal(pick(pool.slice(0,1)).length,0);
 assert.equal(v.choose(null,'t',pool,d).length,0);
 for(const t of [{hasOutput:false},{availableSurfaces:3},{mentionCount:null},{mentionCount:-1},{mentionCount:7},{mean:null}])assert.equal(pick(pool.map(x=>({...x,...t}))).length,0);
 pick(pool.map(x=>({...x,rank:null,mean:2})),{direction:'higher'});pick(pool,{direction:'higher'});pick(pool.map(x=>({...x,rank:1,mean:3})));
});
test('network, quota, schema and atomic protection',async()=>{
 const key='temporary-fixture-value';
 const dir=mkdtempSync(join(process.cwd(),'../p1-')),path=join(dir,'latest.json');
 const mock=async()=>{throw Error()};
 assert.equal((await refresh(dir,mock)).state,'error');
 writeFileSync(path,JSON.stringify(data));
 for(const status of [429,503,0,200]){
  let attempts=0;const delays=[];
  const get=()=>request('runs',{},{key,pause:async ms=>delays.push(ms),send:async url=>{
   attempts++;assert.equal(url.searchParams.get('language'),'ko');
   if(!status)throw new DOMException('timeout','TimeoutError');
   return new Response('',{status,headers:{'Retry-After':'2'}});
  }});
  assert.equal((await refresh(dir,get)).state,'stale');assert.equal(attempts,status===200?1:4);
  if(status===429)assert.deepEqual(delays,[2000,2000,4000]);
  assert.equal(readFileSync(path,'utf8'),JSON.stringify(data));
 }
 const week=data.week,models=data.questions[0].surfaces.map(v=>({model_id:v.id,name:v.name}));
 const fixture=(slug)=>({week_start:week,question:{slug,text:'fixture'},models,responses:[{model_id:models[0].model_id,status:'empty'}],methodology_version:'test'});
 assert.equal(question(fixture('a'),week,'a',[]).surfaces.filter(v=>v.status==='missing').length,6);
 const get=async path=>path==='runs'?{runs:['27','20','13','06'].map(i=>({week_start:'2026-12-'+i,status:'completed',scope:'national',language:'ko'}))}:path.startsWith('categories')?{week_start:week,methodology_version:'test',category:{key:'software-creative-photo'},rankings:[{slug:tools[0].slug,rank:1,previous_rank:null}]}:null;
 assert.equal((await refresh(dir,async(p,q)=>p.startsWith('questions')?{...fixture(p.split('/')[1]),week_start:q.week}:get(p))).state,'stale');
 const out=await refresh(dir,async(p,q)=>p.startsWith('questions')?{...fixture(p.split('/')[1]),week_start:q.week,responses:[{model_id:models[0].model_id,status:'ok',response_text:'test',entities:[],week_start:q.week}]}:get(p));
 assert.equal(out.state,'ready');assert.equal(out.snapshot.tools[0].rank,1);
 assert.equal((await refresh(dir,async()=>({runs:[]}))).state,'stale');
});
