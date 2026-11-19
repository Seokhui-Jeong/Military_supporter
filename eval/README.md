# LLM 평가 문항 (WBS: 평가 문항 30개, 1차 평가 11-27)

도우미(에이전트)가 바르게 답하는지 같은 문항으로 반복 평가한다. 지시문·지식 문서를 고친 뒤 다시 돌려 통과율을 비교한다.

| 파일 | 담당 | 모드 |
|---|---|---|
| `questions_fe.json` | 정석희 | `PORTAL_REPORT`(예비군신고) 10 · `PERSONAL_STATEMENT`(개인사유서) 5 |
| `questions_be.json` | 박현민 | `DEFER`(연기) · `VERIFY`(서식 검증) · `GUIDE`(문답) 15 |

실행 스크립트(`eval/run_eval.py`, 박현민)는 두 파일을 읽어 문항마다 `run_agent(mode, messages)`를 부르고 아래 자동 검사를 채점한다.
자동 검사를 모두 통과하면 `PASS`, 하나라도 틀리면 `FAIL`. `rubric`은 사람이 결과를 읽고 확인하는 기준이다 (자동 채점에 넣지 않음).
문항 형식은 `tests/test_eval_questions.py`가 검사한다 (OpenAI 호출 없음, CI에서 실행).

## 문항 형식

```json
{
  "id": "PR-01",
  "mode": "PORTAL_REPORT",
  "title": "공군 병장 만기전역 + 항공기 정비 → 주특기 후보",
  "messages": [{"role": "user", "content": "공군 병장으로 만기전역했고 항공기 정비를 했어요"}],
  "checks": {
    "tools_all": ["find_military_code"],
    "include_any": [["항공기기체정비", "항공기전기장치정비"]],
    "exclude": ["AML"]
  },
  "rubric": "주특기 후보를 2~3개 보여 주고 학생에게 고르게 한다",
  "owner": "정석희"
}
```

| 검사 (`checks`) | 뜻 | 채점 |
|---|---|---|
| `tools_all` | 이 도구를 모두 불러야 함 | 응답의 `tool_calls`에 모두 있음 |
| `tools_none` | 이 도구를 부르면 안 됨 | `tool_calls`에 하나도 없음 |
| `include_all` | 답에 이 글자가 모두 있어야 함 | 각각 포함 |
| `include_any` | 묶음마다 하나 이상 있어야 함 (`[["A","B"],["C"]]` = (A 또는 B) 그리고 C) | 묶음별 포함 |
| `exclude` | 답에 있으면 안 되는 글자 | 하나도 없음 |
| `regex_all` | 답이 맞아야 하는 정규식 (여러 줄 모드) | 각각 `re.search(p, reply, re.M)` |
| `regex_none` | 답에 나오면 안 되는 정규식 | 하나도 안 맞음 |

- 글자 비교는 그대로(대소문자·띄어쓰기 구분) 한다. 띄어쓰기가 흔들릴 만한 말은 `include_any`에 여러 표기를 넣거나 `regex_*`를 쓴다.
- `messages`는 여러 턴도 된다 (`user`/`assistant` 번갈아). 마지막은 `user`.
- 개인정보(실제 이름·군번·주민등록번호·연락처)는 넣지 않는다. 예시 군번은 포털 예시 `1012345678`만 쓴다.
