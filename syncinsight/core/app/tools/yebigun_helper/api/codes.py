"""서식 화면용 조회 API: 드롭박스 선택지, 서식 항목 정의."""
from typing import Literal

from fastapi import APIRouter, HTTPException

from ..config import SCHOOL_CODE
from ..db import get_conn

router = APIRouter(tags=["codes"])

CodeType = Literal["BRANCH", "RANK", "RESERVE_TYPE", "DISCHARGE_TYPE", "MOS", "CORPS"]


@router.get("/codes/{code_type}")
def list_codes(code_type: CodeType, service: str | None = None, rank_group: str | None = None):
    """예: /tools/yebigun-helper/codes/MOS?service=공군&rank_group=병사"""
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT p.code, p.label, p.service, p.rank_group, p.sub_label, p.linked_corps
               FROM portal_code p JOIN school s ON s.school_id = p.school_id AND s.school_code = %s
               WHERE p.code_type = %s AND p.is_active
                 AND (%s::text IS NULL OR p.service = %s)
                 AND (%s::text IS NULL OR p.rank_group = %s)
               ORDER BY p.sort_order""",
            (SCHOOL_CODE, code_type, service, service, rank_group, rank_group),
        ).fetchall()
    return {"code_type": code_type, "items": rows}


@router.get("/forms/{form_code}/fields")
def form_fields(form_code: str):
    """예: /tools/yebigun-helper/forms/PORTAL_REPORT/fields  (서식 입력 화면을 그릴 때 사용)"""
    with get_conn() as conn:
        form = conn.execute(
            """SELECT form_id, form_code, name, status, legal_basis, template_file
               FROM form_template WHERE form_code = %s ORDER BY version DESC LIMIT 1""",
            (form_code,),
        ).fetchone()
        if form is None:
            raise HTTPException(status_code=404, detail=f"없는 서식: {form_code}")
        fields = conn.execute(
            """SELECT field_key, label, input_type, code_type, depends_on, required, format_regex,
                      value_source, default_value, pii_level, help_text
               FROM form_field WHERE form_id = %s ORDER BY sort_order""",
            (form["form_id"],),
        ).fetchall()
    return {**form, "fields": fields}
