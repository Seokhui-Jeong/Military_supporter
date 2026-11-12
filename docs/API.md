# API 명세 v0.1 (프론트엔드 ↔ 백엔드 약속)

기본 주소: `http://localhost:8000/api`  ·  자동 문서: 서버 실행 후 `http://localhost:8000/docs`
명세를 바꿀 때는 정석희·박현민 둘이 합의하고 이 문서를 먼저 고친다.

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

### GET /api/health
서버 상태 확인 `{"status": "ok"}`

## 예정 (형식 초안, 구현하면서 확정)

| 메서드·경로 | 하는 일 | 관련 요구사항 |
|---|---|---|
| POST /api/forms/{form_code}/pdf | 서식 PDF 생성 (응답: PDF 파일) | FR-DF-06, FR-PS-04 |
| POST /api/verify/upload | 직접 쓴 서식 파일 업로드 검증 (파일은 즉시 삭제) | FR-VF-01 |
| GET /api/deadline?training_type=&training_date= | 연기 마감 계산 | FR-DF-02 |
| GET /api/defer-reasons | 연기 사유 목록 | FR-DF-01 |
