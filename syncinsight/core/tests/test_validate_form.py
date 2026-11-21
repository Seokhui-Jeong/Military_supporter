"""validate_form 검증 엔진 테스트 (DB 필요: docker compose up -d db).  실행: pytest -q"""
from datetime import date

from fastapi.testclient import TestClient

from app.main import app
from app.tools.yebigun_helper.tools.validate_form import validate, validate_form

TODAY = date(2026, 11, 12)

PORTAL_OK = {  # 가짜 데이터
    "branch": "AML110.30", "mil_number": "2201234567", "rank": "병장", "reserve_type": "예비역",
    "mos": "항공기기체정비", "corps": "항공무기정비", "discharge_type": "만기전역",
    "enlist_date": "2022-03-01", "discharge_date": "2023-12-01", "discharge_unit": "제00전투비행단",
    "transfer_date": "2024-03-01", "transfer_reason": "제대복학",
}


def codes(result, kind):
    return [i["rule_code"] for i in result[kind]]


def test_portal_report_all_good():
    r = validate("PORTAL_REPORT", PORTAL_OK, today=TODAY)
    assert r["passed"] and r["errors"] == [] and r["warnings"] == []


def test_labels_work_as_keys():
    values = {("군별" if k == "branch" else k): v for k, v in PORTAL_OK.items()}
    r = validate("PORTAL_REPORT", values, today=TODAY)
    assert r["passed"] and "unknown_fields" not in r


def test_agent_tool_skips_mil_number():
    values = [{"field_key": k, "value": v} for k, v in PORTAL_OK.items() if k != "mil_number"]
    r = validate_form("PORTAL_REPORT", values)
    assert r["passed"] and r["skipped"] == ["군번"]


def test_api_requires_mil_number():
    values = {k: v for k, v in PORTAL_OK.items() if k != "mil_number"}
    r = validate("PORTAL_REPORT", values, today=TODAY)
    assert not r["passed"] and r["errors"][0]["fields"] == ["mil_number"]


def test_enlist_after_discharge_is_error():
    r = validate("PORTAL_REPORT", {**PORTAL_OK, "enlist_date": "2024-01-01"}, today=TODAY)
    assert "VR-RG-DATE-01" in codes(r, "errors")


def test_impossible_date_is_format_error():
    r = validate("PORTAL_REPORT", {**PORTAL_OK, "discharge_date": "2023-02-30"}, today=TODAY)
    assert any(e["rule_code"] == "VR-ALL-FMT-01" and e["fields"] == ["discharge_date"] for e in r["errors"])


def test_unknown_select_value_is_error():
    r = validate("PORTAL_REPORT", {**PORTAL_OK, "rank": "대장"}, today=TODAY)
    assert any(e["fields"] == ["rank"] and "선택지에 없는 값" in e["message"] for e in r["errors"])


def test_mos_from_other_service_is_warning():
    r = validate("PORTAL_REPORT", {**PORTAL_OK, "branch": "육군", "corps": "보병"}, today=TODAY)
    assert "VR-RG-MOS-01" in codes(r, "warnings")


def test_old_discharge_is_warning():
    r = validate("PORTAL_REPORT", {**PORTAL_OK, "enlist_date": "2014-01-01", "discharge_date": "2016-01-01",
                                   "transfer_date": "2016-03-01"}, today=TODAY)
    assert "VR-RG-YEAR-01" in codes(r, "warnings")


DEFER = {"name": "홍길동", "birth_date": "2000-01-01", "phone": "010-0000-0000", "training_type": "BASIC",
         "training_date": "2026-12-03", "reason_code": "ILLNESS", "reason_text": "입원", "attachments": "진단서"}


def test_defer_with_right_evidence_passes():
    r = validate("DEFER_APPLICATION", DEFER, today=TODAY)
    assert r["passed"] and r["warnings"] == [] and "신청일" in r["auto_filled"]


