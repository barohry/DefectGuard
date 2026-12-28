// Independent per-endpoint, one-sided Clopper–Pearson 95% limits.
const vLimit=1048576,vHeader='plan_id,case_id,label,original_alarm,tool_alarm';
function vCheck(ok,message){if(!ok)throw new Error(message)}
function vCount(n){return Number.isInteger(n)&&n>=1&&n<=5000}
function vCDF(k,n,p){
 const a=Math.log(p)-Math.log1p(-p);
 let term=n*Math.log1p(-p),sum=term;
 for(let i=1;i<=k;i++){
  term+=Math.log((n-i+1)/i)+a;
  sum=Math.max(sum,term)+Math.log1p(Math.exp(-Math.abs(sum-term)));
 }
 return sum;
}
export function upper95(k,n){
 vCheck(vCount(n)&&Number.isInteger(k)&&k>=0&&k<=n,'오류 수와 장수를 확인하세요.');
 if(k===n)return 1;
 if(!k)return -Math.expm1(Math.log(.05)/n);
 let lo=0,hi=1;
 for(let j=0;j<53;j++){
  const p=(lo+hi)/2;
  if(vCDF(k,n,p)>Math.log(.05))lo=p;else hi=p;
 }
 return hi;
}
export function maxErrors(n,rate){
 vCheck(vCount(n)&&[5,10,20].includes(rate),'정상·결함 장수는 각각 1~5,000 사이의 정수여야 합니다.');
 let lo=-1,hi=n;
 while(hi-lo>1){
  const k=Math.floor((lo+hi)/2);
  if(vCDF(k,n,rate/100)<=Math.log(.05))lo=k;else hi=k;
 }
 return lo;
}
export function makePlan(week,slug,fp=10,fn=10,N=46,D=46){
 const day=new Date(week+'T00:00:00Z');
 vCheck(/^\d{4}-\d\d-\d\d$/.test(week)&&day.getUTCDay()===0&&day.toISOString().slice(0,10)===week,'측정 주 오류');
 vCheck(typeof slug==='string'&&/^[\p{L}\p{M}\p{N}._-]{1,128}$/u.test(slug)&&!['.','..','original'].includes(slug),'도구 식별자 오류');
 const id=['DG21',week,encodeURIComponent(slug),fp,fn,N,D].join('|');
 const limits=[maxErrors(N,fp),maxErrors(D,fn)];
 vCheck(3+vHeader.length+2+(id.length+14)*(N+D)<=vLimit,'완성 CSV가 1 MiB를 넘습니다. 실험 전 장수를 줄이세요.');
 return {id,week,slug,fp,fn,N,D,limits};
}
function vRestore(id){
 const f=id.split('|');
 vCheck(f.length===7&&f[0]==='DG21','계획 ID 오류');
 const p=makePlan(f[1],decodeURIComponent(f[2]),...f.slice(3).map(Number));
 vCheck(p.id===id,'계획 ID 형식 오류');return p;
}
export function toCSV(plan){
 const p=vRestore(plan.id),lines=[vHeader];
 for(const label of ['N','D'])for(let i=1;i<=p[label];i++)lines.push([p.id,label+String(i).padStart(4,'0'),label,'',''].join(','));
 return '\uFEFF'+lines.join('\r\n')+'\r\n';
}
export function parseCSV(text){
 vCheck(typeof text==='string'&&text.length<=vLimit&&new TextEncoder().encode(text).length<=vLimit,'CSV는 1 MiB 이하만 허용합니다.');
 const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n$/,'').split(/\r?\n/);
 vCheck(lines[0]===vHeader,'1행 · 내려받은 CSV의 열 이름을 유지하세요.');
 vCheck(lines.length>=2,'2행 · 자료가 없습니다.');
 let plan;const seen=new Set(),rows=[];
 for(let j=1;j<lines.length;j++){
  const at=(j+1)+'행 · ',f=lines[j].split(',');
  vCheck(f.length===5,at+'5개 열이 필요합니다.');
  const [id,key,label,a,b]=f;
  if(!plan){try{plan=vRestore(id)}catch{throw Error(at+'계획 ID 또는 장수가 올바르지 않습니다.')}}
  vCheck(id===plan.id,at+'다른 계획이 섞였습니다.');
  vCheck(/^[ND]\d{4}$/.test(key)&&label===key[0]&&+key.slice(1)>0&&+key.slice(1)<=plan[label],at+'사례 ID와 정답 라벨을 확인하세요.');
  vCheck(!seen.has(key),at+'사례 ID가 중복됐습니다.');
  vCheck(['0','1'].includes(a)&&['0','1'].includes(b),at+'경보 두 칸에 각각 0 또는 1을 입력하세요.');
  seen.add(key);rows.push([label,+a,+b]);
 }
 vCheck(rows.length===plan.N+plan.D,(lines.length+1)+'행까지 확인 · 사례가 누락됐습니다.');
 return {plan,rows};
}
export function judge(text){
 const {plan,rows}=parseCSV(text);
 const metrics=['N','D'].map((label,i)=>{
  let original=0,processed=0,added=0,recovered=0;
  for(const [l,a,b] of rows)if(l===label){
   const err=label==='N'?1:0;
   original+=a===err;processed+=b===err;added+=a!==err&&b===err;recovered+=a===err&&b!==err;
  }
  const n=plan[label],rate=i?plan.fn:plan.fp;
  return {n,rate,original,processed,added,recovered,baseUpper:upper95(original,n),toolUpper:upper95(processed,n)};
 });
 const verdict=metrics.some(m=>m.baseUpper>m.rate/100)?'원본부터 재점검':metrics.some(m=>m.toolUpper>m.rate/100)?'이 도구 설정 보류':'계획한 기준 충족';
 return {plan,metrics,verdict};
}
export function vExample(db){
 const a=db.validation.cohorts.find(c=>c.title==='재학습').data;
 const p=makePlan(db.edition.week,'rawtherapee-2',10,10,34,91);
 const seq={N:0,D:0},lines=[vHeader];
 const alarm=x=>+(x[0]==null?x[2]:x[0]>=.5);
 a.original.forEach((x,i)=>{
  const label=x[0]==null?'N':'D';
  lines.push([p.id,label+String(++seq[label]).padStart(4,'0'),label,alarm(x),alarm(a[p.slug][i])].join(','));
 });
 return lines.join('\n');
}

