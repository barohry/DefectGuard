# DefectGuard 1.4 · SEM 전처리 선택기

**연구자가 축소된 전자현미경 영상을 다시 확대하기 직전, AI가 추천한 무료 사진 편집 도구 중 어떤 설정에서 결함을 더 잘 검출했는지 확인합니다.** 입력 자료를 서비스에 업로드할 필요가 없습니다.

[공개 서비스 실행](https://barohry.github.io/DefectGuard/) · [실험 방법과 채점 기준](MEASUREMENTS.md) · [GenRank 원 질문](https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko)

## 실험으로 바뀐 추천

일반 사진 편집 1위 Photopea의 평균 재현율은 85.89%였습니다. AI 상위 3개 중에서는 Canva가 86.55%로 앞섰습니다. 두 방법 모두 재현율 50%에 미달한 사례는 같은 6장이었습니다. 상위 10개 안에서 실측으로 확인한 5종 중 RawTherapee는 87.97%로 가장 높았고 누락은 4장이었습니다. 전체 밝기 오차가 가장 작은 통과 후보는 Photopea입니다. 공정 자료나 개인 영상을 외부 편집기에 보내지 마세요.

## 내 SEM 파일 점검

화면 위에서 ‘내 SEM 파일 점검’을 열고 공개 예제 또는 8비트 PNG·JPEG 한 장을 선택합니다. 두 파일의 크기와 위치가 같다면 밝기 차이도 계산할 수 있습니다. 선택기에 반영하는 정보는 직접 확인한 입력 조건과 희망 출력 형식 두 가지입니다. 개인 파일을 자동 채점하거나 결함으로 판정하지 않습니다. [입력 규격과 한계](DIAGNOSIS.md)를 확인하세요.

## 1분 사용법

1. 압축을 풀고 DefectGuard_Picker_v140.html을 엽니다. 이 파일은 키 없이 2026년 12월 27일 측정 주의 저장된 응답으로 동작합니다.
2. 120px 축소본, PNG 유지, 결함 검출을 선택합니다. 일반 사진 편집 질문의 상위 범위를 3개, 5개, 10개로 늘려 보세요. 동일한 실험 기준을 통과한 후보 중 재현율이 가장 높은 도구가 Canva, Darktable, RawTherapee 순으로 바뀝니다. 도구를 직접 제외할 수도 있습니다.
3. 사례 001에서 50% 누락 판정이 달라지는 과정을 봅니다. 두 패널 모두 같은 기준 영상 위에 모델이 검출한 부분, 빠진 부분, 과다 검출한 부분을 나눠 표시합니다. 한 장의 결론을 일반화하지 않도록 91장의 대응 비교를 함께 표시합니다.
4. 전체 밝기 보존, 480px 원본 보유 또는 JPEG 품질 30 조건을 선택해 결과가 바뀌는지 확인합니다. 관심 도구 선택은 오른쪽 추천과 대조할 기준을 바꿉니다. 추천 대상을 제한하려면 사용 가능 도구를 변경하세요.
5. 추천된 작업표, 125장 수치 또는 RawTherapee 크기 조절 설정을 열어 저장하거나 복사합니다. 브라우저가 다운로드를 차단해도 선택한 내용은 화면에서 복사할 수 있습니다. 공개 예제 한 장을 내려받아 따라 할 수 있습니다. 조건 기억을 누른 경우에만 선택 항목을 현재 브라우저에 저장합니다.

## GenRank 데이터가 결정하는 범위

[출처 GenRank.com · 일반 사진 편집 프로그램 질문](https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko)에서 6개 AI의 답변에 등장한 23개 후보를 얻었습니다. 4주 이력 240개로 복원한 상위 10개 순위·점수·언급 수를 같은 주 공개 화면과 대조했습니다. 질문 자체는 SEM 전용 질문이 아닙니다. 미확인 13개 순위는 비워 둡니다.

질문 순위가 바뀌면 후보군, 비교 기준, 미검증 표시와 추천 결과가 달라질 수 있습니다. 순위는 성능에 가산하지 않습니다. 통과 후보 중 평균 재현율은 높은 순, 원본 대비 밝기 RMSE나 경계 MAE는 낮은 순입니다. 동점은 IoU, 질문 순위 순으로 풉니다. 측정하지 않은 조건을 통과로 간주하지 않습니다.

- GET https://www.genrank.com/api/v2/questions/free-photo-editing-programs-ko/results?language=ko
- GET https://www.genrank.com/api/v2/questions/free-photo-editing-programs-ko/history?language=ko&weeks=4

웹판에서는 서버가 인증하고 수치만 전달합니다. 브라우저는 같은 사이트의 /api/genrank에 요청합니다. 현재 측정 주를 확인하지 못하면 화면에 표시한 기준 주로 돌아갑니다. [서버 설정과 갱신 기준](RANKS.md)을 참고하세요.

## 재현 및 실행

Node.js 24 환경 기준입니다. 기본 빌드와 다섯 가지 수치·서버 검사는 별도 패키지나 인터넷 연결이 필요 없습니다. 아래 명령은 이 문서가 있는 폴더에서 실행하세요.

~~~powershell
node build.mjs
node build.mjs --check
node test-picker.mjs
node test-evidence.mjs
node test-ranks.mjs
node test-worker.mjs
node test-diagnosis.mjs
~~~

- build.mjs는 오프라인 단일 HTML, 첫 화면과 상위 10개 도구의 개별 정적 HTML을 생성합니다. 각 주소에 시작 조건과 출처가 첫 HTML부터 들어갑니다. public 디렉터리는 서버용입니다. 로컬 열람용 파일은 DefectGuard_Picker_v140.html입니다.
- test-evidence.mjs는 1,500행과 60개 검출 결과의 지표, 부트스트랩 구간, 통과 기준을 다시 계산합니다. 밝기 원본은 전체 연구 패키지에서 검산합니다.
- test-browser.cjs는 별도의 Playwright와 Chromium이 있는 환경에서 실행합니다. 인터넷을 차단한 모의 경로로 브라우저 상태 전환과 내보낼 파일의 바이트를 점검합니다. TEST_NATIVE_DOWNLOAD=1로 설정하면 실제 브라우저 파일 저장까지 검사합니다.
- 배포용 설정에는 환경별 D1 식별자와 실제 HTTPS 원점을 지정합니다. wrangler.example.toml의 예시 도메인은 공개 주소가 아닙니다. GENRANK_API_KEY는 서버의 비밀 변수로만 둡니다. 공개 직전에는 실제 저장소와 배포 화면, 검색 노출, 계정과 데이터 이용 권한을 검토하세요.

## 근거와 사용 범위

[실험 방법](MEASUREMENTS.md)과 [원자료 출처](https://zenodo.org/records/16895427)를 확인하세요. Kofler & Hasić (2025), Carinthia-S, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). 예시 기준 영상과 축소 입력, 주석 및 모델 검출 범위를 다시 표현한 시각화, 도구별 재확대와 압축 실험 수치가 포함됩니다. 실제 장비로 얻은 저·고해상도 쌍은 아닙니다. 원본 보존과 연구용 비교를 우선하며 치수·불량·공정 투입을 승인하지 않습니다.

GenRank 자료는 지정 질문 한 건의 API에서 얻은 파생 수치입니다. 사이트를 수집하거나 전체 지수를 재배포하지 않습니다. 개발에 OpenAI ChatGPT·Codex를 사용해 설계, 구현, 실험 및 검사 코드를 작성하고 문구를 다듬었습니다. 이전 v1.0 일부 코드에 Claude Code 정적 검토를 사용했습니다. 이 버전의 별도 Claude 검토는 대기 중입니다. 공개 제출 시 실제 참여 범위와 데이터 출처를 최종본과 대조하세요.

## 정적 웹 배포

공개 호스트가 단순 정적 파일만 지원한다면 실제 주소와 비어 있는 대상 폴더를 전달하세요.

~~~sh
node static.mjs https://example.org/DefectGuard/ docs
~~~

공식 질문의 API 저장본만 표시하는 11개 경로와 사이트맵을 만들고 링크를 검사합니다. 이 모드에서는 실시간 요청을 하지 않습니다. 주차 갱신에는 별도의 Worker와 D1 및 서버 키가 필요합니다. 업로드 대상에 비공개 인증 응답, 개인 이미지 또는 서버 키를 넣지 마세요.
