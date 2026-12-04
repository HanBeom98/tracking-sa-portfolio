# 구조도 원본과 재생성

## README 개요 그림 · 2026.12.05

README에서 먼저 읽는 그림은 아래 두 장이다. 기존 Tracking SA 청록색과 밝은 배경을 사용했다. 각 그림은 960×600이며 PNG는 2배 해상도로 내보냈다. 주요 경로만 담고 DB 필드·인증·캐시는 상세 문서로 연결한다.

| 그림 | 수정할 원본 | 배포용 파일 |
| --- | --- | --- |
| 시스템 개요 | [HTML](tracking-sa-system-overview.html) | [PNG](../images/tracking-sa-system-overview.png) · [SVG](../images/tracking-sa-system-overview.svg) |
| 리플레이 연결 흐름 | [HTML](tracking-sa-replay-boundary.html) | [PNG](../images/tracking-sa-replay-boundary.png) · [SVG](../images/tracking-sa-replay-boundary.svg) |

HTML을 브라우저에서 열면 그림을 확인할 수 있다. 좁은 화면에서는 그림 영역 안에서만 가로로 이동한다. 한글 글꼴은 시스템의 맑은 고딕/Noto Sans CJK KR를 사용하며 외부 폰트를 불러오지 않는다. 기능 원본은 `128207d41`이다. 원본 JSON·운영 데이터는 사용하지 않았다.

Diagram Design 스킬의 `scripts/` 도구로 검사·내보내기했다. 다음 예시는 해당 스킬을 설치한 Windows 환경의 저장소 루트 기준이다. PNG 내보내기는 Python Playwright와 Chromium, SVG 내보내기는 시스템 글꼴을 사용한다.

```powershell
$diagramTools = Join-Path $env:USERPROFILE '.codex/skills/diagram-design/scripts'
python "$diagramTools/self_check.py" --offline docs/diagrams/tracking-sa-system-overview.html
python "$diagramTools/verify_geometry.py" docs/diagrams/tracking-sa-system-overview.html
python "$diagramTools/export_svg.py" docs/diagrams/tracking-sa-system-overview.html docs/images/tracking-sa-system-overview.svg --system-fonts
python "$diagramTools/export_png.py" docs/diagrams/tracking-sa-system-overview.html docs/images/tracking-sa-system-overview.png 2
```

리플레이 그림은 위 명령의 `tracking-sa-system-overview`를 `tracking-sa-replay-boundary`로 바꿔 실행한다. HTML이 원본이고 PNG·SVG는 내보낸 결과다. 구조를 바꾸면 세 파일과 링크를 함께 갱신한다. 기술 검사는 통과 여부를 확인하고, 최종 PNG는 화살표·한글·줄바꿈을 직접 확인한다.

## 기존 상세 그림

`render_diagrams.py`가 같은 도형·텍스트 정의에서 SVG와 2배 해상도 PNG를 생성합니다. PNG는 GitHub 미리보기용, SVG는 확대·편집용입니다. 네트워크나 운영 DB에 접근하지 않습니다.

필요 환경: Python 3.11 이상, Pillow, 맑은 고딕 또는 Noto Sans CJK KR. Windows에서는 `C:/Windows/Fonts/malgun.ttf`, `malgunbd.ttf`를 사용합니다. 다른 환경에서는 스크립트의 폰트 후보 경로를 조정할 수 있습니다.

저장소 루트에서 실행:

```powershell
python -m pip install Pillow
python docs/diagrams/render_diagrams.py
```

결과는 `docs/images/portfolio-{architecture,data-model,search-flow,replay-flow,replay-integration}.{png,svg}`에 저장됩니다. 다섯 장 모두 12월 5일 공개 동기화 원본 `128207d41`을 기준으로 합니다. API·DB 기본 구조는 그대로이고 `replay-integration`에 브라우저 리플레이 연결을 자세히 담았습니다. 각 그림 아래에 기준을 표시했습니다.

새 통합 구조도만 만들려면 `python docs/diagrams/render_diagrams.py --integration-only`를 사용합니다. 여러 경기 비교의 선수 식별자는 JSON의 `nexonSN`이며 전적 API의 OUID와 구분합니다.

코드 변경 시 문서의 기준 커밋·필드·TTL과 그림을 함께 검토합니다. 자동 줄바꿈 뒤 카드 밖으로 텍스트가 넘치면 생성기가 오류를 냅니다. 생성 후에는 화살표·줄바꿈·글꼴을 눈으로도 확인합니다.
