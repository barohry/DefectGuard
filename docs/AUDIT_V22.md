# DefectGuard v2.2.0 감사 · P0

2026-12-29 KST. 기준은 [공개 저장소 main](https://github.com/barohry/DefectGuard/commit/5429597dbe3168b96d3706236031efd5b69b95d0)과 당시 배포한 115개 파일이다. package.json 버전은 2.2.0이다. 최초 조회에서 v2.2.0 태그와 v3 브랜치가 확인되지 않아 main 커밋에서 v3를 분기했다. main과 기존 배포는 변경하지 않는다.

## 실행 구조

v3의 첫 변경은 이 문서 하나다. P0 임시 실행에서 기준 커밋에 v2.2.0 태그를 생성한 후 GitHub에서 같은 SHA를 확인했다. 임시 실행 정의는 두 차례 확인 후 제거한다. 상시 워크플로에는 변경이 없다. [질문 검토표](MAPPING_REVIEW.md)에 API 대조와 호출 잔여량을 기록했다.

- 프레임워크 없이 Node ES 모듈과 브라우저 JS, CSS를 쓴다. package.json에 런타임 의존성이 없다. app.mjs, render.mjs, engine.mjs, ranks.mjs가 화면·선택·순위, reliability.mjs와 verify.mjs가 검증을 담당한다.
- node build.mjs가 단일 HTML과 public을 생성한다. static.mjs가 public에서 프로젝트 경로, canonical, 링크, 자산과 사이트맵을 검사한다. 루트와 도구 10종이 기존 11개 경로다. docs에도 정적 사본이 있다. 배포 대상은 별도 _site이므로 감사 문서와 비공개 캐시를 복사하지 않는다.
- npm test는 빌드 일치, 선택기, 순위, Worker, 근거, 진단, 주간판, 신뢰구간, 신뢰성, CSV와 로트 검사를 실행한다. npm run test:browser는 Playwright 기반 브라우저·정적판·검증 UI 시험이다. test-age.cjs는 주간판 경과 시간을 따로 시험한다. 브라우저 시험은 현행 주간 CI에 없다.
- .github/workflows/genrank-weekly.yml은 일요일 03시 17분 UTC(한국 12시 17분) 및 수동 실행, main 한정, 동시 실행 대기 방식이다. Node 24에서 npm test 후 weekly.mjs가 GENRANK_API_KEY 환경 변수를 사용한다. worker.mjs의 질문 results 및 history 처리로 무료 사진 편집 질문 1개의 집계만 .weekly.json에 쓴다. 기존 예외 처리와 출처 검증을 유지한다.
- 직전 주 캐시를 .prior.json으로 복구한 뒤 build.mjs --weekly, static.mjs https://barohry.github.io/DefectGuard/ _site --weekly, check-weekly.mjs를 실행한다. 검증 후 주차 캐시를 저장하고 Pages artifact를 올린다. 성공한 빌드만 deploy-pages로 배포한다. 실패하면 이전 사이트가 유지된다. RANKS.md의 고정판 설명은 배포 워크플로와 구분한다. Worker 별도 호스팅은 현행 Pages의 필수 조건이 아니다.

## v3 경로 대응 및 경계

| 명세 | 기존과의 연결 |
|---|---|
| data/genrank/raw/{week}/ | 신규 비공개 경로. git 제외 및 public·docs·_site 복사 금지 |
| data/genrank 및 tasks, tools, criteria, trials | 기존 data의 SEM CSV와 분리. 승인 전 생성·배포하지 않음 |
| scripts, src/lib, tests | 기존 루트 mjs와 test-*.mjs/cjs 유지. P0 확인용 작업은 scripts에 격리 |
| public/trials | public은 생성물. 이후 승인된 파일만 빌드 단계에서 복사 |
| docs | 기존 정적 사본 공존. 감사와 승인 문서는 Pages 원본이 아님 |
| /lab/sem/ | 기존 measurements.json 및 validation.json과 research/external_counts.json을 구분. 125장과 외부 514장을 합산하지 않음 |

[API v2 공식 문서](https://www.genrank.com/api/v2/docs.md) 기준 한국어는 language=ko, matrix는 4주 누계, results는 지정 주 질문의 응답이다. 두 단위를 섞지 않는다. P0에서는 질문·후보 확인만 진행하며 승인, 측정, 판정, UI 변경은 하지 않는다.
