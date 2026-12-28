import {getRanks} from './ranks.mjs';

// The application supports the measured Korean question exclusively.
// Keep projections for the rank picker, never citations or answer text.
function minimal(p) {
  const {source,schema,source_url,question_slug,week,methodology_version}=p;
  const {ok,empty,failed,models,history_model_points,history_aggregate_points,ignored_points}=p.stats;
  const stats={ok,empty,failed,models,history_model_points,history_aggregate_points,ignored_points};
  const {method,scope,weeks,model_cells,points}=p.score_check??{};
  const score_check=p.score_check?{method,scope,weeks,model_cells,points}:null;
  const candidates=p.candidates.map(c=>{
    const {slug,name,mentions,mentions_4w,trials_4w,rank,calculated_rank,calculated_score}=c;
    const item={slug,name,mentions,mentions_4w,trials_4w,rank,calculated_rank,calculated_score};
    if (rank!=null) item.history=c.history.filter(r=>r.week===week).map(r=>({week:r.week,rank:r.rank}));
    return item;
  });
  return {source,schema,source_url,question_slug,week,methodology_version,stats,score_check,candidates,
    upstream_stale_at:p.upstream_stale_at?.length?['stale']:[]};
}
function weekStartKst(ms) {
  const d=new Date(ms+9*3600000);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-d.getUTCDay())-9*3600000;
}
function weekLabel(start) {return new Date(start+9*3600000).toISOString().slice(0,10)}

