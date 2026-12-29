// P0 only. No deployment, no upload of response bodies.
import {mkdirSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const key=process.env.GENRANK_API_KEY;
if(!key)throw Error('missing credential');
let calls=0,week='2026-12-27',dir='data/genrank/raw/'+week;
mkdirSync(dir,{recursive:true,mode:0o700});
function emit(tag,data){
 const line=JSON.stringify(data);
 if(line.includes(key)||/grk_|bearer |::/i.test(line))throw Error('private data');
 console.log('P0-'+tag+' '+line);
}
async function get(path,params={}){
 assert(++calls<=11);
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

 writeFileSync(dir+'/'+calls+'.json',raw,{mode:0o600,flag:'wx'});

 if(limits[0]==='0'&&calls<30)await wait(61000);
 return x;
}

async function audit(){
 const x=await get('questions/free-photo-editing-programs-ko/results',{week});
 for(const r of x.responses){
  const str=r.response_text.normalize('NFKC').toLowerCase();
  emit('cross',[r.model_id,r.entities.some(e=>e.slug==='photopea-2'),str.includes('photopea'),str.includes('포토피아'),[...new Set(str.match(/(?:포토|photo)[가-힣a-z]{1,9}/gu))].slice(0,12)]);
 }
 const keys=new Map();
 for(const q of ['배경','압축','변환','이미지']){
  const c=await get('categories',{q});
  emit('search',[q,c.total,c.categories.slice(0,30).map(v=>v.key)]);
  for(const v of c.categories)keys.set(v.key,v.name_ko);
 }
 const priority=([k,n])=>/이미지|편집|파일|사진|변환|그래픽|디자인|압축|image|photo|convert|graphic|design|utility/.test(k+n)?0:1;
 for(const [key,name] of [...keys].sort((a,b)=>priority(a)-priority(b))){
  if(calls>=11)break;
  if(key==='software-creative-photo')continue;
  const x=await get('categories/'+encodeURIComponent(key)+'/questions',{limit:'200'});
  emit('cat',[key,name,x.total,x.questions.length]);
  for(const v of x.questions)if(/누끼|배경|압축|변환|용량|리사이즈|크기 줄|포맷|webp|png|jpe?g/i.test(v.text))emit('match',[key,v.slug,v.text,v.status]);
 }
 emit('done',[calls,keys.size]);
}
audit().catch(e=>{emit('error',[calls,e.name]);process.exitCode=1});
