# API 명세 v0.3 (프론트엔드 ↔ 백엔드 약속)

명세를 바꿀 때는 정석희·박현민 둘이 합의하고 이 문서를 먼저 고친다.

## 연결 규칙 (싱크인사이트 3축, 11-21 확정)

「작업 분담·Claude 작업 지시서」 1장 그대로다. 두 사람 합의 없이 바꾸지 않는다.

| 항목 | 값 |
|---|---|
| 도구 코드 (toolCode) | `YEBIGUN_HELPER_TOOL` |
| 화면 경로 (routePath) | `/tools/yebigun-helper` |
| 화면 → Backend | `/api/tools/yebigun-helper/` + 아래와 같은 뒷부분: `chat`, `codes/{code_type}`, `forms/{form_code}/fields`, `forms/{form_code}/validate`, `training-types`, `defer-reasons`, `deadline`, `schedule`, `schedule/departments` |
| Backend → Core | `CORE_BASE_URL` + `YEBIGUN_HELPER_CORE_PATH`(`/tools/yebigun-helper`) + 같은 뒷부분. 요청 본문·쿼리는 그대로 넘김 |
| 성공 응답 | `{"success": true, "code": "…", "message": "…", "data": <Core 응답 그대로>}` |
| 실패 응답 | `{"success": false, "code": "…", "message": "사용자에게 보여 줄 문장"}`. Core가 죽었을 때도 이 형식 |
| 인증 | 화면은 토큰이 있으면 `Authorization: Bearer <token>`을 붙인다. Backend는 검사를 플랫폼에 맡기고 자체 인증 코드는 만들지 않는다 |
| 로컬 포트 | Frontend 5174 · Backend 18082 · Core 8010 |
| 환경변수 | `CORE_BASE_URL`, `YEBIGUN_HELPER_CORE_PATH`, `OPENAI_API_KEY`, `DATABASE_URL` (값은 제출하지 않음) |

어디로 부르는가 (아래 명세의 `/api/…`는 시연용 주소로 적혀 있다. 뒷부분과 요청·응답 형식은 세 곳 모두 같다)

| 실행 방식 | 주소 | 응답 |
|---|---|---|
| 시연용 (루트 `backend/`, `uvicorn backend.app.main:app`) | `http://localhost:8000/api/…` | 아래 명세 그대로 |
| 싱크인사이트 Core (`syncinsight/core`) | `http://localhost:8010/tools/yebigun-helper/…` | 아래 명세 그대로 |
| 싱크인사이트 Backend (`syncinsight/backend`) | `http://localhost:18082/api/tools/yebigun-helper/…` | CommonResponse로 감싸서 (`data`에 아래 응답) |

자동 문서: 시연용 `http://localhost:8000/docs`, Core `http://localhost:8010/docs`

## 구현됨

### POST /api/chat
에이전트와 대화한다. 대화 기록은 서버에 저장하지 않으므로 프론트가 보관했다가 매번 보낸다.

요청
```json
{
  "mode_code": "PORTAL_REPORT",
  "messages": [
    {"role": "user", "content": "공군 병장으로 만기전역했고 항공기 정비했어요"}
  ]
}
```
- `mode_code`: `GUIDE`(문답) · `PORTAL_REPORT`(예비군신고) · `DEFER`(연기신청서) · `PERSONAL_STATEMENT`(개인사유서) · `VERIFY`(서식 검증)
- `messages`: 최대 30개, 한 메시지 최대 4,000자. 군번·주민등록번호는 보내지 않는다.

응답
```json
{"reply": "주특기 후보는 다음 3개예요. …", "tool_calls": ["find_military_code"]}
```

### GET /api/codes/{code_type}
드롭박스 선택지. `code_type`: `BRANCH` `RANK` `RESERVE_TYPE` `DISCHARGE_TYPE` `MOS` `CORPS`
선택 쿼리: `service`(육군/해군/공군), `rank_group`(병사/부사관/장교)

