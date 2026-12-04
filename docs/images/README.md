# 화면 캡처 안내

README에 넣은 스크린샷을 다시 만들 때 참고할 메모입니다. 2026-12-03에 캡처한 `current-*.png`를 사용하고 있습니다. [capture-readme.mjs](../../scripts/capture-readme.mjs)로 같은 화면을 다시 캡처할 수 있습니다.

## 다시 캡처하기

Node.js 24를 사용합니다. 저장소 루트에서 아래 명령을 실행하면 빌드한 화면으로 스크린샷을 만듭니다.

```sh
npm ci
npx playwright install chromium
npm run build
npm run docs:screenshots
```

Windows PowerShell에서는 필요에 따라 `npm.cmd`/`npx.cmd`를 사용합니다. 캡처 스크립트가 로컬 서버와 브라우저를 띄우고 작업이 끝나면 종료합니다. 포트 4173을 사용하므로 같은 포트를 쓰는 브라우저 검사는 먼저 종료해야 합니다.

## 캡처한 화면

- Chromium에서 한국어·한국 시간, 다크 테마로 캡처했습니다. 너비는 1440px, 배율은 1이고 높이는 화면에 따라 1000~1300px입니다.
- 홈, 전적, 경기 상세, VS, 리플레이 요약·재생, 마이건2 도감을 담았습니다. 화면의 CSS와 내용은 로컬 빌드를 그대로 사용했습니다. 고정 헤더에 제목이 가리는 곳은 스크롤 위치만 조정했습니다.
- 전적과 VS에는 `샘플 A/B`와 날짜를 고정한 가상 경기 40개를 넣었습니다. 경기 상세도 테스트용 데이터이고, 리플레이는 사이트의 `샘플 체험`입니다.
- 캡처할 때 외부 요청은 차단하고 공지·방송에는 빈 응답을 사용합니다. 운영 API나 회원 데이터에 접근하지 않아 같은 샘플 화면을 다시 만들 수 있습니다.

## 2026.12.05 공개판 리플레이 통합 화면

`runtime-replay-desktop.png`(1280×720)와 `runtime-replay-mobile.png`(390×844)를 추가했습니다. 운영 원본 `128207d41`을 동기화한 공개판의 로컬 빌드로 다시 촬영한 화면입니다. 기존 `current-*.png`는 12월 3일 공개 코드의 화면으로 유지합니다.

README의 재생 이미지는 `runtime-replay-desktop.png`로 교체했습니다. `current-replay-flow.png`는 이전 그래프 중심 화면의 기록으로 남깁니다.

선수 10명·3라운드·JSON·지도는 모두 가상 데이터입니다. 운영 API·DB·사용자 데이터를 사용하지 않았습니다. 공식 iframe과 지도 요청도 로컬 fixture로 대체하고 외부 요청을 차단했습니다. 실제 앱 CSS·DOM을 캡처용으로 덮어쓰지 않고 사진 구도를 위해 스크롤만 조정했습니다.

촬영 스크립트 [capture-replay-integration.mjs](../../scripts/capture-replay-integration.mjs)와 [가상 지도](../../scripts/fixtures/replay-docs-map.svg)를 공개판에 포함했습니다. `npm run build` 후 `node scripts/capture-replay-integration.mjs`를 실행합니다. [통합 구조도와 화면 설명](../replay-integration-design.md)

## README 개요 그림 · 2026.12.05

`tracking-sa-system-overview`와 `tracking-sa-replay-boundary`는 같은 이름의 PNG·SVG를 사용합니다. [HTML 원본과 재생성 안내](../diagrams/README.md)를 함께 보관합니다. 기존 상세 구조도·DB 관계·API 표를 대체하는 전체 명세가 아니라 기능 원본 `128207d41`의 주요 경로입니다.

## 이전 이미지 보존

`sa-*.png`는 이전 README에서 사용한 스크린샷입니다. 당시 기록을 확인할 수 있도록 남겨 두었고, 현재 화면은 `current-*.png`로 볼 수 있습니다.

보관된 `sa-home.png`·`sa-vs.png`·`sa-ranking.png`·`sa-discord-bot.png`는 옛 UI와 당시 닉네임/서버 화면을 포함한다. 현재 대표 화면이나 가상 데이터 캡처로 재사용하지 않으며, 새 포트폴리오 화면은 위의 가상 fixture로 촬영한다.
