# frontend (React + Vite) — 담당: 정석희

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
