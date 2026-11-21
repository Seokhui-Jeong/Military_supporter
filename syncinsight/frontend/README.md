# Frontend — 학생예비군 도우미 (싱크인사이트 Frontend 축)

기존 화면(`/frontend`, 노트북 시연용)을 복사해 싱크인사이트 외부 도구 가이드 3.3·4.2·5장 권장사항에 맞추는 중인 화면입니다.
작업 계획: 「싱크인사이트 규격 맞추기 — 작업 분담·Claude 작업 지시서」 3장 (F1~F5).

## 기준

| 항목 | 값 |
|---|---|
| React / React DOM | ^18.3 |
| TypeScript | ~5.7.2 (`tsc -b`는 `npm run build`에 포함) |
| Vite | ^6.2.0 |
| Node.js / 패키지 매니저 | 22.x LTS / npm (`package-lock.json`만) |
| 린트 | ESLint 9 (`npm run lint`) |
| Tailwind CSS | ^4.3 (`@tailwindcss/vite`, 설정 파일 없이 `src/index.css`의 `@theme`) |

## 스타일 규칙

- 색은 `index.css`의 `@theme` 이름으로 쓴다 (`bg-primary`, `text-muted-foreground`, `border-border` 등). 새 색은 거기에 추가.
- 여러 화면에서 같이 쓰는 모양은 `ui.ts`에 넣고 `className={ui.btn}`처럼 쓴다. 조건부 클래스는 `cx(ui.field, err && ui.fieldError)`.
- 한 곳에서만 쓰는 모양은 그 자리에 Tailwind 클래스를 바로 쓴다.

## 실행

화면은 늘 `/api/tools/yebigun-helper/...`로 요청합니다. 개발 서버가 그 요청을 어디로 넘길지만 명령으로 고릅니다.

| 명령 | 넘기는 곳 | 먼저 켤 것 |
|---|---|---|
| `npm run dev` | 기존 FastAPI `:8000/api` (Spring 없이, 노트북 시연) | `uvicorn backend.app.main:app` |
| `npm run dev:spring` | Spring 중계 `:18082/api/tools/yebigun-helper` (응답이 CommonResponse) | FastAPI + `syncinsight\backend` `gradlew.bat bootRun` |
| `npm run dev:core` | 옮긴 Core `:8010/tools/yebigun-helper` (B1 이후) | 새 Core |

```bat
:: 저장소 루트, 가상환경 활성화 상태에서 Core(지금은 기존 FastAPI)를 먼저 켠다
uvicorn backend.app.main:app --reload

:: 이 폴더에서
cd syncinsight\frontend
npm ci
npm run dev        :: http://localhost:5174 (기존 시연용 화면 5173과 동시에 켤 수 있음)
npm run lint       :: ESLint
npm test           :: 테스트 (Vitest, src/**/*.test.ts)
npm run typecheck  :: 타입 검사만 (tsc -b)
npm run build      :: tsc -b → vite build (dist/)
```

## 연동 (가이드 5장)

- **API 주소**: `/api/tools/yebigun-helper` + `docs/API.md`의 뒷부분 (`chat`, `codes/{code_type}`, `forms/{form_code}/fields|validate`, `training-types`, `defer-reasons`, `deadline`, `schedule`, `schedule/departments`). 위젯을 다른 주소에 넣을 때만 빌드 환경변수 `VITE_HELPER_API_BASE`로 바꾼다.
- **응답**: `{success, code, message, data}`이면 `data`를 쓰고, 실패면 `message`를 화면에 보여 준다. Core 직결(`npm run dev`)의 원래 응답도 그대로 읽는다 (`src/api/client.ts`의 `readResponse`).
- **인증**: `<App authToken={...} />` 또는 `setAuthToken(token)`으로 토큰을 주면 `Authorization: Bearer`를 붙인다. 플랫폼이 토큰을 주는 방식은 답을 받은 뒤 연결한다 (작업 지시서 7장 질문 15).
- **화면 전환**: 주소를 바꾸지 않고 한 화면 안에서 탭을 바꾼다 (react-router 없음, `src/routes/`). 위젯이든 `routePath` 페이지든 같은 코드로 돈다. 링크를 새 탭으로 열면 `#defer`처럼 그 탭에서 시작하고, 새로고침하면 마지막으로 보던 탭으로 돌아간다.
- **정적 파일**: 서식 원본 PDF, 글자 인식(tesseract) 파일, pdf.js 문자표·기본 글꼴을 코드에서 `?url`로 불러와 빌드할 때 `dist/assets/`에 함께 들어간다 (외부 CDN 없음, vite 플러그인 없음). 글자 인식 언어 데이터 `kor.traineddata.gz`만 이름을 그대로 둔다 (`vite.config.ts`의 `assetFileNames`).

## 브라우저 저장 항목 (개인정보)

학생 입력값은 이 브라우저 `localStorage`에만 두고 서버에는 저장하지 않습니다(검사·답변에만 쓰고 버림). 키는 모두 `yebigun.`으로 시작하고 `src/lib/storage.ts`의 `KEYS`에만 적습니다.

| 키 | 내용 | 개인정보 | 지우는 곳 |
|---|---|---|---|
| `yebigun.profile` | 성명·생년월일·연락처·주소 | 있음 | 연기신청서·개인사유서 「내 정보 지우기」 |
| `yebigun.portalReport` | 예비군신고 입력값 (군번·입대/전역일 등) | 있음 | 예비군신고 「전체 삭제」 |
| `yebigun.defer` | 연기신청서 입력값 | 있음 | 「연기 내용 지우기」 |
| `yebigun.statement` | 개인사유서 사유 | 있음 | 「사유·서명 지우기」 |
| `yebigun.chat.<모드>` | 도우미 대화 | 있을 수 있음 | 각 도우미 「대화 지우기」 |
| `yebigun.schedule`, `yebigun.dischargeYear`, `yebigun.checklist` | 학과, 전역 연도, 준비물 체크 | 없음 | 가이드 |
| `yebigun.tab` (sessionStorage) | 마지막으로 보던 탭 | 없음 | 창을 닫으면 지워짐 |

## 구조 (가이드 4.2절 권장 폴더)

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
└─ assets/forms/        서식 원본 PDF 4개 (제출 묶음 안에 포함)
```

## 진행 상태

- [x] F1 기반: Vite 6, TypeScript 5.7 설정, ESLint, 권장 폴더 구조, CI(`syncinsight-frontend`)
- [x] F2 TypeScript 변환: 화면 20개·로직 17개를 .tsx/.ts로 (strict, any 없음), 테스트는 Vitest
- [x] F3 Tailwind 4: `styles.css`를 지우고 클래스로 옮김. 변환 전후 화면(PC·모바일 8개)을 캡처해 비교 — 높이 차이 7px 이하, 입력 칸 글꼴만 페이지 글꼴로 바뀜
- [x] F4 연동: `/api/tools/yebigun-helper`, CommonResponse·Bearer, 탭 전환(react-router 제거), 정적 파일 `?url`, 저장 키 정리, 확장 주소(5174)
- [ ] F5 확인·문서 (가이드 부록 A.1 양식)
