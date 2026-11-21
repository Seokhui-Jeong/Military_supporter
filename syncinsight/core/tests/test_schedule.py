"""훈련 일정 조회 테스트 (DB 필요: 08_seed_schedule.sql).  실행: pytest -q"""
from datetime import date

from fastapi.testclient import TestClient

from app.main import app
from app.tools.yebigun_helper.db import get_agent_mode
from app.tools.yebigun_helper.tools import TOOL_IMPLS
from app.tools.yebigun_helper.tools.schedule import lookup_schedule

TODAY = date(2026, 11, 19)


def dates(r, key="sessions"):
    return [s["date"] for s in r[key]]


def test_typo_in_notice_still_found():
    r = lookup_schedule("컴퓨터 융합합부", today=TODAY)  # 공지 원문 오타
    assert r["department"]["name"] == "컴퓨터융합학부" and dates(r) == ["2026-03-24"]


def test_short_name_found():
    r = lookup_schedule("국문과", 2026, False, today=TODAY)
    assert r["department"]["name"] == "국어국문학과" and dates(r) == ["2026-04-01"]


def test_graduate_and_undergraduate_differ():
    assert dates(lookup_schedule("메카트로닉스공학과", 2026, False, today=TODAY)) == ["2026-03-27"]
    grad = lookup_schedule("메카트로닉스공학과", 2026, True, today=TODAY)
    assert dates(grad) == ["2026-09-03"] and grad["sessions"][0]["for"] == "대학원"


def test_ambiguous_query_returns_candidates():
    r = lookup_schedule("지질", today=TODAY)
    assert r["ambiguous"] and len(r["candidates"]) >= 2


def test_unknown_department():
    r = lookup_schedule("바둑학과", today=TODAY)
    assert r["found"] is False and r["similar"]


def test_common_rounds_and_3214():
    r = lookup_schedule("기계공학과", 2026, False, today=TODAY)
    assert dates(r, "common_sessions") == ["2026-09-04", "2026-09-29", "2026-09-30", "2026-10-30"]
    assert dates(r, "mobilization_3214") == ["2026-05-12"]
    assert r["sessions"][0]["status"] == "지남"


def test_year_without_notice_falls_back_to_latest():
    r = lookup_schedule("컴퓨터융합학부", 2027, today=TODAY)
    assert r["no_data_for_requested_year"] and r["year"] == 2026


def test_place_changes_by_year():
    assert lookup_schedule("컴퓨터융합학부", 2024, today=TODAY)["sessions"][0]["place"] == "유성구 예비군훈련장"
    assert lookup_schedule("컴퓨터융합학부", 2026, today=TODAY)["sessions"][0]["place"] == "동구 서구 예비군훈련장"


def test_superseded_notice_not_used():
    # 2026-09-03 대학원 일정은 7월 20일 후반기 공지 기준
    r = lookup_schedule("메카트로닉스공학과", 2026, True, today=TODAY)
    assert "후반기" in r["sessions"][0]["notice"]


def test_registered_as_guide_tool():
    assert "lookup_schedule" in TOOL_IMPLS
    mode = get_agent_mode("GUIDE")
    assert mode["version"] >= 2 and "lookup_schedule" in mode["allowed_tools"]
    assert "lookup_schedule" in mode["system_prompt"]  # 일정 질문에 이 도구를 쓰라는 지시


def test_api():
    client = TestClient(app)
    r = client.get("/tools/yebigun-helper/schedule", params={"department": "컴퓨터융합학부", "year": 2026})
    assert r.status_code == 200 and r.json()["sessions"][0]["date"] == "2026-03-24"
    items = client.get("/tools/yebigun-helper/schedule/departments", params={"year": 2026}).json()["items"]
    assert any(i["name"] == "컴퓨터융합학부" for i in items)


def test_notes_do_not_pile_up_between_calls():
    # 결과의 notes에 3214 안내를 덧붙일 때 모듈의 NOTES 목록을 직접 바꾸면 부를 때마다 같은 문구가 쌓였다
    first = lookup_schedule("컴퓨터융합학부", 2026, today=TODAY)["notes"]
    for _ in range(3):
        again = lookup_schedule("컴퓨터융합학부", 2026, today=TODAY)["notes"]
    assert again == first and len(again) == len(set(again))
