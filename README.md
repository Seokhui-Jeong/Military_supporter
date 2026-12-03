# 학생예비군 도우미 (Military_supporter)

예비군 연기 서류 준비부터 충남대학교 학생예비군 신고까지 한 곳에서 돕는 웹 서비스입니다.
포털 예비군신고 입력, 훈련 연기신청서·개인사유서 작성, 제출 전 서식 검증, 학과별 훈련 일정 안내를 화면별 AI 도우미와 함께 제공합니다.

- 팀: CNU T1 (실무프로젝트랩2) — 정석희(팀장, 프론트엔드·기획), 박현민(백엔드·DB)
- 기간: 2026-11-05 ~ 2026-12-03 (12-03 최종 발표·시연)
- **최종 버전은 `syncinsight/` 폴더입니다.** 화면(React) → 중계 서버(Spring Boot) → Core(FastAPI) → DB(PostgreSQL) 구조이며, 발표 시연도 이 구성으로 했습니다. 저장소 루트의 `frontend/`·`backend/`·`core/`는 처음 만든 버전입니다 (아래 「폴더 구조」).

## 주요 기능과 사용법

| 화면 | 대상 | 사용법 |
|---|---|---|
| 연기신청서 | 모든 예비군 | 훈련 종류와 훈련일을 넣으면 연기 신청 마감일을 계산한다. 연기 사유를 고르면 인정 기준과 준비할 증빙이 나오고, 「출력」으로 병역이행일 등 연기신청서(동원훈련은 연기원서·확인서 포함)를 원본 서식에 채워 인쇄한다. |
| 개인사유서 | 모든 예비군 | 6하원칙 칸을 채우면 도우미가 사유 문장을 다듬고, 원본 서식에 채워 PDF로 출력한다. 내 정보는 연기신청서와 함께 쓴다. |
| 예비군신고 | 충남대 학생예비군 | 병적증명서 PDF를 올리면 브라우저 안에서 읽어 포털 13개 항목을 포털 드롭박스 코드에 맞춰 채운다. 못 찾은 주특기는 도우미에게 물어 넣는다. 「입력 검사」 후 「포털 입력값 복사」 → 포털 화면에서 북마클릿 「포털 자동 입력」을 누르면 칸이 채워진다. 「신고」 버튼은 학생이 직접 누른다. 처음이면 「포털 입력 연습하기」에서 먼저 해 본다. |
| 서식 검증 | 모든 예비군 | 작성한 연기신청서·개인사유서(PDF·이미지)를 올리면 빠진 칸, 날짜·전화번호 형식, 사유와 증빙이 맞는지를 오류·경고·통과로 보여 준다. |
| 가이드 | 충남대 학생예비군 | 학과를 고르면 학과 훈련 일정과 학과 구분 없는 회차를 보여 준다. 전역 연도로 연차를 계산하고, 준비물 체크리스트·훈련 연기 방법·자주 묻는 질문을 정리했다. |
| AI 도우미 | 모든 화면 | 화면 오른쪽에서 질문하면 공지·안내문을 찾아 근거와 함께 답한다. 군번·주민등록번호는 보내지 못하게 막는다. |

## 시스템 구성

| 구성 | 기술 (버전) | 역할 |
|---|---|---|
| 화면 `syncinsight/frontend` | React 18.3, TypeScript 5.7, Vite 6.4, Tailwind CSS 4.3, pdf.js 4.10, Tesseract.js 5.1 | 화면 7개, PDF 읽기·글자 인식·서식 출력 (브라우저 안) |
| 중계 서버 `syncinsight/backend` | Spring Boot 3.3.10, Java 17, Gradle 8.13 | 화면 요청을 Core로 전달, 응답 형식(CommonResponse) 통일 |
| Core `syncinsight/core` | Python 3.11, FastAPI 0.165, Pydantic 2, OpenAI SDK, sentence-transformers | AI 에이전트, 도구 함수, 업무 규칙, 지식베이스 검색 |
| DB `db/`, `docker-compose.yml` | PostgreSQL 16 + pgvector + pg_trgm (Docker) | 포털 코드표, 연기 규칙·서식 항목, 학과 훈련 일정, 지식베이스 벡터 |
| AI 모델 | gpt-6-luna (문답), gpt-6.1-terra (개인사유서), bge-m3 (임베딩) | 화면(모드)별 지시문과 모델은 DB `agent_mode` 테이블 |

