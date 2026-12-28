import {startVerify} from './verify.mjs';
import {releaseDecision} from './reliability.mjs';
import {startDiagnosis} from './diagnosis.mjs';
import {getRanks} from './ranks.mjs';
import {initial,options,decide,checklist} from './engine.mjs';
import {render} from './render.mjs';

export function start(db,mode,focus){
 const $=id=>document.getElementById(id),root=$('root'),status=$('status'),note=$('notice');
 const edition=getRanks(db.edition,Date.parse(db.edition.week+'T00:00:00Z'));
 const weekly=db.weekly;
 let rank=weekly?{...edition,week:weekly.week,status:'weekly_snapshot',rows:weekly.rows,ranked:weekly.rows.filter(r=>r.rank!=null).length,rank_source:weekly.source}:edition;
 let state={...initial,focus},timer,serial=0;
 let privateActive=false;
 if(mode!=='web'||document.body.dataset.refresh==='off')status.textContent='GenRank API 고정판 · '+edition.week+' · 자동 갱신 없음 · 링크의 현재 순위와 다를 수 있음';
 if(weekly){
  const days=(Date.now()-Date.parse(weekly.week+'T00:00:00+09:00'))/86400000;
  status.textContent='GenRank API 주간판 · '+weekly.week+' 측정 주'+(days>=7?' · 이전 주 자료, 새 측정 대기':'');
  if(!rank.rows.some(x=>x.slug===focus))state.focus='auto';
 }
 const refreshVerify=startVerify(db,rank,download);
 const memoryKey='defectguard.picker.v1';
 const hasFocus=f=>f==='auto'||rank.rows.some(r=>r.slug===f);
 const notify=s=>{note.hidden=false;note.textContent=s;clearTimeout(timer);timer=setTimeout(()=>note.hidden=true,4500)};
 const outcome=()=>decide(rank,db.measure,state);
 function paint(){
  const o=outcome(),example=db.examples[state.sample];
  root.querySelectorAll('canvas').forEach((el,i)=>{
   const ctx=el.getContext('2d');ctx.clearRect(0,0,480,480);if(!state.mask)return;
   const a=example.truth,b=example.pred[state.codec][[o.benchmark,o.comparison][i]];
   const data=ctx.createImageData(480,480),pix=data.data;let ia=0,ib=0;
   for(let j=0;j<480*480;j++){
    if(j===a[ia])ia++;if(j===b[ib])ib++;
    const index=(ia%2)*2+ib%2;
    if(index===0)continue;
    pix.set(index===3?[44,241,189,197]:index===2?[255,167,52,210]:[255,64,112,205],j*4);
   }
   ctx.putImageData(data,0,0);
  });
 }
 function update(){
  // Safety is tied to the current file, never derived from a saved preference.
  state.localOnly=privateActive;
  if(!hasFocus(state.focus))state.focus='auto';
  const el=document.activeElement,open=$('toolbox')?.open;
  const focusId=el?.id,attr=el?.dataset||{};
  const same=Array.from(root.querySelectorAll('[id],[data-k],[data-tool],[data-act]')).filter(n=>n.dataset.act===attr.act).indexOf(el);
  root.innerHTML=render(rank,db,state,mode);
  $('toolbox').open=!!open;
  let target=focusId?$(focusId):attr.k?Array.from(root.querySelectorAll('[data-k]')).find(n=>n.dataset.k===attr.k&&n.dataset.v===attr.v):
   attr.tool?Array.from(root.querySelectorAll('[data-tool]')).find(n=>n.dataset.tool===attr.tool):
   attr.act?Array.from(root.querySelectorAll('[data-act]')).filter(n=>n.dataset.act===attr.act)[same]:null;
  target?.focus({preventScroll:true});
  paint();
  const o=outcome();$('spoken').textContent=releaseDecision(db.validation,o)+' · 기존 실험 결과 '+o.title+' · '+state.codec;
 }
 let blobUrl=null;
 function download(mime,kind,ext,text,filename){
  const a=$('download'),dialog=$('output');
  if(blobUrl)URL.revokeObjectURL(blobUrl);
  blobUrl=URL.createObjectURL(new Blob([ext==='pp3'?'':'\uFEFF',text],{type:mime+';charset=utf-8'}));
  a.href=blobUrl;a.download=filename?filename:ext==='pp3'?'resize.pp3':'DefectGuard_'+rank.week+'_'+state.codec+'_'+kind+'.'+ext;
  $('outtitle').textContent=filename?(kind==='plan'?'개인 검증 시험지 · CSV':'개인 검증 결과 · TXT'):ext==='pp3'?'RawTherapee 5.13 · resize.pp3':ext==='txt'?'SEM 처리 작업표':'125장 측정값 · CSV';
  $('payload').value=text;$('copypayload').textContent='내용 복사';
  if(!dialog.open)dialog.showModal();
 }
 $('output').addEventListener('close',()=>{
  if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}
  $('download').removeAttribute('href');$('payload').value='';
 });
 $('dismiss').onclick=()=>$('output').close();
 $('selectall').onclick=()=>{$('payload').focus();$('payload').select()};
 $('copypayload').onclick=async()=>{
  try{await navigator.clipboard.writeText($('payload').value);$('copypayload').textContent='복사 완료'}
  catch{$('selectall').click();$('copypayload').textContent='Ctrl+C로 복사'}
 };
 function txt(){return checklist(rank,db.measure,state,outcome(),db.validation)}
 function csv(){
  const keys=Object.keys(db.measure.tools);
  const ranked=keys.filter(k=>k!=='original');
  const positions=ranked.map(k=>rank.rows.find(r=>r.slug===k)?.rank??'');
  const cohorts=state.codec==='PNG'?db.validation.cohorts.slice(2):[];
  const more=cohorts.flatMap((c,j)=>keys.flatMap(k=>['recall','iou','empty_fp'].map(v=>(j?'refit_':'cross_')+k+'_'+v)));
  const lines=[['case','genrank_week','source_url','rank_source','codec','base_detector','decision',...ranked.map(k=>k+'_genrank_rank'),...keys.flatMap(k=>[k+'_recall',k+'_iou',k+'_empty_fp']),...more]];
  for(let i=0;i<125;i++)lines.push([i+1,rank.week,rank.source_url,rank.rank_source,state.codec,"v0.3",releaseDecision(db.validation,outcome()).startsWith("연구용")?"RESEARCH_ONLY":"HOLD",...positions,...keys.flatMap(k=>db.obs[state.codec][k][i]),...cohorts.flatMap(c=>keys.flatMap(k=>c.data[k][i]))]);
  download('text/csv','paired125','csv',lines.map(r=>r.join(',')).join('\r\n'));
 }
 function restore(){
   try{
    const last=JSON.parse(localStorage.getItem(memoryKey));const old=last.state;
    if(!Object.entries(options).every(([k,v])=>v.includes(old[k]))||!Array.isArray(old.excluded)||!hasFocus(old.focus)||
       !old.excluded.every(s=>Object.hasOwn(db.measure.tools,s)&&s!=='original')||typeof old.mask!=='boolean'||
       typeof (old.localOnly===undefined?false:old.localOnly)!=='boolean')throw Error();
    state=Object.fromEntries(Object.keys(initial).map(k=>[k,old[k]]));state.excluded=[...new Set(state.excluded)];
    update();notify('저장한 조건을 '+rank.week+' 자료로 다시 계산했습니다.');$('choose').scrollIntoView();
   }catch{notify('불러올 수 있는 저장 조건이 없습니다.')}
 }
 root.addEventListener('click',async event=>{
  const btn=event.target.closest('button');if(!btn||btn.disabled)return;
  const {k,v,act,view}=btn.dataset;
  if(k&&Object.hasOwn(options,k)){
    const value=k==='scope'?Number(v):v;
    if(options[k].includes(value)){
     state[k]=value;
     if(k==='codec')state.sample=v==='JPEG-30'?3:1;
     update();
    }
    return;
  }
  if(view&&hasFocus(view)){state.focus=view;update();$('pair')?.scrollIntoView();return}
  if(act==='reset'){state={...initial};update()}
  else if(act==='mask'){state.mask=!state.mask;update()}
  else if(act==='txt')download('text/plain','workflow','txt',txt());
  else if(act==='csv')csv();
  else if(act==='profile'&&outcome().winner==='rawtherapee-2')download('text/plain','resize','pp3',db.profile);
  else if(act==='copy'){
    try{await navigator.clipboard.writeText(txt());notify('작업표를 복사했습니다.')}
    catch{download('text/plain','workflow','txt',txt());notify('작업표를 열었습니다.')}
  }else if(act==='save'){
    try{localStorage.setItem(memoryKey,JSON.stringify({week:rank.week,state}));notify('이 브라우저에 조건을 저장했습니다.')}
    catch{notify('브라우저 저장이 제한되어 있습니다. 작업표 저장을 사용하세요.')}
  }else if(act==='restore')restore();
 });
 root.addEventListener('change',event=>{
  const t=event.target;
  if(t.id==='focus'&&hasFocus(t.value)){state.focus=t.value;update()}
  if(t.id==='sample'&&options.sample.includes(+t.value)){state.sample=+t.value;update()}
  if(t.dataset.tool&&Object.hasOwn(db.measure.tools,t.dataset.tool)){
   state.excluded=t.checked?state.excluded.filter(x=>x!==t.dataset.tool):[...new Set([...state.excluded,t.dataset.tool])];update()
  }
 });
 async function reload(){
   const id=++serial;
   const ctrl=new AbortController(),alarm=setTimeout(()=>ctrl.abort(),12000);
   status.textContent='새 측정 주 확인 중 · '+rank.week+' 자료 표시';$('reload').disabled=true;
   try{
     const res=await fetch('/api/genrank',{cache:'no-store',redirect:'error',credentials:'omit',signal:ctrl.signal});
     if(!res.ok)throw Error('API 응답 지연 또는 연결 오류');
     const data=await res.json();
     if(!['live','cached'].includes(data.status)||!data.candidates?.length)throw Error('응답이 비어 있거나 오래됨');
     const next=getRanks(data);if(!next.ok)throw Error('순위 근거 불충분');
     if(id!==serial)return;
     rank=next;refreshVerify(rank);update();status.textContent=(rank.status==='live'?'API 갱신':'API 캐시')+' · '+rank.week+' 측정 주';
   }catch(err){
     if(id!==serial)return;
     update();
     const why=ctrl.signal.aborted?'응답 시간 초과':['API 응답 지연 또는 연결 오류','응답이 비어 있거나 오래됨','순위 근거 불충분'].includes(err.message)?err.message:'연결 실패';
     status.textContent=why+' · '+rank.week+' 저장본 사용';
   }finally{clearTimeout(alarm);if(id===serial)$('reload').disabled=false}
 }
 $('home').addEventListener('click',()=>{state={...initial};update();window.scrollTo(0,0)});
 $('saved').addEventListener('click',restore);
 startDiagnosis({onPrivacyChange:active=>{
   if(privateActive===active)return;
   privateActive=active;
   if($('output').open)$('output').close();
   if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}
   $('payload').value='';
   update();
 },apply:({input,codec,localOnly})=>{
   if(localOnly!==privateActive)return;
   state.localOnly=localOnly;state.input=input;state.codec=codec;state.sample=codec==='JPEG-30'?3:1;update();
 },example:db.examples[1]});
 paint();
 if(mode==='web'&&document.body.dataset.refresh!=='off'&&['https:','http:'].includes(location.protocol)){
   $('reload').hidden=false;$('reload').addEventListener('click',reload);reload();
   document.addEventListener('visibilitychange',()=>{
     if(!document.hidden&&rank.status!=='verified_snapshot'&&!$('reload').disabled)reload()
   });
 }
}
