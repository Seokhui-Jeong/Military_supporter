# backend — 초기 버전 (최종 버전은 `syncinsight/backend` + `syncinsight/core`)

루트 `core/`를 불러 쓰는 FastAPI 서버(:8000, `/api/...`)의 처음 버전이다. 최종 버전에서는 이 역할을 Spring Boot 중계 서버(`syncinsight/backend`)와 FastAPI Core(`syncinsight/core`)가 나눠 맡는다.

## 이 폴더가 `syncinsight/`와 중복되는 이유

- **11-05 ~ 11-20**: 처음에는 React(JavaScript) 화면과 FastAPI 서버 하나로 만들고 테스트했다. 이 코드가 저장소 루트의 `frontend/`·`backend/`·`core/`·`tests/`다.
- **11-21 ~ 11-22**: 싱크인사이트 외부 도구 규격(Frontend–Backend–Core 3축, Spring Boot 중계, Core 경로 `/tools/yebigun-helper`, Python 3.11·Poetry, TypeScript)에 맞추려고 `syncinsight/`로 옮겼다. 화면은 TypeScript로 다시 썼고, Core는 이 코드를 복사해 import 경로와 API 경로(prefix)만 바꿨다.
- **기존 코드를 지우지 않은 이유**: 규격 작업 중에도 기존 버전으로 시연과 AI 평가(`scripts/run_eval.py`), 기존 테스트(`tests/`, 73개)를 계속 돌려 두 버전의 동작이 같은지 비교하고, 문제가 생기면 바로 되돌리기 위해서다. 11-29 최종 점검 때도 AI 평가와 기존 테스트는 이 코드로 돌렸다.
- **최종 버전과 발표 시연은 `syncinsight/`다.** Core·서버의 결함 수정은 양쪽에 같이 반영했고(예: PR #31 bge-m3 미리 불러오기), 11-22 이후의 화면 변경(북마클릿, 메뉴 순서, 굵은 글씨 등)은 `syncinsight/frontend`에만 반영했다.
