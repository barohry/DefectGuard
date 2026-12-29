import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
const read=f=>JSON.parse(readFileSync(new URL('../data/'+f+'.json',import.meta.url)));
export const tasks=read('tasks'),tools=read('tools');
const index=new Map(tools.map(t=>[t.slug,t.id]));
const sunday=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&new Date(s+'T00:00Z').getUTCDay()===0&&new Date(s).toISOString().startsWith(s);
const unique=a=>new Set(a).size===a.length;
const str=x=>typeof x==='string'&&x.trim().length>0;
const goodRank=n=>n===null||(Number.isInteger(n)&&n>0);
export function validate(d){
 assert(index.size===tools.length&&unique(tools.map(t=>t.id)));
 assert(d.schemaVersion===1&&sunday(d.week)&&str(d.methodologyVersion)&&new Date(d.fetchedAt).toISOString()===d.fetchedAt);
 assert(d.questions.length===2&&d.tools.length===tools.length&&unique(d.tools.map(t=>t.id)));
 const ids=new Set(tools.map(t=>t.id));
 for(const t of d.tools)assert(ids.has(t.id)&&goodRank(t.rank)&&goodRank(t.previousRank)&&t.sourceUrl===null);
 for(const [i,q] of d.questions.entries()){
  assert(tasks[i].mappingApproved&&tasks[i].questionSlugs.length===1&&q.slug===tasks[i].questionSlugs[0]&&str(q.text)&&q.sourceUrl==='https://www.genrank.com/ko-kr/q/'+q.slug);
  assert(q.surfaces.length===6&&unique(q.surfaces.map(s=>s.id)));
  for(const s of q.surfaces){
   assert(str(s.id)&&str(s.name)&&['ok','missing'].includes(s.status)&&unique(s.toolIds)&&s.toolIds.every(id=>ids.has(id)));
   assert(s.status==='ok'||s.toolIds.length===0);
  }
 }
 return d;
}
export async function request(path,params,{key,send=fetch,pause=sleep,timeout=20000}){
 assert(str(key));
 const url=new URL('https://www.genrank.com/api/v2/'+path);
 url.search=new URLSearchParams({...params,language:'ko'});
 for(let i=0;i<4;i++){
  let r,delay=1000*2**i;
  try{r=await send(url,{headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(timeout)})}
  catch{if(i===3)throw Error('network');await pause(delay);continue}
  if(r.ok){
   assert(!['1','true','yes'].includes(r.headers.get('X-GenRank-Stale')?.toLowerCase()));
   const raw=await r.text();
   assert(!raw.includes(key)&&!/grk_|bearer\s/i.test(raw));
   return JSON.parse(raw);
  }
  if(i===3||!(r.status===429||r.status>=500))throw Error('HTTP '+r.status);
  const h=r.headers.get('Retry-After');
  if(h)delay=Math.max(delay,/^\d+$/.test(h)?Number(h)*1000:Date.parse(h)-Date.now());
  if(!Number.isFinite(delay)||delay>65000)throw Error('cooldown');
  await pause(delay);
 }
}
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu,'');
export function question(x,week,slug,checks){
 assert(x.week_start===week&&x.question.slug===slug&&str(x.question.text)&&x.models.length===6);
 const rows=new Map(x.responses.map(r=>[r.model_id,r]));
 assert(rows.size===x.responses.length&&x.responses.every(r=>x.models.some(m=>m.model_id===r.model_id)));
 const surfaces=x.models.map(({model_id:id,name})=>{
  const r=rows.get(id);
  if(r)assert(['ok','empty','failed'].includes(r.status));
  if(!r||r.status!=='ok')return {id,name,status:'missing',toolIds:[]};
  assert(r.week_start===week&&str(r.response_text)&&Array.isArray(r.entities)&&r.entities.every(e=>str(e.slug)));
  const toolIds=[...new Set(r.entities.map(e=>index.get(e.slug)).filter(Boolean))].sort();
  const body=norm(r.response_text);
  // Text matches are diagnostic only and never add a tool to a response.
  const pea=tools.find(t=>t.id==='photopea');
  checks.push({week,slug,id,listed:toolIds.includes(pea.id),body:pea.aliases.some(a=>body.includes(norm(a)))});
  return {id,name,status:'ok',toolIds};
 });
 return {slug,text:x.question.text,sourceUrl:'https://www.genrank.com/ko-kr/q/'+slug,surfaces};
}
export async function collect(get){
 const runs=await get('runs',{weeks:'6'});
 const weeks=[...new Set(runs.runs.filter(v=>v.status==='completed'&&v.scope==='national'&&v.language==='ko').map(v=>v.week_start))].sort().reverse().slice(0,4);
 assert(weeks.length===4&&weeks.every((w,i)=>sunday(w)&&Date.parse(weeks[0])-Date.parse(w)===604800000*i));
 const week=weeks[0],rank=await get('categories/software-creative-photo/rankings',{week,limit:'100'});
 assert(rank.week_start===week&&rank.category.key==='software-creative-photo'&&rank.rankings.length&&unique(rank.rankings.map(t=>t.slug)));
 const checks=[],questions=[];
 for(const w of weeks)for(const task of tasks){
  const slug=task.questionSlugs[0],x=await get('questions/'+slug+'/results',{week:w});
  if(w===week)assert(x.methodology_version===rank.methodology_version);
  const q=question(x,w,slug,checks);
  if(w===week){assert(q.surfaces.some(s=>s.status==='ok'));questions.push(q)}
 }
 const snapshot=validate({schemaVersion:1,week,methodologyVersion:rank.methodology_version,fetchedAt:new Date().toISOString(),questions,tools:tools.map(({id,slug})=>{
  const r=rank.rankings.find(t=>t.slug===slug);
  if(r)assert(Number.isInteger(r.rank)&&goodRank(r.previous_rank));
  return {id,rank:r?r.rank:null,previousRank:r?r.previous_rank:null,sourceUrl:null};
 })});
 return {snapshot,checks};
}
export async function refresh(dir,get){
 const last=join(dir,'latest.json');
 try{
  const {snapshot,checks}=await collect(get);
  if(existsSync(last))assert(validate(JSON.parse(readFileSync(last))).week<=snapshot.week);
  mkdirSync(dir,{recursive:true});
  for(const [file,obj] of [[snapshot.week+'.json',snapshot],[snapshot.week+'.audit.json',checks],['latest.json',snapshot]]){
   const f=join(dir,file),tmp=f+'.'+process.pid+'.tmp';
   writeFileSync(tmp,JSON.stringify(obj,null,2)+'\n',{mode:0o600});renameSync(tmp,f);
  }
  return {state:'ready',snapshot,checks};
 }catch{
  try{return {state:'stale',snapshot:validate(JSON.parse(readFileSync(last)))}}catch{return {state:'error',snapshot:null}}
 }
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const key=process.env.GENRANK_API_KEY;
 const r=await refresh('data/genrank',(p,q)=>request(p,q,{key}));
 console.log(r.state,r.snapshot?.week??'no week');
 if(r.state!=='ready')process.exitCode=1;
}