예: `GET /api/codes/MOS?service=공군&rank_group=병사`
```json
{"code_type": "MOS", "items": [{"code": "AML150.31171", "label": "항공통제", "service": "공군", "rank_group": "병사", "sub_label": null, "linked_corps": "항공통제"}]}
```

### GET /api/forms/{form_code}/fields
서식 입력 화면을 그릴 항목 정의. `form_code`: `PORTAL_REPORT` `PERSONAL_STATEMENT` `DEFER_APPLICATION` `REASON_CONFIRMATION`
```json
{"form_code": "PORTAL_REPORT", "name": "포털 예비군신고(예비군정보)", "status": "ACTIVE",
 "fields": [{"field_key": "branch", "label": "군별", "input_type": "SELECT", "code_type": "BRANCH", "required": true}]}
```

### POST /api/forms/{form_code}/validate
입력값을 DB 검증 규칙으로 검사한다. 값은 저장하지 않는다. `form_code`는 `GET /api/forms/{form_code}/fields`와 같다.

요청 (키는 `field_key`, 날짜는 `YYYY-MM-DD`, 선택형은 포털 `code` 또는 `label`)
```json
{"values": {"branch": "AML110.30", "rank": "병장", "mos": "항공기기체정비", "enlist_date": "2022-03-01", "discharge_date": "2023-12-01"}}
```

응답
```json
{"form_code": "PORTAL_REPORT", "form_name": "포털 예비군신고(예비군정보)", "passed": false,
 "errors": [{"rule_code": "VR-ALL-REQ-01", "fields": ["mil_number"], "labels": ["군번"],
             "message": "필수 항목이 비어 있습니다.", "fix_hint": "빈 항목을 채워 주세요."}],
 "warnings": [], "needs_ai_check": [], "skipped": [], "auto_filled": [],
 "note": "자동 검사는 참고용이며, 통과해도 신고·연기 승인이 보장되지 않습니다."}
```
- `errors`: 고쳐야 함 / `warnings`: 확인 권장. 화면에서는 `fields`로 해당 입력 칸을 표시한다.
- `needs_ai_check`: 6하원칙처럼 AI가 판단할 항목 (채팅에서 처리).
- `auto_filled`: 비어 있어 서버가 채운 항목 (작성일=오늘, 수신처 등).
- `unknown_fields`·`field_keys`: 모르는 키를 보냈을 때만 붙는다.

### GET /api/training-types
연기신청 화면의 훈련 종류. 개인정보 없음.
```json
{"items": [{"training_type": "BASIC", "name": "학교 기본훈련(학생예비군 8시간)", "handler_org": "충남대학교 예비군연대",
            "apply_channel": "예비군홈페이지(yebigun1.mil.kr) 연기신청", "deadline_days": 3, "late_rule": "…", "source_ref": "…"}]}
```

### GET /api/defer-reasons
연기 사유 12종과 인정 기준·증빙 (도구 `check_defer_reason`과 같은 내용).
```json
{"items": [{"reason_code": "ILLNESS", "reason": "질병·심신장애", "criteria": "…", "limit": null, "time_window": null,
            "required": [{"name": "진단서", "note": null, "group": null}], "one_of": [], "optional": [],
            "not_accepted": [{"name": "소견서", "note": "…", "group": null}],
            "needs_personal_statement": false, "needs_confirmation_form": false, "verified": true, "source": "…"}]}
```

### GET /api/deadline?training_type=BASIC&training_date=2026-12-03
연기 신청 마감일 계산 (도구 `calc_deadline`과 같은 내용). `training_type`: `BASIC` `MOBIL_3214`
```json
{"training_type": "학교 기본훈련(학생예비군 8시간)", "training_date": "2026-12-03", "deadline": "2026-11-30",
 "days_left": 17, "is_late": false, "handler_org": "충남대학교 예비군연대", "apply_channel": "…", "late_rule": null, "source": "…"}
```

