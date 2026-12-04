# README 연결 문서 검수 — 2026-12-04

> 후속 변경 · 2026-12-05: 아래는 12월 4일 문서 검수 당시의 범위를 보존한 기록이다. 이후 운영 원본 `128207d41`의 리플레이 코드를 [공개판에도 동기화](portfolio-snapshot.md)했고, 새 검증은 [별도 기록](portfolio-verification.md)에 남겼다. 아래 당시 코드 기준을 현재 미반영 상태로 읽지 않는다.

[프로젝트 소개](../README.md) · [문서 목차](README.md) · [현재 상태](current-status.md)

## 확인한 범위

README 첫 화면과 주요 기술 문서·이미지 검토 뒤, 이번에는 로컬 Markdown 링크를 재귀적으로 따라가 연결된 본문을 읽었다. 링크가 열린다는 확인과 내용이 현재 설명에 맞는지 검토하는 작업을 구분했다.

- 검수 시작 시 연결 문서 **84개**의 본문을 검토했다. 두 저장소 합계는 프라이빗 79개·공개판 84개이며, 같은 본문은 한 번 읽고 공개판의 차이도 따로 대조했다(서로 다른 본문 100종).
- 이 검수 기록을 추가한 뒤에는 **85개**가 연결된다. 아래 목록은 검수 시작 시 문서 전체이며 이 기록도 작성 후 링크 검사에 포함한다.
- 현재 계약·상태, 날짜가 있는 실험/배포 기록, 초기 설계안·게시 초안을 구분했다. 과거 테스트 수·측정값·기존 주문 조건을 새 결과로 덮어쓰지 않았다.
- 공개 앱 소스는 12월 3일 원본 `c2aeae7473e4d4a60f5151dd73f76f7d1203bd66`의 스냅샷이며, 검수 시작 공개 커밋은 `7ea022d0380ad295dff701f7bf6c37409721e0a4`다. 12월 4일 운영 후속 구현은 통합 구조 문서와 가상 캡처로만 설명하고 공개 소스에는 이식하지 않았다.

## 수정한 내용과 판단

| 확인한 차이 | 반영한 정리 |
| --- | --- |
| 재생 설명이 미래 전체 선·최근 12건·같은 라운드 재접속 생존 복원을 안내 | 운영 문서는 미래 선/변화/승패 숨김, 기본 5건·펼치면 12건, 다음 라운드 대기로 수정. 공개판의 이전 본문에는 소스 기준과 후속 구현 링크 표시 |
| 지도 이동을 아직 구현하지 않은 것처럼 설명 | 지원 맵의 좌표·방향과 2초 이하 유효 생존 표본 사이 보간을 구분. 투척 선은 실제 물리 궤적이 아닌 참고선으로 명시 |
| 전적검색에서 고른 경기·선수와 파일 선택의 상태 소유권 누락 | 검색 진입점·분석 로더의 작업 무효화, 내부 앵커 이동과 결과 복귀 설명 추가 |
| 현재 상태가 12월 3일 운영 확인에서 멈춤 | 프라이빗은 12월 4일 운영 소스·성공 실행을 추가하고 이전 결과도 보존. 공개판은 12월 3일 코드와 이후 운영 설명을 구분 |
| 초기 AI 계약의 미측정/미구현 문장과 나중의 제한된 시험 기록이 섞임 | 초기 요약·모의 화면·자유 문장·슬롯/복기 시험의 순서와 후속 문서 연결. 운영 유료 AI는 비활성임을 유지 |
| 초기 50회·회당 66원 문장이 현재 상품처럼 읽힘 | 신규 예정 20회·3,300원·365일·회당 165원과 당시 원장 검사를 구분. 과거 주문의 조건은 소급 변경하지 않음 |
| 측정 본문 후반의 표본 대기 설명이 갱신된 상단 상태와 혼동 | 프라이빗은 10월 이력과 12월 기준 확보를 연결. 공개판에는 비공개 집계 자료를 이식하거나 새로운 공개판 성과로 세지 않음 |
| 이전 TEST 접근코드 절차·공지 초안·보안 상태가 최신처럼 읽힘 | 날짜/이전 경로 표시, 현재 비회원 TEST 안내 연결, 제거된 함수 경로 정정. 계정 설정은 변경하지 않음 |
| 자산 버전이 모든 import에서 같은 값이라는 설명·현재 인증 검사 수 고정 | 콘텐츠/의존성 해시와 현재 선택 spec 기준으로 정정 |

