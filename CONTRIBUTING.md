# 협업 규칙 (CNU T1)

| 영역 | 담당 | 폴더 |
|---|---|---|
| 프론트엔드 | 정석희 | `frontend/` |
| 백엔드·도구·DB | 박현민 | `backend/`, `core/`, `db/` |
| 공통 (합의 필요) | 둘 다 | `docs/API.md`, `README.md`, `.github/` |

## 브랜치

- `main`: 항상 실행되는 상태. **직접 푸시하지 않고 PR로만 합친다.**
- 작업 브랜치: `main`에서 만들고 이름은 `영역/내용`
  - 프론트: `fe/portal-report-form`, `fe/chat-panel`
  - 백엔드: `be/validate-form-tool`, `be/pdf-api`
  - 공통: `docs/api-v0.2`

```powershell
git switch main
git pull
git switch -c fe/portal-report-form   # 새 작업 시작
# ... 작업 ...
git add .
git commit -m "feat(fe): 예비군신고 입력 화면"
git push -u origin fe/portal-report-form   # 그다음 GitHub에서 PR 만들기
```

## PR 규칙

1. PR은 작게 (기능 하나, 하루치 정도).
2. 상대방이 한 번 보고 **Approve** 하면 **Squash and merge**.
3. `docs/API.md`(요청·응답 형식)를 바꾸는 PR은 반드시 두 사람이 확인한다. 프론트와 백엔드가 어긋나는 걸 막기 위함.
4. CI(백엔드 테스트)가 실패하면 합치지 않는다.
5. 합친 뒤에는 작업 브랜치를 지우고 `main`을 다시 받는다.

## 커밋 메시지

`종류(영역): 내용` — 종류: `feat` 기능, `fix` 버그, `docs` 문서, `refactor` 정리, `test` 테스트, `chore` 설정
예: `feat(be): calc_deadline 도구 추가`, `fix(fe): 주특기 드롭박스 초기화 오류`

## 이슈

WBS 작업 하나 = 이슈 하나. 이슈에 담당자와 라벨(`frontend`, `backend`, `db`, `docs`)을 단다. PR 설명에 `closes #번호`를 쓰면 합칠 때 이슈가 자동으로 닫힌다.

## 절대 올리면 안 되는 것

- `.env` (OpenAI API 키) — `.gitignore`에 있음. `git status`에 보이면 즉시 멈출 것
- 개인정보가 담긴 파일 (포털 캡처, 실명·군번이 든 테스트 데이터) → `data/private/`에만
- 실수로 올렸다면: 키는 바로 OpenAI에서 폐기·재발급, 파일은 팀원에게 알리고 기록에서 제거
