"""에이전트를 터미널에서 대화로 시험한다 (OpenAI 크레딧 사용).

실행: python scripts/try_agent.py PORTAL_REPORT
모드: GUIDE, PORTAL_REPORT, DEFER, PERSONAL_STATEMENT, VERIFY   (종료: 빈 줄 입력)
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.agent import run_agent
from core.db import get_agent_mode

mode = get_agent_mode(sys.argv[1] if len(sys.argv) > 1 else "PORTAL_REPORT")
print(f"[{mode['name']}] 모델: {mode['model_name']} / 도구: {', '.join(mode['allowed_tools'])}")
history = []
while True:
    text = input("\n학생> ").strip()
    if not text:
        break
    history.append({"role": "user", "content": text})
    result = run_agent(mode, history)
    history.append({"role": "assistant", "content": result["reply"]})
    print(f"도우미> {result['reply']}")
    print(f"   (도구: {result['tool_calls'] or '없음'}, 토큰: {result['usage']})")
