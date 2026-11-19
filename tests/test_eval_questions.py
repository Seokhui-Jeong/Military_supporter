"""LLM 평가 문항 파일 형식 검사 (OpenAI 호출 없음).  형식: eval/README.md"""
import json
import re
from pathlib import Path

import pytest

EVAL = Path(__file__).resolve().parent.parent / "eval"
MODES = {"GUIDE", "PORTAL_REPORT", "DEFER", "PERSONAL_STATEMENT", "VERIFY"}
CHECKS = {"tools_all", "tools_none", "include_all", "include_any", "exclude", "regex_all", "regex_none"}
TOOLS = {"find_military_code", "calc_deadline", "check_defer_reason", "search_guide", "validate_form",
         "lookup_schedule", "fill_form_pdf", "extract_form_text"}
FILES = sorted(EVAL.glob("questions_*.json"))


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))["questions"]


@pytest.mark.parametrize("path", FILES, ids=[p.name for p in FILES])
def test_question_file_format(path):
    for q in load(path):
        assert re.fullmatch(r"[A-Z]{2}-\d{2}", q["id"]), q["id"]
        assert q["mode"] in MODES, q["id"]
        assert q["title"] and q["rubric"] and q["owner"], q["id"]
        msgs = q["messages"]
        assert msgs and msgs[-1]["role"] == "user", q["id"]
        assert all(m["role"] in ("user", "assistant") and m["content"].strip() for m in msgs), q["id"]
        checks = q["checks"]
        assert checks and set(checks) <= CHECKS, (q["id"], set(checks) - CHECKS)
        for k in ("tools_all", "tools_none"):
            assert set(checks.get(k, [])) <= TOOLS, q["id"]
        assert all(isinstance(g, list) and g for g in checks.get("include_any", [])), q["id"]
        for p in checks.get("regex_all", []) + checks.get("regex_none", []):
            re.compile(p, re.M)
        text = json.dumps(q, ensure_ascii=False)
        assert not re.search(r"\d{6}\s*-\s*[1-4]\d{6}", text), f"{q['id']}: 주민등록번호처럼 보이는 값"


def test_ids_are_unique():
    ids = [q["id"] for p in FILES for q in load(p)]
    assert len(ids) == len(set(ids))


def test_fe_has_15_questions():
    qs = load(EVAL / "questions_fe.json")
    assert len(qs) == 15
    assert {q["mode"] for q in qs} == {"PORTAL_REPORT", "PERSONAL_STATEMENT"}


def test_summary_table_regex_matches_frontend_format():
    """PR-10 정리표 검사가 화면이 읽는 형식(- 항목: 값, 굵은 글씨 허용)과 맞는지"""
    q = next(q for q in load(EVAL / "questions_fe.json") if q["id"] == "PR-10")
    reply = "정리했어요.\n- 군별: 공군\n- **계급**: 병장\n- 주특기: 항공기기체정비\n- 병과: 항공무기정비\n- 전역구분: 만기전역\n- 전입사유: 제대복학"
    assert all(re.search(p, reply, re.M) for p in q["checks"]["regex_all"])
    assert not any(re.search(p, reply, re.M) for p in q["checks"]["regex_none"])
    assert any(re.search(p, reply + "\n- 군번: 1012345678", re.M) for p in q["checks"]["regex_none"])
