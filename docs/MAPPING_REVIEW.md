# 결과 먼저 · P0 질문 연결 승인표

**2026-12-29 수정 승인** · Q5는 batch-resize 전용, Q3는 dark-photo 후보군 전용. Q2는 참고만 한다. 직접 질문 1개와 후보군 1개 조건을 충족했다. [최종 결정](P0_DECISION.md)과 [AI별 전체 표](P0_MATRIX.md)를 우선한다. 시험 도구는 승인 대기 중이다.

## 변경 전 초안 · 아래 승인표와 요청은 효력 없음

출처: [GenRank.com](https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko) · 측정 주 2026-12-27 · 한국 전국 · 방법론 7.3  
순위는 AI 답변에 언급된 정도이며 품질 순위가 아닙니다.

## 사진 편집 소프트웨어 · software-creative-photo

사진 편집 검색 결과에서 무료 편집 질문의 소속 키와 일치하는 카테고리를 선택했다. questions.total 6개와 중복 없는 active 질문 6개가 일치했다. 각각의 results에서 응답 상태가 ok인 6곳을 확인했다. 수치는 이 주의 응답에서 동일 slug를 한 번 이상 언급한 AI 수다. 순서대로 GIMP, Photopea, PhotoScape X, 스냅시드, Canva다. 서로 다른 질문의 수를 더하지 않는다.