## 기술 선택 근거

- **개인정보 파일은 브라우저 안에서만 처리 (pdf.js, Tesseract.js)**: 병적증명서·서식 PDF에는 군번·주민등록번호가 있어서 서버로 보내지 않는다. 글자 추출·인식과 서식 출력을 모두 브라우저에서 하고, 서버와 DB에는 개인정보를 저장하지 않는다.
- **틀리면 안 되는 값은 모델이 아니라 도구가 DB에서 찾음**: 연기 마감일, 연기 사유·증빙, 포털 군 코드, 학과 훈련 일정은 도구 5개(`calc_deadline`, `check_defer_reason`, `find_military_code`, `lookup_schedule`, `search_guide`)가 DB에서 가져온다. 모델은 도구 결과를 설명만 한다.
- **근거가 있는 답 (RAG: bge-m3 + pgvector)**: 학생예비군 안내는 공지 PDF 여러 개에 흩어져 있다. 공지를 141조각으로 나눠 다국어 임베딩 모델 bge-m3로 검색하고, 답변에 근거 문서를 붙인다. 코드표·일정·벡터를 PostgreSQL 하나에서 관리하려고 pgvector를 썼다.
- **화면별 지시문·모델을 DB에 둠**: 예비군신고·연기·개인사유서·서식 검증·가이드마다 필요한 말투와 도구가 달라 모드를 나눴다. 모델과 지시문을 `agent_mode` 테이블에서 바꾸므로 코드를 고치지 않고 교체·비교할 수 있고, 바꾼 뒤에는 AI 평가 30문항(`eval/`)으로 다시 확인한다.
- **포털 자동 입력은 북마클릿**: 처음에는 크롬 확장으로 만들었지만 개발자 모드 설치가 번거로워, 북마크 하나로 동작하는 북마클릿으로 바꿨다. 입력값은 서버에도 북마크에도 저장하지 않고, 「신고」 버튼은 누르지 않는다. 크롬 확장(`extension/`)은 선택 사항으로 남겼다.
- **화면은 React + TypeScript**: 화면 7개가 입력 칸·도우미·미리보기 컴포넌트를 함께 쓰고, TypeScript로 API 응답과 서식 데이터 형식을 고정했다.
- **3축 구조 (Spring 중계)**: 싱크인사이트 외부 도구 개발 가이드의 Frontend–Backend–Core 구조와 공통 응답 형식에 맞췄다. 자세한 규격 문서는 `syncinsight/README.md`, `API_SPEC.md`, `tool-manifest.json`.

## 실행 방법 (Windows)

준비물: Docker Desktop, Python 3.11 + Poetry 2.x, Java 17, Node.js 22, OpenAI API 키

### 처음 한 번

```bat
:: 1) DB (처음 만들 때 db/ 폴더의 SQL이 번호 순서대로 자동 실행됨)
cd Military_supporter
docker compose up -d db

:: 2) Core 라이브러리 (bge-m3 포함, 약 2GB)
cd syncinsight\core
py -3.11 -m poetry install --extras embed

:: 3) Core 환경변수: syncinsight\core\.env 를 만들고 OPENAI_API_KEY, DATABASE_URL 입력
::    항목과 형식은 syncinsight\ENV.template.md, syncinsight\core\README.md 4장

:: 4) 지식베이스 적재 (첫 실행 때 bge-m3 모델을 내려받음, 조각 140개 안팎이면 정상)
py -3.11 -m poetry run python -m app.tools.yebigun_helper.ingest.ingest_docs

:: 5) 화면 라이브러리
cd ..\frontend
npm ci
```

### 켜기 (순서대로, 창마다 새 cmd)

| 순서 | 폴더 | 명령 | 확인 |
|---|---|---|---|
| 0 | 저장소 루트 | `docker ps` (없으면 `docker compose up -d db`) | `yebigun-db`가 Up |
| 1 | `syncinsight\core` | `py -3.11 -m poetry run uvicorn app.main:app --port 8010` | 「Application startup complete」 (검색 모델을 미리 불러와서 조금 걸림) |
| 2 | `syncinsight\backend` | `gradlew.bat bootRun --console=plain` | 「Started YebigunHelperApplication」 |
| 3 | `syncinsight\frontend` | `npm run dev:spring` | http://localhost:5174 |

