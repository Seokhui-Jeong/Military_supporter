# 학생예비군 도우미 (Military_supporter)

충남대학교 학생예비군을 위한 서식 도우미. 예비군신고 서식 자동 입력, 훈련 연기신청서·개인사유서 작성, 서식 검증, 학생예비군 문답을 하나의 에이전트(화면별 모드)로 처리합니다.

- 팀: CNU T1 (정석희 — 프론트엔드·기획, 박현민 — 백엔드·DB)
- 구성: React · FastAPI · PostgreSQL 16 + pgvector · OpenAI `gpt-6-luna` (개인사유서는 `gpt-6.1-terra`) · 임베딩 `bge-m3`

## 폴더 구조

```
Military_supporter/
├─ frontend/            React 화면 (정석희)                      ← Frontend 번들
├─ backend/app/         FastAPI 서버: main.py, api/chat.py, api/codes.py (박현민) ← Backend 번들
├─ core/                LLM·도구·적재                             ← Core 번들
│  ├─ agent.py          에이전트 반복 코드 (LLM 호출은 이 파일에만)
│  ├─ tools/            도구 함수 (find_military_code, calc_deadline, check_defer_reason, search_guide)
│  ├─ ingest/           지식베이스 적재 스크립트
│  ├─ embedding.py      bge-m3 벡터 변환 (적재·검색 공용)
│  ├─ db.py, config.py  DB 연결, 환경변수
├─ db/                  01 스키마 → 02 포털 코드 724개 → 03 규칙·서식·모드 (Docker가 자동 실행)
├─ data/raw/            지식베이스 적재 대상 (공개 안내문 PDF·입력 안내 md)
├─ data/reference/      포털 드롭박스 원본 JSON·CSV (DB 시드의 출처)
├─ data/forms/          서식 원본 (개인사유서 PDF, PDF 생성 바탕용)
├─ data/private/        개인정보가 담긴 자료 전용 (Git 제외)
├─ scripts/             hello_openai.py, try_tools.py, try_agent.py
├─ tests/               pytest 테스트
└─ docs/API.md          프론트·백엔드 API 약속
```

## 처음 실행하기 (Windows 명령 프롬프트 cmd)

준비물: Docker Desktop(실행 중이어야 함), **Python 3.12** (3.14 이상은 일부 라이브러리 설치 실패), (프론트) Node.js 20 이상

```bat
cd C:\Users\seokhui\Military_supporter

:: 1) 환경변수: .env가 이미 있음 (OPENAI_API_KEY 입력됨). 팀원은 .env.example을 복사해 만든다
::    copy .env.example .env

:: 2) DB 켜기 (처음 한 번 db/ 폴더의 SQL이 자동 실행됨)
docker compose up -d db

:: 3) 파이썬 3.12 가상환경과 라이브러리 (프롬프트 앞에 (.venv)가 보여야 함)
py -3.12 -m venv .venv
.venv\Scripts\activate.bat
python --version
pip install -r requirements.txt

:: 4) 단계별 확인
python scripts\try_tools.py          :: 도구 함수 + DB (크레딧 사용 안 함)
python -m pytest -q                  :: 테스트 (크레딧 사용 안 함)
python scripts\hello_openai.py       :: OpenAI 연결 (크레딧 소량 사용)

:: 5) 지식베이스 적재 (처음 한 번 + 새 공지가 생길 때). 첫 실행 시 bge-m3 모델(약 2GB)을 내려받음
python -m core.ingest.ingest_docs
:: 적재 확인: 조각이 140개 안팎이면 정상 (0이면 가이드 챗봇이 안내문을 못 찾음)
docker exec yebigun-db psql -U postgres -d yebigun -Atc "SELECT count(*) FROM kb_chunk"

:: 6) 에이전트 대화 시험 / 서버 실행
python scripts\try_agent.py PORTAL_REPORT
uvicorn backend.app.main:app --reload
```

- PowerShell을 쓴다면 3)의 활성화 명령만 `.\.venv\Scripts\Activate.ps1`로 바꾼다. 실행 정책 오류가 나면 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`를 한 번 실행한다.
- 새 창을 열 때마다 `.venv\Scripts\activate.bat`로 가상환경을 다시 켠다. 켜지 않으면 다른 파이썬으로 실행되어 "No module named ..." 오류가 난다.

## 지금 되는 것 / 남은 것

| 구분 | 상태 |
|---|---|
| DB 스키마·기초 데이터 (포털 코드, 연기 사유·증빙, 서식 항목, 검증 규칙, 에이전트 모드) | 완료 |
| 도구: find_military_code, calc_deadline, check_defer_reason, search_guide | 완료 |
| 에이전트 반복 코드, POST /api/chat, 코드·서식 조회 API | 완료 |
| 지식베이스 적재 스크립트 (PDF·md) | 완료 (실행 필요) |
| 도구: validate_form, lookup_schedule | 완료 |
| API: 서식 검증, 연기(훈련 종류·사유·마감), 훈련 일정 | 완료 |
| 학과·훈련 일정 데이터 (2024~2026 공지, `data/reference/훈련일정_검토.csv`) | 완료 |
| 서식 PDF 출력·업로드 서식 읽기 | 브라우저에서 처리 (`fill_form_pdf`·`extract_form_text` 도구는 만들지 않음) |
| LLM 평가 (`eval/`, `scripts/run_eval.py`) | 진행 중 (석희 15문항 남음) |
| 프론트엔드 화면 | 진행 중 (정석희) |
| 포털 자동 입력 크롬 확장, 배포 | 남음 |

## 협업

브랜치·PR·커밋 규칙은 [CONTRIBUTING.md](CONTRIBUTING.md)를 따른다. 프론트엔드는 정석희, 백엔드·도구·DB는 박현민 담당.

## 지켜야 할 것

- `.env`(API 키)는 Git에 올리지 않는다 (`.gitignore`에 포함). 키는 서버에서만 쓰고 프론트엔드 코드에 넣지 않는다.
- 학생 개인정보(이름·연락처·군번·입대/전역일·서식 입력값)는 DB에 저장하지 않는다. 개인정보가 담긴 캡처 등은 `data/private/`에만 둔다 (Git 제외).
- 모델·지시문은 `agent_mode` 테이블에서 바꾼다. 다른 회사 모델로 바꿀 때는 `core/agent.py`만 고친다.
