// P0 only. No deployment, no upload of response bodies.
import {mkdirSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const key=process.env.GENRANK_API_KEY;
if(!key)throw Error('missing credential');
let calls=0,week,dir;
function emit(tag,data){
 const line=JSON.stringify(data);
 if(line.includes(key)||/grk_|bearer |::/i.test(line))throw Error('private data');
 console.log('P0-'+tag+' '+line);
}
async function get(path,params={}){
 assert(++calls<=30);
 const url=new URL('https://www.genrank.com/api/v2/'+path);
 url.search=new URLSearchParams({language:'ko',...params});
 const r=await fetch(url,{redirect:'error',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(25000)});
 const h=r.headers;
 const limits=['X-RateLimit-Remaining','X-Quota-Remaining','X-Quota-Month-Remaining'].map(k=>h.get(k));
 emit('call',[calls,path,r.status,...limits,h.get('X-GenRank-Stale'),new Date().toISOString()]);
 assert(r.ok);
 const raw=await r.text();
 assert(!raw.includes(key)&&!/grk_|Bearer /i.test(raw));
 const x=JSON.parse(raw);
 if(!week){
  week=x.runs.filter(v=>v.status==='completed'&&v.scope==='national'&&v.language==='ko').map(v=>v.week_start).sort().at(-1);
  assert(/^\d{4}-\d\d-\d\d$/.test(week));dir='data/genrank/raw/'+week;
  mkdirSync(dir,{recursive:true,mode:0o700});
 }
 writeFileSync(dir+'/'+calls+'.json',raw,{mode:0o600,flag:'wx'});

 if(limits[0]==='0'&&calls<30)await wait(61000);
 return x;
}
async function audit(){
 const runs=await get('runs',{weeks:'6'});
 const weeks=[...new Set(runs.runs.filter(v=>v.status==='completed'&&v.scope==='national'&&v.language==='ko').map(v=>v.week_start))].sort().reverse().slice(0,4);
 assert.equal(weeks.length,4);
 const ids=new Map();
 for(const [i,w] of weeks.entries()){
  for(const [q,slug] of [['Q3','free-photo-editing-programs-ko'],['Q5','creative-photo-best-general-3']]){
   const x=await get('questions/'+slug+'/results',{week:w});
   assert(x.week_start===w&&x.question.slug===slug);
   const models=x.models.map(m=>m.model_id).sort();
   emit('models',[w,q,models]);
   for(const id of models){
    const row=x.responses.find(r=>r.model_id===id);
    const raw=row?.response_text;
    const ok=row?.status==='ok'&&typeof raw==='string'&&raw.trim().length>0;
    const normalized=ok?raw.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu,''):'';
    const found=['photopea','포토피아','포토피어','포토피','포토페아','포토피에이'].filter(s=>normalized.includes(s));
    const tools=ok?[...new Set(row.entities.map(e=>{
     if(!ids.has(e.slug)){ids.set(e.slug,ids.size);emit('tool',[ids.get(e.slug),e.slug,e.name])}
     return ids.get(e.slug)
    }))]:null;
    emit('row',[i,q,models.indexOf(id),row?.status??null,ok,found,tools]);
   }
  }
 }
 const keys=new Map();
 for(const term of ['배경 제거','누끼','배경 지우','이미지 압축','사진 압축','이미지 변환','사진 변환','이미지 용량','파일 변환','사진 용량']){
  const c=await get('categories',{q:term});
  emit('search',[term,c.total,c.categories.slice(0,12).map(v=>v.key)]);
  for(const v of c.categories)keys.set(v.key,v.name_ko);
 }
 for(const [key,name] of keys){
  if(calls>=30)break;
  const x=await get('categories/'+encodeURIComponent(key)+'/questions',{limit:'200'});
  emit('cat',[key,name,x.total,x.questions.length]);
  for(const v of x.questions)if(/누끼|배경|압축|변환|용량|리사이즈|크기 줄|포맷|webp|png|jpe?g/i.test(v.text))emit('match',[key,v.slug,v.text,v.status]);
 }
 emit('done',[calls,keys.size]);
}
audit().catch(e=>{emit('error',[calls,e.name,e.stack?.match(/p0-questions\.mjs:\d+/)?.[0]??null]);process.exitCode=1});
