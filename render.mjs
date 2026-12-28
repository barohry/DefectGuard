import {robustness,releaseDecision} from './reliability.mjs';
import {auditChoice,initial,metrics,pct,pp,decide,paired,isExternal,unavailable} from './engine.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(3,'0');
const rankText=r=>r?.rank?r.rank+'위':'순위 미확인';
const mark=(rank,short=false)=>'<a class="source" href="'+rank.source_url+'" target="_blank" rel="noopener noreferrer">출처 GenRank.com · '+rank.week+(short?'':' 측정 주')+' ↗</a>';
function caption(n,obs,codec,L,R){
 const a=obs[codec][L][n-1][0],b=obs[codec][R][n-1][0];
 return pad(n)+' · '+(a==null?'빈 주석':a<.5&&b<.5?'둘 다 50% 미만':(a<.5)!==(b<.5)?'누락 판정이 갈림':a===b?'같은 재현율':a>b?'왼쪽이 더 높음':'오른쪽이 더 높음');
}
const methodName={'캔바-canva':'PDF 가져오기 · 요소 복사','photopea-2':'바이큐빅 요청','rawtherapee-2':'Lanczos','gimp-2':'NoHalo','darktable-2':'고품질 확대'};
function tab(key,value,text,active,disabled=false){
 return '<button type="button" data-k="'+key+'" data-v="'+value+'" aria-pressed="'+(active===value)+'"'+(disabled?' disabled':'')+'>'+esc(text)+'</button>';
}
function group(name,buttons){return '<div class="choice"><span>'+name+'</span><div role="group" aria-label="'+name+'">'+buttons.join('')+'</div></div>'}
function opt(k,label,active){return '<option value="'+esc(k)+'"'+(k===active?' selected':'')+'>'+esc(label)+'</option>'}
function figure(k,slot,rank,db,state){
 const {obs,examples,measure}=db,n=state.sample,ref=examples[n],a=obs[state.codec][k][n-1],r=rank.rows.find(x=>x.slug===k);
 const desc=a[0]==null?(a[2]?'오경보 발생':'오경보 없음'):pct(a[0]);
 return '<figure><figcaption><b>'+esc(measure.tools[k].name)+'</b> <small>'+(k==='original'?'기준 영상':'AI '+rankText(r))+'</small></figcaption>'+
 '<div class="scope"><img src="data:image/png;base64,'+ref.background+'" alt="공개 SEM 기준 영상 '+pad(n)+'"><canvas width="480" height="480" data-slot="'+slot+'" aria-label="'+esc(measure.tools[k].name)+' 검출 영역"></canvas></div><div class="cap"><span>'+(a[0]==null?'빈 주석':'재현율')+'</span><b>'+desc+'</b></div></figure>';
}
export function render(rank,db,state,mode='offline'){
 const {measure,obs}=db,{tools}=measure;
 const out=decide(rank,measure,state);
 const {winner,reason,row,chosen,allowed,recommendation:rec,checks,comparison:R,benchmark:L,focusTested}=out;
 const {input,goal,codec,scope,excluded}=state;
 const jpeg=codec==='JPEG-30',keep=input==='original',key=winner?rec[codec]:null;
 const markNow=mark(rank);
 const lead=rank.rows[0];
 const counted=checks.length,total=Object.keys(tools).filter(k=>k!=='original').length;
 const subtitle=goal==='recall'?'평균 재현율이 높은 순':goal==='rmse'?'전체 밝기 오차가 작은 순':'주석 경계의 밝기 오차가 작은 순';
 const topMessage=jpeg?'JPEG 품질 30으로 재압축한 조건을 검사합니다.':keep?'원본의 픽셀을 그대로 보존하는 조건을 우선합니다.':subtitle+'으로 통과 후보를 고릅니다.';
 const range=rank.rows.slice(0,Math.min(10,rank.ranked));
 let finding='';let headline='';
 if(reason==='match'){
  headline=esc(out.title)+' · PNG';
  const base=checks.find(x=>x.slug===lead.slug);
  const diff=base?key.recall-base.item.recall:null;
  const goalInfo=goal==='recall'?'결함 주석 91장에서 평균 재현율 <b>'+pct(key.recall)+'</b>':goal==='rmse'?'원본 대비 전체 밝기 오차 <b>'+key.rmse.toFixed(3)+'</b>': '주석 경계의 밝기 오차 <b>'+key.boundary_mae.toFixed(3)+'</b>';
  finding='<span class="config">일반 편집 '+rankText(row)+'　/　'+methodName[winner]+' · 120 → 480px</span>'+goalInfo+'. '+(base&&winner!==base.slug&&goal==='recall'?'일반 사진 편집 1위 '+esc(lead.name)+' 대비 <b>'+pp(diff)+'</b>. ':'')+'재현율 50% 미만 '+key.misses+'/91장, 빈 주석 오경보 '+key.empty_false_alarm+'/34장.';
  if(winner==='캔바-canva'&&base?.slug==='photopea-2'&&goal==='recall'){
   const pair=measure.paired.PNG[winner+'|'+base.slug];
   if(!pair.lost.length&&!pair.recovered.length)finding+=' 두 설정에서 재현율이 50% 미만인 사례는 같은 '+key.misses+'장입니다.';
  }
 }else if(reason==='control'){headline=out.title;finding='원본 대조군이 검출 기준에 미달해 도구 선택을 보류합니다.';
 }else if(reason==='keep'){
  headline='원본 크기 유지 · PNG';finding='원본 기준 재현율 <b>'+pct(key.recall)+'</b>. 91장 중 '+key.misses+'장만 50% 미만이었습니다. 크기를 줄였다 키우는 과정은 생략하세요.';
 }else if(jpeg){
  headline='JPEG-30 추천 보류';const alarms=Object.entries(tools).filter(([k])=>k!=='original').map(([,t])=>t[codec].empty_false_alarm);
  finding=keep?'원본을 JPEG 품질 30으로 재압축하면 빈 주석 34장 중 <b>'+tools.original[codec].empty_false_alarm+'장</b>에서 오경보가 발생했습니다. 원본은 그대로 두세요.':'JPEG-30은 손실 압축 대조 조건으로만 사용합니다. 실측 '+total+'개 중 '+Object.entries(tools).filter(([k,t])=>k!=='original'&&t[codec].demo_pass).length+'개가 기준을 통과했습니다. PNG를 같은 인코더로 재압축했을 때 빈 주석 34장 중 <b>'+Math.min(...alarms)+'~'+Math.max(...alarms)+'장</b>에서 오경보가 발생했습니다.';
 }else{headline='현재 조건에 맞는 도구 없음';finding='선택 범위 안에서 실측 기준을 충족한 사용 가능 도구가 없습니다. 확인하지 않은 도구의 성능은 추정하지 않습니다.'}
 const hold=db.validation&&!releaseDecision(db.validation,out).startsWith('연구용');
 const prefix=hold?'추천 보류 · ':'';
 if(hold&&winner)headline='추천 보류 · 기존 '+headline;
 const scopeControl=n=>{
  const tag=tab('scope',n,'상위 '+n+'개',scope);
  if(jpeg||keep)return hold?tag.replace('</button>','<small>보류</small></button>'):tag;
  const pick=decide(rank,measure,{...state,scope:n});
  return tag.replace('</button>','<small>'+esc((db.validation&&pick.winner&&!releaseDecision(db.validation,pick).startsWith('연구용')?'보류 · ':'')+(pick.recommendation?.name||'보류'))+'</small></button>');
 };
 const choices=group('받은 파일',[tab('input','small','120px 축소본',input),tab('input','original','480px 원본',input)])+
 group('저장 방식',[tab('codec','PNG','PNG 유지',codec),tab('codec','JPEG-30','JPEG 품질 30',codec)])+
 group('우선 보존',Object.entries(metrics).map(([k,v])=>tab('goal',k,v,goal,jpeg||keep)))+
 group('AI 추천 범위',[3,5,10].map(scopeControl));
 const toolKeys=Object.keys(tools).filter(k=>k!=='original');
 const avail=toolKeys.map(k=>'<label><input type="checkbox" data-tool="'+k+'" '+(!unavailable(state,k)?'checked':'')+(state.localOnly&&isExternal(k)?' disabled':'')+'> '+esc(tools[k].name)+(isExternal(k)?' · 웹':' · 로컬')+'</label>').join('');
 const stats=out.candidates.reduce((a,r)=>a+r.mentions_4w,0),covered=out.measured.reduce((a,r)=>a+r.mentions_4w,0);
 const tooFew=state.scope<10&&input==='small'&&!jpeg;
 const all=tooFew?decide(rank,measure,{...state,scope:10}):null;
 const extra=all?.winner&&all.winner!==winner?'<button class="link" data-k="scope" data-v="10">10위까지 넓히면 '+esc(all.title)+'</button>':'';
 const checklist='<ol>'+out.recipe.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>';
 const benefit=keep?'원본 대조군':out.allowed.length+'개 통과 · '+counted+'개 실측';
 const resultLabel=reason==='match'?'기존 실험에서 선택한 후보':reason==='keep'?'원본 보존 우선':'조건 변경 필요';

 const blocked=checks.find(x=>x.slug==='gimp-2'&&!x.excluded&&!x.item.demo_pass);
 const sensitivity=blocked&&!jpeg&&!keep&&blocked.item.empty_false_alarm===1&&blocked.item.fp_ids[0]===103;
 const caution=sensitivity?'<p class="why">GIMP 재현율 '+pct(blocked.item.recall)+' · 103번에서 오경보 1건. 단측 95% 상한 '+pct(blocked.item.empty_fp_upper95)+'로 10%를 넘었습니다. 빈 주석 34장에서는 0건만 통과합니다.</p>':'';
 const counterfactual=sensitivity&&goal==='recall'&&checks.every(x=>x.excluded||!x.item.demo_pass||x.item.recall<blocked.item.recall)?'<p class="why">103번을 빼면 0/33장으로 기존 실험 1위는 GIMP입니다. 실제 결과에는 103번을 포함했습니다.</p>':'';
 const privacy=state.localOnly?'<p class="local-lock" role="status">개인 파일 보호 중 · 로컬 도구만 후보로 봅니다. 웹 도구는 공개 사례 비교용입니다. 파일 점검을 비우면 제한이 풀립니다.</p>':'';
 const externalAlert=isExternal(winner)?'<p class="why web-alert">웹 도구는 공개 자료로만 시험하세요. 개인·사내 SEM을 외부 사이트에 올리지 마세요.</p>':'';
 const audit='<div class="audit">'+auditChoice(rank,measure,state,out).map(x=>'<p>'+esc(x)+'</p>').join('')+'</div>';
 const validity='<p class="why">웨이퍼·로트 독립성 미확인 · 현장 판정 보류</p>';
 const focusLink='<a class="brandlink" target="_blank" rel="noopener noreferrer" href="https://www.genrank.com/ko-kr/e/'+encodeURIComponent(chosen.slug)+'">'+esc(chosen.name)+' ↗</a>';
 const focusNote=focusTested?(tools[chosen.slug][codec].demo_pass?'집계 기준 통과':'집계 기준 미달')+' · 평균 재현율 '+pct(tools[chosen.slug][codec].recall)+' · 오경보 '+tools[chosen.slug][codec].empty_false_alarm+'/34'+(unavailable(state,chosen.slug)?' · 사용 제외':'')+(!chosen.rank||chosen.rank>scope?' · 추천 범위 밖':''):'미검증 · 선정 대상에서 제외합니다. 실패로 세지 않습니다.';
 const focusSelect='<select id="focus" aria-label="확인할 AI 추천 도구">'+opt('auto','측정 주 1위와 비교',state.focus)+rank.rows.map(x=>opt(x.slug,rankText(x)+'　'+x.name,state.focus)).join('')+'</select>';
 const title=prefix+(state.focus==='auto'?'AI 1위, SEM에서도 1위일까?':esc(chosen.name)+'로 SEM을 확대해도 될까요?');
 const prev=db.previous&&Date.parse(rank.week)-Date.parse(db.previous.week)===604800000?db.previous:null;
 const refWeek=prev?.week||db.edition.week;
 const reference=prev?prev.rows.map(t=>({...t,calculated_rank:t.rank})):db.edition.candidates;
 const reasons=[3,5,10].map(n=>{
  const prior=decide({...rank,rows:reference.map(t=>({...t,rank:t.calculated_rank})).sort((a,b)=>(a.rank??999)-(b.rank??999))},measure,{...state,scope:n});
  const next=decide(rank,measure,{...state,scope:n});
  const label=x=>x.winner?(db.validation&&!releaseDecision(db.validation,x).startsWith('연구용')?'보류 · ':'')+x.recommendation.name:'보류';
  const moved=reference.filter(x=>x.calculated_rank&&x.calculated_rank<=n&&!next.candidates.some(t=>t.slug===x.slug));
  const entered=next.candidates.filter(x=>!reference.some(t=>t.slug===x.slug&&t.calculated_rank&&t.calculated_rank<=n));
  return '<li><b>상위 '+n+'개 · 실측 '+next.measured.length+'/'+next.candidates.length+'</b>　'+esc(label(prior))+' → '+esc(label(next))+' · '+(prior.winner===next.winner?'유지':'변경')+
   (entered.length?' · 진입 '+entered.map(t=>esc(t.name)).join(', '):'')+(moved.length?' · 이탈 '+moved.map(t=>esc(t.name)).join(', '):'')+'</li>';
 }).join('');
 const delta='<details class="weekly"><summary>'+prefix+'기존 후보 변화 확인　'+refWeek+(prev?' 직전 주와 ':' 기준판과 ')+rank.week+' 측정 주 비교</summary><p>현재 선택 조건을 두 순위에 똑같이 적용했습니다. SEM 실험값은 동일합니다. '+(refWeek===rank.week?'같은 측정 주입니다. 새 주의 변화는 아직 알 수 없습니다.':(prev?'직전 주와 비교합니다.':'직전 주 저장본이 없어 기준판과 비교합니다.'))+'</p><ul>'+reasons+'</ul></details>';
 const mast='<section class="intro"><div><p class="kicker">SEM &nbsp; / &nbsp; 전처리 선택기</p><h1>'+title+'</h1><p>주사전자현미경(SEM) 사진을 저장하기 전, AI가 추천한 편집 도구의 설정별 검출 결과를 비교하세요.</p></div><div class="by">'+markNow+'<br>무료 사진 편집 질문 한 건 · '+(rank.rank_source==='calculated'?'API 이력 기반 상위 10개':'질문 종합 순위')+'</div></section>';
 const form='<div class="form">'+privacy+choices+'<div class="under">'+topMessage+'</div><details id="toolbox"><summary>사용 가능 도구 '+toolKeys.filter(k=>!unavailable(state,k)).length+'/'+total+' 선택</summary><div class="tools">'+avail+'</div></details></div>';
 const summary='<div class="verdict"><a class="v-jump" href="#dg-verify">내 자료로 검증하기 ↓</a>'+(db.validation?'<a class="rule20" href="#evidence">'+esc(releaseDecision(db.validation,out))+' ↓</a>':'')+'<p class="kicker">'+resultLabel+'　/　'+benefit+'</p><h2>'+headline+'</h2><p class="finding">' +finding+'</p>'+externalAlert+caution+counterfactual+audit+validity+'<div class="minis">'+(row?markNow:'')+extra+'</div><div class="actions">'+(jpeg?'<button class="cta" data-k="codec" data-v="PNG">PNG로 다시 비교</button>':!winner?'<button class="cta" data-act="reset">전체 조건 초기화</button>':'<a href="#steps" class="cta">기존 실험 절차 보기</a>')+'<button data-act="txt">비교표 저장</button></div></div>';
 let pair='';
 if(L&&R){
  const counts=paired(obs,codec,L,R),e=measure.paired[codec][R+'|'+L].recall;
  const iou=measure.paired[codec][R+'|'+L].iou;
  const info=e[1]<=0&&e[2]>=0?'구간이 0을 포함해 우열을 단정하기 어렵습니다.':'같은 91장을 짝지어 10,000회 재표집했습니다.';
  const l=esc(tools[L].name),r=esc(tools[R].name);
  const same=R===winner&&L!==winner;
  const evidence='<p class="pairnum"><b>'+r+'</b>의 재현율이 더 높은 경우 <strong>'+counts.wins+'장</strong> · 동률 '+counts.ties+'장 · '+l+' 우세 '+counts.losses+'장</p><div class="bar" role="img" aria-label="결함 주석 91장의 재현율 방향 비교"><i style="width:'+(100*counts.wins/91)+'%"></i><i style="width:'+(100*counts.ties/91)+'%"></i><i style="width:'+(100*counts.losses/91)+'%"></i></div>'+
   '<p class="fine">'+r+' − '+l+' 평균 재현율 차이 <b>'+pp(e[0])+'</b> · 탐색적 대응 95% 구간 '+pp(e[1])+' ~ '+pp(e[2])+'. '+info+' 왼쪽에서 오른쪽으로 바꾸면 누락이 해소된 사례 '+counts.recovered.length+'장, 새 누락 '+counts.lost.length+'장.</p>'+
   '<p class="fine">평균 IoU 차이 '+(iou[0]>0?'+':'')+iou[0].toFixed(4)+' · 탐색적 대응 95% 구간 '+iou[1].toFixed(4)+' ~ '+iou[2].toFixed(4)+(iou[1]<=0&&iou[2]>=0?' · 0을 포함하므로 우열을 단정하기 어렵습니다.':'.')+'</p>';
  pair='<section class="pair" id="pair"><div class="pairtext"><p class="kicker">같은 영상 · 다른 결과</p><h2>검출 영역을 대조하세요</h2>'+focusSelect+
  '<p class="inspect">'+focusLink+'　'+rankText(chosen)+' · 4주 언급 '+chosen.mentions_4w+'/'+chosen.trials_4w+'<br>'+focusNote+'</p>'+markNow+
  '<p class="small">'+(!focusTested?'선택한 도구의 마스크가 없어 '+l+'로 비교합니다. ':'')+(same?'왼쪽은 비교 대상, 오른쪽은 기존 실험 조건입니다.':'아래 두 조건은 비교용입니다. 위의 검증 결과를 확인하세요.')+'</p>'+evidence+'</div>'+
  '<div class="viewer"><div class="viewerhead"><select id="sample" aria-label="비교 사례 선택">'+Object.keys(db.examples).map(n=>opt(+n,caption(+n,obs,codec,L,R),state.sample)).join('')+'</select><button data-act="mask" aria-pressed="'+state.mask+'">'+(state.mask?'표시 끄기':'검출 표시')+'</button></div>'+
  '<div class="twins">'+figure(L,0,rank,db,state)+figure(R,1,rank,db,state)+'</div>'+
  '<div class="legend"><span>맞게 검출</span><span>놓침</span><span>과다 검출</span></div>'+
  '<p class="micro">'+codec+' · 공통 기준 영상 위에 조건별 예측과 정답을 겹쳤습니다. 수치는 이 한 장의 결과입니다. '+markNow+'</p></div></section>';
 }
 const positionKey=jpeg?'recall':goal;
 const ordered=checks.slice().sort((a,b)=>(positionKey==='recall'?-1:1)*(a.item[positionKey]-b.item[positionKey]));
 const table='<section id="order"><p class="kicker">비교 근거　/　'+codec+'</p><div class="line"><h2>AI 상위 '+scope+'개 중 '+counted+'개를 실험했습니다</h2><button data-act="csv">125장 수치 저장</button></div>'+
 '<p>이 범위에서 4주간 집계한 언급 '+stats+'건 중 '+covered+'건이 실측 도구에 해당합니다. 한 답변에 여러 도구가 나올 수 있습니다. '+markNow+'</p>'+
 (ordered.length?'<p class="rankpath"><b>실측 '+metrics[positionKey]+' 순서</b>　'+ordered.map(x=>esc(x.name)).join(' → ')+'<span>선택 범위의 실측값 순서입니다. 통과 여부와 사용 제한은 별도로 반영합니다.</span></p>':'')+
 '<div class="rows"><div class="rhdr"><span>일반 편집 순위 · 언급</span><span>재현율</span><span>IoU</span><span>누락</span><span>오경보</span><span>상한</span><span>밝기 오차</span><span>결과</span></div>'+
 out.candidates.map(r=>{
  const v=checks.find(x=>x.slug===r.slug),t=v?.item,k=r.slug;
  const entry=mode==='web'&&db.edition.candidates.some(c=>c.slug===k&&c.calculated_rank!==null)?'<a href="/tools/'+encodeURIComponent(k)+'/">'+esc(r.name)+'</a>':'<button data-view="'+esc(k)+'">'+esc(r.name)+'</button>';
  return '<div class="rrow'+(k===winner?' picked':'')+'"><div class="who"><b>'+rankText(r)+'　'+entry+'</b>　'+r.mentions_4w+'/'+r.trials_4w+'<br>'+mark(rank,true)+'</div>'+
    (t?([['재현율',pct(t.recall)],['IoU',t.iou.toFixed(3)],['누락',t.misses+'/91'],['오경보',t.empty_false_alarm+'/34'],['상한',pct(t.empty_fp_upper95)],['밝기 오차',jpeg?'미측정':t[goal==='boundary_mae'?'boundary_mae':'rmse'].toFixed(3)],['결과',k===winner?'기존 후보':v.excluded?'사용 제외':t.demo_pass?'통과':'미달']].map(([k,v])=>'<span data-label="'+k+'">'+v+'</span>').join('')):'<div class="untested">미검증　·　추천 제외</div>')+'</div>';
 }).join('')+'</div>'+
 '<p class="fine">누락은 재현율 50% 미만인 영상입니다. 오경보는 빈 주석에서 16픽셀 이상 붙어 있는 예측이 나온 경우입니다. 상한은 오경보율의 단측 95% 상한입니다. '+(goal==='boundary_mae'?'밝기 오차는 주석 경계의 평균 절대 오차입니다.':'밝기 오차는 영상 전체의 평균 RMSE입니다.')+' 0~255 기준으로 작을수록 좋습니다.</p></section>';
 const sampleFile=db.examples[state.sample];
 const trial='<a class="trial" download="Carinthia-S_'+pad(state.sample)+'_'+(keep?'480':'120')+'.png" href="data:image/png;base64,'+(keep?sampleFile.background:sampleFile.input)+'">실험용 '+(keep?'480':'120')+'px 입력 '+pad(state.sample)+'번 받기 ↓</a>';
 const preset=winner==='rawtherapee-2'?'<p class="fine">RawTherapee 5.13 크기 조절 프로필입니다. 별도 복사본에 적용하고 8비트 PNG로 내보내세요.</p><button class="profile" data-act="profile">실험 설정 파일 열기 · resize.pp3</button>':'';
 const bottom='<section id="steps"><div><p class="kicker">기존 실험 작업표　/　'+codec+'</p><h2>'+prefix+esc(out.title)+(methodName[winner]?' · '+methodName[winner]:'')+'</h2>'+checklist+preset+trial+'<p class="fine">사내 원본을 외부 편집기로 보내지 마세요. 실험용 복사본으로 먼저 확인하세요.</p><div class="actions"><button class="cta" data-act="txt">비교표 저장</button><button data-act="copy">복사</button><button data-act="save">조건 기억</button><button data-act="restore">불러오기</button></div></div>'+
 '<div class="method"><h3>실험 범위와 판단 기준</h3><p>Carinthia-S 공개 SEM 125장을 480×480에서 120×120으로 축소한 뒤 '+total+'개 도구로 되돌렸습니다. JPEG-30은 PNG에 공통으로 적용한 재압축입니다.</p><p>평균 재현율 85% 이상, 평균 IoU 0.65 이상, 빈 주석 오경보율과 그 단측 95% 상한 모두 10% 이하인 설정만 통과합니다. 34장에서 오경보 0건의 상한은 8.43%, 1건은 13.21%입니다. 재현율은 정답 영역 중 검출한 비율, IoU는 정답과 예측이 겹치는 면적을 두 영역의 합집합으로 나눈 값입니다.</p><p>도구별 설정 한 가지를 비교했습니다. Canva는 작업 기록으로 출처를 확인했고 별도 인증은 없습니다. PDF 경유 결과는 PNG 직접 업로드와 다를 수 있습니다. 테두리 4px 제외 시 106장은 1px 옮긴 대조의 상관이 높았지만 8px 제외 시 125장 모두 원래 위치가 최적이었습니다. 채점에는 이동 전 출력을 사용했습니다. 통과한 조건 중 우선 지표를 비교합니다. 동점일 때 IoU, 그다음 질문 순위를 사용합니다. AI 노출 순위는 도구의 품질 평가가 아닙니다.</p><p>이 표본의 관측값입니다. 실제 저해상도 촬영 복원, 치수 측정, 타 공정 적합성은 검증하지 않았습니다. <b>현장 자동 판정은 보류합니다.</b></p></div></section>';
 return mast+'<section class="decision" id="choose">'+form+summary+'</section>'+robustness(db.validation,tools,out)+delta+pair+table+bottom;
}