### GET /api/schedule?department=컴퓨터융합학부&year=2026&graduate=false
학과별 훈련 일정 (도구 `lookup_schedule`과 같은 내용). `department`는 오타·줄임말도 됨(「국문과」), `year`·`graduate`는 생략 가능(올해, 학부·대학원 모두).
```json
{"department": {"name": "컴퓨터융합학부", "college": "공과대학", "for": ["학부"]}, "year": 2026, "today": "2026-11-19",
 "sessions": [{"date": "2026-03-24", "weekday": "화", "round": "기본 1차", "training_type": "BASIC", "time": "09:00~18:00",
               "place": "동구 서구 예비군훈련장", "target_note": null, "notice": "2026년 충남대학교 훈련 일정(최종)",
               "notice_date": "2026-03-10", "status": "지남", "days_left": -240, "for": "학부", "department": "컴퓨터융합학부"}],
 "common_sessions": [{"date": "2026-09-29", "round": "기본 2차", "target_note": "2차 훈련대상자 및 …", "…": "…"}],
 "mobilization_3214": [{"date": "2026-05-12", "round": "3214 동원훈련", "place": "세종시 연서동원훈련장", "…": "…"}],
 "years_with_data": [2024, 2026], "notes": ["해당 학과 일정에만 참석할 수 있다. …"]}
```
- `sessions`: 그 학과 일정 / `common_sessions`: 학과 구분 없는 일정(2·3차 등) / `mobilization_3214`: 3214 지정자 전용
- `status`: `예정` `오늘` `지남`. 일정은 공지를 사람이 검토한 것(CONFIRMED)만 나온다.
- 그 해 공지가 없으면 `no_data_for_requested_year: true`, `requested_year`와 함께 가장 최근 연도 일정을 준다.
- 학과가 여럿 걸리면 `{"ambiguous": true, "candidates": [{"name", "college", "for"}]}`, 못 찾으면 `{"found": false, "similar": [...]}`.

### GET /api/schedule/departments?year=2026
학과 선택 목록 (일정이 있는 학과만). `{"items": [{"name": "컴퓨터융합학부", "college": "공과대학", "for": "학부", "years": [2024, 2026]}]}`

### GET /api/health
서버 상태 확인 `{"status": "ok"}`

## 서식 PDF (v0.2)

서식 PDF는 서버에서 만들지 않는다. 화면이 `data/forms/`의 원본 PDF를 배경으로 깔고 입력값을 올려 브라우저에서 인쇄·PDF 저장한다
(성명·연락처가 서버로 가지 않음). `GET /api/forms/{form_code}/fields` 응답의 `template_file`, `legal_basis`가 원본 파일을 가리킨다.
- 개인사유서: 예비군 교육훈련 훈령 별표 8
- 연기신청서: 병역법 시행규칙 별지 제103호의2 「병역이행일 등 연기신청서」 (예비군 병력동원훈련, 수신: 대전ㆍ충남지방병무청장)
- 연기사유별 확인서: 병력동원훈련소집 및 전시근로소집 점검 규정 별지 제12호 (동원훈련 + 위독·사망·재난, 수신: 대전ㆍ충남지방병무청장, `REASON_CONFIRMATION`)
- 연기원서: 향토예비군 설치법 시행규칙 별지 제19호 「예비군 동원 및 교육훈련 연기원서」 (학교 기본훈련 등 예비군중대 종이 제출용, `DEFER_BASIC`)

## 예정 (형식 초안, 구현하면서 확정)

| 메서드·경로 | 하는 일 | 관련 요구사항 |
|---|---|---|
| (없앰) POST /api/forms/{form_code}/pdf | 브라우저에서 원본 위에 채워 인쇄하는 방식으로 대체 | FR-DF-06, FR-PS-04 |
| (없앰) POST /api/verify/upload | 브라우저에서 파일을 읽고 값만 `/validate`로 보내는 방식으로 대체 (파일은 서버로 가지 않음) | FR-VF-01 |
