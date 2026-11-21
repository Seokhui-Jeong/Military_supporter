# 학생예비군 도우미 API 명세

싱크인사이트 외부 도구 개발 가이드 부록 A.3 양식. 저장소 `docs/API.md`(v0.3)를 Backend 주소 기준으로 옮긴 것이다.

## 1. 개요

- 도구 이름: 학생예비군 도우미
- toolCode: `YEBIGUN_HELPER_TOOL`
- 희망 Base URL: `/api/tools/yebigun-helper` (Backend, Spring Boot)
- Core(FastAPI) 경로: `/tools/yebigun-helper` (Backend만 부른다. 화면은 Core를 직접 부르지 않는다)
- 뒷부분 경로와 요청·응답 본문은 Backend와 Core가 같다. Backend는 Core 응답을 그대로 `data`에 담는다 (4장).
- 개인정보: 서버는 학생 입력값을 저장하지 않고 로그에도 남기지 않는다(검사·답변만). 군번·주민등록번호는 대화(`chat`)로 보내지 않는다. 서식 PDF는 브라우저에서 만든다.

## 2. 인증

- JWT Bearer 인증 사용: 화면은 플랫폼에서 받은 토큰이 있으면 `Authorization: Bearer <token>`을 붙인다.
- 토큰 검사는 플랫폼(게이트웨이·Spring Security)에 맡긴다. 이 도구의 Backend·Core에는 자체 인증 코드가 없다.
- 플랫폼이 토큰을 주는 방식(쿠키 또는 헤더)은 싱크인사이트 답변을 받은 뒤 맞춘다.

## 3. 엔드포인트 목록

경로는 모두 Base URL(`/api/tools/yebigun-helper`) 뒤에 붙는다.

| 메서드 | 경로 | 설명 | 요청 스키마 | 응답 스키마 (`data`) |
|--------|------|------|-------------|-------------|
| POST | `/chat` | 모드별 AI 도우미 대화 (대화 기록은 화면이 보관해 매번 보냄) | `ChatRequest` | `ChatResponse` |
| GET | `/codes/{code_type}` | 포털 드롭박스 선택지 (군별·계급·역종·전역구분·주특기·병과) | path `code_type`, query `service?`, `rank_group?` | `CodeList` |
| GET | `/forms/{form_code}/fields` | 서식 입력 항목 정의 (서식 화면 그리기) | path `form_code` | `FormFields` |
| POST | `/forms/{form_code}/validate` | 서식 입력값 검증 (저장 안 함) | path `form_code`, `ValidateRequest` | `ValidateResult` |
| GET | `/training-types` | 훈련 종류와 신청처·마감 기준 | 없음 | `{items: TrainingType[]}` |
| GET | `/defer-reasons` | 연기 사유 12종, 인정 기준·필요 증빙 | 없음 | `{items: DeferReason[]}` |
| GET | `/deadline` | 훈련일로 연기 신청 마감일 계산 | query `training_type`, `training_date` | `Deadline` |
| GET | `/schedule` | 학과별 훈련 일정 (오타·줄임말 학과 이름 허용) | query `department`, `year?`, `graduate?` | `Schedule` |
| GET | `/schedule/departments` | 일정이 있는 학과 목록 | query `year?` | `{items: Department[]}` |
| GET | `/health` | 기동 확인 | 없음 | `{status: "ok"}` |

### 요청 스키마

**ChatRequest**
```json
{
  "mode_code": "PORTAL_REPORT",
  "messages": [{"role": "user", "content": "공군 병장으로 만기전역했고 항공기 정비했어요"}]
}
```
- `mode_code` (필수): `GUIDE`(문답) · `PORTAL_REPORT`(예비군신고) · `DEFER`(연기신청서) · `PERSONAL_STATEMENT`(개인사유서) · `VERIFY`(서식 검증)
- `messages` (필수): 1~30개. `role`은 `user` | `assistant`, `content`는 최대 4,000자

**path·query 값**
- `code_type`: `BRANCH` `RANK` `RESERVE_TYPE` `DISCHARGE_TYPE` `MOS` `CORPS` / `service`: `육군` `해군` `공군` / `rank_group`: `병사` `부사관` `장교`
- `form_code` (fields): `PORTAL_REPORT` `PERSONAL_STATEMENT` `DEFER_APPLICATION` `REASON_CONFIRMATION` `DEFER_BASIC`
- `form_code` (validate): `PORTAL_REPORT` `PERSONAL_STATEMENT` `DEFER_APPLICATION` `REASON_CONFIRMATION`
- `training_type`: `BASIC`(학교 기본훈련) `MOBIL_3214`(3214 동원훈련) / `training_date`: `YYYY-MM-DD`
- `department`: 학과 이름 (예: `컴퓨터융합학부`, `국문과`) / `year`: 정수, 생략하면 올해 / `graduate`: `true`(대학원) `false`(학부), 생략하면 둘 다

