# 환경 변수 템플릿

학생예비군 도우미(`YEBIGUN_HELPER_TOOL`)에 필요한 환경 변수 이름과 형식이다. **실제 값은 이 문서와 제출물에 넣지 않는다.**
키·DB 접속 정보는 싱크인사이트 팀과 정한 별도 보안 절차로 전달한다.

## 필수 (tool-manifest.json `environmentVariables`)

| 변수명 | 축 | 용도 | 예시 형식 |
|--------|----|------|-----------|
| `OPENAI_API_KEY` | Core | OpenAI API 키. AI 도우미 대화(`/chat`)에 쓴다. 비용은 충남대가 부담 | `sk-…` |
| `DATABASE_URL` | Core | PostgreSQL 16 접속 주소. `vector`(pgvector)·`pg_trgm` 확장 필요 | `postgresql://<user>:<password>@<host>:5432/<db>` |
| `CORE_BASE_URL` | Backend | Core 주소 (스킴·호스트·포트까지) | `http://localhost:8010` |
| `YEBIGUN_HELPER_CORE_PATH` | Backend | Core 안에서 이 도구의 경로 | `/tools/yebigun-helper` |

## 선택 (기본값으로 동작)

| 변수명 | 축 | 용도 | 기본값 / 예시 |
|--------|----|------|---------------|
| `YEBIGUN_HELPER_CORE_TIMEOUT` | Backend | Core 응답을 기다리는 최대 시간 | `90s` |
| `EMBED_BACKEND` | Core | 문서 검색 임베딩 방식. 운영은 `bge-m3`, 테스트만 `fake` | `bge-m3` |
| `EMBED_MODEL` | Core | 임베딩 모델 이름. DB의 `vector(1024)`와 차원이 같아야 한다 | `BAAI/bge-m3` |
| `SCHOOL_CODE` | Core | 학교 코드 | `CNU` |
| `KB_DATA_DIR` | Core | 지식베이스 적재 대상 폴더 (적재 스크립트만 씀) | `<저장소>/data/raw` |
| `VITE_HELPER_API_BASE` | Frontend | (빌드 시) API 기본 경로. 위젯을 다른 주소에 넣을 때만 | `/api/tools/yebigun-helper` |
| `HELPER_API_VIA` | Frontend | (개발 서버만) 프록시 대상 | `fastapi` \| `spring` \| `core` |

Frontend에는 비밀값이 없다.

## 로컬 `.env` 예시 (Core, `syncinsight/core/.env`)

Git에 올리지 않는다 (`.gitignore`의 `.env`). 이미 설정된 환경변수가 있으면 그것이 우선한다.

```dotenv
OPENAI_API_KEY=<OpenAI API 키>
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/<db>
EMBED_BACKEND=bge-m3
SCHOOL_CODE=CNU
```

## 로컬 Backend 실행 예시 (PowerShell, `syncinsight/backend`)

```powershell
$env:CORE_BASE_URL="http://localhost:8010"
$env:YEBIGUN_HELPER_CORE_PATH="/tools/yebigun-helper"
.\gradlew.bat bootRun --console=plain
```
