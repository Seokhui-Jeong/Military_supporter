"""에이전트 반복 코드: 모델이 도구를 요청하면 서버가 실행하고 결과를 돌려주는 과정을 반복한다.

LLM 호출은 이 파일에만 있다. 다른 회사 모델로 바꾸려면 이 파일만 고치면 된다.

토큰 절약
- 도구 결과는 빈 값(None·빈 문자열)을 빼고 공백 없는 JSON으로 보낸다.
- OpenAI는 요청 앞부분(도구 설명·지시문)이 같으면 자동으로 캐시해 그 부분 입력 요금을 깎아 준다.
  그래서 지시문 뒤에 붙이는 오늘 날짜 외에는 앞부분을 요청마다 바꾸지 않는다. usage의 cached_tokens로 확인.
"""
import json
import logging
from datetime import datetime, timedelta, timezone
from openai import OpenAI

from core import config  # noqa: F401  (.env 로드)
from core.tools import TOOL_IMPLS, TOOL_SPECS

log = logging.getLogger(__name__)
_client = None
KST = timezone(timedelta(hours=9))  # Windows에서 tzdata 없이 쓰려고 고정 오프셋 사용


def get_client():
    global _client
    if _client is None:
        _client = OpenAI()  # OPENAI_API_KEY 환경변수를 자동으로 읽음
    return _client


def _compact(v):
    """도구 결과에서 None·빈 문자열을 뺀다 (빈 목록은 「결과 없음」이라는 뜻이라 남긴다)."""
    if isinstance(v, dict):
        return {k: _compact(x) for k, x in v.items() if x is not None and x != ""}
    if isinstance(v, list):
        return [_compact(x) for x in v]
    return v


def run_agent(mode: dict, messages: list[dict], client=None, max_steps: int = 5) -> dict:
    """mode: agent_mode 테이블의 한 행 / messages: [{"role": "user"|"assistant", "content": "..."}]

    돌려주는 값: {"reply": 최종 답, "tool_calls": [호출한 도구 이름],
                 "usage": {"input_tokens", "output_tokens", "cached_tokens"(입력 중 캐시로 할인된 몫)}}
    """
    client = client or get_client()
    allowed = [t for t in mode["allowed_tools"] if t in TOOL_SPECS]
    input_list = [{"role": m["role"], "content": m["content"]} for m in messages]
    called, usage = [], {"input_tokens": 0, "output_tokens": 0, "cached_tokens": 0}
    # 모델은 오늘 날짜를 모르므로 매 요청마다 지시문 끝에 붙인다 (날짜가 바뀌므로 DB가 아니라 코드에서 처리)
    today = datetime.now(KST).date()
    instructions = (f"{mode['system_prompt']}\n\n오늘 날짜: {today.isoformat()} (한국 시간). "
                    "학생이 연도 없이 날짜를 말하면 오늘 이후 가장 가까운 날짜로 본다.")

    for _ in range(max_steps):
        kwargs = dict(model=mode["model_name"], instructions=instructions, input=input_list)
        if allowed:
            kwargs["tools"] = [TOOL_SPECS[t] for t in allowed]
        resp = client.responses.create(**kwargs)
        u = getattr(resp, "usage", None)
        if u:
            usage["input_tokens"] += u.input_tokens
            usage["output_tokens"] += u.output_tokens
            usage["cached_tokens"] += getattr(getattr(u, "input_tokens_details", None), "cached_tokens", 0) or 0

        input_list += resp.output  # 모델 응답(도구 호출 포함)을 대화에 이어 붙임
        calls = [item for item in resp.output if item.type == "function_call"]
        if not calls:
            return {"reply": resp.output_text, "tool_calls": called, "usage": usage}

        for call in calls:
            called.append(call.name)
            if call.name not in allowed:
                result = {"error": "이 화면에서는 쓸 수 없는 도구예요."}
            else:
                try:
                    result = TOOL_IMPLS[call.name](**json.loads(call.arguments))
                except Exception as e:  # 도구 오류도 모델에게 알려 다시 시도하게 함
                    log.exception("도구 실행 실패: %s", call.name)
                    result = {"error": f"{type(e).__name__}: {e}"}
            input_list.append({
                "type": "function_call_output",
                "call_id": call.call_id,
                "output": json.dumps(_compact(result), ensure_ascii=False, default=str, separators=(",", ":")),
            })

    return {"reply": "처리가 길어졌어요. 질문을 조금 나눠서 다시 보내 주세요.", "tool_calls": called, "usage": usage}
