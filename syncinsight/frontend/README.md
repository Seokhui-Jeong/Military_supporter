# 학생예비군 도우미 — Frontend

싱크인사이트 외부 도구 `YEBIGUN_HELPER_TOOL`의 Frontend 축입니다. 화면 경로(routePath)는 `/tools/yebigun-helper`, API는 Backend의 `/api/tools/yebigun-helper`를 부릅니다.
(1~5장은 싱크인사이트 외부 도구 개발 가이드 부록 A.1 양식, 6장부터는 개발 참고)

## 1. 도구 개요

- 목적: 예비군이 훈련 연기신청서·개인사유서를, 충남대학교 학생예비군이 포털 예비군신고를 빠짐없이 준비하도록 돕는다. 서식 원본에 값을 채워 인쇄하고, 제출 전에 빠진 칸과 증빙을 검사한다.
- 주요 사용자: 충남대학교 재학생 예비군 (전입·복학생, 훈련 연기가 필요한 학생), 예비군연대 담당자
- 제공 기능:
  - 연기신청서: 신청 마감일·D-day, 사유별 인정 기준·증빙 안내, 「병역이행일 등 연기신청서」 채워 인쇄
  - 개인사유서: 6하원칙 입력 → 도우미 초안, 원본 서식(별표 8)에 채워 인쇄
  - 예비군신고 (학생예비군 전입신고): 포털 13개 항목 정리, 병적증명서 PDF 읽기(브라우저 안에서), 입력 검사, 요약표 복사, 포털 칸 자동 채우기(설치 없는 북마클릿, 선택으로 크롬 확장, 「신고」는 학생이 직접, 포털 입력 연습 화면 포함)
  - 서식 검증: 작성한 서식 또는 직접 쓴 개인사유서 PDF(스캔본 글자 인식 포함)의 빠진 칸·형식 검사
  - 가이드: 내 학과 훈련 일정, 연차 계산, 준비물 체크, 자주 묻는 질문, 공지·안내문 근거로 답하는 도우미

## 2. 축 구성

- [x] Frontend — 이 폴더 (`syncinsight/frontend`)
- [x] Backend — `syncinsight/backend` (Spring Boot 중계, CommonResponse)
- [x] Core — `syncinsight/core` (Python 3.11, FastAPI, Pydantic v2, Poetry. 도우미·검사·일정·코드 조회)

## 3. 빌드·실행

### Frontend

- Node.js: 22.x LTS, 패키지 매니저 npm (`package-lock.json`만 사용)
- 명령: `npm ci && npm run build && npm run lint`
- 테스트: `npm test` (Vitest), 타입 검사만: `npm run typecheck`
- 결과물: `dist/` (정적 파일, 약 14MB — 글자 인식 한국어 데이터·pdf.js 글꼴 포함, 외부 CDN 없음)

