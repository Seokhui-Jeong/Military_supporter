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
npm test           :: 입력 검사 로직 테스트
```

개발 서버가 `/api` 요청을 `http://localhost:8000`(FastAPI)으로 넘겨준다 (`vite.config.js`).

## 구조

```
src/
├─ main.jsx, App.jsx        시작점, 화면 경로
├─ api.js                   백엔드 호출 (docs/API.md)
├─ storage.js               브라우저 저장소 (학생 입력값은 서버로 보내지 않음)
├─ validation.js(.test.js)  예비군신고 입력 검사
├─ guide.js(.test.js)       연차 계산
├─ data/guide.js            가이드 내용 (자격, 준비물, FAQ 등 — 규정이 바뀌면 여기만 수정)
├─ components/              Layout, ChatPanel(자동 입력 제안 포함), FormField, CopyButton
└─ pages/                   Home, PortalReport(예비군신고), Guide(가이드·문답), Placeholder(준비 중 화면)
```

## 현재 상태 (v0.2)

- 홈, 예비군신고 화면(입력 13개·연동 드롭박스·입력 검사·포털 입력용 요약·복사), 도우미 채팅 패널
- 도우미 자동 입력 제안: 응답에 `form_updates`가 오면 「입력 칸에 넣기」 버튼 표시 (아래 백엔드 요청 참고)
- 가이드·문답 화면: 연차 계산기, 대상 안내, 준비물 체크리스트, 훈련 당일·연기 요약, FAQ, 문답 채팅(`GUIDE` 모드)
- 연기신청서·개인사유서·서식 검증은 자리만 있음

## 백엔드에 요청할 것 (이슈로 등록)

**`POST /api/chat` 응답에 `form_updates` 추가** — 도우미가 학생과 확인한 값을 칸 이름별로 보낸다.

```json
{
  "reply": "아래 값으로 정리했어요.",
  "tool_calls": ["find_military_code"],
  "form_updates": {"branch": "AML110.30", "rank": "AML120.1114", "mos": "AML150.31413", "corps": "AML140.3416", "discharge_type": "AML240.10"}
}
```

- 키는 서식 항목의 `field_key`, 값은 포털 코드(`code`). 표시명(`label`)을 보내도 화면이 목록에서 찾아 맞춘다.
- 화면은 드롭박스 목록에 있는 값만 넣고, 군번(`mil_number`)과 날짜 항목은 넣지 않는다. 학생이 버튼을 눌러야 들어간다.
- `form_updates`가 없으면 지금처럼 답변만 보여 준다 (하위 호환).
- 그 밖에: 연기신청서 화면용 `GET /api/deadline`, `GET /api/defer-reasons`, 서식 검증용 `POST /api/forms/{code}/validate`
