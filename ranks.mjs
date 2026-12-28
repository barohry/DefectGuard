// Input boundary: only embedded, hash-checked edition or same-origin Worker projection.
// Never accept a user's uploaded object as evidence. Send only whitelisted fields to the UI.
export function getRanks(data, now=Date.now()) {
  const question='free-photo-editing-programs-ko';
  const source_url='https://www.genrank.com/ko-kr/q/'+question;
  const reject=reason=>({ok:false,reason,week:null,status:'unavailable',source_url,
    rank_source:'none',rows:[],ranked:0});
  if (!data||data.source!=='GenRank.com'||data.question_slug!==question||
      (data.source_url!=null&&data.source_url!==source_url)) {
    return reject('대상 질문의 GenRank.com 자료를 확인할 수 없습니다.');
  }
  const {week,status,stats:s,candidates,score_check:check}=data;
  const archive=status==='verified_snapshot';
  if ((!archive&&status!=='live'&&status!=='cached')||data.error_code||
      data.authenticated_api===false||data.source_authenticity==='unverified_user_import'||
      data.comparison==='MISMATCH'||data.comparison_complete===false||
      (data.upstream_stale_at!=null&&(!Array.isArray(data.upstream_stale_at)||data.upstream_stale_at.length))) {
    return reject('응답이 오래되었거나 출처 검증이 끝나지 않았습니다.');
  }
  if (typeof week!=='string'||!/^\d{4}-\d\d-\d\d$/.test(week)||!Number.isSafeInteger(now)) {
    return reject('측정 주를 확인할 수 없습니다.');
  }
  const day=new Date(week+'T00:00:00Z');
  const start=day.getTime()-9*3600000;
  if (!Number.isFinite(start)||day.getUTCDay()!==0||day.toISOString().slice(0,10)!==week||now<start) {
    return reject('측정 주가 유효하지 않습니다.');
  }
  const natural=x=>Number.isSafeInteger(x)&&x>=0;
  const positive=x=>natural(x)&&x>0;
  if (archive) {
    if (week!=='2026-12-27'||data.comparison!=='PARTIAL'||data.comparison_complete!==true||
        candidates?.length!==23) return reject('기준 주 검증 기록과 일치하지 않습니다.');
  } else {
    if (data.schema!=='DG-100'||data.source_url!==source_url||now-start>=604800000||
        !natural(data.age_seconds)||data.age_seconds>=86400||
        !positive(data.fetched_at)||data.fetched_at<start||data.fetched_at>now+300000||
        now-data.fetched_at>=86400000) return reject('이번 측정 주의 24시간 이내 응답만 사용합니다.');
  }
  if (!Array.isArray(candidates)||!candidates.length||candidates.length>1000||
      !positive(s?.ok)||s.ok>100||s.ok!==s.models||s.empty!==0||s.failed!==0||
      (s.ignored_points!=null&&s.ignored_points!==0)) {
    return reject('응답 수 또는 후보 목록이 불완전합니다.');
  }
  const calculated=check?.scope==='history_top_10'&&check.method==='v7.3'&&
    s.ok===6&&s.history_model_points===240&&(archive||
    (data.methodology_version==='7.3'&&check.weeks===4&&check.model_cells===60&&
     check.points===240&&s.history_aggregate_points===0));
  if (!calculated&&(archive||check!=null||!positive(s.history_aggregate_points))) {
    return reject('질문 종합 순위와 4주 순위 산출 근거가 없습니다. 언급 수로 순위를 추정하지 않습니다.');
  }
  const rows=[],slugs=new Set(),positions=new Set();
  const validLabel=x=>typeof x==='string'&&x.length>0&&x.length<=160&&x.trim()===x&&
    !/[\x00-\x1f\x7f<>\u202a-\u202e\u2066-\u2069]|grk_[a-z0-9_-]{10,}|\bBearer\s+\S+/i.test(x);
  for (const c of candidates) {
    if (!validLabel(c?.slug)||!validLabel(c?.name)||!/^[\p{L}\p{M}\p{N}._-]+$/u.test(c.slug)||
        c.slug==='.'||c.slug==='..') return reject('도구 식별자나 이름을 확인할 수 없습니다.');
    const key=c.slug.normalize('NFKC').toLowerCase();
    if (slugs.has(key)) return reject('중복된 도구가 있어 비교를 보류합니다.');
    slugs.add(key);
    const {name,slug,mentions,mentions_4w,trials_4w}=c;
    if (!natural(mentions)||mentions>s.ok||!natural(mentions_4w)||
        trials_4w!==4*s.ok||mentions_4w<mentions||mentions_4w-mentions>3*s.ok) {
      return reject('최근 4주의 응답 수와 도구별 언급 수가 맞지 않습니다.');
    }
    const rank=(calculated?c.calculated_rank:c.rank)??null;
    const score=calculated?c.calculated_score??null:null;
    if ((calculated&&c.rank!=null)||(!calculated&&(c.calculated_rank!=null||c.calculated_score!=null))||
        (rank!==null&&(!positive(rank)||rank>candidates.length||positions.has(rank)||!mentions_4w))||
        (calculated&&(rank==null?score!=null:rank>10||!Number.isFinite(score)||score<=0||score>100))) {
      return reject('순위와 점수의 근거가 서로 맞지 않습니다.');
    }
    if (!calculated&&rank!=null&&(!Array.isArray(c.history)||
        !c.history.some(p=>p?.week===week&&p?.rank===rank))) {
      return reject('이번 측정 주의 질문 종합 순위를 확인할 수 없습니다.');
    }
    if (rank!=null) positions.add(rank);
    rows.push({slug,name,rank,score,mentions,mentions_4w,trials_4w});
  }
  const ranked=positions.size;
  rows.sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||
    b.mentions_4w-a.mentions_4w||(a.slug<b.slug?-1:a.slug>b.slug?1:0));
  if ((calculated?ranked!==10:ranked<Math.min(10,rows.length)||ranked>s.history_aggregate_points)||
      rows.slice(0,ranked).some((r,i)=>r.rank!==i+1||(calculated&&i>0&&rows[i-1].score<=r.score))) {
    return reject('상위 순위가 빠지거나 중복되어 비교할 수 없습니다.');
  }
  if (archive&&rows.reduce((sum,r)=>sum+r.mentions_4w,0)!==140) {
    return reject('기준 주 집계가 검증 기록과 일치하지 않습니다.');
  }
  return {ok:true,reason:'',week,status,source_url,rank_source:calculated?'calculated':'direct',rows,ranked};
}
