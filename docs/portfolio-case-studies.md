# 문제 해결 사례

## 캐시와 비동기 요청

**문제:** 반복 조회를 줄여도 캐시가 남거나 이전 요청이 늦게 끝나면 최신 결과가 다시 덮일 수 있습니다.

**처리:** 메모리·저장소 캐시의 무효화 경로를 연결하고 동일 요청은 진행 중 결과를 공유합니다. 실패 응답은 정상 캐시로 저장하지 않으며 결과를 반영할 때 현재 요청인지 확인합니다.

**구현·검증:** [프로필 조회](../src/domains/stats/sudden-attack/application/profile-query-service.js), [조회 테스트](../tests/unit/profile-query-service.test.js), [API 테스트](../tests/unit/nexon-api-client.test.js).

[개발일지의 150→5](https://blog.naver.com/hantiger24/224468800253)는 정해진 모의 조건에서 센 목록 요청 횟수이며 운영 속도나 요금의 개선율이 아닙니다.

## 기록 없음과 실제 0의 구분

**문제:** 이전 구간이 없을 때 최근 값을 복사하거나 조회 실패를 0으로 처리하면 비교 지표가 오해를 만듭니다.

**처리:** 빈 목록·일부 실패·전체 실패를 구분하고 검증되지 않은 경기 기록은 확정 통계에 섞지 않습니다. 실제 경기 수와 값의 출처를 표시합니다.

**구현·검증:** [경기 조회 규칙](../src/domains/stats/sudden-attack/domain/match-query.js), [비교 계산 테스트](../tests/unit/replay-comparison.test.js), [발견 계기와 화면 검증 기록](https://blog.naver.com/hantiger24/224481064331).

## 리플레이 파일 교체와 상태 관리

**문제:** A 파일 조회 중 B 파일로 바꾸거나 출력을 연속 요청하면 이전 작업이 현재 화면에 뒤늦게 반영될 수 있습니다.

**처리:** 파일·분석 세션, 추가 조회, 출력의 책임을 나누고 현재 세션·작업 번호를 검사합니다. 기본 분석은 선택적 전력 조회 완료를 기다리지 않습니다. 종료와 뒤로 가기 복원도 구분합니다.

**구현·검증:** [비교 세션](../src/domains/stats/sudden-attack/replay/application/replay-comparison-session.js), [단위 테스트](../tests/unit/), [로컬 브라우저 테스트](../tests/e2e/local-smoke.spec.js). 구현한 예외 처리와 실제 이용자가 겪은 장애를 같은 것으로 설명하지 않습니다.

## 같은 선수의 여러 경기 비교

선수 ID와 검증된 기록을 기준으로 범위를 제한하고 기준·이후 경기의 라운드 가중 지표를 집계합니다. [비교 계산](../src/domains/stats/sudden-attack/replay/domain/replay-comparison.js), [상황 계산](../src/domains/stats/sudden-attack/replay/domain/replay-context.js), [비교 테스트](../tests/unit/replay-comparison.test.js), [상황 테스트](../tests/unit/replay-context.test.js)를 연결해 확인할 수 있습니다.

## 검증과 배포

원본과 산출물 경로를 명세로 관리하고 검증에 통과한 커밋을 배포 대상으로 삼습니다. 이전 CI가 늦게 끝나 최신 배포를 되돌리는 상황도 방지합니다. 공개판에서는 운영 배포가 실행되지 않습니다.

**검증:** [워크플로 검사](../tests/unit/site-deploy-workflow.test.js), [산출물 검사](../scripts/check-build-artifacts.js), [원본 일치 검사](../scripts/check-source-of-truth.js). 이번 실행 결과는 [공개판 검증 기록](portfolio-verification.md)에 남깁니다.

## 기본 프로필을 먼저 표시

**문제:** 닉네임·계급·티어가 확인돼도 최근 경기 상세와 통계 계산이 끝나야 화면에 표시됐습니다.

**처리:** `onPlayerReady`로 확인된 기본 정보만 먼저 표시하고, 전체 결과가 준비되면 기존 통계로 교체합니다. 중간 표시를 성공 검색이나 캐시된 통계로 집계하지 않습니다. 동일 요청에 늦게 합류한 화면도 기본 정보를 받을 수 있게 하되, 새 검색 뒤 이전 콜백은 반영하지 않습니다.

**근거:** [조회 흐름](../src/domains/stats/sudden-attack/application/player-profile-loader.js) · [화면](../src/domains/stats/sudden-attack/ui/runtime/public-search-view.js) · [단위 검사](../tests/unit/profile-query-service.test.js) · [측정 조건과 기존 모의 비교](public-search-first-profile.md). 과거 모의 조건의 1,675→347ms는 이번 공개판에서 새로 측정한 운영 속도가 아닙니다.

## 경기 상세와 멤버 문서 재사용

**문제:** 같은 경기·다른 선수·다른 화면을 확인할 때 같은 상세 응답을 다시 요청하고, 이미 읽은 멤버 문서의 MMR 이력을 다시 조회했습니다.

**처리:** 경기 ID별 진행 중 요청을 공유하고 검증된 상세만 5분·최대 200개 항목으로 보관합니다. 소비자별 복사본으로 화면 간 데이터 오염을 막고, 새로고침 뒤 이전 요청이 캐시를 복구하지 않도록 확인합니다. 같은 선수의 완전한 멤버 문서가 있으면 MMR 이력을 재사용하며 상세 요청과 병렬로 기다립니다.

**근거:** [클라이언트](../src/domains/stats/sudden-attack/infra/nexon-api-client.js) · [저장소](../src/domains/stats/sudden-attack/infra/sa-repository.js) · [캐시 검사](../tests/unit/match-detail-cache.test.js) · [멤버 조회 검사](../tests/unit/sa-repository.test.js).

## 닉네임 조회와 후속 API 오류 구분

**문제:** API의 `valid parameter` 오류를 모두 캐릭터 없음으로 해석하면 실제 닉네임 조회가 성공한 뒤의 기본 정보 오류도 잘못 안내할 수 있습니다.

**처리:** `/id` 단계의 해당 오류만 `PLAYER_NOT_FOUND` 후보로 처리합니다. 후속 API의 같은 오류는 HTTP 오류로 유지하고, ID 응답의 `ouid`가 유효하지 않으면 `INVALID_RESPONSE`로 중단합니다. 오류 뒤 입력·재검색을 유지하고 stale 캐시 갱신 실패 시 기존 결과를 보존합니다.

**근거:** [오류 해석과 ID 검증](../src/domains/stats/sudden-attack/infra/nexon-api-client.js) · [클라이언트 검사](../tests/unit/nexon-api-client.test.js) · [검색 화면 검사](../tests/e2e/local-smoke.spec.js). 2026.12.01 원본 수정과 공개판에서의 재검증 범위는 [검증 기록](portfolio-verification.md)을 따릅니다.

## 크루 경기 판정의 공통 규칙

기존 8명 이상 조건을 양 팀에 크루원 각각 1명 이상·총 3명 이상 조건으로 바꿨습니다. 한 팀만 크루원이거나 검색 대상이 비회원인 경우를 구분하고, 과거 팀 ID 없는 기록도 승패 근거가 있어야 판정합니다. 화면 문구와 관리자 정산이 같은 함수를 사용합니다. [도메인 규칙](../src/domains/stats/sudden-attack/domain/match.js) · [판정 검사](../tests/unit/sa-crew-match-threshold.test.js)