웹 재생의 미래 숨김은 **공유 PNG에는 적용되지 않는다**. 실제 `replay-share-card.js`는 전체 경로를 연하게 그리고 선택 시점까지 진하게 덧그리며 최종 점수도 포함한다. 문서에는 이 차이를 명시했고, 이번 작업에서 제품 출력 코드를 바꾸지는 않았다.

## 링크·표·이미지 확인

- 652개 상대 참조의 경로와 Markdown/HTML 앵커를 검사해 누락 0건을 확인했다. 코드 블록의 예시 링크와 외부 URL의 가용성은 검사 대상에서 구분한다.
- 연결된 이미지 22개의 파일 형식을 확인했다. 최신 가상 캡처와 구조 그림은 앞선 검토를 재사용하고, 보관된 옛 전적·VS·랭킹·Discord 화면도 확인했다. 옛 캡처는 당시 UI/닉네임이 포함된 자료이며 최신 대표 화면이나 가상 데이터 캡처로 안내하지 않는다.
- 마이건2 출처 표 151행과 세트 보상 표 45행을 읽어 로컬 이미지 연결을 검사했다. 무기 표는 원본 출처 SHA-256 형식, 보상 표는 PNG 크기와 실제 SHA-256까지 대조했다. 변환 WebP 해시를 원본 PNG 해시와 같다고 요구하지 않았다.
- 기존 브라우저 명령의 `replay context|coaching preview|local replay entry` 필터는 양쪽에서 `--list`로 5개 시나리오를 선택함을 확인했다. 실행 성공을 새로 주장하는 검사는 아니다.
- Markdown과 문서용 파일만 변경한다. 제품 빌드·전체 단위/브라우저/Emulator 검사·운영 배포를 이번 문서 검증으로 다시 실행하지 않았다.

## 문서별 본문 검토 목록

`수정`은 설명이나 날짜·후속 안내를 고친 문서, `유지`는 본문을 검토하고 기존 범위·근거를 유지한 문서다. 유지한 문서의 모든 과거 실험을 다시 실행했다는 뜻은 아니다.

