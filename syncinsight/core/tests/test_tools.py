"""도구 함수 테스트 (DB 필요: docker compose up -d db).  실행: pytest -q"""
from datetime import date

from app.tools.yebigun_helper.tools.deadline import calc_deadline
from app.tools.yebigun_helper.tools.defer_reason import check_defer_reason
from app.tools.yebigun_helper.tools.military_code import find_military_code


def test_mos_search_is_filtered_by_service_and_rank():
    r = find_military_code("MOS", "항공기 정비", "공군", "병사")
    assert r["candidates"], "후보가 하나 이상 나와야 함"
    assert all(c["service"] == "공군" and c["rank_group"] == "병사" for c in r["candidates"])


def test_rank_lookup_returns_portal_code():
    r = find_military_code("RANK", "병장")
    top = r["candidates"][0]
    assert top["label"] == "병장" and top["code"] == "AML120.1114"


def test_deadline_basic_is_three_days_before():
    r = calc_deadline("BASIC", "2026-03-24", today=date(2026, 3, 1))
    assert r["deadline"] == "2026-03-21" and r["days_left"] == 20 and not r["is_late"]


def test_deadline_late():
    r = calc_deadline("BASIC", "2026-03-24", today=date(2026, 3, 23))
    assert r["is_late"] and r["late_rule"]


def test_illness_rejects_opinion_letter():
    r = check_defer_reason("ILLNESS")
    assert any(e["name"] == "소견서" for e in r["not_accepted"])


def test_corps_alias_maps_mos_linked_corps_to_portal_corps():
    # 주특기의 연결 병과 「항공기무기정비」 → 포털 병과 「항공무기정비」 (db/04_seed_corps_alias.sql)
    r = find_military_code("CORPS", "항공기무기정비", "공군", None)
    assert r["candidates"][0]["label"] == "항공무기정비"



def test_corps_found_even_with_rank_group():
    # 병과(CORPS)·계급(RANK) 데이터는 신분·군 칸이 비어 있어 조건을 걸면 0개가 되던 버그 (평가 RPT-09·10)
    r = find_military_code("CORPS", "항공무기정비", "공군", "병사")
    assert r["candidates"] and r["exact"] == "항공무기정비"
    r = find_military_code("CORPS", "항공기무기정비", "공군", "병사")   # 주특기의 연결 병과(별칭)
    assert r["candidates"][0]["label"] == "항공무기정비"
    assert find_military_code("RANK", "병장", "공군", None)["exact"] == "병장"


def test_mos_filter_still_applies():
    r = find_military_code("MOS", "항공기기체정비", "육군", "병사")
    assert all(c["service"] == "육군" for c in r["candidates"]) and "exact" not in r

def test_exact_mos_is_marked_and_carries_portal_corps():
    r = find_military_code("MOS", "항공기기체정비", "공군", "병사")
    top = r["candidates"][0]
    assert top["label"] == "항공기기체정비" and top["exact"]
    assert sum(c["exact"] for c in r["candidates"]) == 1
    assert top["portal_corps"]["label"] == "항공무기정비"
    assert r["exact"] == "항공기기체정비"


def test_portal_corps_resolves_through_alias():
    # 연결 병과 「항공기무기정비」(데이터 표기) → 포털 병과 「항공무기정비」 (db/04 별칭)
    r = find_military_code("MOS", "항공전자장비정비", "공군", "병사")
    top = r["candidates"][0]
    assert top["linked_corps"] == "항공기무기정비" and top["portal_corps"]["label"] == "항공무기정비"


def test_army_mos_exact_ignores_number_prefix():
    # 육군 주특기는 「(1111) 소총」처럼 번호가 붙어 있음 → 이름만·번호만 말해도 exact
    for q in ("소총", "1111"):
        top = find_military_code("MOS", q, "육군", "병사")["candidates"][0]
        assert top["label"] == "(1111) 소총" and top["exact"]


def test_vague_mos_query_is_not_exact():
    r = find_military_code("MOS", "항공기 정비", "공군", "병사")
    assert not any(c["exact"] for c in r["candidates"])
