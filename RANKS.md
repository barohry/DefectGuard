# GenRank 순위를 읽는 방법과 배포 절차

## 무엇을 비교하나요?

[출처 GenRank.com](https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko)에서 한국어로 무료 사진 편집 프로그램을 묻는 질문을 사용했습니다. 그 질문의 순위는 일반 추천에서 얼마나 앞에 나오는지 보여 줍니다. 반도체 SEM에 대한 직접 추천이나 검출 성능 순위로 해석하지 않습니다. 사용자 조건에 맞춰 GenRank 상위 후보를 먼저 정한 다음, 같은 조건으로 실험한 도구만 성능 비교에 사용합니다.

공개판은 2026년 12월 27일 기준으로 고정되어 자동 갱신하지 않습니다. 연결된 원문의 현재 순위는 달라질 수 있습니다. 이때 한 질문 전체의 종합 순위 필드는 비어 있었습니다. 6개 AI의 4주 이력에서 10개 도구에 관한 240개 기록을 확인하고 [GenRank 산정 방식](https://www.genrank.com/methodology)의 v7.3에 맞춰 순위를 재계산했습니다. 각 모델의 가중치에 25를 곱하고, 해당 모델이 실제 언급한 각 위치에 대해 1과 그 위치의 상용로그를 더한 값으로 나눠 합산했습니다. 최근 4주에 언급이 많더라도 답변 내 위치와 모델별 가중치에 따라 순위가 달라집니다.

| 시험한 도구 | 재계산한 질문 순위 | 표시 점수 | 최근 4주 언급 |
|---|---:|---:|---:|
| Photopea | 1 | 81.2 | 24 / 24 |
| GIMP | 2 | 73.2 | 23 / 24 |
| Canva | 3 | 40.1 | 14 / 24 |
| Darktable | 4 | 31.6 | 11 / 24 |
| RawTherapee | 9 | 15.9 | 6 / 24 |

상위 10개 순서와 소수 첫째 자리 점수, 언급 횟수는 해당 주의 공개 기록과 일치했습니다. 나머지 13개의 순위는 비워 둡니다. 도구별 주간 및 4주 언급 수는 같은 답변 안에서 한 도구를 한 번만 셉니다. 답변 하나가 여러 도구를 언급할 수 있습니다. 원래의 종합 순위가 직접 제공되는 경우에는 그 주의 종합 이력과 일치하는 연속 순위를 별도 표시합니다. 종합 순위와 재계산 순위를 혼합하지 않습니다.

## 서버와 클라이언트

서비스는 같은 출처의 `GET /api/genrank`만 읽습니다. Worker는 비밀 변수로 보관한 키를 사용해 아래 두 경로를 순서대로 조회합니다. 자유 입력이나 다른 질의는 받지 않습니다.

- `GET https://www.genrank.com/api/v2/questions/free-photo-editing-programs-ko/results?language=ko`
- `GET https://www.genrank.com/api/v2/questions/free-photo-editing-programs-ko/history?language=ko&weeks=4`

`worker.mjs`는 이력과 현재 응답의 일치, 모델별 가중치, 해당 주 및 기간을 검사합니다. 24시간 또는 한국 시간 기준 다음 일요일 0시 중 먼저 도달한 시점부터 첫 접속 때 갱신합니다. D1의 한 행에 필요한 요약만 저장합니다. 사용자 브라우저에는 응답 본문과 인용 목록, 내부 모델 식별자, 인증 키가 전달되지 않습니다. 동시 요청 시 한 번만 갱신하며 갱신 실패 후 재시도 간격은 한 시간입니다. 현지 시계 오차, 갱신 지연, API 장애가 있으면 최신 비교가 중단될 수 있습니다.

`ranks.mjs`는 확인된 기준 주 자료와 Worker의 투영된 응답만 대상으로 합니다. 실시간 응답은 live 또는 cached 상태인지 확인합니다. 날짜가 지나거나 후보가 중복되거나 순위 산출 근거가 불완전하면 그 자료를 채택하지 않습니다. 이때 고정 자료를 쓴다면 반드시 과거 측정 주로 표시해야 합니다. 외부에서 가져온 JSON의 자체 상태 문자열은 출처 증명이 될 수 없습니다.

## 네트워크 없는 테스트

Node.js 24에서 아래 명령을 실행합니다. 범용 저장소에서는 picker 폴더 안에서, 공개 후보 묶음에서는 이 문서가 있는 폴더에서 시작합니다.

~~~powershell
node test-ranks.mjs
node test-worker.mjs
~~~

첫 검사는 기준 주 파일의 SHA-256, 공개 상위 10개, 누락된 13개, 순위가 바뀌는 다음 주 예시와 비정상 입력 거부를 검사합니다. 두 번째는 메모리 SQLite와 모의 API로 캐시 동시성, 주차 변경, 오류와 키 노출 방지, 정적 파일 응답을 검사합니다. 실제 Cloudflare 구성과 API 한도는 이 검사에 포함되지 않습니다.

## 배포 담당자용 절차

공개 승인 후에만 실행합니다. 아래는 배포를 위한 안내입니다. 이 패키지를 생성하는 과정에서 실제 배포나 계정 변경은 수행하지 않았습니다.

1. 공개하려는 저장소에 정적 파일 폴더 `public/`과 Worker 소스, 순위 어댑터, SQL, 테스트, 출처 및 사용 조건만 의도한 범위로 들어가는지 확인합니다. 과거 API 응답, 개인 작업 폴더 및 키를 포함하지 않습니다. `.dev.vars*`, `.env*`, `.wrangler/`, `node_modules/`, `wrangler.toml`은 버전 관리에서 제외합니다.
2. [Cloudflare D1 설명서](https://developers.cloudflare.com/d1/get-started/)에 따라 로그인하고 새 전용 DB를 준비합니다. 기존에 생성한 전용 DB가 있다면 재사용합니다. 아래 명령은 기존 설정 파일이 없는 신규 프로젝트를 기준으로 합니다.
   
~~~powershell
npx wrangler login
npx wrangler d1 create defectguard-cache
Copy-Item -LiteralPath wrangler.example.toml -Destination wrangler.toml
~~~

3. `wrangler.toml`의 database_id를 D1 식별자로 바꿉니다. SITE_URL은 실제 배포할 HTTPS 사이트의 루트 주소로 설정합니다. Worker가 HTML의 `https://defectguard.invalid/`를 이 주소로 교체합니다. 요청의 Host 값을 신뢰하지 않습니다. 사이트맵 등 별도 파일은 배포 주소에 맞게 미리 생성해야 합니다. [정적 파일 설정](https://developers.cloudflare.com/workers/static-assets/binding/)에서 ASSETS와 Worker 우선 실행을 유지합니다.
4. DB를 초기화하고 승인된 공개 환경에 배포합니다. 키는 [Workers 비밀 변수](https://developers.cloudflare.com/workers/configuration/secrets/)에만 입력합니다. 키가 준비되기 전에는 API가 미설정 상태를 반환합니다.

~~~powershell
npx wrangler d1 execute defectguard-cache --remote --file=./schema.sql
npx wrangler deploy
npx wrangler secret put GENRANK_API_KEY
~~~

5. 배포 후 첫 화면과 도구별 주소, 표시된 출처 링크, 측정 주, canonical과 공유 이미지, 모바일 조작을 실제 브라우저에서 검사합니다. `/api/genrank`에는 키가 없어야 하며 정상 접속 시 첫 실시간 조회 뒤 같은 주의 재접속에서 캐시가 동작해야 합니다. 오류 시 과거 측정값이 최신처럼 표시되지 않는지 확인합니다.
