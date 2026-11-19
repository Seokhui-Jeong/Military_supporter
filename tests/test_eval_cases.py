"""평가 문항 형식과 채점 로직 테스트 (OpenAI 크레딧 안 씀, DB 필요).  실행: pytest -q"""
import json
import sys
from pathlib import Path
from types import SimpleNamespace as NS

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import run_eval  # noqa: E402
from core.db import get_agent_mode  # noqa: E402
from core.tools import TOOL_SPECS  # noqa: E402


def test_case_files_are_valid():
    cases = run_eval.load_cases()
    assert cases, "eval/cases에 문항이 있어야 함"
    assert run_eval.validate_cases(cases) == []


def test_expected_tools_are_allowed_in_mode():
    for c in run_eval.load_cases():
        allowed = set(get_agent_mode(c["mode"])["allowed_tools"])
        for t in c["expect"].get("tools", []) + list(c["expect"].get("tool_args", {})):
            assert t in TOOL_SPECS, f"{c['id']}: 없는 도구 {t}"
            assert t in allowed, f"{c['id']}: {c['mode']} 모드에서 못 쓰는 도구 {t}"


def test_check_logic():
    calls = [{"name": "calc_deadline", "args": {"training_type": "BASIC", "training_date": "2027-03-23"}}]
    exp = {"tools": ["calc_deadline"], "tool_args": {"calc_deadline": {"training_type": "BASIC"}},
           "include": ["3월 20일|2027-03-20", "진단서"], "exclude": ["군번을 알려"], "ask": True}
    assert run_eval.check(exp, ["마감은 3월 20 일이에요. 진단서가 필요해요. 사망일이 언제인가요?"], calls) == []
    fails = run_eval.check(exp, ["군번을 알려 주세요."], [])
    assert len(fails) == 5  # 도구 안 부름, 인자 다름, include 2개, exclude (「알려 주세요」는 되묻기로 인정)
    assert "되물어야 함" in run_eval.check({"ask": True}, ["마감은 3월 20일입니다."], [])


def test_asks_back_without_question_mark():
    assert run_eval.asks_back("훈련일과 사망일을 알려 주세요.")
    assert run_eval.asks_back("학부생인가요")
    assert not run_eval.asks_back("마감은 3월 20일입니다.")


class FakeClient:
    """첫 호출엔 calc_deadline을 부르고, 다음엔 답을 준다."""

    def __init__(self):
        self.n = 0
        self.responses = self

    def create(self, **kwargs):
        self.n += 1
        usage = NS(input_tokens=10, output_tokens=5)
        if self.n % 2 == 1:
            call = NS(type="function_call", name="calc_deadline", call_id=f"c{self.n}",
                      arguments=json.dumps({"training_type": "BASIC", "training_date": "2027-03-23"}))
            return NS(output=[call], output_text="", usage=usage)
        return NS(output=[NS(type="message")], output_text="마감은 2027-03-20이에요.", usage=usage)


def test_run_case_records_tool_args_over_turns():
    case = {"id": "T-1", "author": "t", "mode": "DEFER", "category": "t",
            "turns": ["3월 23일 훈련", "다시 알려줘"],
            "expect": {"tools": ["calc_deadline"], "tool_args": {"calc_deadline": {"training_date": "2027-03-23"}},
                       "include": ["2027-03-20"]}}
    r = run_eval.run_case(case, get_agent_mode("DEFER"), client=FakeClient())
    assert r["result"] == "PASS" and r["tools"] == ["calc_deadline", "calc_deadline"] and r["tokens"] == 60
    assert r["cached"] == 0  # 가짜 응답엔 캐시 정보가 없음
