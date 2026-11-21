"""연기신청서 화면용 조회 API (FR-DF-01·02).

- GET /tools/yebigun-helper/training-types : 훈련 종류와 신청처·마감 기준
- GET /tools/yebigun-helper/defer-reasons  : 연기 사유 12종과 인정 기준·필요 증빙 (check_defer_reason과 같은 내용)
- GET /tools/yebigun-helper/deadline       : 훈련일로 연기 신청 마감일 계산 (calc_deadline과 같은 내용)
개인정보는 받지 않는다.
"""
from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from ..db import get_conn
from ..tools.deadline import calc_deadline
from ..tools.defer_reason import check_defer_reason

router = APIRouter(tags=["defer"])

TrainingType = Literal["BASIC", "MOBIL_3214"]


@router.get("/training-types")
def training_types():
    """예: [{"training_type": "BASIC", "name": "학교 기본훈련(…)", "handler_org": "…", "deadline_days": 3, …}]"""
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT training_type, name, handler_org, apply_channel, deadline_days, late_rule, source_ref
               FROM training_type ORDER BY training_type"""
        ).fetchall()
    return {"items": rows}


@router.get("/defer-reasons")
def defer_reasons():
    """사유마다 criteria·limit·time_window·required·one_of·optional·not_accepted·needs_* 를 돌려준다."""
    with get_conn() as conn:
        codes = conn.execute("SELECT reason_code FROM defer_reason ORDER BY sort_order, reason_id").fetchall()
    return {"items": [{"reason_code": r["reason_code"], **check_defer_reason(r["reason_code"])} for r in codes]}


@router.get("/deadline")
def deadline(training_type: TrainingType, training_date: date = Query(..., description="훈련일 YYYY-MM-DD")):
    """예: /tools/yebigun-helper/deadline?training_type=BASIC&training_date=2026-12-03"""
    result = calc_deadline(training_type, training_date.isoformat())
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result
