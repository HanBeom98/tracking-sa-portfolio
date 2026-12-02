# TrackingSA

**서든어택 전적을 찾아보고, 비교하고, 경기 기록으로 복기할 수 있는 서비스를 만들고 운영하고 있습니다.**

[서비스](https://trackingsa.com) · [전적 검색](https://trackingsa.com/stats/sudden-attack/) · [리플레이 체험](https://trackingsa.com/stats/sudden-attack/replay/) · [개발일지](https://blog.naver.com/PostList.naver?blogId=hantiger24&from=postList&categoryNo=33)

2026년 2월부터 진행한 개인 프로젝트입니다. 기능 기획부터 화면, 서버리스 API, 인증·데이터 구조, 테스트와 배포까지 맡고 있습니다. 운영하면서 발견한 조회 중복, 느린 첫 결과, 화면 상태가 사라지는 문제를 하나씩 고쳐 왔습니다.

이 저장소는 2026.12.03 기준 공개 포트폴리오입니다. 원본 `c2aeae747`의 변경을 반영했고, 계정 설정은 예시값으로 바꿨습니다. [공개 범위](docs/portfolio-snapshot.md)와 [검증 기록](docs/portfolio-verification.md)을 따로 남겼습니다.

![최신 홈 화면](docs/images/current-home.png)

## 이번에 바꾼 부분

- 검색 결과를 기다리는 시간을 줄이려고 기본 프로필과 최근 20경기를 먼저 보여주고, 이전 구간은 이어서 준비하도록 했습니다.
- 빈 검색 화면에서는 결과 컴포넌트를 전부 가져오지 않습니다. 입력에 포커스를 두면 미리 준비하고 실제 검색은 준비가 끝난 뒤 결과를 표시합니다.
- VS 비교를 끝내면 원래 보던 구간·탭·펼친 경기로 돌아오게 했습니다. 화면을 다시 만드는 대신 기존 상태를 보존했습니다.
- 화면 문구와 장식을 줄이면서도 경기 성과를 읽는 데 필요한 킬뎃 색상은 유지했습니다. 요약·상세·모바일 선수 기록에 같은 기준을 적용했습니다.
- 브라우저 검사를 워커 2개로 돌리고, 준비된 브라우저 이미지에서 실행하도록 바꿨습니다. 겹치던 테스트 설정은 통합하고 오래된 문서는 기록으로 분리했습니다.

자세한 과정은 [문제 해결 사례](docs/portfolio-case-studies.md)에 정리했습니다.

## 주요 기능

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

결제·유료 AI 준비 코드는 기본 기능과 구분했습니다. 실제 판매나 유료 AI 운영 성과로 소개하지 않습니다.

## 설계와 구현

![시스템 아키텍처](docs/images/portfolio-architecture.png)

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
| 리플레이 | [계산·검증](src/domains/stats/sudden-attack/replay/domain/) | [비교 검사](tests/unit/replay-comparison.test.js) |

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

추가 재생·복기·구매 모의 검사는 `npm run test:e2e:extended`로 선택합니다. [검사 범위](tests/e2e/README.md)와 [실행한 결과](docs/portfolio-verification.md)를 함께 정리했습니다.

## 화면

2026.12.03 최신 로컬 화면입니다. 전적·VS는 가상 선수 데이터이고 리플레이는 사이트의 샘플 체험입니다. 실제 회원 기록이나 브라우저 개인정보는 포함하지 않았습니다.

| 전적 요약·추이 | VS 비교 |
| --- | --- |
| ![가상 선수의 전적 요약](docs/images/current-stats.png) | ![가상 선수 VS 비교](docs/images/current-vs.png) |

| 경기 상세·킬뎃 강조 | 리플레이 재생 |
| --- | --- |
| ![70퍼센트 킬뎃을 강조한 경기 상세](docs/images/current-match.png) | ![가상 경기의 재생 화면](docs/images/current-replay-flow.png) |

| 리플레이 요약 | 마이건2 도감 |
| --- | --- |
| ![샘플 리플레이 요약](docs/images/current-replay.png) | ![마이건2 도감](docs/images/current-mygun2.png) |

화면을 수정하면 `npm run build`, `npm run docs:screenshots`로 스크린샷을 다시 만들 수 있습니다. 자세한 방법은 [화면 캡처 안내](docs/images/README.md)에 정리했습니다. [기술 문서 목차](docs/README.md)도 함께 볼 수 있습니다.
