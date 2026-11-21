# 학생예비군 도우미

싱크인사이트 외부 도구 SR 제출물입니다. toolCode `YEBIGUN_HELPER_TOOL`, 화면 경로 `/tools/yebigun-helper`, Backend API `/api/tools/yebigun-helper`.
(싱크인사이트 외부 도구 개발 가이드 부록 A.1 양식. 축별 자세한 내용은 각 폴더 README)

## 1. 도구 개요
- 목적: 충남대학교 학생예비군이 포털 예비군신고, 훈련 연기신청서·개인사유서를 빠짐없이 준비하고 내 학과 훈련 일정을 확인하도록 돕는다. 공지·안내문을 근거로 답하는 AI 도우미와 서식 검사를 함께 제공한다.
- 주요 사용자: 충남대학교 재학생 예비군 (전입·복학생, 훈련 연기가 필요한 학생), 예비군연대 담당자
- 제공 기능:
  - 예비군신고: 포털 13개 항목 정리, 병적증명서 PDF 읽기(브라우저 안), 드롭박스 코드 찾기, 입력 검사
  - 연기신청서: 신청 마감일·D-day, 사유별 인정 기준·증빙, 서식 원본에 채워 인쇄 (3214는 개인정보 조건부 필수 검사)
  - 개인사유서: 6하원칙 입력 → 도우미 초안, 원본 서식(별표 8)에 채워 인쇄
  - 서식 검증: 빠진 칸·형식·증빙 검사 (스캔본 글자 인식 포함)
  - 가이드: 학과별 훈련 일정, 준비물, 자주 묻는 질문, 공지 근거 답변
- 사용자 흐름: 화면(Frontend) → `/api/tools/yebigun-helper/…`(Backend, CommonResponse) → `/tools/yebigun-helper/…`(Core: AI 에이전트·DB·검색)

## 2. 축 구성
- [x] Frontend — `frontend/` (React 18, TypeScript, Vite 6, Tailwind 4)
- [x] Backend — `backend/` (Java 17, Spring Boot 3.3.10, Core 중계)
- [x] Core — `core/` (Python 3.11, FastAPI, Pydantic v2, Poetry)

## 3. 빌드·실행

### Frontend
- Node.js: 22.x LTS, npm (`package-lock.json`만)
- 명령: `npm ci && npm run build && npm run lint` (테스트 `npm test`)

### Backend
- Java 17, Spring Boot 3.3.10
- 명령: `./gradlew clean build` (실행 `./gradlew bootRun`, 포트 18082)

### Core
- Python 3.11.x, Poetry
- 명령: `poetry install && poetry run pytest` (실행 `poetry run uvicorn app.main:app --port 8010`)
- 처음 한 번: DB 준비 → 지식베이스 적재 (`core/README.md` 3장)

### 3축 로컬 기동 순서

| 순서 | 폴더 | 명령 | 확인 |
|---|---|---|---|
| 0 | 저장소 루트 | `docker compose up -d db` | PostgreSQL + pgvector (`db/` SQL 자동 적용) |
| 1 | `core` | `poetry run uvicorn app.main:app --port 8010` | `/tools/yebigun-helper/health` → ok |
| 2 | `backend` | `./gradlew bootRun` (`CORE_BASE_URL`·`YEBIGUN_HELPER_CORE_PATH` 기본값이 위 Core) | `/api/tools/yebigun-helper/health` → success |
| 3 | `frontend` | `npm run dev:spring` | http://localhost:5174 에서 화면 7개 |

## 4. 환경 변수

| 변수명 | 설명 | 예시 형식 |
|--------|------|-----------|
| `OPENAI_API_KEY` | (Core) OpenAI API 키, AI 도우미 대화 | `sk-…` |
| `DATABASE_URL` | (Core) PostgreSQL 접속 주소, pgvector·pg_trgm 필요 | `postgresql://<user>:<password>@<host>:5432/<db>` |
| `CORE_BASE_URL` | (Backend) Core 주소 | `http://localhost:8010` |
| `YEBIGUN_HELPER_CORE_PATH` | (Backend) Core 안의 이 도구 경로 | `/tools/yebigun-helper` |

선택 변수와 로컬 `.env` 예시는 `ENV.template.md`. 실제 값은 제출하지 않습니다.

## 5. 외부 의존성
- DB: PostgreSQL 16 + pgvector + pg_trgm. 스키마·기초 데이터(학과 일정, 포털 코드, 서식·검증 규칙, AI 지시문)는 저장소 `db/` SQL, 지식베이스 원문은 저장소 `data/raw` (공개 안내문)
- Core/API: OpenAI Responses API (Core에서만 호출), 임베딩 모델 BAAI/bge-m3 (Hugging Face, 약 2GB, Core 첫 실행 때 다운로드)
- 기타: 브라우저 기능(인쇄, Web Worker·WebAssembly 글자 인식, localStorage), 크롬 확장(선택, 저장소 `extension/`, 3축 밖)

## 제출 문서

| 파일 | 내용 |
|---|---|
| `README.md` | 이 문서 (도구 전체) |
| `tool-manifest.json` | 도구 식별·축 구성·경로·환경변수 (부록 A.2) |
| `API_SPEC.md` | 엔드포인트, 요청·응답, 인증, CommonResponse, Core 연동 (부록 A.3) |
| `ENV.template.md` | 환경변수 이름·용도·형식 (실값 없음) |
| `TEST_RESULT.md` | 제출 전 빌드·테스트 결과 (부록 A.4) |
| `frontend/README.md`, `backend/README.md`, `core/README.md` | 축별 설치·빌드·실행 (부록 A.1) |

## 제출 묶음 만들기

Git에 올라간 파일만 묶으면 `node_modules`·`dist`·`build`·`.gradle`·`.env`가 들어가지 않습니다 (`.gitignore`).

```powershell
# 저장소 루트에서, 커밋된 syncinsight 폴더만 zip으로
git archive --format=zip -o yebigun-helper-sr.zip HEAD:syncinsight
```

- 축 폴더에 직접 압축하지 않는다 (로컬의 `node_modules`, `build`, `.gradle`, `core/.env`가 들어감).
- DB SQL(`db/`)과 지식베이스 원문(`data/raw`)은 이 묶음 밖에 있다. 함께 낼지는 싱크인사이트 답변(DB 제공 여부)에 따라 정한다.