개발 서버(http://localhost:5174)는 `/api/tools/yebigun-helper` 요청을 아래 중 한 곳으로 넘깁니다.

| 명령 | 넘기는 곳 | 먼저 켤 것 |
|---|---|---|
| `npm run dev:spring` | **3축**: Spring 중계 `:18082` → Core `:8010` (응답이 CommonResponse) | DB, Core(`syncinsight/core`), Backend(`syncinsight/backend` `gradlew bootRun`) |
| `npm run dev:core` | Core `:8010/tools/yebigun-helper`에 바로 (Spring 없이) | DB, Core(`syncinsight/core`) |
| `npm run dev` | 시연용 기존 FastAPI `:8000/api` (저장소 루트 `backend/`·`core/`) | DB, 저장소 루트에서 `uvicorn backend.app.main:app` |

3축 실행 순서 (자세한 내용은 `syncinsight/README.md` 3장):

```bat
:: 0) 저장소 루트: DB (PostgreSQL + pgvector)
docker compose up -d db
:: 1) syncinsight\core: Core :8010
poetry run uvicorn app.main:app --port 8010
:: 2) syncinsight\backend: Backend :18082 (기본 대상이 위 Core)
gradlew.bat bootRun
:: 3) syncinsight\frontend: 화면 http://localhost:5174
npm ci
npm run dev:spring
```

처음 설치한 컴퓨터에서는 Core 지식베이스를 한 번 적재해야 가이드 도우미가 공지·안내문을 찾습니다. `syncinsight\core`에서 `poetry run python -m app.tools.yebigun_helper.ingest.ingest_docs` (확인 방법은 `syncinsight/core/README.md`)

### Backend

- Java 17, Spring Boot 3.3.10, 명령: `./gradlew clean build` — 자세한 내용은 `syncinsight/backend/README.md`

### Core

- Python 3.11.x, Poetry, 명령: `poetry install && poetry run pytest` (실행 `poetry run uvicorn app.main:app --port 8010`) — 자세한 내용은 `syncinsight/core/README.md`

## 4. 환경 변수

Frontend에는 비밀값이 없습니다. 둘 다 선택이며 기본값으로 동작합니다.

| 변수명 | 설명 | 예시 형식 |
|--------|------|-----------|
| `VITE_HELPER_API_BASE` | (빌드 시) API 기본 경로. 위젯을 다른 주소에 넣을 때만 바꾼다 | `/api/tools/yebigun-helper` (기본값) |
| `HELPER_API_VIA` | (개발 서버만) 프록시 대상. `npm run dev:*` 명령 대신 쓸 수 있다 | `fastapi` \| `spring` \| `core` |

## 5. 외부 의존성

- DB: 없음 (Frontend는 DB에 직접 접속하지 않는다. 일정·코드·서식 정보는 Backend를 거쳐 Core가 DB에서 읽는다)
- Core/API: Backend `/api/tools/yebigun-helper` — `chat`, `codes/{code_type}`, `forms/{form_code}/fields`, `forms/{form_code}/validate`, `training-types`, `defer-reasons`, `deadline`, `schedule`, `schedule/departments` (명세: `docs/API.md`, 제출용 `API_SPEC.md`)
- 기타:
  - 브라우저 기능: `localStorage`(입력값 보관), `window.print`(서식 인쇄·PDF 저장), Web Worker·WebAssembly(PDF 읽기·글자 인식), Clipboard
  - 라이브러리: React 18, pdf.js(`pdfjs-dist`), tesseract.js(+한국어 데이터), Tailwind CSS 4 — 모두 `dist/`에 포함
  - 포털 자동 입력: 북마클릿(설치 없음)과 크롬 확장(선택)이 저장소 `extension/`의 같은 칸 채우기 코드를 쓴다 (아래 6장)

## 6. 연동 세부 (가이드 5장)

- **응답**: `{success, code, message, data}`이면 `data`를 쓰고, 실패면 `message`를 화면에 보여 준다. Core 직결(`npm run dev`)의 원래 응답도 그대로 읽는다 (`src/api/client.ts`의 `readResponse`). 서버가 꺼졌을 때와 서버 처리 중 오류를 다른 문구로 보여 준다.
- **인증**: `<App authToken={...} />` 또는 `setAuthToken(token)`으로 토큰을 주면 `Authorization: Bearer`를 붙인다. 플랫폼이 토큰을 주는 방식은 답을 받은 뒤 연결한다.
- **화면 전환**: 주소를 바꾸지 않고 한 화면 안에서 탭을 바꾼다 (react-router 없음, `src/routes/`). 위젯이든 `routePath` 페이지든 같은 코드로 돈다. 링크를 새 탭으로 열면 `#defer`처럼 그 탭에서 시작하고, 새로고침하면 마지막으로 보던 탭으로 돌아간다.
- **정적 파일**: 서식 원본 PDF, 글자 인식(tesseract) 파일, pdf.js 문자표·기본 글꼴을 코드에서 `?url`로 불러와 빌드할 때 `dist/assets/`에 함께 들어간다. 글자 인식 언어 데이터 `kor.traineddata.gz`만 이름을 그대로 둔다 (`vite.config.ts`의 `assetFileNames`).

- **포털 자동 입력** (`src/components/PortalAutofill.tsx`): 기본은 설치가 필요 없는 북마클릿 「포털 자동 입력」(북마크바에 한 번 끌어다 놓기 → 「포털 입력값 복사」 → 포털에서 북마크 누르고 붙여넣기). 크롬 확장이 깔려 있으면 「크롬 확장으로 보내기」도 보이고, 없으면 확장 설치(zip)는 접힌 칸에 둔다. 「포털 입력 연습하기」는 사이트 안 모의 포털 `public/mock-portal.html`.
- **확장·북마클릿 파일 만들기**: `npm run sync-extension`이 저장소 `extension/`에서 `public/yebigun-helper-extension.zip`, `public/mock-portal.html`, `src/lib/bookmarklet.ts`, `src/lib/extensionInfo.ts`를 만든다. `extension/`을 고치면 다시 돌려 함께 커밋한다. 어긋나면 `npm test`가 실패한다 (`sync-extension.mjs --check`).

## 7. 브라우저 저장 항목 (개인정보)

학생 입력값은 이 브라우저 `localStorage`에만 두고 서버에는 저장하지 않습니다(검사·답변에만 쓰고 버림). 병적증명서·개인사유서 PDF는 서버로 보내지 않고 브라우저 안에서 읽습니다. 키는 모두 `yebigun.`으로 시작하고 `src/lib/storage.ts`의 `KEYS`에만 적습니다.

| 키 | 내용 | 개인정보 | 지우는 곳 |
|---|---|---|---|
| `yebigun.profile` | 성명·생년월일·연락처·주소 | 있음 | 연기신청서·개인사유서 「내 정보 지우기」 |
| `yebigun.portalReport` | 예비군신고 입력값 (군번·입대/전역일 등) | 있음 | 예비군신고 「전체 삭제」 |
| `yebigun.defer` | 연기신청서 입력값 | 있음 | 「연기 내용 지우기」 |
| `yebigun.statement` | 개인사유서 사유 | 있음 | 「사유·서명 지우기」 |
| `yebigun.chat.<모드>` | 도우미 대화 | 있을 수 있음 | 각 도우미 「대화 지우기」 |
| `yebigun.schedule`, `yebigun.dischargeYear`, `yebigun.checklist` | 학과, 전역 연도, 준비물 체크 | 없음 | 가이드 |
| `yebigun.tab` (sessionStorage) | 마지막으로 보던 탭 | 없음 | 창을 닫으면 지워짐 |

## 8. 구조 (가이드 4.2절 권장 폴더)

```
src/
├─ main.tsx, App.tsx    시작점
├─ index.css            Tailwind 불러오기, 색·글꼴(@theme), 인쇄 규칙
├─ ui.ts                화면에서 같이 쓰는 클래스 묶음(ui.btn, ui.panel 등)과 cx()
├─ routes/              탭 전환 (nav.ts 상태·이동, NavProvider.tsx 링크, index.tsx 탭 목록)
├─ pages/               Home, PortalReport, Defer, Statement, Verify, Guide, Placeholder
├─ components/          Layout, ChatPanel, FormPreview, ScheduleFinder 등
├─ api/                 백엔드 호출 (client.ts: 주소·CommonResponse·토큰)
├─ types/               공통 타입 (API 응답, 화면 저장값, CommonResponse 등)
├─ lib/                 화면과 무관한 로직과 테스트 (병적증명서 읽기, 서식 칸 위치, 일정 계산 등)
├─ data/                가이드 내용
└─ assets/forms/        서식 원본 PDF 4개
public/                  그대로 내려주는 파일: 크롬 확장 zip, 포털 입력 연습 화면 (npm run sync-extension이 만듦)
scripts/sync-extension.mjs  extension/ → public/ 복사·압축, 북마클릿 만들기
```

## 9. 기술 기준

| 항목 | 값 |
|---|---|
| React / React DOM | ^18.3 |
| TypeScript | ~5.7.2 (strict, `tsc -b`는 `npm run build`에 포함) |
| Vite | ^6.2.0 |
| Tailwind CSS | ^4.3 (`@tailwindcss/vite`, 설정 파일 없이 `src/index.css`의 `@theme`) |
| 린트 / 테스트 | ESLint 9 / Vitest |

스타일 규칙: 색은 `index.css`의 `@theme` 이름(`bg-primary`, `text-muted-foreground`, `border-border` 등)으로 쓰고, 여러 화면에서 같이 쓰는 모양은 `ui.ts`에 넣어 `className={ui.btn}`처럼 쓴다. 한 곳에서만 쓰는 모양은 그 자리에 Tailwind 클래스를 쓴다.

## 10. 확인 결과

- 제출 전 검증: 저장소 `syncinsight/TEST_RESULT.md` (FE install·build·lint)
- 실사용 점검: 저장소 `docs/QA_CHECKLIST.md` (자동 점검 결과와 직접 확인할 항목)
- 싱크인사이트 규격 맞추기(F1~F5) 기록: F1 기반 → F2 TypeScript → F3 Tailwind 4(변환 전후 화면 캡처 비교) → F4 Backend 연동·탭 전환·정적 파일 → F5 점검·문서
