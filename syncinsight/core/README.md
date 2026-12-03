# 학생예비군 도우미 — Core

싱크인사이트 외부 도구 `YEBIGUN_HELPER_TOOL`의 **Core 축**(Python FastAPI)입니다.
에이전트(OpenAI)·도구 함수·DB 조회·지식베이스 검색을 맡고, 모든 API는 prefix `/tools/yebigun-helper` 아래에 있습니다.

**병합 위치:** `sync-insight-core/app/tools/yebigun_helper/`
플랫폼 `main.py`에는 두 줄만 추가합니다 (`app/main.py`는 로컬 단독 실행용이라 병합하지 않음).

```python
from app.tools.yebigun_helper.router import router as yebigun_helper_router
app.include_router(yebigun_helper_router)
```

## 1. 도구 개요
- 목적: 충남대 학생예비군이 예비군 신고·훈련 연기·일정 확인을 혼자서 정확하게 하도록 돕는다
- 주요 사용자: 충남대 재학생 예비군 (학부·대학원)
- 제공 기능 (Core): 모드별 에이전트 대화(안내·예비군신고·연기신청서·개인사유서·서식 검증), 포털 드롭박스 코드 조회, 서식 항목·입력값 검증, 연기 사유·증빙·마감일, 학과별 훈련 일정, 안내문 검색(RAG)

## 2. 축 구성
- [x] Frontend (`syncinsight/frontend`)
- [x] Backend (`syncinsight/backend`, Spring 중계)
- [x] Core (이 폴더)

## 3. 빌드·실행

- Python 3.11.x, Poetry 2.x, PostgreSQL 16 + pgvector (저장소 `docker-compose.yml`)
- 명령: `poetry install` → `poetry run pytest` → `poetry run uvicorn app.main:app --port 8010`

### 설치 순서 (Windows PowerShell, 이 폴더 `syncinsight\core`에서)

**① DB 준비** — 저장소의 PostgreSQL(pgvector)을 켠다. 처음 만들 때 `db/` 폴더의 SQL이 번호 순서대로 자동 실행된다.

```powershell
docker compose -f ..\..\docker-compose.yml up -d db
```

이미 있던 DB에 새 SQL만 넣을 때: `docker exec yebigun-db psql -U postgres -d yebigun -f /docker-entrypoint-initdb.d/<파일>.sql`

**② 라이브러리 설치**

```powershell
poetry env use (py -3.11 -c "import sys; print(sys.executable)")   # 처음 한 번: Python 3.11로 가상환경
poetry install --extras embed     # 실제 실행용: bge-m3 임베딩 포함 (torch, 약 2GB)
# poetry install                  # 테스트만 할 때: 임베딩 라이브러리 없이 (EMBED_BACKEND=fake)
```

**③ 환경변수** — `syncinsight\core\.env` 파일을 만든다 (Git에 올리지 않음). 항목은 아래 4장.

**④ 지식베이스 적재** — 처음 한 번 + 안내문이 바뀔 때. **빼먹으면 가이드 챗봇이 준비물 같은 안내를 찾지 못한다.**
첫 실행 때 bge-m3 모델(약 2GB)을 내려받는다. 적재 대상은 저장소의 `data/raw` (PDF·md).

```powershell
poetry run python -m app.tools.yebigun_helper.ingest.ingest_docs
```

적재 확인: 조각이 **140개 안팎**이면 정상 (2026-11-21 노트북 기준 141개). 0이면 적재가 안 된 것.

```powershell
docker exec yebigun-db psql -U postgres -d yebigun -Atc "SELECT count(*) FROM kb_chunk"
```

**⑤ 실행** — 포트 8010

```powershell
poetry run uvicorn app.main:app --reload --port 8010
```

- 켜지면 bge-m3를 별도 스레드에서 미리 불러온다. 로그에 `bge-m3 미리 불러오기 완료`가 뜬 뒤에 질문하면 첫 답도 바로 나온다 (노트북에서 수십 초)
- 정상 기동: `Uvicorn running on http://127.0.0.1:8010`, 확인: `Invoke-RestMethod http://localhost:8010/tools/yebigun-helper/health` → `status: ok`
- API 문서: `http://localhost:8010/docs`
- 화면과 함께: `syncinsight\frontend`에서 `npm run dev:core` (화면 → Core 직결) 또는 Spring(18082)을 `CORE_BASE_URL=http://localhost:8010`, `YEBIGUN_HELPER_CORE_PATH=/tools/yebigun-helper`로 켠 뒤 `npm run dev:spring`

### 테스트

DB가 켜져 있어야 한다. OpenAI 크레딧은 쓰지 않는다 (에이전트 테스트는 가짜 모델 응답).

