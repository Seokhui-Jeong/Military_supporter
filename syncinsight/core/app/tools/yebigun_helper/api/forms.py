"""POST /tools/yebigun-helper/forms/{form_code}/validate : 서식 입력값 검증 (FR-VF-02~07).

입력값은 개인정보이므로 저장하거나 로그에 남기지 않는다. 검사 규칙은 DB validation_rule에 있다.
"""
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..tools.validate_form import validate

router = APIRouter(tags=["forms"])

FormCode = Literal["PORTAL_REPORT", "PERSONAL_STATEMENT", "DEFER_APPLICATION", "REASON_CONFIRMATION"]
Value = Annotated[str, Field(max_length=4000)]


class ValidateRequest(BaseModel):
    values: dict[str, Value | None] = Field(default_factory=dict, description="{field_key: 값}. 날짜는 YYYY-MM-DD")


@router.post("/forms/{form_code}/validate")
def validate_form_api(form_code: FormCode, req: ValidateRequest):
    """예: /tools/yebigun-helper/forms/PORTAL_REPORT/validate  {"values": {"branch": "AML110.30", "rank": "병장", ...}}"""
    return validate(form_code, req.values)