**ValidateRequest** — 키는 `field_key`(또는 항목 이름), 날짜는 `YYYY-MM-DD`, 선택형은 포털 `code` 또는 `label`
```json
{"values": {"branch": "AML110.30", "rank": "병장", "mos": "항공기기체정비", "enlist_date": "2022-03-01", "discharge_date": "2023-12-01"}}
```

### 응답 스키마 (`data`에 들어가는 Core 응답)

**ChatResponse**
```json
{"reply": "주특기 후보는 다음 3개예요. …", "tool_calls": ["find_military_code"]}
```

**CodeList** (`GET /codes/MOS?service=공군&rank_group=병사`)
```json
{"code_type": "MOS", "items": [{"code": "AML150.31171", "label": "항공통제", "service": "공군", "rank_group": "병사", "sub_label": null, "linked_corps": "항공통제"}]}
```

**FormFields** (`GET /forms/PORTAL_REPORT/fields`)
```json
{"form_code": "PORTAL_REPORT", "name": "포털 예비군신고(예비군정보)", "status": "ACTIVE", "legal_basis": null, "template_file": null,
 "fields": [{"field_key": "branch", "label": "군별", "input_type": "SELECT", "code_type": "BRANCH", "required": true}]}
```

**ValidateResult**
```json
{"form_code": "PORTAL_REPORT", "form_name": "포털 예비군신고(예비군정보)", "passed": false,
 "errors": [{"rule_code": "VR-ALL-REQ-01", "fields": ["mil_number"], "labels": ["군번"],
             "message": "필수 항목이 비어 있습니다.", "fix_hint": "빈 항목을 채워 주세요."}],
 "warnings": [], "needs_ai_check": [], "skipped": [], "auto_filled": [],
 "note": "자동 검사는 참고용이며, 통과해도 신고·연기 승인이 보장되지 않습니다."}
```
- `errors` 고쳐야 함 / `warnings` 확인 권장 / `needs_ai_check` AI가 판단할 항목(6하원칙 등) / `auto_filled` 서버가 채운 항목(작성일·수신처) / `skipped` 검사에서 건너뛴 항목
- 조건부 필수: 연기신청서에서 훈련 종류가 3214면 성명·생년월일·휴대전화번호·주소가 필수 (`VR-DF-REQ-3214`, 빈 칸을 한 건으로 묶어 `fields`에 담음)

**TrainingType**
```json
{"training_type": "BASIC", "name": "학교 기본훈련(학생예비군 8시간)", "handler_org": "충남대학교 예비군연대",
 "apply_channel": "예비군홈페이지(yebigun1.mil.kr) 연기신청", "deadline_days": 3, "late_rule": "…", "source_ref": "…"}
```

**DeferReason**
```json
{"reason_code": "ILLNESS", "reason": "질병·심신장애", "criteria": "…", "limit": null, "time_window": null,
 "required": [{"name": "진단서", "note": null, "group": null}], "one_of": [], "optional": [],
 "not_accepted": [{"name": "소견서", "note": "…", "group": null}],
 "needs_personal_statement": false, "needs_confirmation_form": false, "verified": true, "source": "…"}
```

**Deadline** (`GET /deadline?training_type=BASIC&training_date=2026-12-03`)
```json
{"training_type": "학교 기본훈련(학생예비군 8시간)", "training_date": "2026-12-03", "deadline": "2026-11-30",
 "days_left": 8, "is_late": false, "handler_org": "충남대학교 예비군연대", "apply_channel": "…", "late_rule": null, "source": "…"}
```

