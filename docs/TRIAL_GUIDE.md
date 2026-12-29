# 결과 먼저 · 고정된 시험 안내

[기준 v2](../data/criteria.json) · 2026-12-29 11시 38분 13초 KST · [고정 커밋](https://github.com/barohry/DefectGuard/commit/abe893d6c2040ff6ce69d8a215933851c0d92e5c) · [무작위 순서 및 기록표](TRIAL_RECORD.csv)

Google HDR+ 자료 중 연습과 본 시험에 서로 다른 사진을 사용한다. [출처](https://hdrplusdata.org/dataset.html) Hasinoff 외, 2016, Burst photography for high dynamic range and low-light imaging on mobile cameras. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). 방향 정규화, 메타데이터 제거, 재인코딩 또는 밝기 변경을 거친 사진을 공유할 때는 크레딧과 변경 사실, 동일 라이선스를 함께 유지한다.

## 지금 할 일 · PhotoScape X 연습만

1. [연습 자료](https://github.com/barohry/DefectGuard/actions/runs/52434639839)의 DefectGuard-Practice를 받아 압축을 푼다. batch의 P01~P06은 가로, P07~P10은 세로다. dark에는 PD01 한 장이 있다. 본 시험 입력은 섞지 않는다. 원본을 덮어쓰지 않는다.
2. 운영체제, 무료판 버전, 도움말 학습 시간을 적는다. 환경에 따라 메뉴 명칭이 다를 수 있다. 공식 기능만 사용하고 외부 스크립트와 플러그인은 쓰지 않는다.
3. 일괄 편집을 열고 이전 설정을 초기화한다. 폴더 준비 후 파일 선택 직전에 시간을 잰다. P01~P10을 한 번에 넣고 자르기 없이 비율 유지, 긴 변 1600px로 설정한다. 긴 변이 없으면 1600×1600 경계 안에 맞춤과 여백 없음이 가능한지 확인한다.
4. 색상 또는 밝기에서 10장에 동일한 설정 한 가지를 적용한다. 별도 연습 출력 폴더에 P01~P10 기본 이름을 유지해 일괄 저장한다. 마지막 파일 저장 시 중지한다. 출력 파일을 개별 수정하지 않는다. 수동으로 10장을 따로 처리하지 않는다.
5. 별도로 PD01만 사진 편집에서 열고 시간을 잰다. 공식 자동 보정이 있으면 딱 한 번 적용한다. 없으면 노출 또는 밝기 중 하나만 보고 조절한다. 크기·방향 유지, PD01.png로 다른 폴더에 저장하고 시간을 적는다. 정상 원본은 열지 않는다.
6. 두 작업의 소요 시간, 설정, 막힌 메뉴, 출력물과 오류를 별도 연습 메모에 남긴다. 연습은 본 시험 15행에 넣지 않는다. 프로그램 오류가 발견되면 오류만 수정하고 기준은 유지한다.

## 본 시험 · 이후 별도 진행

시험자 1명이 각 도구를 별도 연습 후 기록표 순서대로 사용한다. 학습 시간은 별도이고 본 시험은 파일 선택 직전부터 최종 저장까지다. 무료 환경에서 기능이 확인되지 않으면 pending으로 두고, 기능 부재를 확인해야 unsupported로 변경한다. 유료 전환이나 가입을 진행하지 않는다.

### 일괄 축소·보정

B01~B10 JPG 10장(가로 6, 세로 4, 긴 변 3000px 이상). 파일명은 확장자를 제외한 이름으로 일대일 대응하며 중복·누락·뒤바뀐 연결은 실패다. 폴더를 분리하고 10장에 동일한 설정을 적용한다. 방향과 내용은 육안으로도 확인한다. 300초 이내, 전부 긴 변 1599~1601px, 비율 유지(짧은 변 오차 1px 이내)여야 한다.

채점기만 무보정 원본을 각 결과 크기로 LANCZOS 축소한다. 사진마다 평균 L* 증가 3~15, RGB 세 채널이 모두 250 이상인 픽셀 비율 증가 5%p 이하를 동시에 요구한다. 전부 만족해야 한 묶음 통과다. 밝기와 흰색 지표만으로 미적 품질이나 모든 손상을 판별할 수는 없다.

|도구|따라 할 순서|주의|
|---|---|---|
|[PhotoScape X](https://apps.apple.com/au/app/photoscape-x-photo-editor/id929507092?mt=12)|일괄 편집에서 10장 추가 → 크기 조절 → 색상 또는 밝기 조정 → 별도 폴더에 전체 저장|Windows 무료판에서 두 설정을 함께 적용할 수 있는지 먼저 확인|
|[XnConvert](https://www.xnview.com/en/xnconvert/)|입력에 파일 추가 → 동작에 크기 조정과 밝기 추가 → 출력 폴더 지정 → 변환|1600×1600 경계 안에 비율 유지로 맞추고 정사각형 여백 금지|
|[FastStone Photo Resizer](https://www.faststone.org/FSResizerDetail.htm)|Batch Convert → Add All → Advanced Options에서 Resize와 색상 조정 확인 → Convert|Photo Resizer 사용. 밝기 설정과 가로·세로 자동 대응을 확인|
|[알씨 크기](https://secure.altools.co.kr/support/FaqView.aspx?cate=0&idx=488&key=&menu=altools&product=etc&subCate=0) · [보정](https://secure.altools.co.kr/Support/FaqView.aspx?cate=2&idx=1188&menu=altools&product=alsee&subCate=0)|전체 선택 → 크기 변경 → 꾸미기에서 밝기 설정 → 모든 사진에 적용하기 → 모두 저장|두 단계 모두 10장 전체에 적용하고 중간 저장 시간을 포함|
|[Photopea 자동화](https://www.photopea.com/learn/automate) · [액션](https://www.photopea.com/learn/actions)|메뉴에서 지원되는 작업 기록과 일괄 적용 기능을 확인 → 동일한 설정으로 파일 묶음 처리 → 결과 저장|포맷 변환만으로 과제 완료가 되지 않습니다. 직접 코딩 금지. 공식 문서에서 결합 방법 미확인 시 보류|

### 어두운 사진

정상 사진 두 장에 각각 비공개 난수로 정한 노출을 선형광에서 적용한다. D01과 D02는 모든 도구에서 같은 입력이다. 시험자는 원본·비공개 폴더를 열지 않는다. 연습 5단계와 같은 방식으로 사진당 300초 이내에 작업한다. 자동 1회 또는 수동 한 항목을 기록한다. sRGB, 원본 크기와 방향을 유지한다. 두 사진 모두 정답과의 평균 ΔE2000이 보정 전보다 50% 이상 감소해야 한다. 모든 도구의 10개 기록과 결과 파일을 확인하기 전에는 노출값을 공개하지 않는다.

|도구|순서|
|---|---|
|[GIMP](https://docs.gimp.org/3.0/en/gimp-imaging-photos.html)|파일 열기 → 색상에서 노출 조정 → 다른 이름으로 내보내기|
|[Photopea](https://www.photopea.com/learn/index.php?page=adjustments-filters)|File → Open → Image → Adjustments → 밝기 또는 노출 → Export As → PNG|
|[Canva](https://www.canva.com/help/image-settings/)|원본과 같은 픽셀 크기의 디자인 → 사진 맞춤 → 사진 편집·조정 → 밝기 → PNG 1배 다운로드|
|[PhotoScape X](https://x.photoscape.org/)|사진 편집 → 색상 → 밝기 → 다른 이름으로 저장|
|[darktable](https://docs.darktable.org/usermanual/development/en/module-reference/processing-modules/exposure/)|가져오기 → 암실에서 exposure 조정 → 내보내기에서 sRGB PNG, 원본 크기|

사진 2장과 시험자 1명의 한정된 결과다. 자동·수동 조건을 표시하며 통과 여부만 비교하고 순위를 매기지 않는다. 인위적인 노출 감소로 실제 야간 노이즈를 재현하지 못한다.
