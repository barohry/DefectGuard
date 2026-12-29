// P0 only. No deployment, no upload of response bodies.
import {mkdirSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {categoryCandidates} from './p0-category.mjs';
const key=process.env.GENRANK_API_KEY;
if(!key)throw Error('missing credential');
let calls=0,week,dir;
function emit(tag,data){
 const line=JSON.stringify(data);
 if(line.includes(key)||/grk_|bearer |::/i.test(line))throw Error('private data');
 console.log('P0-'+tag+' '+line);
}
async function get(path,params={}){
 assert(++calls<=15);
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
 emit('schema',[path,Object.keys(x),...Object.keys(x).filter(k=>Array.isArray(x[k])&&x[k].length).map(k=>[k,Object.keys(x[k][0])])]);
 if(limits[0]==='0')await wait(61000);
 return x;
}
async function audit(){
 await get('runs');emit('week',week);
 const m=await get('models');emit('models',m.models.map(v=>[v.model_id,v.name]));
 const slug='free-photo-editing-programs-ko';
 const x=await get('questions/'+slug+'/results',{week});
 assert(x.week_start===week&&x.question.slug===slug);
 emit('question',[x.question.text,x.question.categories,x.methodology_version]);
 emit('responses',x.responses.map(v=>[v.model_id,v.status,v.entities?.length]));
 const c=await get('categories',{q:'사진 편집'});
 emit('cats',c.categories.slice(0,20).map(v=>[v.key,v.name_ko,v.questions]));
 const cat=c.categories.find(v=>x.question.categories.some(w=>(w.key??w)===v.key))??c.categories.find(v=>/사진 편집/.test(v.name_ko))??(c.categories.length===1?c.categories[0]:null);
 const id=cat?.key??x.question.categories[0]?.key??x.question.categories[0];
 assert(typeof id==='string'&&/^[a-z0-9-]+$/.test(id));
 const prefix='categories/'+id+'/';
 const rank=await get(prefix+'rankings',{week,limit:'50'});
 assert(rank.week_start===week);
 emit('ranks',[rank.methodology_version,rank.rankings.slice(0,12).map(v=>[v.slug,v.name,v.rank,v.previous_rank])]);
 const matrix=await get(prefix+'matrix',{limit:'50'});
 emit('matrix',[matrix.window,matrix.surfaces.length,matrix.rows.length,Object.keys(matrix.rows[0].cells[0]),matrix.rows.slice(0,10).map(v=>[v.slug,v.cells.filter(c=>c.trials>0&&c.mentions>0).length])]);
 const all=[];
 do{
  const q=await get(prefix+'questions',{limit:'200',offset:String(all.length)});
  assert(q.questions.length);
  for(const v of q.questions){all.push(v.slug);emit('q',[v.slug,v.text,v.status])}
  if(all.length>=q.total){assert.equal(new Set(all).size,q.total);break}
 }while(true);
 emit('end',[calls,all.length,id]);
 const eligible=new Set(['gimp-2','photopea-2','photoscape-x-2','스냅시드','캔바-canva']);
 const fallback=categoryCandidates(matrix,week,eligible);
 emit('fallback',fallback);
 assert.equal(categoryCandidates(null,week,eligible).candidates.length,0);
 assert.equal(categoryCandidates({...matrix,rows:[]},week,eligible).candidates.length,0);
 for(const s of all){
  assert(/^[a-z0-9-]+$/.test(s));
  const y=s===slug?x:await get('questions/'+s+'/results',{week});
  assert(y.week_start===week&&y.question.slug===s);
  const ok=y.responses.filter(r=>r.status==='ok');
  const groups=ok.map(r=>new Set(r.entities.map(t=>t.slug)));
  emit('observed',[s,ok.length,[...eligible].map(k=>groups.filter(g=>g.has(k)).length),[...new Set(groups.flatMap(g=>[...g]))].length]);
 }
 emit('finish',calls);
}
audit().catch(e=>{emit('error',[calls,e.name,e.stack?.match(/p0\.mjs:\d+/)?.[0]??null]);process.exitCode=1});
