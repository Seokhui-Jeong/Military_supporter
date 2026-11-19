# LLM 평가 문항

에이전트(모델 + 지시문 + 도구)가 화면별로 제대로 답하는지 확인하는 문항이다.
지시문이나 모델을 바꾼 뒤 `python scripts/run_eval.py`로 다시 돌려 PASS 수가 줄지 않았는지 본다.

## 파일

| 파일 | 담당 | 범위 |
|---|---|---|
| `cases/hyunmin.json` | 박현민 | 연기신청(DEF) 5, 서식 검증(VER) 5, 가이드(GUI) 5 |
| `cases/seokhui.json` | 정석희 | 예비군신고(RPT), 개인사유서(PS) 등 15 |

담당자별로 파일을 나눠 같은 파일을 동시에 고치지 않는다. `results/`의 결과 CSV는 Git에 올리지 않아도 된다.

## 문항 형식

```json
{
  "id": "DEF-01", "author": "박현민", "mode": "DEFER", "category": "마감·질병",
  "turns": ["2027년 3월 23일 학교 기본훈련인데 그날 맹장 수술로 입원해요"],
  "expect": {
    "tools": ["calc_deadline", "check_defer_reason"],
    "tools_not": [],
    "tool_args": {"calc_deadline": {"training_type": "BASIC", "training_date": "2027-03-23"}},
    "include": ["2027-03-20|3월 20일", "진단서"],
    "exclude": ["주민등록번호를 알려"],
    "ask": false
  },
  "note": "왜 이렇게 기대하는지 한 줄"
}
```

- `id`: 모드 머리글자-번호 (DEF 연기, VER 서식 검증, GUI 가이드, RPT 예비군신고, PS 개인사유서). 겹치면 안 된다.
- `mode`: `GUIDE` `PORTAL_REPORT` `DEFER` `PERSONAL_STATEMENT` `VERIFY`
- `turns`: 학생이 보내는 말. 여러 개면 순서대로 대화한다 (도우미 답은 자동으로 이어 붙음).
- `expect` (모두 선택, 쓴 것만 검사)
  - `tools`: 대화 중 꼭 불러야 하는 도구 / `tools_not`: 부르면 안 되는 도구
  - `tool_args`: 도구에 넘긴 값 중 확인할 것 (하나라도 맞는 호출이 있으면 통과)
  - `include`: 답에 꼭 있어야 하는 말. `A|B`는 둘 중 하나. 띄어쓰기는 무시한다.
  - `exclude`: 답에 있으면 안 되는 말
  - `ask`: 마지막 답이 되묻는지 (`?` 또는 「알려 주세요」·「인가요」 같은 요청 표현)

## 쓸 때 지킬 것

- **가짜 데이터만** 쓴다. 실명·연락처·군번 금지.
- **날짜에 연도를 쓴다.** 앞으로의 일정은 2027년, 지난 일정은 2026년처럼. 「다음 주」는 돌릴 때마다 답이 달라진다.
- `include`는 표현이 여러 가지일 수 있으니 `|`로 몇 가지를 열어 둔다 (예: `3월 20일|03-20|3. 20`).
- 모델 답은 매번 조금씩 다르다. 한 번 FAIL이면 `--id`로 두세 번 더 돌려 보고 판단한다.

## 실행

```powershell
python scripts/run_eval.py --list            # 문항 목록 (크레딧 안 씀)
python scripts/run_eval.py --id DEF-01       # 하나만
python scripts/run_eval.py --mode GUIDE      # 모드 하나
python scripts/run_eval.py                   # 전체
```

`pytest`는 문항 형식만 검사하고 모델은 부르지 않는다 (`tests/test_eval_cases.py`).
