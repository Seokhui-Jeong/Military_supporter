# Frontend — 학생예비군 도우미 (싱크인사이트 Frontend 축)

기존 화면(`/frontend`, 노트북 시연용)을 복사해 싱크인사이트 외부 도구 가이드 3.3·4.2절 권장사항에 맞추는 중인 화면입니다.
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

```bat
:: Core(지금은 기존 FastAPI)를 먼저 켠다 (저장소 루트, 가상환경 활성화 상태)
uvicorn backend.app.main:app --reload

:: 이 폴더에서
cd syncinsight\frontend
npm ci
npm run dev        :: http://localhost:5174 (기존 시연용 화면 5173과 동시에 켤 수 있음)
npm run lint       :: ESLint
npm test           :: 로직 테스트 (Vitest, src/lib/*.test.ts)
npm run typecheck  :: 타입 검사만 (tsc -b)
npm run build      :: tsc -b → vite build (dist/)
```

개발 서버는 지금 `/api`를 기존 FastAPI(8000)로 넘깁니다. F4에서 `/api/tools/yebigun-helper` → Backend(18082)로 바꿉니다.

## 구조 (가이드 4.2절 권장 폴더)

```
src/
├─ main.tsx, App.tsx    시작점
├─ index.css            Tailwind 불러오기, 색·글꼴(@theme), 인쇄 규칙
├─ ui.ts                화면에서 같이 쓰는 클래스 묶음(ui.btn, ui.panel 등)과 cx()
├─ routes/              화면 경로 (F4에서 한 화면 안 탭 전환으로)
├─ pages/               Home, PortalReport, Defer, Statement, Verify, Guide, Placeholder
├─ components/          Layout, ChatPanel, FormPreview, ScheduleFinder 등
├─ api/                 백엔드 호출 (client.ts, 응답 타입 지정)
├─ types/               공통 타입 (API 응답, 화면 저장값, CommonResponse 등)
├─ lib/                 화면과 무관한 로직과 테스트 (병적증명서 읽기, 서식 칸 위치, 일정 계산 등)
├─ data/                가이드 내용
└─ assets/forms/        서식 원본 PDF 4개 (제출 묶음 안에 포함)
```

## 진행 상태

- [x] F1 기반: Vite 6, TypeScript 5.7 설정, ESLint, 권장 폴더 구조, CI(`syncinsight-frontend`)
- [x] F2 TypeScript 변환: 화면 20개·로직 17개를 .tsx/.ts로 (strict, any 없음), 테스트는 Vitest
- [x] F3 Tailwind 4: `styles.css`를 지우고 클래스로 옮김. 변환 전후 화면(PC·모바일 8개)을 캡처해 비교 — 높이 차이 7px 이하, 입력 칸 글꼴만 페이지 글꼴로 바뀜
- [ ] F4 연동 (Backend 경유, CommonResponse, 탭 전환, 정적 파일 `?url`)
- [ ] F5 확인·문서 (가이드 부록 A.1 양식)