```powershell
$env:EMBED_BACKEND="fake"; poetry run pytest -q
```

## 4. 환경 변수

| 변수명 | 설명 | 예시 형식 |
|--------|------|-----------|
| `DATABASE_URL` | PostgreSQL 접속 주소 (pgvector·pg_trgm 확장 필요) | `postgresql://<user>:<password>@<host>:5432/<db>` |
| `OPENAI_API_KEY` | OpenAI API 키 (에이전트 대화). 비용은 충남대가 부담 | `sk-...` |
| `EMBED_BACKEND` | 임베딩 방식. 운영은 `bge-m3`, 테스트만 `fake` (선택, 기본 `bge-m3`) | `bge-m3` |
| `EMBED_MODEL` | 임베딩 모델 이름 (선택, DB `vector(1024)`와 차원이 같아야 함) | `BAAI/bge-m3` |
| `SCHOOL_CODE` | 학교 코드 (선택, 기본 `CNU`) | `CNU` |
| `EMBED_WARMUP` | 켜질 때 bge-m3를 미리 불러올지 (선택, 기본 `1`, 끄려면 `0`). 켠 직후 첫 질문이 느려지는 것을 막는다 | `1` |
| `KB_DATA_DIR` | 지식베이스 적재 대상 폴더 (선택, 적재 스크립트만 사용, 기본 저장소 `data/raw`) | `C:\...\data\raw` |

실값은 제출하지 않는다. 로컬에서는 `syncinsight\core\.env`에 두고, 이미 설정된 환경변수가 있으면 그것이 우선한다.

## 5. 외부 의존성
- DB: PostgreSQL 16 + pgvector + pg_trgm. 스키마·기초 데이터는 저장소 `db/01~` SQL (학과 일정, 포털 코드, 서식·검증 규칙, 에이전트 지시문)
- Core/API: OpenAI Responses API (모델 이름은 DB `agent_mode` 테이블)
- 기타: bge-m3 임베딩 모델 (Hugging Face, 첫 실행 때 다운로드, RAM 약 2GB)

## 폴더 구조

```
core/
├── README.md
├── pyproject.toml          Python >=3.11,<3.12, FastAPI, Pydantic v2 (poetry-core)
├── poetry.lock
├── app/
│   ├── main.py             로컬 단독 실행용 (병합하지 않음)
│   └── tools/yebigun_helper/
│       ├── router.py       API 9개를 prefix /tools/yebigun-helper 하나로
│       ├── api/            chat, codes, forms, defer, schedule
│       ├── tools/          에이전트 도구 6개 (find_military_code, calc_deadline, …)
│       ├── agent.py        OpenAI 도구 호출 반복
│       ├── db.py · config.py · embedding.py
│       └── ingest/         지식베이스 적재 스크립트
└── tests/                  pytest
```

## 루트 core·backend와 중복되는 이유

저장소 루트의 `core/`·`backend/`(FastAPI :8000, `/api/...`)는 처음 만든 버전이고, 이 폴더는 그 코드를 복사해 import와 경로 prefix만 바꾼 최종 버전이다. API 뒷부분 경로와 요청·응답 형식은 `docs/API.md`와 같다.

- **11-05 ~ 11-20**: 처음에는 React(JavaScript) 화면과 FastAPI 서버 하나로 만들고 테스트했다. 이 코드가 저장소 루트의 `frontend/`·`backend/`·`core/`·`tests/`다.
- **11-21 ~ 11-22**: 싱크인사이트 외부 도구 규격(Frontend–Backend–Core 3축, Spring Boot 중계, Core 경로 `/tools/yebigun-helper`, Python 3.11·Poetry, TypeScript)에 맞추려고 `syncinsight/`로 옮겼다. 화면은 TypeScript로 다시 썼고, Core는 이 코드를 복사해 import 경로와 API 경로(prefix)만 바꿨다.
- **기존 코드를 지우지 않은 이유**: 규격 작업 중에도 기존 버전으로 시연과 AI 평가(`scripts/run_eval.py`), 기존 테스트(`tests/`, 73개)를 계속 돌려 두 버전의 동작이 같은지 비교하고, 문제가 생기면 바로 되돌리기 위해서다. 11-29 최종 점검 때도 AI 평가와 기존 테스트는 이 코드로 돌렸다.
- **최종 버전과 발표 시연은 `syncinsight/`다.** Core·서버의 결함 수정은 양쪽에 같이 반영했고(예: PR #31 bge-m3 미리 불러오기), 11-22 이후의 화면 변경(북마클릿, 메뉴 순서, 굵은 글씨 등)은 `syncinsight/frontend`에만 반영했다.
