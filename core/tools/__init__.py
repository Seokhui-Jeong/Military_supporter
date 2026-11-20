"""도구 등록부. 새 도구를 만들면 여기에 SPEC과 함수를 추가한다.

agent_mode.allowed_tools에는 여기 있는 이름만 쓴다 (tests/test_agent_mode.py가 검사).
서식 PDF 출력과 업로드한 서식 읽기는 개인정보가 서버로 가지 않도록 브라우저에서 처리하므로
fill_form_pdf·extract_form_text 도구는 만들지 않는다 (docs/API.md 「서식 PDF」).
"""
from core.tools import deadline, defer_reason, military_code, schedule, search_guide, validate_form

TOOL_SPECS = {
    "find_military_code": military_code.SPEC,
    "calc_deadline": deadline.SPEC,
    "check_defer_reason": defer_reason.SPEC,
    "search_guide": search_guide.SPEC,
    "validate_form": validate_form.SPEC,
    "lookup_schedule": schedule.SPEC,
}

TOOL_IMPLS = {
    "find_military_code": military_code.find_military_code,
    "calc_deadline": deadline.calc_deadline,
    "check_defer_reason": defer_reason.check_defer_reason,
    "search_guide": search_guide.search_guide,
    "validate_form": validate_form.validate_form,
    "lookup_schedule": schedule.lookup_schedule,
}
