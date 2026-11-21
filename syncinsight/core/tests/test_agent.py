"""에이전트 반복 코드 테스트: OpenAI 대신 가짜 클라이언트를 써서 크레딧 없이 흐름만 확인한다."""
import json
from types import SimpleNamespace as NS

from app.tools.yebigun_helper import agent


def _outputs(client):
    """두 번째 호출에 함께 보낸 function_call_output 항목들"""
    return [i for i in client.calls[1]["input"] if isinstance(i, dict) and i.get("type") == "function_call_output"]


class FakeClient:
    """첫 호출에는 도구 호출을, 두 번째 호출에는 최종 답을 돌려준다."""

    def __init__(self):
        self.calls = []
        self.responses = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        usage = NS(input_tokens=10, output_tokens=5)
        if len(self.calls) == 1:
            call = NS(type="function_call", name="fake_tool", call_id="c1", arguments=json.dumps({"x": 2}))
            return NS(output=[call], output_text="", usage=usage)
        return NS(output=[NS(type="message")], output_text="결과는 4예요.", usage=usage)


def test_tool_loop(monkeypatch):
    monkeypatch.setitem(agent.TOOL_SPECS, "fake_tool", {"type": "function", "name": "fake_tool"})
    monkeypatch.setitem(agent.TOOL_IMPLS, "fake_tool", lambda x: {"value": x * 2})
    mode = {"model_name": "gpt-6-luna", "system_prompt": "테스트", "allowed_tools": ["fake_tool"]}
    client = FakeClient()

    result = agent.run_agent(mode, [{"role": "user", "content": "2의 두 배는?"}], client=client)

    assert result["reply"] == "결과는 4예요."
    assert result["tool_calls"] == ["fake_tool"]
    (sent_back,) = _outputs(client)
    assert sent_back["call_id"] == "c1" and json.loads(sent_back["output"]) == {"value": 4}


def test_tool_output_is_compact():
    out = agent._compact({"a": None, "b": "", "c": [], "d": {"e": None, "f": 0}, "g": [{"h": None, "i": "x"}]})
    assert out == {"c": [], "d": {"f": 0}, "g": [{"i": "x"}]}


def test_disallowed_tool_is_blocked(monkeypatch):
    monkeypatch.setitem(agent.TOOL_SPECS, "fake_tool", {"type": "function", "name": "fake_tool"})
    monkeypatch.setitem(agent.TOOL_IMPLS, "fake_tool", lambda x: {"value": x * 2})
    mode = {"model_name": "gpt-6-luna", "system_prompt": "테스트", "allowed_tools": []}  # 허용 안 함
    client = FakeClient()

    agent.run_agent(mode, [{"role": "user", "content": "?"}], client=client)

    (sent_back,) = _outputs(client)
    assert "error" in json.loads(sent_back["output"])
