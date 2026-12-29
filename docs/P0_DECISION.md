# P0 수정 승인과 시험 도구 검토 · 2026-12-29

**후속 결정** · 아래 제안은 초기 기록이다. 과제별 최종 도구는 [승인 목록](../data/tasks.json)을 따르며, [시험 안내](TRIAL_GUIDE.md)의 측정 기준은 고정 전이다. 배경 제거는 제외했다.

출처: [GenRank.com](https://www.genrank.com/ko-kr/q/creative-photo-best-general-3) · 측정 주 2026-12-27  
순위는 AI 답변에 언급된 정도이며 품질 순위가 아닙니다.

## 승인된 범위

- batch-resize는 Q5만 사용한다. 사진 10장 한 묶음에 긴 변 1600px와 같은 밝기 보정을 적용한다. 완료 수, 규격, 보정, 경과 시간을 기록한다. 한 묶음 한 번, 300초 이하에 10장 전부 충족하는 조건은 초안이다. 보정값·검사법·시작과 종료 시점은 결과물 제작 전 사람의 승인이 필요하다.
- dark-photo는 [Q3](https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko)만 사용한다. 무료 편집 질문에서 추천된 도구를 이 과제로 시험한다. 사진 2장과 기존 ΔE2000 상대 개선 기준 초안을 유지한다.
- Q2는 참고용이다. 질문을 합산하지 않는다. Q3에서 3곳 이상이고 Q5에서 0곳인 도구도 비교표에 남긴다. 이번 주는 Photopea와 Darktable이다. 미시험 도구는 판정 보류로 표시하고 Q5 언급은 그대로 0이다.
- 배경 제거는 보류하고 문서 가독성과 단일 용량 축소는 제외한다. 종전의 3개 질문 조건은 직접 1개와 후보군 1개로 대체한다. 카테고리 대안은 사용하지 않는다.

## A~C · [전체 AI별 언급 및 4주 추이](P0_MATRIX.md)

최신 Q5 28개, Q3 17개, 공통 7개다. 4주에 걸쳐 62개 식별자가 등장했다. 각 응답에서 도구 ID를 한 번만 센다.

Photopea는 Q5 24개 응답 모두에서 photopea-2가 없고 본문에도 해당 표기가 없었다. 유니코드 NFKC 정규화, 소문자화, 띄어쓰기·문장 부호·서식 문자 제거 후 photopea, 포토피아, 포토피어, 포토피, 포토페아, 포토피에이를 대조했다. 모든 오탈자를 배제할 수는 없다. Q3는 매주 API 목록 6곳이며 본문은 날짜순 6·6·6·5곳이다. 최신 Google AI 개요는 API 목록에 있으나 답변 본문에 표기가 없어 재조회로 확인했다. 차이가 생긴 원인은 미확인이다.

권장 문구는 “12월 27일 주간 GenRank 도구 목록에서 Photopea는 무료 편집 6곳, 일괄 축소·보정 0곳에 등장했습니다.” 본문 일치 건수는 별도 주석으로 표기한다. 실제 지원 여부는 시험 전까지 판정 보류다.

## D · 관련 질문 검색

배경 제거 0건 · 누끼 0건 · 배경 지우 0건 · 이미지 압축 0건 · 사진 압축 0건 · 이미지 변환 0건 · 사진 변환 0건 · 이미지 용량 0건 · 파일 변환 0건 · 사진 용량 0건 · 배경 1건 · 압축 2건 · 변환 0건 · 이미지 2건.

후속 카테고리의 질문을 모두 확인했다. AI 이미지 생성기 5개, 일본 드라마 5개, 정원 및 원예용품 12개, PC 유틸리티 5개. PC 유틸리티의 일반 압축 프로그램 질문은 이미지 전용 질문이 아니다. 검색 범위에서 배경 제거·이미지 압축·변환 직접 질문은 확인되지 않았다. 전체 인덱스에 없다는 의미는 아니다.

## E~F · 제안 5종, 사람 승인 전

무료 사용이 가능한 환경을 우선하고 Q5 상위권에서 선정하되 Photopea는 질문별 차이 확인을 위한 대조군이다. 공식 안내와 실험 결과는 구분한다. 전부 미시험이고 실제 시험 시간과 통과 여부는 null이다.

|도구|Q5 / Q3|공식 안내와 확인 한계|
|---|---|---|
|PhotoScape X|4 / 4|[개발사 앱 설명](https://apps.apple.com/us/app/photoscape-x-photo-editor/id929507092?mt=12)에 Batch 명시. [공식 사이트](https://x.photoscape.org/)는 열리지 않아 Windows 무료판에서 긴 변과 밝기 동시 적용은 미확인|
|XnConvert|2 / 0|[공식 기능표](https://www.xnview.com/en/xnconvert/)에서 일괄 크기 변경과 밝기 조정 확인. 개인·교육 등 무료 범위 확인 필요|
|FastStone Photo Resizer|2 / 0|[공식 기능표](https://www.faststone.org/FSResizerDetail.htm)에서 일괄 크기와 색상 효과 확인. 밝기 수치 지정은 시험 필요. 개인·교육용 무료|
|알씨|2 / 0|[크기 변경](https://secure.altools.co.kr/support/FaqView.aspx?cate=0&idx=488&key=&menu=altools&product=etc&subCate=0)과 [전체 밝기 적용](https://secure.altools.co.kr/support/Faq_Total_View.aspx?idx=1188&key=&page=1) 확인. 두 단계가 필요할 수 있음|
|Photopea|0 / 6|[일괄 포맷 변환](https://www.photopea.com/tuts/batch-convert-images-online-no-upload/) 및 [액션](https://www.photopea.com/learn/actions) 확인. 한 묶음에 규격·밝기를 함께 적용하는 조건은 미확인|

Q5 공동 최다인 라이트룸(4 / 0)은 [여러 장 편집 복사](https://helpx.adobe.com/si/lightroom/desktop/edit-photos/edit-photos.html)를 지원하지만 [데스크톱 체험판](https://www.adobe.com/products/photoshop-lightroom/free-trial-download.html)은 유료 전환 조건이 있어 별도 비교 후보로 남긴다. Lightroom Classic과 구분한다. 자동 결제나 가입은 진행하지 않았다.

5종 모두 두 과제를 수행하면 5개 묶음과 개별 10장이며 파일은 최대 60장이다. 기능 없음이 확인되면 사유를 기록하고 결과를 만들지 않는다. 측정 전 후보 수나 소요 시간을 실적으로 표시하지 않는다.

## 호출 기록

[실행 1](https://github.com/barohry/DefectGuard/actions/runs/52428261150)과 [실행 2](https://github.com/barohry/DefectGuard/actions/runs/52428485350) 합계 28회, 모두 language=ko. 원문은 임시 러너에서만 처리했다. 공식 안내 확인은 별도 웹 조회다.

|회차|경로|HTTP|분·일·월 잔여|시각 UTC|
|---|---|---|---|---|
|1-1|runs|200|29 · 980 · 9968|2026-12-29T01:50:39.300Z|
|1-2|questions/free-photo-editing-programs-ko/results|200|28 · 979 · 9967|2026-12-29T01:50:39.485Z|
|1-3|questions/creative-photo-best-general-3/results|200|27 · 978 · 9966|2026-12-29T01:50:39.706Z|
|1-4|questions/free-photo-editing-programs-ko/results|200|26 · 977 · 9965|2026-12-29T01:50:40.475Z|
|1-5|questions/creative-photo-best-general-3/results|200|25 · 976 · 9964|2026-12-29T01:50:40.966Z|
|1-6|questions/free-photo-editing-programs-ko/results|200|24 · 975 · 9963|2026-12-29T01:50:41.486Z|
|1-7|questions/creative-photo-best-general-3/results|200|23 · 974 · 9962|2026-12-29T01:50:42.023Z|
|1-8|questions/free-photo-editing-programs-ko/results|200|22 · 973 · 9961|2026-12-29T01:50:42.496Z|
|1-9|questions/creative-photo-best-general-3/results|200|21 · 972 · 9960|2026-12-29T01:50:42.990Z|
|1-10|categories|200|20 · 971 · 9959|2026-12-29T01:50:44.767Z|
|1-11|categories|200|19 · 970 · 9958|2026-12-29T01:50:45.164Z|
|1-12|categories|200|18 · 969 · 9957|2026-12-29T01:50:45.657Z|
|1-13|categories|200|17 · 968 · 9956|2026-12-29T01:50:46.036Z|
|1-14|categories|200|16 · 967 · 9955|2026-12-29T01:50:46.425Z|
|1-15|categories|200|15 · 966 · 9954|2026-12-29T01:50:46.873Z|
|1-16|categories|200|14 · 965 · 9953|2026-12-29T01:50:47.478Z|
|1-17|categories|200|13 · 964 · 9952|2026-12-29T01:50:47.841Z|
|1-18|categories|200|12 · 963 · 9951|2026-12-29T01:50:48.252Z|
|1-19|categories|200|11 · 962 · 9950|2026-12-29T01:50:48.634Z|
|2-1|questions/free-photo-editing-programs-ko/results|200|29 · 961 · 9949|2026-12-29T01:52:01.535Z|
|2-2|categories|200|28 · 960 · 9948|2026-12-29T01:52:02.335Z|
|2-3|categories|200|27 · 959 · 9947|2026-12-29T01:52:02.991Z|
|2-4|categories|200|26 · 958 · 9946|2026-12-29T01:52:03.480Z|
|2-5|categories|200|25 · 957 · 9945|2026-12-29T01:52:03.980Z|
|2-6|categories/software-ai-image/questions|200|24 · 956 · 9944|2026-12-29T01:52:04.587Z|
|2-7|categories/content-tv-jdramas/questions|200|23 · 955 · 9943|2026-12-29T01:52:05.150Z|
|2-8|categories/products-home-garden/questions|200|22 · 954 · 9942|2026-12-29T01:52:05.802Z|
|2-9|categories/software-lifestyle-pc-utilities/questions|200|21 · 953 · 9941|2026-12-29T01:52:06.251Z|