| 문서 | 결과 |
| --- | --- |
| [AGENTS.md](../AGENTS.md) | 유지 · 작업 지침 |
| [README.md](../README.md) | 수정 |
| [docs/README.md](../docs/README.md) | 수정 |
| [docs/admin-dashboard.md](../docs/admin-dashboard.md) | 유지 |
| [docs/adsense-notice-drafts.md](../docs/adsense-notice-drafts.md) | 수정 |
| [docs/adsense-value-roadmap.md](../docs/adsense-value-roadmap.md) | 수정 |
| [docs/archive/README.md](../docs/archive/README.md) | 유지 · 과거 기록 |
| [docs/archive/code-audit-2026-10-25.md](../docs/archive/code-audit-2026-10-25.md) | 유지 · 과거 기록 |
| [docs/archive/maintenance-2026-11-07.md](../docs/archive/maintenance-2026-11-07.md) | 유지 · 과거 기록 |
| [docs/archive/readme-before-docs-cleanup-2026-10-28.md](../docs/archive/readme-before-docs-cleanup-2026-10-28.md) | 수정 · 과거 기록 |
| [docs/archive/release-readiness-2026-12-01.md](../docs/archive/release-readiness-2026-12-01.md) | 수정 · 과거 기록 |
| [docs/archive/voluntary-support.md](../docs/archive/voluntary-support.md) | 유지 · 과거 기록 |
| [docs/case-study-mobile-sharing.md](../docs/case-study-mobile-sharing.md) | 유지 |
| [docs/current-status.md](../docs/current-status.md) | 수정 |
| [docs/development.md](../docs/development.md) | 수정 |
| [docs/diagrams/README.md](../docs/diagrams/README.md) | 유지 |
| [docs/discord-bot-renewal.md](../docs/discord-bot-renewal.md) | 유지 |
| [docs/free-operation-policy.md](../docs/free-operation-policy.md) | 수정 |
| [docs/google-cloud-credential-checklist.md](../docs/google-cloud-credential-checklist.md) | 수정 |
| [docs/home-brand-single-line.md](../docs/home-brand-single-line.md) | 수정 |
| [docs/home-css-delivery.md](../docs/home-css-delivery.md) | 유지 |
| [docs/home-first-render.md](../docs/home-first-render.md) | 유지 |
| [docs/home-replay-entry.md](../docs/home-replay-entry.md) | 수정 |
| [docs/images/README.md](../docs/images/README.md) | 수정 |
| [docs/match-list-queries.md](../docs/match-list-queries.md) | 유지 |
| [docs/mobile-flow-audit.md](../docs/mobile-flow-audit.md) | 유지 |
| [docs/mobile-flow-improvements.md](../docs/mobile-flow-improvements.md) | 유지 |
| [docs/mobile-flow-release.md](../docs/mobile-flow-release.md) | 유지 |
| [docs/mygun2-catalogue.md](../docs/mygun2-catalogue.md) | 유지 |
| [docs/mygun2-stats-audit-2026-11-06.md](../docs/mygun2-stats-audit-2026-11-06.md) | 유지 |
| [docs/notices/2026-07-19-sudden-attack-update.md](../docs/notices/2026-07-19-sudden-attack-update.md) | 수정 |
| [docs/portfolio-api.md](../docs/portfolio-api.md) | 유지 |
| [docs/portfolio-case-studies.md](../docs/portfolio-case-studies.md) | 유지 |
| [docs/portfolio-snapshot.md](../docs/portfolio-snapshot.md) | 유지 |
| [docs/portfolio-system-design.md](../docs/portfolio-system-design.md) | 유지 |
| [docs/portfolio-verification.md](../docs/portfolio-verification.md) | 유지 |
| [docs/product-analytics-runtime.md](../docs/product-analytics-runtime.md) | 수정 |
| [docs/product-measurement-reports.md](../docs/product-measurement-reports.md) | 수정 |
| [docs/product-measurement-verification.md](../docs/product-measurement-verification.md) | 수정 |
| [docs/product-measurement.md](../docs/product-measurement.md) | 수정 |
| [docs/public-search-first-profile.md](../docs/public-search-first-profile.md) | 수정 |
| [docs/public-search-live-check-2026-11-25.md](../docs/public-search-live-check-2026-11-25.md) | 유지 |
| [docs/public-search-result-workspace.md](../docs/public-search-result-workspace.md) | 유지 |
| [docs/replay-coaching-access.md](../docs/replay-coaching-access.md) | 유지 |
| [docs/replay-coaching-api-setup.md](../docs/replay-coaching-api-setup.md) | 수정 |
| [docs/replay-coaching-budget.md](../docs/replay-coaching-budget.md) | 수정 |
| [docs/replay-coaching-cost-plan.md](../docs/replay-coaching-cost-plan.md) | 수정 |
| [docs/replay-coaching-credits.md](../docs/replay-coaching-credits.md) | 수정 |
| [docs/replay-coaching-depth.md](../docs/replay-coaching-depth.md) | 수정 |
| [docs/replay-coaching-evidence.md](../docs/replay-coaching-evidence.md) | 수정 |
| [docs/replay-coaching-facts.md](../docs/replay-coaching-facts.md) | 유지 |
| [docs/replay-coaching-local.md](../docs/replay-coaching-local.md) | 유지 |
| [docs/replay-coaching-paid-api.md](../docs/replay-coaching-paid-api.md) | 유지 |
| [docs/replay-coaching-pilot.md](../docs/replay-coaching-pilot.md) | 수정 |
| [docs/replay-coaching-preview.md](../docs/replay-coaching-preview.md) | 수정 |
| [docs/replay-coaching-production-purchase.md](../docs/replay-coaching-production-purchase.md) | 유지 |
| [docs/replay-coaching-provider.md](../docs/replay-coaching-provider.md) | 수정 |
| [docs/replay-coaching-purchase-acknowledgement.md](../docs/replay-coaching-purchase-acknowledgement.md) | 수정 |
| [docs/replay-coaching-purchase-history.md](../docs/replay-coaching-purchase-history.md) | 수정 |
| [docs/replay-coaching-quality.md](../docs/replay-coaching-quality.md) | 수정 |
| [docs/replay-coaching-refund-economics.md](../docs/replay-coaching-refund-economics.md) | 유지 |
| [docs/replay-coaching-review.md](../docs/replay-coaching-review.md) | 유지 |
| [docs/replay-coaching-sales-conditions.md](../docs/replay-coaching-sales-conditions.md) | 유지 |
| [docs/replay-coaching-server.md](../docs/replay-coaching-server.md) | 유지 |
| [docs/replay-coaching-settlement.md](../docs/replay-coaching-settlement.md) | 유지 |
| [docs/replay-coaching-tosspay.md](../docs/replay-coaching-tosspay.md) | 유지 |
| [docs/replay-coaching-validity.md](../docs/replay-coaching-validity.md) | 수정 |
| [docs/replay-context-analysis.md](../docs/replay-context-analysis.md) | 유지 |
| [docs/replay-development-checklist.md](../docs/replay-development-checklist.md) | 유지 |
| [docs/replay-fast-start.md](../docs/replay-fast-start.md) | 유지 |
| [docs/replay-integration-design.md](../docs/replay-integration-design.md) | 유지 |
| [docs/replay-playback.md](../docs/replay-playback.md) | 수정 |
| [docs/replay-polishing.md](../docs/replay-polishing.md) | 수정 |
| [docs/replay-print-report.md](../docs/replay-print-report.md) | 유지 |
| [docs/replay-product-example.md](../docs/replay-product-example.md) | 유지 |
| [docs/replay-workspace.md](../docs/replay-workspace.md) | 수정 |
| [docs/security-follow-up-2026-07-22.md](../docs/security-follow-up-2026-07-22.md) | 수정 |
| [docs/tosspay-reapplication-checklist.md](../docs/tosspay-reapplication-checklist.md) | 수정 |
| [docs/vercel-retirement.md](../docs/vercel-retirement.md) | 유지 |
| [docs/vs-comparison.md](../docs/vs-comparison.md) | 유지 |
| [scripts/board-privacy-migration.md](../scripts/board-privacy-migration.md) | 수정 |
| [src/domains/stats/README.md](../src/domains/stats/README.md) | 수정 |
| [tests/e2e/README.md](../tests/e2e/README.md) | 유지 · 검사 안내 |
| [tests/emulator/README.md](../tests/emulator/README.md) | 수정 · 검사 안내 |

## 이번 검수로 주장하지 않는 것

문서 내용의 범위·상태·상충 설명을 검토하고 필요한 부분을 소스와 대조한 기록이다. 모든 소스의 전체 사업 규칙을 독립적으로 다시 감사한 결과는 아니다. 외부 사이트의 현재 법령·약관·모델 요금·API 계약·가맹 심사·사용량·키/IAM 상태는 새로 조회하지 않았다. 날짜가 있는 외부 확인 기록을 현재 확인으로 바꾸지 않는다.

원본 영상 대조·새 실사용 표본 수집·이용자 관찰·장시간 성능 측정·외부 UI의 지속 감시는 이번 문서 검수에 포함하지 않았다. 앞서 별도 제외한 추가 검증을 이 문서 작업의 미완료 항목으로 다시 만들지 않는다. 링크된 소스·설정·사용자 가이드 HTML은 경로/명세 대조 대상이며 전체 저장소의 모든 파일을 문서 본문으로 집계한 것은 아니다.
