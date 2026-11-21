"""훈련 일정 조회 API (FR-SC-01~03). lookup_schedule 도구와 같은 내용을 화면에 준다.

- GET /tools/yebigun-helper/schedule              : 학과(와 연도)로 훈련 일정 조회
- GET /tools/yebigun-helper/schedule/departments  : 학과 선택 목록 (일정이 있는 학과만)
개인정보는 받지 않는다.
"""
from fastapi import APIRouter, Query

from ..tools.schedule import list_departments, lookup_schedule

router = APIRouter(tags=["schedule"])


@router.get("/schedule")
def schedule(department: str = Query(..., min_length=1, max_length=50, description="학과 이름 (오타·줄임말 가능)"),
             year: int | None = Query(None, ge=2020, le=2100, description="연도. 없으면 올해"),
             graduate: bool | None = Query(None, description="대학원생이면 true, 학부생이면 false")):
    """예: /tools/yebigun-helper/schedule?department=컴퓨터융합학부&year=2026"""
    return lookup_schedule(department, year, graduate)


@router.get("/schedule/departments")
def departments(year: int | None = Query(None, ge=2020, le=2100)):
    """예: /tools/yebigun-helper/schedule/departments?year=2026 → {"items": [{"name", "college", "for", "years"}]}"""
    return {"items": list_departments(year)}
