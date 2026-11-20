"""에이전트 모드(지시문)·서식 기초 데이터 테스트 (DB 필요).  실행: pytest -q"""
from datetime import date

from core.db import get_agent_mode, get_conn
from core.tools.validate_form import validate


def test_portal_report_uses_v4_prompt():
    m = get_agent_mode("PORTAL_REPORT")
    p = m["system_prompt"]
    assert m["version"] == 4 and "linked_corps" in p
    assert "exact" in p and "portal_corps" in p     # 도구 결과(military_code.py)의 필드 이름과 같아야 함
    assert "rank_group은 주특기에만" in p           # 병과 검색에 신분을 넘기면 0건 (RPT-09·10)
    assert "전입일자는 묻지 않는다" in p          # 전입일자 = 신고 당일 (화면이 자동 입력)
    assert "- 항목: 값" in p                      # 화면(answerUpdates.js)이 읽는 정리표 형식
    assert "병적증명서에 적힌 복무 정보예요" in p   # 화면의 증명서 요약 문구와 같아야 함


def test_personal_statement_keeps_terra_model():
    m = get_agent_mode("PERSONAL_STATEMENT")
    assert m["version"] == 2 and m["model_name"] == "gpt-6.1-terra"
    assert "validate_form" in m["allowed_tools"]


def test_transfer_date_defaults_to_report_day():
    today = date(2026, 11, 13)
    r = validate("PORTAL_REPORT", {}, today=today)
    assert "전입일자" in r["auto_filled"]
    assert not any("transfer_date" in e["fields"] for e in r["errors"])


def test_report_procedure_doc_registered():
    with get_conn() as conn:
        row = conn.execute("SELECT doc_type FROM kb_document WHERE source_file = %s",
                           ("예비군신고_대원신고절차.md",)).fetchone()
    assert row and row["doc_type"] == "REPORT_NOTICE"


def test_defer_and_verify_v2():
    d = get_agent_mode("DEFER")
    assert d["version"] == 2 and "calc_deadline" in d["allowed_tools"]
    assert "- 연기 사유 내용:" in d["system_prompt"]   # 화면이 읽는 정리표 (서식 항목 이름과 같아야 함)
    v = get_agent_mode("VERIFY")
    assert v["version"] == 2 and "6하원칙" in v["system_prompt"]
    assert "extract_form_text" not in v["allowed_tools"]