|번호|실제 질문과 원문 링크|AI 언급 수 (각 6곳 중)|연결 범위 제안|사람 승인|
|---|---|---|---|---|
|Q1|[셀카 보정 앱 추천해 줘](https://www.genrank.com/ko-kr/q/creative-photo-best-general)|0 · 0 · 0 · 2 · 0|제외 권고. 인물 보정 중심|미결|
|Q2|[가장 좋은 사진 편집 소프트웨어는?](https://www.genrank.com/ko-kr/q/photo-editing-software-ko)|3 · 2 · 0 · 1 · 2|어두운 사진의 일반 후보군 보조. 무료 여부 불명|미결|
|Q3|[무료로 쓰기 좋은 사진 편집 프로그램은?](https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko)|6 · 6 · 4 · 2 · 4|어두운 사진·배경 제거·용량 줄이기의 공통 무료 후보군. 기능별 추천 근거는 없음|미결|
|Q4|[필터 예쁜 카메라 앱 뭐가 있어?](https://www.genrank.com/ko-kr/q/creative-photo-best-general-2)|0 · 0 · 0 · 1 · 0|제외 권고. 필터 취향 중심|미결|
|Q5|[사진 여러 장 한 번에 크기 줄이고 보정하는 프로그램 추천해 줘](https://www.genrank.com/ko-kr/q/creative-photo-best-general-3)|1 · 0 · 4 · 1 · 1|용량 줄이기 조건부. 일괄 크기 조정과 300 KB 제한은 다름|미결|
|Q6|[전문 사진작가에게 가장 좋은 사진 편집 소프트웨어는?](https://www.genrank.com/ko-kr/q/photo-editing-software-professional-photographers-ko)|1 · 1 · 0 · 0 · 0|제외 권고. 전문가 대상|미결|

## 과제별 판단

|과제|검토할 질문|근거와 한계|승인|
|---|---|---|---|
|dark-photo|Q3, Q2 보조|노출 복원을 직접 묻지 않는다. 일반 편집 후보를 대상으로 시험한다고 표시할 때만 사용|미결|
|remove-background|Q3 후보군만|배경 분리를 추천했다는 표현 금지. 기능 유무 별도 확인 필요|미결|
|reduce-size|Q5, Q3 보조|픽셀 축소와 파일 바이트 감소를 구분한다. Q5에는 무료 제한도 없다|미결|
|read-document|없음|문자 복원과 OCR을 묻는 질문이 없다. 제외 권고|미결|

세 질문을 모두 직접 대응으로 간주할 근거가 부족하다. Q2와 Q3은 도구를 찾는 데만 쓰고 과제별 AI 추천으로 제시하지 않는 방안을 권한다. Q5에서 PhotoScape X는 4곳, Photopea는 0곳이지만 실제 압축 품질은 미측정이다.

## 카테고리 추천 · 대안 검증

scripts/p0-category.mjs가 matrix의 2026-12-06~2026-12-27 시작 주 4개를 사용한다. 6곳 확인, 상위 50행에서 아래 5개 slug를 검토용으로 지정했다. 무료 질문에도 등장하고 데스크톱·웹·모바일 후보를 포함한다. 무료 기능 지원과 제품 버전은 아직 검증하지 않았다. 4주 동안 한 번이라도 언급한 곳 수를 우선하고 동률은 카테고리 순위로 정렬한다. 이 값은 한 주의 언급 수와 교환할 수 없다. 질문 승인이 없으면 화면과 판정에 사용하지 않는다.

|도구|실제 slug|4주 언급 AI 수|카테고리 순위|
|---|---|---:|---:|
|GIMP|gimp-2|6|3|
|Photopea|photopea-2|6|7|
|PhotoScape X|photoscape-x-2|6|8|
|캔바 (Canva)|캔바-canva|6|10|
|스냅시드|스냅시드|5|9|

5개 모두 3곳 이상이라 이 집계만으로는 덜 알려진 후보를 구분하기 어렵다. 카테고리 대안은 후보 선정용으로만 제안한다. 한 주 단위의 질문 판정과 섞지 않는다. 명세상 카테고리 예외 승인 없이 P1로 넘기지 않는다.

## 실제 응답과 내부 필드의 대응

[공식 문서](https://www.genrank.com/api/v2/docs.md)와 아래 두 실행에서 저장한 JSON을 대조했다. 모든 경로는 /api/v2 기준이며 language=ko를 붙였다. categories 검색어는 사진 편집, rankings와 results에는 완료 주, matrix와 rankings에는 limit=50, questions에는 limit=200 및 offset=0을 사용했다.

|원본|내부 기준|
|---|---|
|runs[].status, scope, language, week_start|completed, national, ko 중 최신 week. results 및 rankings의 week_start와 대조|
|models[].model_id, name|surfaces[].id, name. retired 제외|
|categories[].key, name_ko, questions|카테고리 키와 질문 개수. results.question.categories 소속 확인|
|questions[].slug, text, status 및 total|questions[].slug와 text, 활성 여부. sourceUrl은 원문 링크 형식으로 구성|
|rankings[].slug, rank, previous_rank|후보 도구 식별자와 카테고리 rank, previousRank. 질문 순위와 구분|
|matrix.window, surfaces, rows[].cells[].model_id, trials, mentions|4주 대안만 사용. trials가 없는 곳 제외|
|results.methodology_version, responses[].model_id, status, entities[].slug|methodologyVersion, AI별 도구 ID 집합. 이번에는 전부 ok. empty, failed와 응답 누락은 missing 처리 예정|
|수집기|schemaVersion 1은 내부 규격. fetchedAt은 수신 시각. 브랜드 URL은 미확인 시 null|

## 실행 증거

[1차 7회](https://github.com/barohry/DefectGuard/actions/runs/52426029744) · [2차 12회](https://github.com/barohry/DefectGuard/actions/runs/52426191952) · 전부 HTTP 200. 응답 JSON은 실행별 임시 러너의 data/genrank/raw/2026-12-27/에 저장 후 러너 종료로 소멸했다. 키, 원문 답변, 인증 헤더는 저장소와 배포물에 포함하지 않는다. 아래 잔여량은 응답 시점 기준이다.

|회차|경로|분 잔여|일 잔여|월 잔여|수신 시각 UTC|
|---|---|---:|---:|---:|---|
|1-1|runs|29|999|9987|2026-12-29T01:33:41.604Z|
|1-2|models|28|998|9986|2026-12-29T01:33:41.786Z|
|1-3|questions/free-photo-editing-programs-ko/results|27|997|9985|2026-12-29T01:33:42.256Z|
|1-4|categories|26|996|9984|2026-12-29T01:33:42.839Z|
|1-5|categories/software-creative-photo/rankings|25|995|9983|2026-12-29T01:33:43.219Z|
|1-6|categories/software-creative-photo/matrix|24|994|9982|2026-12-29T01:33:43.571Z|
|1-7|categories/software-creative-photo/questions|23|993|9981|2026-12-29T01:33:44.076Z|
|2-1|runs|29|992|9980|2026-12-29T01:34:58.323Z|
|2-2|models|28|991|9979|2026-12-29T01:34:58.652Z|
|2-3|questions/free-photo-editing-programs-ko/results|27|990|9978|2026-12-29T01:34:58.894Z|
|2-4|categories|26|989|9977|2026-12-29T01:34:59.304Z|
|2-5|categories/software-creative-photo/rankings|25|988|9976|2026-12-29T01:34:59.617Z|
|2-6|categories/software-creative-photo/matrix|24|987|9975|2026-12-29T01:34:59.856Z|
|2-7|categories/software-creative-photo/questions|23|986|9974|2026-12-29T01:35:00.100Z|
|2-8|questions/creative-photo-best-general/results|29|985|9973|2026-12-29T01:35:00.875Z|
|2-9|questions/photo-editing-software-ko/results|28|984|9972|2026-12-29T01:35:01.655Z|
|2-10|questions/creative-photo-best-general-2/results|27|983|9971|2026-12-29T01:35:02.562Z|
|2-11|questions/creative-photo-best-general-3/results|26|982|9970|2026-12-29T01:35:03.131Z|
|2-12|questions/photo-editing-software-professional-photographers-ko/results|25|981|9969|2026-12-29T01:35:03.745Z|

## 사람이 반환할 파일

이 문서의 승인 칸에 승인 또는 제외를 표시하고, 과제별 허용 질문 번호와 사용 범위(후보군 전용 또는 직접 연결), 카테고리 대안 허용 여부와 승인일을 적는다. 직접 대응이 불충분하면 미승인으로 유지한다. 사진·정답·결과물·기준 승인 파일은 P0에서 받지 않는다.