끄기는 반대 순서(화면 → Spring → Core, 각 창에서 Ctrl+C).

- 「입력 항목을 불러오는 중…」에서 멈추면 DB가 꺼져 있는 것이다. DB만 켜면 되고 Core·Spring을 다시 켤 필요는 없다.
- `npm ci`는 `package.json`·`package-lock.json`이 바뀌었을 때만, 화면 서버를 끈 상태에서 실행한다.
- 축별 자세한 설명: `syncinsight/frontend/README.md`, `syncinsight/backend/README.md`, `syncinsight/core/README.md`

## 테스트와 결과 (2026-11-29 기준)

| 구분 | 명령 (폴더) | 결과 |
|---|---|---|
| 화면 | `npm run lint`, `npm test`, `npm run build` (`syncinsight\frontend`) | 테스트 49개 통과 |
| Core | `py -3.11 -m poetry run pytest` (`syncinsight\core`, DB 필요) | 71개 통과 |
| 중계 서버 | `gradlew.bat clean build` (`syncinsight\backend`) | CI에서 빌드 |
| 서버 연동 | `syncinsight/TEST_RESULT.md` | 6/6 통과 |
| 화면 점검표 | `docs/QA_CHECKLIST.md` | PC 23/23, 모바일 23/23 |
| AI 평가 | `python scripts\run_eval.py` (`eval/README.md`) | 30문항 중 28개 통과 (실패 2개는 채점 문구 차이) |

GitHub Actions(`.github/workflows`)가 PR마다 테스트와 빌드를 실행한다.

## 폴더 구조

```
Military_supporter/
├─ syncinsight/            ★ 최종 버전 (3축)
│  ├─ frontend/            React 화면 (정석희)
│  ├─ backend/             Spring Boot 중계 서버 (박현민)
│  ├─ core/                FastAPI Core: 에이전트·도구·지식베이스 적재 (박현민)
│  └─ README.md, API_SPEC.md, tool-manifest.json, ENV.template.md, TEST_RESULT.md
├─ db/                     01 스키마 → 02 포털 코드 → 03 규칙·서식·모드 … (Docker가 자동 실행)
├─ data/raw/               지식베이스 원문 (공개 안내문 PDF·md)
├─ data/reference/         포털 드롭박스 원본, 학과 훈련 일정 검토표 (DB 시드의 출처)
├─ data/forms/             서식 원본
├─ eval/, scripts/         AI 평가 문항·결과, 평가·점검 스크립트
├─ extension/              포털 자동 입력 크롬 확장 (선택)
├─ docs/                   API.md, SCREENS.md, QA_CHECKLIST.md, EXTENSION.md
├─ frontend/, backend/, core/, tests/, requirements.txt
│                          처음 만든 버전 (React + FastAPI 단일 서버, Python 3.12). syncinsight/core는 이 코드를 옮겨 경로만 바꾼 것
└─ data/private/           개인정보가 담긴 자료 전용 (Git 제외)
```

## 한계

- 실제 충남대 포털은 복학 후 첫 신고 기간에만 열려, 자동 입력은 같은 구조로 만든 연습 화면으로 검증했다.
- 앱에서 출력한 개인사유서 PDF는 서식 검증에 다시 올려도 읽지 못한다 (결함 D-01).
- 학과 훈련 일정과 안내문은 공지가 바뀌면 `data/` 갱신과 지식베이스 재적재가 필요하다.

## 협업

브랜치·PR·커밋 규칙은 [CONTRIBUTING.md](CONTRIBUTING.md)를 따른다. 기능마다 브랜치를 만들고 PR로 머지했다. 프론트엔드는 정석희, 백엔드·도구·DB는 박현민 담당이며, 자료 수집·에이전트 설계·평가 문항·테스트는 함께 했다.

## 지켜야 할 것

- `.env`(API 키)는 Git에 올리지 않는다 (`.gitignore`에 포함). 키는 Core에서만 쓰고 화면 코드에 넣지 않는다.
- 학생 개인정보(이름·연락처·군번·입대/전역일·서식 입력값)는 DB에 저장하지 않는다. 개인정보가 담긴 자료는 `data/private/`에만 둔다 (Git 제외).
- 모델·지시문은 `agent_mode` 테이블에서 바꾼다.
