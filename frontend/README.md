# frontend (React) — 담당: 정석희

아직 비어 있습니다. 이 폴더에서 Vite로 React 프로젝트를 만들고 시작하세요.

```powershell
cd frontend
npm create vite@latest . -- --template react
npm install
npm run dev        # http://localhost:5173
```

- 백엔드 주소: `http://localhost:8000/api` (CORS 허용됨). 요청·응답 형식은 `docs/API.md`를 따릅니다.
- 학생 정보(학과, 전역 연도, 예비군 정보, 서식 입력값)는 브라우저 저장소(localStorage)에만 저장합니다. 서버로는 `/api/chat`의 대화 내용만 보냅니다.
- 첫 목표 화면: 예비군신고 — `GET /api/forms/PORTAL_REPORT/fields`로 입력 칸을 그리고, `GET /api/codes/...`로 드롭박스를 채우고, 옆 채팅창은 `POST /api/chat` (`mode_code: "PORTAL_REPORT"`).
