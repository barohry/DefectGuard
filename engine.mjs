// Pure recommendation and paired checks. Rank chooses the shortlist, never an accuracy weight.
import {releaseDecision} from './reliability.mjs';
export const metrics={recall:'결함 검출',rmse:'전체 밝기',boundary_mae:'경계 밝기'};
export const initial={localOnly:false,scope:10,goal:'recall',input:'small',codec:'PNG',focus:'auto',excluded:[],sample:1,mask:true};
export const options={scope:[3,5,10],goal:Object.keys(metrics),input:['small','original'],codec:['PNG','JPEG-30'],sample:[1,3,24,35,114]};
export function pct(v){return (v*100).toFixed(2)+'%'}
export function pp(v){return (v>0?'+':'')+(100*v).toFixed(2)+'%p'}
export function isExternal(k){return k==='캔바-canva'||k==='photopea-2'}
export function unavailable(state,k){return state.excluded.includes(k)||(state.localOnly===true&&isExternal(k))}
export function decide(rank,evidence,state){
 if(!rank.ok)throw Error('측정 주 또는 순위 근거를 확인하세요.');
 for(const [key,list] of Object.entries(options))if(!list.includes(state[key]))throw Error('처리 조건 오류');
 const {tools}=evidence,{goal,scope,codec,excluded,input,focus}=state;
 const has=k=>k!=='original'&&Object.hasOwn(tools,k);
 const assessed=rank.rows.filter(row=>has(row.slug));
 const candidates=rank.rows.filter(row=>row.rank!==null&&row.rank<=scope);
 const measured=candidates.filter(r=>has(r.slug));
 const can=(row,c)=>!unavailable(state,row.slug)&&tools[row.slug][c].demo_pass===true;
 const order=(a,b)=>{
   const l=tools[a.slug].PNG,r=tools[b.slug].PNG;
   return (goal==='recall'?r.recall-l.recall:l[goal]-r[goal])||r.iou-l.iou||a.rank-b.rank;
 };
 const allowed=measured.filter(r=>can(r,codec));
 const other=measured.filter(r=>can(r,'PNG')).sort(order);
 const chosen=rank.rows.find(x=>x.slug===focus)||rank.rows[0];
 let reason,winner=null;
 if(codec==='JPEG-30'){reason='compression'}
 else if(tools.original.PNG.demo_pass!==true){reason='control'}
 else if(input==='original'){reason='keep';winner='original'}
 else if(!allowed.length){reason='none'}
 else{reason='match';winner=allowed.sort(order)[0].slug}
 const recommendation=winner?tools[winner]:null;
 const labels={control:'원본 대조군 미달 · 추천 보류',compression:'JPEG-30 추천 보류',none:'추천 보류',keep:'원본 크기 유지',match:recommendation?.name};
 const benchmark=has(chosen?.slug)?chosen.slug:measured[0]?.slug||assessed[0]?.slug||null;
 const comparison=[input==='original'?'original':winner,...other.map(r=>r.slug),...measured.map(r=>r.slug),...assessed.map(r=>r.slug),'original'].find(k=>k&&k!==benchmark);
 const exemplar=tools.original.PNG.demo_pass!==true?null:input==='original'?'original':other[0]?.slug;
 const fallback=reason==='compression'&&exemplar?tools[exemplar].name:null;
 const checks=measured.map(r=>({...r,item:tools[r.slug][codec],excluded:unavailable(state,r.slug)}));
 const recipe=reason==='control'?['원본을 보존하고 검출기와 평가 조건을 다시 확인하세요.']:reason==='compression'?['기준 이미지와 분석용 사본을 분리하세요.','JPEG 품질 30으로 재압축하지 마세요. 이미 저장했다면 압축 전 파일을 다시 확보하세요.',fallback?'PNG 조건으로 바꾸어 '+fallback+' 설정을 확인하세요.':'원본 파일을 확보하거나 실험 범위를 넓혀 주세요.']:
 reason==='none'?['원본 파일을 보존하세요.','비교 범위를 넓히거나 사용 가능한 도구를 더 선택한 뒤 다시 확인하세요.']:recommendation.recipe;
 return {reason,winner,title:labels[reason],row:rank.rows.find(r=>r.slug===winner),checks,measured,chosen,
   focusTested:has(chosen?.slug),allowed,benchmark,comparison,fallback,candidates,recipe,
   referenceName:benchmark?tools[benchmark].name:null,recommendation,ranked:rank.ranked};
}
export function paired(data,codec,left,right){
 const a=data[codec][left],b=data[codec][right];
 if(a.length!==125||b.length!==125)throw Error('paired cohort');
 const result={wins:0,ties:0,losses:0,recovered:[],lost:[]};
 for(let i=0;i<a.length;i++){
  const x=a[i][0],y=b[i][0];
  if((x==null)!==(y==null))throw Error('labels differ');
  if(x==null)continue;
  result[y>x?'wins':y===x?'ties':'losses']++;
  if(x<.5&&y>=.5)result.recovered.push(i+1);
  if(x>=.5&&y<.5)result.lost.push(i+1);
 }
 return result;
}
export function auditChoice(rank,e,state,out){
 const gaps=out.candidates.filter(x=>!out.measured.some(y=>y.slug===x.slug));
 const lines=['실측 '+out.measured.length+'/'+out.candidates.length+'개'+(gaps.length?' · 미검증 '+gaps.map(x=>x.name).join(', '):' · 범위 내 모두 실측')];
 if(out.reason==='match'){
  const alt=decide(rank,e,{...state,excluded:[...state.excluded,out.winner]});
  if(!alt.winner)lines.push('기존 실험 1위를 제외하면 남는 통과 후보가 없습니다.');
  else{
   lines.push('기존 실험 1위를 제외하면 '+alt.title+' 후보');
   if(state.goal==='recall'){
    const [d,lo,hi]=e.paired.PNG[out.winner+'|'+alt.winner].recall;
    lines.push('통과 1·2위 재현율 차이 '+pp(d)+' · 탐색적 대응 95% 구간 '+pp(lo)+' ~ '+pp(hi)+(lo<=0&&hi>=0?' · 우열 불명':''));
   }
  }
 }
 if(out.winner==='rawtherapee-2')lines.push('RawTherapee PNG 재현율은 기존 보고서의 유사도 필터 강화 조건(dHash 거리 4 초과, 양성 37장)에서 80.48%로 기준 85% 미달입니다. 같은 시험 자료의 부분 분석입니다.');
 return lines;
}
export function checklist(rank,e,state,out,validation){
 const release=validation?releaseDecision(validation,out):'추천 보류 · 추가 검증 자료 없음';
 const rows=out.checks.map(r=>[r.rank+'위',r.name,pct(r.item.recall),'누락 '+r.item.misses+'/91','오경보 '+r.item.empty_false_alarm+'/34',
   '상한 '+pct(r.item.empty_fp_upper95),r.item.demo_pass?'집계 통과':'미달',r.excluded?'선택 제외':''].join('   '));
 return [release,'현장 판정 보류 · 아래는 기존 실험의 수치와 재현 절차입니다.','DefectGuard 2.0.0  |  SEM 전처리 실험 기록',rank.week+' 측정 주 · 출처 GenRank.com '+rank.source_url,
 '일반 사진 편집 질문 · '+(rank.rank_source==='calculated'?'API 이력으로 복원한 상위 10개':'질문 종합 순위')+' · '+rank.status,
 '우선 기준 '+metrics[state.goal]+' / 상위 '+state.scope+'개 / '+state.codec+' / '+(state.input==='original'?'원본 있음':'120×120 축소본'),
 '확인 도구 '+out.chosen.name+' · '+(out.focusTested?'실측 있음':'미검증'),
 state.localOnly?'개인 파일 보호 · 로컬 도구만 추천':'공개 실험 설정 비교',
 '기존 실험 후보  '+out.title,...auditChoice(rank,e,state,out),...out.recipe.map((text,i)=>(i+1)+'. '+text),'',...rows,'',
 '빈 주석 34장에서는 오경보 0건만 통과합니다. 한 건이면 단측 상한이 13.21%입니다.',
 '조건 기준  IoU ≥0.65, 평균 재현율 ≥85%, 오경보율과 단측 95% 상한 각각 ≤10%.',
 '공개 SEM 125장 모의 축소 후 검출 실험. JPEG-30은 공통 재압축. 사내 이미지는 외부 서비스에 전송하지 마세요.',
 '도구마다 설정 한 가지를 실험했습니다. 다른 공정으로 일반화할 수 없습니다. 현장 판정 보류.',
 'Kofler & Hasić (2025) Carinthia-S · CC BY 4.0 · https://zenodo.org/records/16895427'].join('\r\n');
}