export function verifyHTML(){
 const field=(id,name)=>'<fieldset><legend>'+name+'</legend><label>허용률<select id="v-'+id+'-rate">'+[5,10,20].map(n=>'<option value="'+n+'"'+(n===10?' selected':'')+'>'+n+'%</option>').join('')+'</select></label><label>장수<input id="v-'+id+'" type="number" min="1" max="5000" step="1" value="46"></label><p id="v-'+id+'-cap"></p></fieldset>';
 return `<section id="dg-verify" hidden tabindex="-1" aria-labelledby="v-title">
 <p class="kicker">개인 검증　/　브라우저 안에서 계산</p>
 <h2 id="v-title">AI 추천 도구, 내 자료로 검증하기</h2>
 <p>이미지는 필요 없습니다. 같은 영상의 원본과 처리본을 내 검출기로 비교하세요. CSV 내용은 전송하거나 자동 저장하지 않습니다.</p>
 <div class="v-grid"><div><h3>01　검증 계획 세우기</h3>
 <label>GenRank 상위 10개 중 선택<select id="v-tool"></select></label>
 <p id="v-meta"></p><a id="v-source" target="_blank" rel="noopener noreferrer">출처 GenRank.com ↗</a>
 <div class="v-fields">${field('N','정상 · 오경보')}${field('D','결함 · 미검출')}</div>
 <p role="alert" id="v-warn"></p><button type="button" id="v-blank">빈 시험지 CSV 저장</button></div>
 <div><h3>02　원본과 처리본 채점하기</h3>
 <p>N은 정상, D는 결함입니다. 정답이 확인된 서로 다른 영상에 ID를 하나씩 배정하세요. 마지막 두 열에 원본과 처리본의 경보를 각각 적으세요. 경보 발생은 1, 미발생은 0입니다.</p>
 <p>도구 설정과 검출 임계값은 따로 기록하고 설정별로 파일을 분리하세요. 개인 식별자나 파일명은 적지 마세요. 웹 도구에는 반출 승인된 자료만 사용하세요.</p>
 <label>완성한 시험지 열기 · UTF-8, 1 MiB 이하<input type="file" id="v-file" accept=".csv,text/csv"></label>
 <button type="button" id="v-demo">공개 SEM 125장 예제 보기</button>
 <button type="button" id="v-reset">시험지 초기화</button></div></div>
 <div id="v-result" aria-live="polite"></div><button type="button" id="v-save" hidden>판정 요약 저장</button>
 <details><summary>판정 방법과 한계</summary><p>각 오류율의 단측 95% 정확 이항 상한을 반올림 전에 비교합니다. 원본과 처리본 두 가지에서 오경보와 미검출 상한이 모두 목표 이하여야 합니다. 네 지표를 합친 95% 보장은 아닙니다. 영상이 서로 독립이라는 가정이 필요하며 같은 로트에서 나온 반복 촬영은 이를 위반할 수 있습니다. 두 방법의 우열을 검정하지 않습니다.</p><p>파일 안의 계획을 복원합니다. 측정 주와 도구 식별자, 허용률과 장수만 포함하며 작성 시점이나 위변조 여부는 확인할 수 없습니다.</p></details>
 <p class="v-fixed">장수·설정·임계값을 먼저 고정하세요. 결과를 보고 표본을 늘리면 이 판정은 유효하지 않습니다. 개인 시험 결과는 공개 추천 보류를 해제하지 않으며 생산 승인이 아닙니다.</p></section>`;
}
export function startVerify(db,first,exportFile){
 const el=id=>document.getElementById('v-'+id),tool=el('tool'),result=el('result'),file=el('file');
 let rank=first,latest=first,revision=0,plan=null,summary='',draft=false;
 const fmt=n=>(100*n).toFixed(2)+'%';
 function clear(){
  revision++;summary='';result.replaceChildren();el('save').hidden=true;file.value='';
 }
 function options(current,selected){
  const list=current.rows.filter(x=>x.rank&&x.rank<=10);
  tool.replaceChildren(...list.map(x=>new Option(x.rank+'위 · '+x.name,x.slug)));
  if(selected&&!list.some(x=>x.slug===selected))tool.add(new Option('현재 상위 10개 밖 · '+selected,selected));
  if(selected)tool.value=selected;
 }
 function renderPlan(){
  plan=null;el('warn').textContent=latest.week!==rank.week?'이전 계획 유지 중 · 초기화하면 새 순위를 사용합니다.':'';el('blank').disabled=true;
  for(const k of ['N','D'])el(k+'-cap').textContent='';
  try{
   plan=makePlan(rank.week,tool.value,+el('N-rate').value,+el('D-rate').value,+el('N').value,+el('D').value);
   const row=rank.rows.find(x=>x.slug===plan.slug&&x.rank&&x.rank<=10);
   el('meta').textContent=plan.week+' 측정 주 · '+(row?row.rank+'위':'현재 상위 10개 밖')+' · '+(Object.hasOwn(db.measure.tools,plan.slug)?'공개 실측 있음':'공개 실측 없음');
   for(const [i,k] of ['N','D'].entries()){
    const cap=plan.limits[i];
    el(k+'-cap').textContent=cap<0?'오류가 0장이어도 기준을 확인할 수 없습니다. 최소 '+Math.ceil(Math.log(.05)/Math.log1p(-(i?plan.fn:plan.fp)/100))+'장':(i?'결함 ':'정상 ')+plan[k]+'장 중 '+(i?'미검출 ':'오경보 ')+cap+'장까지 허용';
   }
   el('blank').disabled=plan.limits.some(x=>x<0);
  }catch(e){el('warn').textContent=e.message}
 }
 function save(name,text){
  const csv=name.endsWith('.csv');
  exportFile(csv?'text/csv':'text/plain',csv?'plan':'assessment',csv?'csv':'txt',text.replace(/^\uFEFF/,''),name);
 }
 function display(text,demo){
  const {plan:p,metrics,verdict}=judge(text);
  const known=db.measure.tools[p.slug]?.name||rank.rows.find(r=>r.slug===p.slug)?.name||p.slug;
  const rows=[demo?'공개 예제 · 재학습 PNG · 양성 재현율 50% 미만을 미검출로 정의':'개인 CSV · 파일에 기록된 계획 기준',p.week+' 측정 주 · '+known+' ('+p.slug+')',verdict];
  for(const [i,m] of metrics.entries()){
   const name=i?'미검출':'오경보';
   rows.push(name+' 목표 '+m.rate+'% · 원본 '+m.original+'/'+m.n+'장 (상한 '+fmt(m.baseUpper)+') · 처리본 '+m.processed+'/'+m.n+'장 (상한 '+fmt(m.toolUpper)+')','새 '+name+' '+m.added+'장 · 해소 '+m.recovered+'장');
  }
  rows.push('각각 단측 95% 상한 · 공개 추천 보류 유지 · 생산 승인 아님',p.id);
  summary=rows.join('\r\n');
  result.replaceChildren(...rows.map((t,i)=>{const node=document.createElement(i===2?'h3':'p');node.textContent=t;return node}));
  el('save').hidden=false;
 }
 for(const k of ['tool','N-rate','D-rate','N','D'])el(k).addEventListener('input',()=>{clear();draft=true;renderPlan()});
 el('blank').onclick=()=>{if(plan&&!el('blank').disabled){draft=true;save('DefectGuard_plan.csv',toCSV(plan))}};
 el('save').onclick=()=>{if(summary)save('DefectGuard_result.txt',summary)};
 el('demo').onclick=()=>{clear();display(vExample(db),true)};
 file.onchange=async()=>{
  const f=file.files[0];clear();if(!f)return;
  const id=revision;result.textContent='검사 중…';
  try{
   vCheck(f.size<=vLimit,'CSV는 1 MiB 이하만 허용합니다.');
   const bytes=await f.arrayBuffer();if(id!==revision)return;
   display(new TextDecoder('utf-8',{fatal:true}).decode(bytes),false);
  }catch(e){if(id===revision){result.textContent=e instanceof TypeError?'UTF-8 CSV를 확인하세요.':e.message;el('save').hidden=true;summary=''}}
 };
 el('reset').onclick=()=>{
  clear();draft=false;rank=latest;
  for(const k of ['N','D']){el(k).value=46;el(k+'-rate').value=10}
  options(rank);renderPlan();
 };
 el('source').href=first.source_url;
 options(rank);renderPlan();document.getElementById('dg-verify').hidden=false;
 return next=>{
  latest=next;if(draft&&next.week!==rank.week){el('warn').textContent='새 순위가 도착했습니다. 작성 중인 계획은 유지합니다. 초기화하면 새 순위를 사용합니다.';return}
  rank=next;options(rank,draft?tool.value:null);renderPlan();
 };
}
