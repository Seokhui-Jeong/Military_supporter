"""에이전트 모드(지시문) 데이터 테스트 (DB 필요).  실행: pytest -q"""
from core.db import get_agent_mode


def test_portal_report_uses_v2_prompt():
    m = get_agent_mode("PORTAL_REPORT")
    assert m["version"] == 2 and "linked_corps" in m["system_prompt"]


def test_personal_statement_keeps_terra_model():
    m = get_agent_mode("PERSONAL_STATEMENT")
    assert m["version"] == 2 and m["model_name"] == "gpt-6.1-terra"
    assert "validate_form" in m["allowed_tools"]
