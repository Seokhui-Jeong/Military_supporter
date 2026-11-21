"""연기신청서 조회 API 테스트 (DB 필요).  실행: pytest -q"""
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_training_types():
    items = client.get("/tools/yebigun-helper/training-types").json()["items"]
    assert {t["training_type"] for t in items} == {"BASIC", "MOBIL_3214"}
    assert next(t for t in items if t["training_type"] == "BASIC")["deadline_days"] == 3


def test_defer_reasons_have_evidence():
    items = client.get("/tools/yebigun-helper/defer-reasons").json()["items"]
    assert len(items) == 12
    illness = next(r for r in items if r["reason_code"] == "ILLNESS")
    assert any("소견서" in e["name"] for e in illness["not_accepted"])
    other = next(r for r in items if r["reason_code"] == "OTHER")
    assert other["needs_personal_statement"] is True


def test_deadline():
    r = client.get("/tools/yebigun-helper/deadline", params={"training_type": "BASIC", "training_date": "2026-12-03"}).json()
    assert r["deadline"] == "2026-11-30" and "예비군홈페이지" in r["apply_channel"]
    r = client.get("/tools/yebigun-helper/deadline", params={"training_type": "MOBIL_3214", "training_date": "2026-12-03"}).json()
    assert r["deadline"] == "2026-11-28"


def test_deadline_rejects_bad_input():
    assert client.get("/tools/yebigun-helper/deadline", params={"training_type": "X", "training_date": "2026-12-03"}).status_code == 422
    assert client.get("/tools/yebigun-helper/deadline", params={"training_type": "BASIC", "training_date": "12/03"}).status_code == 422


def test_defer_form_matches_official_form():
    form = client.get("/tools/yebigun-helper/forms/DEFER_APPLICATION/fields").json()
    assert form["status"] == "ACTIVE" and "103호의2" in form["legal_basis"]
    keys = [f["field_key"] for f in form["fields"]]
    assert {"address", "notice_receiver", "unit", "training_end_date", "recipient"} <= set(keys)
    st = client.get("/tools/yebigun-helper/forms/PERSONAL_STATEMENT/fields").json()
    assert st["template_file"].endswith(".pdf")


def test_confirmation_form_ready():
    form = client.get("/tools/yebigun-helper/forms/REASON_CONFIRMATION/fields").json()
    assert form["status"] == "ACTIVE" and "별지 제12호" in form["legal_basis"] and form["template_file"].endswith(".pdf")
    assert {"defer_until", "training_date", "recipient"} <= {f["field_key"] for f in form["fields"]}


def test_basic_defer_form_ready():
    form = client.get("/tools/yebigun-helper/forms/DEFER_BASIC/fields").json()
    assert form["status"] == "ACTIVE" and "별지 제19호" in form["legal_basis"]
    keys = {f["field_key"] for f in form["fields"]}
    assert {"householder", "basic_unit", "basic_course", "basic_place", "defer_from", "defer_to", "signature"} <= keys
