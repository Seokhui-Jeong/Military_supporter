"""LLM 없이 도구 함수만 실행해 DB 연결과 결과를 확인한다.  실행: python scripts/try_tools.py"""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.tools.deadline import calc_deadline
from core.tools.defer_reason import check_defer_reason
from core.tools.military_code import find_military_code


def show(title, data):
    print(f"\n=== {title} ===")
    print(json.dumps(data, ensure_ascii=False, indent=2, default=str))


show("주특기 찾기: 공군 병사 '항공기 정비'", find_military_code("MOS", "항공기 정비", "공군", "병사"))
show("계급 찾기: '병장'", find_military_code("RANK", "병장"))
show("연기 마감: 학교 기본훈련 2026-03-24", calc_deadline("BASIC", "2026-03-24"))
show("연기 사유: 자격·면허시험", check_defer_reason("CERT_EXAM"))