def test_opinion_letter_is_rejected():
    r = validate("DEFER_APPLICATION", {**DEFER, "attachments": "소견서"}, today=TODAY)
    assert "VR-DF-EV-01" in codes(r, "errors") and "VR-DF-EV-02" in codes(r, "warnings")


def test_always_on_cert_exam_is_not_accepted():
    r = validate("DEFER_APPLICATION", {**DEFER, "reason_code": "CERT_EXAM", "attachments": "운전면허 수험표",
                                       "reason_event_date": "2026-12-03"}, today=TODAY)
    assert "VR-DF-EV-02" in codes(r, "warnings")


def test_plain_exam_ticket_is_not_flagged_as_always_on_exam():
    r = validate("DEFER_APPLICATION", {**DEFER, "reason_code": "CERT_EXAM", "attachments": "수험표, 시험일정 공고문",
                                       "reason_event_date": "2026-12-03"}, today=TODAY)
    assert "VR-DF-EV-02" not in codes(r, "warnings") and r["passed"]


def test_late_application_is_warning():
    r = validate("DEFER_APPLICATION", {**DEFER, "training_date": "2026-11-13", "apply_date": "2026-11-12"}, today=TODAY)
    assert "VR-DF-DL-01" in codes(r, "warnings")


def test_death_outside_seven_days_is_warning():
    r = validate("DEFER_APPLICATION", {**DEFER, "reason_code": "FAMILY_DEATH", "reason_event_date": "2026-11-01",
                                       "attachments": "연기사유별 확인서, 사망확인서, 가족관계증명서"}, today=TODAY)
    assert codes(r, "warnings") == ["VR-DF-TW-01"] and r["passed"]


def test_personal_statement_needs_ai_check_and_sign_warning():
    r = validate("PERSONAL_STATEMENT", {"name": "홍길동", "birth_date": "2000-01-01", "email": "a@b.kr",
                                        "phone": "01000000000", "reason_text": "11월 20일 학회 발표"}, today=TODAY)
    assert r["passed"] and r["needs_ai_check"][0]["field"] == "reason_text"
    assert "VR-PS-SIGN-01" in codes(r, "warnings") and set(r["auto_filled"]) == {"작성일", "수신"}


def test_api_endpoint():
    client = TestClient(app)
    res = client.post("/tools/yebigun-helper/forms/PORTAL_REPORT/validate", json={"values": {"branch": "공군"}})
    assert res.status_code == 200 and not res.json()["passed"]
    assert client.post("/tools/yebigun-helper/forms/NOPE/validate", json={}).status_code == 422


# 조건부 필수 (db/13_defer_conditional_required.sql): 3214 동원훈련이면 성명·생년월일·휴대전화번호·주소 필수
def test_3214_needs_personal_fields():
    r = validate("DEFER_APPLICATION", {**DEFER, "training_type": "MOBIL_3214", "name": ""}, today=TODAY)
    items = [i for i in r["errors"] if i["rule_code"] == "VR-DF-REQ-3214"]
    assert len(items) == 1 and not r["passed"]                      # 빈 칸이 여러 개여도 한 줄
    assert items[0]["fields"] == ["name", "address"] and items[0]["labels"] == ["성명", "주소"]


def test_3214_by_name_passes_when_filled():
    r = validate("DEFER_APPLICATION", {**DEFER, "training_type": "3214 동원보충대대 훈련", "address": "대전광역시"},
                 today=TODAY)
    assert "VR-DF-REQ-3214" not in codes(r, "errors") and r["passed"]


def test_basic_training_does_not_need_address():
    r = validate("DEFER_APPLICATION", {**DEFER, "name": ""}, today=TODAY)  # 학교 기본훈련
    assert "VR-DF-REQ-3214" not in codes(r, "errors")


def test_agent_does_not_ask_personal_fields_for_3214():
    r = validate_form("DEFER_APPLICATION", [{"field_key": k, "value": v} for k, v in
                                            {**DEFER, "training_type": "MOBIL_3214", "name": ""}.items()])
    assert "VR-DF-REQ-3214" not in codes(r, "errors") and {"성명", "주소"} <= set(r["skipped"])
