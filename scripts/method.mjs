import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {validate,tasks} from './fetch-genrank.mjs';
const read=f=>JSON.parse(readFileSync('data/genrank/'+f+'.json'));
const s=validate(read('latest')),a=read(s.week+'.audit');
const counts=tasks.map(t=>{
 const slug=t.questionSlugs[0],r=a.filter(x=>x.slug===slug);
 assert(new Set(r.map(x=>x.week+'/'+x.id)).size===r.length&&r.length<=24);
 const weeks=Array.from({length:4},(_,i)=>new Date(Date.parse(s.week)-604800000*i).toISOString().slice(0,10));
 assert(r.every(x=>weeks.includes(x.week)&&typeof x.listed==='boolean'&&typeof x.body==='boolean'));
 const mismatch=r.filter(x=>x.listed!==x.body);
 return '<tr><th><a href="https://www.genrank.com/ko-kr/q/'+slug+'">'+t.title+'</a></th><td>'+r.length+'/24</td><td>'+r.filter(x=>x.listed).length+'</td><td>'+r.filter(x=>x.body).length+'</td><td>'+mismatch.length+'</td></tr>';
});
mkdirSync('public/method',{recursive:true});
const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Photopea 언급을 확인한 방법 | 결과 먼저</title>
<style>body{max-width:44rem;margin:auto;padding:1rem;font:100%/1.65 system-ui;color:#172c36}h1{line-height:1.3}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #abc;padding:.25rem;text-align:center}a{color:#075b60;display:inline-block;min-height:44px}p{overflow-wrap:anywhere}</style>
<main><h1>Photopea가 답변에 있었나요?</h1>
<p>출처: <a href="https://www.genrank.com/">GenRank.com</a> · ${s.week} 측정 주까지 4주 · GenRank.com 집계 기준</p>
<p>순위는 AI 답변에 언급된 정도이며 품질 순위가 아닙니다.</p>
<table><caption>질문별 Photopea 확인 건수</caption><thead><tr><th>과제</th><th>확인</th><th>목록</th><th>본문</th><th>불일치</th></tr></thead><tbody>${counts.join('')}</tbody></table>
<p>질문마다 6개 AI의 4주 답변을 대조했습니다. 같은 AI의 반복 측정이 포함됩니다. 목록은 도구 ID, 본문은 영문 대소문자와 띄어쓰기·문장부호를 정리한 뒤 영문명과 한글 표기를 검색한 결과입니다. 누락된 답변은 분모에서 제외합니다.</p>
<p>두 값이 다를 때는 API 목록을 집계에 사용합니다. 불일치 원인은 확인되지 않았습니다. 본문 표기는 추천이나 도구 성능을 보장하지 않습니다. 어두운 사진 과제는 무료 편집 질문에서 추천된 도구를 이 과제로 시험합니다.</p><h2>어두운 사진 시험의 한계</h2><p>사진 2장과 시험자 1명의 결과로 도구의 일반 성능을 판단할 수 없습니다. 자동 보정과 수동 조절은 조건이 달라 방식과 통과 여부만 표시하며 순위를 매기지 않습니다. 인위적으로 어둡게 만들어 야간 촬영의 노이즈는 반영하지 못합니다.</p></main></html>`;
writeFileSync('public/method/index.html',html);