// GenRank v2. A model's position and a question's aggregate position are distinct.
const SLUG = 'free-photo-editing-programs-ko';
const CACHE_SCHEMA = 'DG-100';
const SOURCE = 'https://www.genrank.com/ko-kr/q/' + SLUG;
const BASE = 'https://www.genrank.com/api/v2/questions/' + SLUG;
const txt = (x,n=400) => String(x ?? '').slice(0,n);
const validId = v => typeof v==='string' && !!v.trim() && v.length<=160;
const positive = n => Number.isSafeInteger(n) && n>0;
function sunday(s) {
  if (typeof s!=='string'||!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isFinite(d.valueOf()) && d.getUTCDay()===0 && d.toISOString().slice(0,10)===s;
}
const requireField = ok => { if(!ok) throw Error('SCHEMA'); };
const cellKey=(entity,model)=>JSON.stringify([entity,model]);
// Unlike the optional ten-entity score check, mention coverage is used to
// schedule new experiments. Check this invariant before any score fallback,
// even when only one entity/model pair has a full history.
function checkWindow(r,h,entities,models,answered,cells){
  if(!r.cells_4w)return;
  const byPair=new Map();
  for(const p of h.points){
    if(!models.has(p?.model_id)||!sunday(p.week_start)||p.week_start<r.cells_4w.from_week||
       p.week_start>r.week_start||typeof p.mentioned!=='boolean')continue;
    const c=entities.get(p.entity_id);
    if(!c)continue;
    const key=cellKey(c.id,p.model_id);
    const cell=cells.get(key);
    // Sparse all-zero cells may be absent. They may not hide an observed mention.
    requireField(cell||!p.mentioned);
    if(!cell)continue;
    if(!byPair.has(key))byPair.set(key,new Map());
    const dates=byPair.get(key);
    const prior=dates.get(p.week_start);
    requireField(!prior||prior.mentioned===p.mentioned);
    if(!prior||!positive(prior.rank))dates.set(p.week_start,p);
  }
  for(const [key,dates] of byPair){
    const cell=cells.get(key);
    const points=[...dates.values()], mentions=points.filter(p=>p.mentioned);
    if(answered.has(cell.model_id)){
      const latest=dates.get(r.week_start);
      const current=entities.get(cell.entity_id).ranks_by_model.find(x=>x.model_id===cell.model_id);
      if(latest){
        requireField(latest.mentioned===!!current);
        if(dates.size===4&&positive(latest.rank)&&positive(current?.rank))
          requireField(latest.rank===current.rank);
      }else if(current)mentions.push(current);
    }
    // Missing weeks are unknown, not implicit zeros. With four distinct
    // Sundays these bounds collapse to exact equality, regardless of rank data.
    const known=dates.size+Number(answered.has(cell.model_id)&&!dates.has(r.week_start));
    requireField(mentions.length<=cell.mentions&&cell.mentions<=mentions.length+4-known);
    if(dates.size===4&&mentions.length&&mentions.every(p=>positive(p.rank))&&Number.isFinite(cell.mean_rank)){
      const mean=mentions.reduce((sum,p)=>sum+p.rank,0)/mentions.length;
      requireField(Math.abs(mean-cell.mean_rank)<=0.005001);
    }
  }
}
// Section 3.2 of https://www.genrank.com/methodology gives the contribution per mention.
// For the weekly Korean v7.3 edition, average across the four weeks. This is a
// calculated check on /history's ten entities. It never fills the raw rank field.
function calculatePanel(r,h,entities,stats) {
  if(String(r.methodology_version)!=='7.3' || r.models.length!==6 || stats.ok!==6 ||
    stats.empty || stats.failed || stats.ignored_points || stats.history_aggregate_points ||
    stats.history_model_points!==240 || h.points.length!==240 || h.entities?.length!==10 ||
    new Set(h.entities.map(e=>e.id)).size!==10 || !r.cells_4w?.cells) return null;
  const weights=new Map(r.models.map(m=>[m.model_id,m.weight]));
  if(r.models.some(m=>!Number.isFinite(m.weight)||m.weight<=0) ||
     Math.abs(r.models.reduce((s,m)=>s+m.weight,0)-1)>1e-8) return null;
  const weeks=Array.from({length:4},(_,i)=>new Date(Date.parse(r.week_start)-i*604800000).toISOString().slice(0,10));
  const rows=[];
  for(const ent of h.entities) {
    const c=entities.get(ent.id);
    if(!c || !c.slug || c.model_history.length!==24) return null;
    let score=0;
    for(const [id,w] of weights) {
      const pts=c.model_history.filter(p=>p.model_id===id);
      const cell=r.cells_4w.cells.find(x=>x.model_id===id && x.entity_id===ent.id);
      const ranks=pts.filter(p=>p.mentioned).map(p=>p.rank);
      const latest=pts.find(p=>p.week===r.week_start);
      const current=c.ranks_by_model.filter(p=>p.model_id===id);
      if(pts.length!==4 || !pts.every(p=>weeks.includes(p.week)) || !latest ||
          cell?.trials!==4 || ranks.length!==cell.mentions || current.length>1 ||
          (current.length===1)!==latest.mentioned || (current[0]?.rank??null)!==latest.rank) return null;
      if(ranks.length && (!Number.isFinite(cell.mean_rank) ||
          Math.abs(ranks.reduce((s,n)=>s+n,0)/ranks.length-cell.mean_rank)>0.005001))return null;
      for(const rank of ranks)score+=25*w/(1+Math.log10(rank));
    }
    rows.push({c,score});
  }
  rows.sort((a,b)=>b.score-a.score);
  if(rows.some((x,i)=>i && Math.abs(rows[i-1].score-x.score)<1e-9))return null;
  rows.forEach(({c,score},i)=>{c.calculated_rank=i+1;c.calculated_score=Number(score.toFixed(8));});
  return {method:'v7.3',scope:'history_top_10',weeks:4,model_cells:60,points:240};
}
function project(r,h) {
  for (const data of [r,h]) requireField(data?.question?.slug===SLUG && data.question.status==='active');
  const week=r.week_start;
  requireField(sunday(week) && week<=new Date(Date.now()+9*3600000).toISOString().slice(0,10));
  requireField([r.entities,r.models,r.responses,h.points].every(Array.isArray));
  const entities = new Map(), slugs = new Map(), models = new Map();
  const stats = {ok:0,empty:0,failed:0,models:r.models.length,history_model_points:0,history_aggregate_points:0,ignored_points:0};
  for (const m of r.models) {
    requireField(validId(m?.model_id) && !models.has(m.model_id));
    models.set(m.model_id,txt(m.name || m.model_id,160));
  }
  const register=(e,canonical)=>{
    requireField(validId(e?.id) && validId(e.name));
    const slug=canonical?e.slug??null:null;
    if(slug!==null) {
      requireField(validId(slug) && (!slugs.has(slug) || slugs.get(slug)===e.id));
      slugs.set(slug,e.id);
    }
    if(entities.has(e.id)) {
      const old=entities.get(e.id);
      requireField(!canonical && (old.slug==null || e.slug==null || old.slug===e.slug));
      return old;
    }
    const c={id:e.id,slug,name:e.name,mentions:0,model_mentions:Object.create(null),ranks_by_model:[],
      history:[],model_history:[],rank:null,source_domains:[],mentions_4w:null,trials_4w:null};
    entities.set(e.id,c); return c;
  };
  for (const e of r.entities) register(e,true);
  // This projection counts one answer per weekly model, not one per row.
  // A repeated model must not stand in for a missing one.
  const answered=new Set();
  for (const row of r.responses) {
    requireField(['ok','empty','failed'].includes(row?.status));
    stats[row.status]++;
    if(row.status!=='ok') continue;
    requireField(row.week_start===week && models.has(row.model_id) && Array.isArray(row.entities)
      && !answered.has(row.model_id));
    answered.add(row.model_id);
    const model=models.get(row.model_id), seen=new Set();
    const domains=(row.citations??[]).filter(x=>typeof x?.domain==='string').map(x=>txt(x.domain,160));
    for(const e of row.entities) {
      if(e?.role!=null && e.role!=='answer') continue;
      const c=register(e,false);
      if(seen.has(e.id)) continue;
      seen.add(e.id);
      c.mentions++;
      c.model_mentions[model]=(c.model_mentions[model]||0)+1;
      c.ranks_by_model.push({model_id:row.model_id,model,rank:positive(e.rank)?e.rank:null});
      c.source_domains=[...new Set([...c.source_domains,...domains])].slice(0,30);
    }
  }
  requireField(stats.ok>0 && entities.size>0 && entities.size<=1000);
  // Sparse cells can omit never-mentioned models. Build the denominator once per model.
  const trials=new Map(), cells=new Map();
  if(r.cells_4w!=null) {
    const w=r.cells_4w;
    requireField(sunday(w.from_week) && sunday(w.to_week) && w.to_week===week &&
      Date.parse(w.to_week)-Date.parse(w.from_week)===21*86400000 && Array.isArray(w.cells));
    for (const cell of w.cells) {
      requireField(validId(cell?.entity_id) && models.has(cell.model_id) &&
        Number.isSafeInteger(cell.trials) && cell.trials<=4 && Number.isSafeInteger(cell.mentions) &&
        cell.mentions>=0 && cell.mentions<=cell.trials);
      const key=cellKey(cell.entity_id,cell.model_id);
      requireField(!cells.has(key)); cells.set(key,cell);
      const c=entities.get(cell.entity_id);
      // An unregistered zero cell adds no evidence or trials. A positive
      // one would silently shrink the denominator of tool-answer pairs.
      if(!c){requireField(cell.mentions===0);continue;}
      if(trials.has(cell.model_id)) requireField(trials.get(cell.model_id)===cell.trials);
      trials.set(cell.model_id,cell.trials);
      if(answered.has(cell.model_id)){
        const present=Number(c.ranks_by_model.some(p=>p.model_id===cell.model_id));
        requireField(cell.trials>=1 && cell.mentions>=present && cell.mentions-present<=cell.trials-1);
      }
      c.mentions_4w=(c.mentions_4w??0)+cell.mentions;
    }
    // Sparse zero-mention cells are fine. Never infer zero for an entity
    // that visibly occurred in this week's corresponding model response.
    for(const c of entities.values())for(const {model_id} of c.ranks_by_model)
      requireField(cells.has(cellKey(c.id,model_id)));
    checkWindow(r,h,entities,models,answered,cells);
    const sum=[...trials.values()].reduce((a,b)=>a+b,0);
    for(const c of entities.values()) if(c.mentions_4w!==null && sum>0) c.trials_4w=sum;
  }
  // Collect only explicit cross-model ranks as question history. Never impute with mean/min.
  const seenPoint=new Map();
  for(const e of h.entities??[]) {
    const c=entities.get(e?.id);
    if(c?.slug && e.slug) requireField(c.slug===e.slug);
    if(slugs.has(e?.slug)) requireField(slugs.get(e.slug)===e.id);
  }
  for(const p of h.points) {
    const c=entities.get(p?.entity_id);
    if(!c || !sunday(p.week_start) || p.week_start>week || typeof p.mentioned!=='boolean' ||
        !(p.model_id===null||validId(p.model_id)) || (p.mentioned&&!positive(p.rank))) {
      stats.ignored_points++; continue;
    }
    const key=JSON.stringify([p.week_start,p.entity_id,p.model_id]);
    const rank=p.mentioned?p.rank:null;
    if(seenPoint.has(key)) {requireField(seenPoint.get(key)===rank);continue;}
    seenPoint.set(key,rank);
    if(p.model_id===null) {
      if(!p.mentioned) continue;
      c.history.push({week:p.week_start,rank}); stats.history_aggregate_points++;
      if(p.week_start===week) c.rank=rank;
    } else {
      c.model_history.push({week:p.week_start,model_id:p.model_id,model:models.get(p.model_id)??p.model_id,mentioned:p.mentioned,rank});
      stats.history_model_points++;
    }
  }
  const candidates=[...entities.values()];
  for(const c of candidates) for(const items of [c.history,c.model_history]) items.sort((a,b)=>a.week.localeCompare(b.week));
  const score_check=calculatePanel(r,h,entities,stats);
  candidates.sort((a,b)=>(a.rank??a.calculated_rank??1e8)-(b.rank??b.calculated_rank??1e8)||b.mentions-a.mentions||a.name.localeCompare(b.name));
  return {source:'GenRank.com',schema:CACHE_SCHEMA,source_url:SOURCE,question_slug:SLUG,week,question:txt(r.question.text),
    methodology_version:txt(r.methodology_version,40),stats,candidates,score_check,warning:'Recommendation visibility is not engineering quality.'};
}

function json(x,status=200){return new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
async function load(env){
 const now=Date.now(), start=weekStartKst(now);
 if(!env.GENRANK_API_KEY)return json({source:'GenRank.com',status:'unconfigured',candidates:[]},503);
 // Fail closed without a durable D1 shared lease. In particular, never call upstream
 // merely because the cache can be bypassed. One hour lease/cooldown caps even repeated
 // failures to at most 48 scheduled upstream calls/day (2 endpoints per acquisition).
 if(!env.DB)return json({source:'GenRank.com',status:'cache_unavailable',candidates:[]},503);
 const TTL=86400000,LEASE=3600000;
 // Inspect decoded values and field names, including legacy rows and stale fallbacks.
 // JSON escaping must not hide whitespace in an authorization value.
 const sensitive=text=>text.includes(env.GENRANK_API_KEY)||/grk_[a-z0-9_-]{10,}|\bBearer\s+\S+/i.test(text);
 const checked=value=>JSON.stringify(value,(key,item)=>{
   if(sensitive(key)||(typeof item==='string'&&sensitive(item)))throw Error('SCHEMA');
   return item;
 });
 const decode=row=>{
   try{
     const p=JSON.parse(row.payload);
     if(p.schema!==CACHE_SCHEMA||p.question_slug!==SLUG||p.source!=='GenRank.com'||!Array.isArray(p.candidates))return null;
     checked(p);
     const cached={...minimal(p),fetched_at:row.fetched_at};
     return cached;
   }catch{return null}
 };
 const get=async()=>env.DB.prepare('SELECT payload,fetched_at,lease_until,last_failure FROM genrank_snapshot WHERE id=1').first();
 const reply=(snap,status)=>{
   const result={...snap,status:snap.upstream_stale_at?.length?'stale':status,age_seconds:Math.max(0,Math.floor((Date.now()-snap.fetched_at)/1000))};
   try{checked(result)}catch{return json({source:'GenRank.com',status:'cache_unavailable',candidates:[]},503)}
   return json(result);
 };
 let row,snap,lease;
 try{row=await get();if(!row)throw Error('uninitialized');snap=decode(row);
 if(snap&&now-snap.fetched_at<TTL&&now>=snap.fetched_at&&snap.fetched_at>=start&&snap.week===weekLabel(start))return reply(snap,'cached');
 lease=crypto.randomUUID();
 // Atomic conditional write prevents other isolates from refreshing the same fixed slug.
 const reserved=await env.DB.prepare(`UPDATE genrank_snapshot SET lease_id=?,lease_until=? WHERE id=1 AND
   (fetched_at<=? OR CASE WHEN json_valid(payload) THEN COALESCE(json_extract(payload,'$.schema'),'') ELSE '' END <> ?)
   AND lease_until<=? AND last_failure<=?`).bind(lease,now+LEASE,Math.max(now-TTL,start-1),CACHE_SCHEMA,now,now-LEASE).run();
 if(reserved.meta.changes!==1)return snap?reply(snap,'stale'):json({source:'GenRank.com',status:'refresh_in_progress',candidates:[]},503);
 }catch{return snap?reply(snap,'stale'):json({source:'GenRank.com',status:'cache_unavailable',candidates:[]},503)}
 try{
 const upstream_stale_at=[];const fetchFixed=async route=>{
   const res=await (env.readGenRank??fetch)(BASE+route,{headers:{Authorization:'Bearer '+env.GENRANK_API_KEY,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
   if(res.status!==200)throw Error('HTTP_'+res.status);
   const stale=res.headers.get('X-GenRank-Stale');if(stale)upstream_stale_at.push({route,computed_at:txt(stale,80)});
   const len=Number(res.headers.get('content-length')||0);if(len>8*1024*1024)throw Error('SCHEMA');
   const reader=res.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
   let body='',size=0;
   while(true){
     const {done,value}=await reader.read();
     if(done)break;
     size+=value.length;
     if(size>8*1024*1024){await reader.cancel(); throw Error('SCHEMA');}
     body+=decoder.decode(value,{stream:true});
   }
   const data=JSON.parse(body+decoder.decode());
   return data;
 };
 const r=await fetchFixed('/results?language=ko'),h=await fetchFixed('/history?language=ko&weeks=4');
 const full=project(r,h),fetched_at=Date.now();
 checked(full);
 if(upstream_stale_at.length)throw Error('SCHEMA');
 const p=minimal(full);
 if(!getRanks({...p,status:'live',fetched_at,age_seconds:0},fetched_at).ok)throw Error('SCHEMA');
 const payload=checked(p);
 const updated=await env.DB.prepare('UPDATE genrank_snapshot SET payload=?,fetched_at=?,lease_until=0,lease_id=NULL,last_failure=0 WHERE id=1 AND lease_id=?').bind(payload,fetched_at,lease).run();
 if(updated.meta.changes!==1)throw Error('lost lease');
 return reply({...p,fetched_at},'live');
 }catch(err){
 const error_code=/^HTTP_[0-9]{3}$/.test(err?.message)?err.message:
   (err instanceof SyntaxError||err?.message==='SCHEMA'?'SCHEMA':'NETWORK');
 try{await env.DB.prepare('UPDATE genrank_snapshot SET last_failure=?,lease_until=0,lease_id=NULL WHERE id=1 AND lease_id=?').bind(Date.now(),lease).run()}catch{}
 return snap?reply({...snap,error_code},'stale'):json({source:'GenRank.com',error_code,status:'upstream_unavailable',candidates:[]},502);
 }
}
// Deployment origin is set by the operator, never derived from request headers.
function canonical(value){
  try{
    const u=new URL(value);
    if(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/'&&
       /^[a-z0-9.-]+$/i.test(u.hostname)&&!u.hostname.endsWith('.invalid'))return u.origin+'/';
  }catch{}
  return null;
}
async function asset(request,env){
  if(!env.ASSETS)return new Response('Assets unavailable',{status:503});
  const file=await env.ASSETS.fetch(request);
  if(file.status!==200||!file.headers.get('content-type')?.toLowerCase().startsWith('text/html'))return file;
  const h=new Headers(file.headers);
  h.set('X-Content-Type-Options','nosniff');
  h.set('X-Frame-Options','DENY');
  h.set('Referrer-Policy','strict-origin-when-cross-origin');
  h.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
  for(const name of ['content-length','etag','content-encoding','last-modified'])h.delete(name);
  h.set('Cache-Control','no-cache');
  const site=canonical(env.SITE_URL);
  const body=request.method==='HEAD'?null:await file.text();
  return new Response(site&&body?body.replaceAll('https://defectguard.invalid/',site):body,{headers:h});
}
export default {async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/api/genrank'){
    if(request.method!=='GET')return new Response('GET only',{status:405,headers:{Allow:'GET'}});
    if(url.search)return new Response('Not found',{status:404});
    return load(env);
  }
  if(url.pathname.startsWith('/api/'))return new Response('Not found',{status:404});
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('GET or HEAD only',{status:405,headers:{Allow:'GET, HEAD'}});
  return asset(request,env);
}};
