"""OpenAI 연결 테스트.  실행: python scripts/hello_openai.py"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core import config  # noqa: F401  (.env 로드)
from openai import OpenAI

client = OpenAI()
r = client.responses.create(model="gpt-6-luna", input="학생예비군 기본훈련은 몇 시간이야? 한 문장으로 답해줘.")
print("답:", r.output_text)
print("토큰:", r.usage)
