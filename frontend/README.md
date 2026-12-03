# frontend (React + Vite) — 담당: 정석희

> **초기 버전입니다. 최종 버전은 `syncinsight/frontend`(TypeScript)입니다.** 아래 「중복되는 이유」 참고.

화면 설계: `../docs/SCREENS.md` · API 형식: `../docs/API.md`

## 실행

```bat
:: 백엔드를 먼저 켠다 (다른 창, 가상환경 활성화 상태에서)
uvicorn backend.app.main:app --reload

:: 프론트엔드
cd frontend
npm install
npm run dev        :: http://localhost:5173
npm test           :: 로직 테스트 (node --test, *.test.js)
npm run build      :: 배포용 빌드 (dist/)
```

개발 서버가 `/api` 요청을 `http://localhost:8000`(FastAPI)으로 넘겨준다 (`vite.config.js`).

## 구조

```
src/
├─ main.jsx, App.jsx           시작점, 화면 경로
├─ api.js                      백엔드 호출 (docs/API.md)
├─ storage.js                  브라우저 저장소 키 (학생 입력값은 서버로 보내지 않음)
├─ validation.js               예비군신고 입력 검사
├─ answerUpdates.js            도우미 답변 끝 정리표(「- 항목: 값」) → 입력 칸 값
├─ matchOption.js              이름·별칭으로 선택지 찾기 (주특기·병과 등)
├─ ocr.js, certificate.js      병적증명서 PDF 읽기 (브라우저 안에서만, 글자 인식 포함)
├─ statementParse.js           직접 쓴 개인사유서 파일 읽기 (서식 검증)
├─ profile.js                  내 정보 (연기신청서·개인사유서가 같이 씀)
├─ deferWindow.js              연기 기간 조건 문장
├─ schedule.js                 훈련 일정 계산 (다음 훈련·D-day·연기신청서로 넘기기)
├─ guide.js, data/guide.js     연차 계산, 가이드 내용 (규정이 바뀌면 data/guide.js만 수정)
├─ forms/layouts.js            서식 PDF 위 칸 위치 (개인사유서·연기신청서·확인서·연기원서)
├─ pdfjs.js                    서식 PDF를 배경으로 그리기
├─ *.test.js                   로직 테스트 (CI에서 자동 실행)
├─ components/                 Layout, ChatPanel, Proposal(자동 입력 제안), FormField, CopyButton,
│                              CertificateUpload, ProfileFields, FormPreview(+서명), ValidationReport,
│                              ExtensionSend(크롬 확장으로 보내기), ScheduleFinder(내 학과 훈련 일정)
└─ pages/                      Home, PortalReport(예비군신고), Defer(연기신청서), Statement(개인사유서),
                               Verify(서식 검증), Guide(가이드·문답), Placeholder
```

## 현재 상태 (v0.6)

화면별 기능은 `../docs/SCREENS.md`, 점검 방법은 `../docs/QA_CHECKLIST.md`.

- 예비군신고: 13개 입력·연동 드롭박스·입력 검사, 병적증명서로 채우기, 도우미 답변 정리표로 채우기, 크롬 확장으로 보내기
- 연기신청서: 마감 계산, 사유별 증빙, 학교 기본훈련 온라인 입력 안내·연기원서(별지 제19호), 3214 동원훈련 연기신청서(별지 제103호의2)·연기사유별 확인서(별지 제12호) 출력
- 개인사유서: 6하원칙 작성·도우미 초안·서명·원본 서식 출력
- 서식 검증: 작성한 서식 검사, 직접 쓴 개인사유서 파일 읽기
- 가이드·문답: 내 학과 훈련 일정, 연차 계산, 준비물, FAQ, 문답 채팅 / 홈: 내 다음 훈련
- PR마다 GitHub Actions가 `npm test`와 `npm run build`를 실행한다 (`.github/workflows/ci.yml`)

## 이 폴더가 `syncinsight/`와 중복되는 이유

- **11-05 ~ 11-20**: 처음에는 React(JavaScript) 화면과 FastAPI 서버 하나로 만들고 테스트했다. 이 코드가 저장소 루트의 `frontend/`·`backend/`·`core/`·`tests/`다.
- **11-21 ~ 11-22**: 싱크인사이트 외부 도구 규격(Frontend–Backend–Core 3축, Spring Boot 중계, Core 경로 `/tools/yebigun-helper`, Python 3.11·Poetry, TypeScript)에 맞추려고 `syncinsight/`로 옮겼다. 화면은 TypeScript로 다시 썼고, Core는 이 코드를 복사해 import 경로와 API 경로(prefix)만 바꿨다.
- **기존 코드를 지우지 않은 이유**: 규격 작업 중에도 기존 버전으로 시연과 AI 평가(`scripts/run_eval.py`), 기존 테스트(`tests/`, 73개)를 계속 돌려 두 버전의 동작이 같은지 비교하고, 문제가 생기면 바로 되돌리기 위해서다. 11-29 최종 점검 때도 AI 평가와 기존 테스트는 이 코드로 돌렸다.
- **최종 버전과 발표 시연은 `syncinsight/`다.** Core·서버의 결함 수정은 양쪽에 같이 반영했고(예: PR #31 bge-m3 미리 불러오기), 11-22 이후의 화면 변경(북마클릿, 메뉴 순서, 굵은 글씨 등)은 `syncinsight/frontend`에만 반영했다.
