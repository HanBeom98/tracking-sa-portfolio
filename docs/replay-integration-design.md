# 전적 검색 안의 리플레이 연결

기능 기준은 2026.12.04 운영 원본 `128207d41`이며, 2026.12.05에 공개 코드에도 동기화했습니다. 아래 흐름은 이 저장소에서 실행할 수 있고, 캡처도 공개판의 로컬 빌드로 다시 만들었습니다.

## 구조와 데이터 이동

![선택 경기·공식 다운로드·사용자 파일·자체 분석의 연결](images/tracking-sa-replay-boundary.png)

[확대용 SVG](images/tracking-sa-replay-boundary.svg) · [수정 가능한 HTML](diagrams/tracking-sa-replay-boundary.html)

### 실행 위치를 포함한 상세도

![전적 검색·공식 재생·파일 선택·기기 내 분석의 연결](images/portfolio-replay-integration.png)

[확대용 SVG](images/portfolio-replay-integration.svg) · [전체 시스템·DB 관계](https://github.com/HanBeom98/tracking-sa-portfolio/blob/main/docs/portfolio-system-design.md) · [기존 API 명세](https://github.com/HanBeom98/tracking-sa-portfolio/blob/main/docs/portfolio-api.md)

경기 상세에서 공식 재생을 열고, 같은 화면에서 JSON을 내려받아 자체 분석으로 이어지도록 연결했습니다. 공식 화면 옆에는 최종 경기 기록을, 파일 분석에는 자체 재생 시점의 기록을 표시합니다.

| 단계 | 실행 위치·데이터 | 화면에서 하는 일 |
| --- | --- | --- |
| 닉네임·경기 조회 | 브라우저 → 기존 `/api/sa-proxy` → NEXON Open API | 프로필·경기 목록·상세 조회 |
| 공식 재생 | 브라우저가 `https://barracks.sa.nexon.com/replayM/{matchId}/` iframe을 직접 로드 | 넥슨 재생 화면, 옆에는 기존 API의 최종 경기 결과 |
| 파일 다운로드 | 같은 공식 iframe의 다운로드 영역 | 사용자가 직접 눌러 기기에 JSON 저장. 부모 페이지가 교차 출처 내부 상태를 읽지 않음 |
| 받은 파일 분석 | 사용자가 선택한 `File`을 브라우저 메모리에서 읽음 | 경기 번호와 검색한 선수 확인 후 기본 분석 시작 |
| 자체 재생 | 하나의 재생 시각을 지도·그래프·현재 기록에 전달 | 방향·투척 참고선·C4·생존 인원·사건 목록 동기화. 처음에는 일시정지 |
| 경기 목록 복귀 | 기존 결과 DOM과 선택 상태 복원 | 보던 구간·탭·경기 위치로 돌아감 |

JSON 자동 수집 서버, 파일 업로드 API, 새 DB 컬렉션은 추가하지 않았습니다. 선택적인 경기 유형·전력 조회에는 기존 전적 API를 사용합니다. 실제 지도 배경은 넥슨 정적 이미지 경로를 사용하며, 아래 문서 캡처에서는 가상 SVG로 대체했습니다.

## 식별자와 저장 범위

| 값 | 쓰는 곳 | 연결 기준 |
| --- | --- | --- |
| Firebase Auth `uid` | 사이트 계정·게시글 작성자·가입 신청 | 기존 Firestore 문서와 보안 규칙 |
| NEXON Open API `ouid` | 전적 조회·크루 멤버 문서 | 전적 API의 선수 식별자 |
| JSON `nexonSN` | 파일 안의 선수·처치·좌표·여러 경기 비교 | 같은 파일/비교 파일에서 검증된 `nexonSN` 값 |
| JSON `matchID` / API 경기 번호 | 선택한 경기와 파일의 일치 확인 | 정확한 문자열 ID 우선. 숫자 정밀도 손실은 제한된 파일명 검증으로 보완 |

UID·OUID·nexonSN을 같은 값이나 DB 외래 키로 취급하지 않습니다. 검색한 선수의 자동 선택은 먼저 경기 번호를 확인하고, JSON에서 닉네임이 유일하게 일치할 때 적용합니다. 없거나 중복되면 수동 선택을 유지합니다.

이번 UI 통합으로 회원·게시판·크루의 저장 구조나 `/api/sa-proxy` 계약은 바뀌지 않았습니다. 리플레이 파일과 재생 상태는 브라우저 메모리에서 처리하며, 새로고침 후에는 파일을 다시 선택해야 합니다.

근거: [JSON 선수 읽기](../src/domains/stats/sudden-attack/replay/domain/replay-analyzer.js), [여러 경기 비교](../src/domains/stats/sudden-attack/replay/domain/replay-comparison.js), [Firestore 규칙](../firestore.rules), [전적 프록시](../functions/api/sa-proxy.js). 통합 진입점은 [public-replay-entry.js](../src/domains/stats/sudden-attack/ui/runtime/public-replay-entry.js), 경기·선수 검증은 [replay-entry-context.js](../src/domains/stats/sudden-attack/replay/domain/replay-entry-context.js), 지도 연결은 [replay-map-dashboard.js](../src/domains/stats/sudden-attack/replay/ui/replay-map-dashboard.js)에 있습니다.

## 화면과 예외 처리

| 상황 | 처리 |
| --- | --- |
| 받은 파일 선택 취소 | 공식 화면과 재생 위치 유지 |
| 다른 경기·충돌하는 경기 번호 | 분석을 진행하지 않고 파일 확인 안내 |
| 선수 없음·동일 닉네임 중복 | 선수를 직접 선택하고 분석 |
| 파일 선택·비동기 읽기 중 닫기 또는 새 검색 | 이전 작업의 늦은 결과를 현재 화면에 반영하지 않음 |
| 분석 내부 구간 링크 | URL을 바꾸지 않고 스크롤·초점 이동. 검색 복원용 `popstate`와 충돌 방지 |
| 재생 종료 뒤 되감기 | 점수·지도·그래프·사건·상태 문구를 해당 시점으로 갱신 |

## 화면 캡처

2026.12.05에 동기화한 공개판 빌드를 로컬에서 실행했습니다. 선수 10명·3라운드·JSON·지도는 모두 문서용 가상 데이터입니다. 실제 경기 위치나 이용자의 플레이를 보여주는 이미지는 아닙니다.

### PC · 1280×720

![가상 지도·그래프·현재 사건을 나란히 보여주는 전적검색 내 분석](images/runtime-replay-desktop.png)

### 모바일 · 390×844

<img src="images/runtime-replay-mobile.png" width="390" alt="지도와 재생 조작을 먼저 배치한 모바일 가상 리플레이" />

모바일에서는 그래프·현재 기록이 아래로 이어집니다. 캡처는 사진 구도를 위해 스크롤한 상태이며 최초 자동 이동이나 실사용 성능을 측정한 결과가 아닙니다.

운영 API·DB·사용자 데이터는 사용하지 않았습니다. 공식 iframe과 지도 요청도 로컬 응답으로 대체하고 외부 요청은 차단했습니다. 실제 앱 CSS·DOM을 캡처용으로 덮어쓰지 않았습니다.

## 재생성

구조도는 아래 명령으로 다시 만들 수 있습니다. Python·Pillow·한글 글꼴이 필요합니다.

```powershell
python docs/diagrams/render_diagrams.py --integration-only
```

PC·모바일 캡처는 이 저장소의 [capture-replay-integration.mjs](../scripts/capture-replay-integration.mjs)와 [가상 지도 fixture](../scripts/fixtures/replay-docs-map.svg)로 생성합니다. 먼저 `npm run build`를 실행하고, 다른 4173 서버를 종료한 뒤 `node scripts/capture-replay-integration.mjs`를 실행합니다. 기존 화면 촬영은 [캡처 안내](images/README.md)를 따릅니다.