**Schedule** (`GET /schedule?department=컴퓨터융합학부&year=2026`)
```json
{"department": {"name": "컴퓨터융합학부", "college": "공과대학", "for": ["학부"]}, "year": 2026, "today": "2026-11-22",
 "sessions": [{"date": "2026-03-24", "weekday": "화", "round": "기본 1차", "training_type": "BASIC", "time": "09:00~18:00",
               "place": "동구 서구 예비군훈련장", "notice": "2026년 충남대학교 훈련 일정(최종)", "status": "지남", "days_left": -243,
               "for": "학부", "department": "컴퓨터융합학부"}],
 "common_sessions": [{"date": "2026-09-29", "round": "기본 2차", "…": "…"}],
 "mobilization_3214": [{"date": "2026-05-12", "round": "3214 동원훈련", "place": "세종시 연서동원훈련장", "…": "…"}],
 "years_with_data": [2024, 2026], "notes": ["해당 학과 일정에만 참석할 수 있다. …"]}
```
- 학과가 여럿 걸리면 `{"ambiguous": true, "candidates": [{"name", "college", "for"}]}`, 못 찾으면 `{"found": false, "similar": [...]}` (둘 다 성공 응답)
- 그 해 공지가 없으면 `no_data_for_requested_year: true`와 가장 최근 연도 일정

**Department**: `{"name": "컴퓨터융합학부", "college": "공과대학", "for": "학부", "years": [2024, 2026]}`

## 4. 응답 포맷

Backend는 모든 응답을 싱크인사이트 공통 응답(CommonResponse)으로 감싼다.

- 성공 응답 필드: **`data`** (Core 응답 본문 그대로)
- 예외 응답 필드: **`message`**(사용자에게 보여 줄 문장) + `code`(HTTP 상태 코드 문자열). Core가 오류 본문을 주면 `data`에 그대로 담는다.

성공 (HTTP 200)
```json
{"success": true, "code": "200", "message": "SUCCESS", "data": {"status": "ok"}}
```

입력 오류 (HTTP 422, Core의 FastAPI 검증 오류를 그대로 전달)
```json
{"success": false, "code": "422", "message": "입력값이 올바르지 않습니다.",
 "data": {"detail": [{"loc": ["query", "training_date"], "msg": "…", "type": "…"}]}}
```

찾을 수 없음 (HTTP 404, Core의 `detail` 문장을 message로)
```json
{"success": false, "code": "404", "message": "없는 서식: NOPE", "data": {"detail": "없는 서식: NOPE"}}
```

Core 연결 실패·시간 초과 (HTTP 502)
```json
{"success": false, "code": "502", "message": "Core에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", "data": null}
```

잘못된 경로 (HTTP 400, `..` 등으로 다른 도구 경로에 접근하려는 요청)
```json
{"success": false, "code": "400", "message": "잘못된 경로입니다.", "data": null}
```

| HTTP | code | 언제 |
|------|------|------|
| 200 | `200` | 성공 |
| 400 | `400` | 경로에 `..`·`//`·`\` |
| 404 | `404` | 없는 서식·모드·경로 |
| 422 | `422` | 필수 값 누락, 허용되지 않는 값, 날짜 형식 오류 |
| 500 | `500` | Core 내부 오류 (message: 「Core 처리 중 오류가 발생했습니다.」) |
| 502 | `502` | Core 연결 실패·시간 초과 (기본 90초) |

## 5. Core 연동

- Core URL 설정 키: `tool.yebigun-helper.core-base-url` (환경변수 `CORE_BASE_URL`, 로컬 `http://localhost:8010`)
  - 경로: `tool.yebigun-helper.core-path` (환경변수 `YEBIGUN_HELPER_CORE_PATH`, 값 `/tools/yebigun-helper`)
  - 시간 제한: `tool.yebigun-helper.core-timeout` (환경변수 `YEBIGUN_HELPER_CORE_TIMEOUT`, 기본 `90s`, AI 답변이 10~30초 걸림)
- 호출 경로: `{CORE_BASE_URL}{YEBIGUN_HELPER_CORE_PATH}` + Base URL 뒤의 경로 그대로. 쿼리 문자열과 JSON 본문을 바꾸지 않는다.
  예: `GET /api/tools/yebigun-helper/schedule?department=…` → `GET {CORE_BASE_URL}/tools/yebigun-helper/schedule?department=…`
- 호출 방식: **WebClient** (Spring WebFlux, `YebigunHelperCoreClient`). 엔드포인트마다 DTO를 두지 않고 JSON을 그대로 넘기는 컨트롤러 하나(`YebigunHelperController`, `/api/tools/yebigun-helper/**`, GET·POST)
- 로그: 실패할 때만 경로·Core 주소·원인. 요청·응답 본문은 남기지 않는다.
- Core 쪽 환경변수: `DATABASE_URL`(PostgreSQL + pgvector), `OPENAI_API_KEY` — `ENV.template.md` 참고
