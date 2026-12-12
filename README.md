# Tracking SA

서든어택 전적을 검색하고, 두 선수의 기록을 비교하고, 경기의 주요 장면을 다시 볼 수 있는 웹 서비스입니다.

[서비스](https://trackingsa.com/) · [전적 검색](https://trackingsa.com/stats/sudden-attack/) · [리플레이 체험](https://trackingsa.com/stats/sudden-attack/replay/) · [개발 일지](https://blog.naver.com/PostList.naver?blogId=hantiger24&from=postList&categoryNo=33)

2026년 2월부터 혼자 개발하고 운영하는 프로젝트입니다. 화면 기획부터 API 연동, 인증과 데이터 설계, 테스트와 배포까지 담당합니다.

경기 결과를 보고 “어느 순간에 흐름이 바뀌었을까?”라는 질문에 바로 답할 수 있도록 만들었습니다. 경기 상세에서 공식 리플레이를 보고, 내려받은 JSON 파일을 선택하면 검색한 선수의 기록과 당시 위치를 같은 화면에서 확인할 수 있습니다.

**공개 코드의 기준은 2026년 12월 5일**입니다. 운영 코드 `128207d41`을 바탕으로 공개용 설정을 적용했습니다. 이후 운영 서비스에 추가한 기능은 아래에 따로 표시했습니다.

[기술 문서 목차](docs/README.md) · [공개 범위와 예시 설정](docs/portfolio-snapshot.md) · [검증 기록](docs/portfolio-verification.md)

## 운영 서비스에만 반영된 변경 사항

- **[홈 순위](https://trackingsa.com/)** · 시즌이 바뀌면서 클랜 순위가 비어 있어 개인·파티 순위까지 갱신되지 않는 문제가 있었습니다. 각 순위표의 공개 여부를 따로 판단해 새 시즌 기록이 있는 부문부터 보여주고, 지난 시즌 순위는 숨겼습니다.
- **[아이템 도감](https://trackingsa.com/guides/)** · 캐릭터와 마이건2를 한곳에서 검색하고 같은 종류끼리 최대 3개까지 비교할 수 있게 했습니다. 관심 항목은 브라우저에 저장해 다시 방문해도 찾을 수 있습니다.
- **[캐릭터 도감](https://trackingsa.com/guides/characters/)** · 공식 거래 목록에서 이름을 찾지 못한 경우에는 ‘목록 미등재’로 표시했습니다. 목록만으로 개별 아이템의 거래 가능 여부를 확정할 수 없기 때문입니다.

| 운영판 홈 · 공지와 순위 | 운영판 아이템 도감 · 검색과 비교 |
| --- | --- |
| ![가상 선수와 클랜으로 표시한 홈 순위표](docs/images/service-home.png) | ![캐릭터와 마이건2의 거래 상태와 비교 버튼](docs/images/service-items.png) |

두 화면은 2026년 12월 12일 운영 버전을 로컬에서 촬영했습니다. 순위는 예시 데이터입니다. 아래부터는 공개 저장소 코드로 재현한 화면입니다.

## 공개 코드로 보는 전적 검색과 경기 복기

[설계 문서](docs/portfolio-system-design.md)에서 전체 구조를 보고, 아래 사례에서 검색한 경기와 선수를 분석 화면까지 유지하는 과정을 따라갈 수 있습니다.

*운영 서비스에는 2026.12.04 반영했고, 공개 코드에는 2026.12.05에 포함했습니다.*

![공개 코드의 리플레이 통합 화면: 선수·지도·경기는 문서용 가상 데이터](docs/images/runtime-replay-desktop.png)

[모바일 화면](docs/images/runtime-replay-mobile.png) · [통합 구조도·DB/API 경계·화면 설명](docs/replay-integration-design.md)

### 경기 상세에서 재생과 분석을 이어 보는 방법

예전에는 분석 페이지로 이동해 경기와 선수를 다시 골라야 했습니다. 지금은 경기 상세에서 넥슨의 공식 재생 화면(iframe)을 열고 JSON을 내려받을 수 있습니다. 사용자가 파일을 선택하면 경기 번호를 대조하고 검색한 선수를 찾아 일시정지 상태로 분석을 시작합니다.

지도, 그래프, 생존 인원, C4 상태와 사건 목록은 같은 재생 시점을 기준으로 갱신됩니다. PC에서는 지도와 기록을 나란히 보여주고 모바일에서는 지도와 재생 버튼을 먼저 보여줍니다.
아직 재생하지 않은 구간의 그래프와 라운드 결과는 숨깁니다.

### 18자리 경기 번호의 정밀도 손실 처리

공식 JSON의 18자리 경기 번호가 숫자로 들어오면 JavaScript의 안전 정수 범위를 넘습니다. 파일을 반복해서 내려받을 때 Chrome이 붙이는 `(1)`도 함께 고려해야 했습니다.

문자열 경기 번호를 우선하고, 숫자 정밀도 손실이 확인된 경우에만 예상 번호와 일치하는 공식 파일명을 보조 근거로 사용했습니다. 다른 경기 번호나 충돌하는 본문 ID는 계속 거절하도록 했습니다.

### 분석 구간을 옮길 때 리플레이가 닫히던 문제

분석 화면에서 `#구간` 링크를 누르면 `popstate` 이벤트가 발생해 검색 결과로 돌아가는 코드까지 실행됐습니다. 경기 상세에서는 URL을 바꾸지 않고 해당 구간으로 스크롤하도록 수정했습니다. PC와 모바일에서 같은 테스트로 수정 전 오류와 수정 후 정상 동작을 확인했습니다.

2026년 12월 4일 운영 코드에서 단위 테스트 1,414개와 브라우저 테스트 41개를 통과했습니다. 12월 5일 공개 코드에서는 가상 JSON으로 검색부터 재생까지의 흐름을 별도로 검증했습니다. [공개 코드의 테스트 결과](docs/portfolio-verification.md)에서 검사별 범위를 확인할 수 있습니다.

## 검색 화면과 테스트 환경 개선

- 검색 결과를 기다리는 시간을 줄이려고 기본 프로필과 최근 20경기를 먼저 보여주고, 이전 구간은 이어서 준비하도록 했습니다.
- 빈 검색 화면에서는 결과 컴포넌트를 전부 가져오지 않습니다. 입력에 포커스를 두면 미리 준비하고 검색 결과가 도착하면 준비한 화면에 표시합니다.
- VS 비교를 끝내면 원래 보던 구간·탭·펼친 경기로 돌아오게 했습니다. 화면을 다시 만드는 대신 기존 상태를 보존했습니다.
- 화면 문구와 장식을 줄이면서도 경기 성과를 읽는 데 필요한 킬뎃 색상은 유지했습니다. 요약·상세·모바일 선수 기록에 같은 기준을 적용했습니다.
- 브라우저 검사를 워커 2개로 돌리고, 준비된 브라우저 이미지에서 실행하도록 바꿨습니다. 겹치던 테스트 설정은 통합하고 오래된 문서는 기록으로 분리했습니다.

캐시·오류 분류·CI 병목과 자세한 과정은 [문제 해결 기록](docs/portfolio-case-studies.md)에 정리했습니다. 성능 수치는 로컬 환경에서 측정했습니다.

## 공개 코드의 주요 기능

| 기능 | 제공하는 내용 |
| --- | --- |
| 전적 검색 | 프로필, 최근·이전 경기, 유형별 기록, 최근 흐름 그래프와 날짜별 활동 |
| 비교·리그 | 같은 구간의 VS 비교, 크루 랭킹, 팀 밸런서 |
| 리플레이 | 공식 JSON의 한 경기 분석, 주요 장면, 재생, PNG·인쇄/PDF |
| 여러 경기 비교 | JSON 2~5개에서 같은 선수 ID의 기록과 기준·이후 경기 비교 |
| 공유·재방문 | 최근 검색·즐겨찾기, 전적 요약 이미지와 사진 편집 |
| 마이건2 도감 | 12개 시리즈·총기 이미지 151개, 검색·기능 필터·시리즈 비교 |
| Discord | 전적·리플레이 요약과 웹 상세 분석 연결 |

기본 리플레이는 JSON에 기록된 사건과 규칙으로 계산합니다. 파일 분석·재생·비교는 브라우저 안에서 처리하고 파일과 계산 결과를 서버에 저장하지 않습니다. 경기 유형·전력 조회에는 별도 API를 사용합니다. 그래프는 실측 승률이 아닌 규칙과 가정에 따른 추정치입니다.

공개 코드에는 결제와 AI 코칭을 준비하기 위한 코드가 포함돼 있습니다. 실제 결제와 유료 AI 실행은 비활성화돼 있습니다.

## 설계와 구현

![전적 조회·공식 재생·기기 내 분석·Firebase 연결을 구분한 시스템 개요](docs/images/tracking-sa-system-overview.png)

[확대용 SVG](docs/images/tracking-sa-system-overview.svg) · [HTML 원본](docs/diagrams/tracking-sa-system-overview.html)

공식 재생·파일 선택·자체 분석 연결은 [리플레이 통합 구조도](docs/replay-integration-design.md#구조와-데이터-이동)로 따로 정리했습니다.

전적 API 키는 서버 프록시에 두고, 리플레이 기본 계산은 브라우저에서 수행합니다. 회원·게시판·크루 데이터는 Firebase SDK와 보안 규칙으로 관리합니다.

| 영역 | 구성 |
| --- | --- |
| 화면 | JavaScript ES Modules, Web Components, HTML/CSS |
| 공개 API | Cloudflare Pages Functions, NEXON Open API, Discord Interactions |
| 인증·저장 | Firebase Auth·Firestore·Storage와 보안 규칙 |
| 서버 함수 | Firebase Cloud Functions |
| 빌드·검사 | Python, Node.js 테스트, Playwright, GitHub Actions |

- [구조·데이터 모델·사용자 동선](docs/portfolio-system-design.md)
- [API 명세](docs/portfolio-api.md)
- [캐시·비동기·상태 관리에서 해결한 문제](docs/portfolio-case-studies.md)

### 코드에서 확인할 부분

| 주제 | 구현 | 테스트 |
| --- | --- | --- |
| 조회·캐시 | [프로필 조회](src/domains/stats/sudden-attack/application/profile-query-service.js) | [조회 검사](tests/unit/profile-query-service.test.js) |
| 결과 지연 로딩 | [결과 로더](src/domains/stats/sudden-attack/ui/runtime/public-result-loader.js) | [로더 검사](tests/unit/public-result-loader.test.js) |
| 경기 상세·성과 강조 | [경기 목록](src/domains/stats/sudden-attack/ui/components/match-list.js) | [실제 화면 검사](tests/e2e/public-match-list.spec.js) |
| VS 상태 복원 | [공개 결과 뷰](src/domains/stats/sudden-attack/ui/runtime/public-search-view.js) | [검색·비교 흐름](tests/e2e/public-search-flow.spec.js) |
| 크루 경기 판정 | [공통 규칙](src/domains/stats/sudden-attack/domain/match.js) | [판정 검사](tests/unit/sa-crew-match-threshold.test.js) |
| 리플레이 연결 | [검색 안의 진입점](src/domains/stats/sudden-attack/ui/runtime/public-replay-entry.js) | [실제 화면 흐름](tests/e2e/public-search-flow.spec.js) |
| 지도·상태 | [좌표와 효과 계산](src/domains/stats/sudden-attack/replay/domain/replay-spatial.js) | [좌표·방향·사망·역탐색 검사](tests/unit/replay-spatial.test.js) |
| 여러 경기 비교 | [비교 계산](src/domains/stats/sudden-attack/replay/domain/replay-comparison.js) | [비교 검사](tests/unit/replay-comparison.test.js) |

## 로컬에서 실행하기

Node.js 24와 Python 3.11 이상을 사용합니다. Windows PowerShell 기준입니다.

```powershell
npm.cmd ci
python -m pip install -r requirements.txt
npm.cmd run build
npm.cmd run test:unit
npm.cmd run test:python
npx.cmd playwright install chromium
npm.cmd run test:e2e:ci
python -m http.server 4173 --directory public
```

`http://localhost:4173`에서 화면을 볼 수 있습니다. 기본 빌드와 모의 데이터 검증에는 운영 키가 필요 없습니다. 실제 외부 연동은 본인 계정 설정이 필요하며 이 저장소에서는 운영 배포를 차단했습니다.

추가 재생·복기·구매 모의 검사는 `npm.cmd run test:e2e:extended`로 선택합니다. [검사 범위](tests/e2e/README.md)와 [실행한 결과](docs/portfolio-verification.md)를 함께 정리했습니다.

## 공개 코드 화면 (2026년 12월 12일)

<details>
<summary>홈·전적·VS·경기 상세·리플레이·도감 화면 펼치기</summary>

![홈 화면: 전적 검색과 JSON 리플레이 분석 시작](docs/images/current-home.png)

공개 코드를 로컬에서 촬영했습니다. 선수와 경기 기록, 리플레이 지도는 가상 데이터입니다.

| 전적 요약·추이 | VS 비교 |
| --- | --- |
| ![가상 선수의 전적 요약](docs/images/current-stats.png) | ![가상 선수 VS 비교](docs/images/current-vs.png) |

| 경기 상세·킬뎃 강조 | 지도·그래프 통합 |
| --- | --- |
| ![70퍼센트 킬뎃을 강조한 경기 상세](docs/images/current-match.png) | ![가상 지도의 위치·그래프·현재 기록을 함께 보는 리플레이](docs/images/runtime-replay-desktop.png) |

| 리플레이 요약 | 마이건2 도감 |
| --- | --- |
| ![샘플 리플레이 요약](docs/images/current-replay.png) | ![마이건2 도감](docs/images/current-mygun2.png) |

[화면 캡처 안내](docs/images/README.md)에서 촬영 조건을 확인할 수 있습니다. 빌드 후 `npm.cmd run docs:screenshots`로 기본 화면을, `node scripts/capture-replay-integration.mjs`로 지도와 그래프가 함께 나오는 화면을 촬영합니다.

</details>

[2026년 12월 4일 문서 검수 기록](docs/documentation-audit-2026-12-04.md)
