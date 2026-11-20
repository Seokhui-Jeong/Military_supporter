"""lookup_schedule: 학과(와 연도)로 학생예비군 훈련 일정을 찾는다 (FR-SC-01~03, FR-GD).

데이터: db/08_seed_schedule.sql (공지 일정표를 사람이 검토한 것, review_status = CONFIRMED만 사용)
- 학과 이름은 오타·띄어쓰기·줄임(「국문과」, 「메카트로닉스」)으로 들어와도 찾는다. 후보가 여럿이면 고르게 한다.
- 그 해 학과 일정 + 학과 구분 없는 일정(2차·3차 등) + 3214 동원훈련 날짜를 함께 돌려준다.
- 그 해 공지가 없으면 가장 최근 연도 일정을 참고용으로 돌려준다.
"""
import difflib
import re
from datetime import date, datetime, timedelta, timezone

from core.config import SCHOOL_CODE
from core.db import get_conn

KST = timezone(timedelta(hours=9))
WEEKDAYS = "월화수목금토일"
NOTES = [
    "해당 학과 일정에만 참석할 수 있다. 그날 참석이 어려우면 연기 신청(훈련 3일 전까지 예비군홈페이지) 또는 전국단위훈련을 신청한다.",
    "훈련 시간은 09:00~18:00이며 09:00 이후에는 입소할 수 없다.",
    "실제 소집 일정은 전자통지서·문자로 받은 내용이 우선이다.",
]

SPEC = {
    "type": "function",
    "name": "lookup_schedule",
    "description": (
        "충남대 학생예비군 훈련 일정을 학과로 찾는다. 학과 이름은 학생이 말한 그대로 넣는다(오타·줄임말 가능). "
        "결과의 sessions는 그 학과 일정, common_sessions는 학과 구분 없는 2차·3차 등, mobilization_3214는 3214 지정자 전용이다. "
        "ambiguous면 candidates를 보여 주고 학생이 고르게 한다. 답에는 notice(공지 이름)를 근거로 붙인다."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "department": {"type": "string", "description": "학과 이름 (예: 컴퓨터융합학부, 국문과, 메카트로닉스)"},
            "year": {"type": ["integer", "null"], "description": "연도. 모르면 null (올해)"},
            "graduate": {"type": ["boolean", "null"],
                         "description": "대학원생이면 true, 학부생이면 false, 모르면 null"},
        },
        "required": ["department", "year", "graduate"],
        "additionalProperties": False,
    },
    "strict": True,
}


# ---------------------------------------------------------------------------------------------
def _norm(s: str) -> str:
    return re.sub(r"[\s·‧ㆍ]", "", s or "").lower()


def _stem(s: str) -> str:
    return re.sub(r"(학과|학부|과|전공)$", "", _norm(re.sub(r"\(.*?\)", "", s)))


def _score(query: str, name: str) -> float:
    nq, nn = _norm(query), _norm(name)
    if not nq:
        return 0.0
    if nq == nn:
        return 1.0
    sq, sn = _stem(query), _stem(name)
    if sq and sq == sn:  # 「국어국문학과」=「국어국문학」. 「지질」처럼 꼬리가 없는 말은 다른 학과와 겨루게 조금 낮춘다
        return 0.95 if sq != nq else 0.9
    if len(sq) >= 2 and len(sn) >= 2 and (sq in sn or sn in sq):
        return 0.75 + 0.2 * min(len(sq), len(sn)) / max(len(sq), len(sn))
    return 0.9 * difflib.SequenceMatcher(None, nq, nn).ratio()


def _departments(conn) -> list[dict]:
    rows = conn.execute(
        """SELECT d.dept_id, d.name, d.is_graduate, c.name AS college,
                  COALESCE(array_agg(a.alias) FILTER (WHERE a.alias IS NOT NULL), '{}') AS aliases
           FROM department d JOIN college c USING (college_id)
           JOIN school s ON s.school_id = c.school_id AND s.school_code = %s
           LEFT JOIN department_alias a USING (dept_id)
           WHERE d.is_active
           GROUP BY d.dept_id, c.name""", (SCHOOL_CODE,)).fetchall()
    return rows


def match_departments(conn, query: str, graduate: bool | None = None) -> list[dict]:
    """[{dept_id, name, college, is_graduate, score}] 점수 높은 순."""
    out = []
    for d in _departments(conn):
        if graduate is not None and d["is_graduate"] != graduate:
            continue
        score = max(_score(query, n) for n in [d["name"], *d["aliases"]])
        if score >= 0.6:
            out.append({**{k: d[k] for k in ("dept_id", "name", "college", "is_graduate")}, "score": round(score, 2)})
    return sorted(out, key=lambda x: (-x["score"], x["name"], x["is_graduate"]))


def _session(r: dict, today: date) -> dict:
    d = r["train_date"]
    days = (d - today).days
    item = {
        "date": d.isoformat(), "weekday": WEEKDAYS[d.weekday()], "round": r["round_label"],
        "training_type": r["training_type"],
        "time": f"{r['start_time']:%H:%M}~{r['end_time']:%H:%M}", "place": r["place"],
        "target_note": r["target_note"], "notice": r["notice"],
        "notice_date": r["posted_date"].isoformat() if r["posted_date"] else None,
        "status": "오늘" if days == 0 else ("지남" if days < 0 else "예정"), "days_left": days,
    }
    if "is_graduate" in r:
        item["for"] = "대학원" if r["is_graduate"] else "학부"
        item["department"] = r["dept"]
    return item


_SESSION_COLS = """s.session_id, s.train_date, s.round_label, s.training_type, s.start_time, s.end_time,
                   s.target_note, p.name AS place, n.title AS notice, n.posted_date"""
_SESSION_JOIN = """LEFT JOIN training_place p USING (place_id) LEFT JOIN notice n USING (notice_id)
                   JOIN school sc ON sc.school_id = s.school_id AND sc.school_code = %(school)s"""


def lookup_schedule(department: str, year: int | None = None, graduate: bool | None = None,
                    today: date | None = None) -> dict:
    today = today or datetime.now(KST).date()
    year = year or today.year
    with get_conn() as conn:
        cands = match_departments(conn, department, graduate)
        if not cands:
            names = sorted({d["name"] for d in _departments(conn)},
                           key=lambda n: -difflib.SequenceMatcher(None, _norm(department), _norm(n)).ratio())
            return {"found": False, "query": department, "similar": names[:5],
                    "note": "학과를 찾지 못했다. similar를 보여 주고 정확한 학과 이름을 물을 것"}

        top = cands[0]["score"]
        names = list(dict.fromkeys(c["name"] for c in cands))
        close = [n for n in names if max(c["score"] for c in cands if c["name"] == n) >= top - 0.08]
        if top < 1.0 and len(close) > 1:
            return {"ambiguous": True, "query": department,
                    "candidates": [{"name": c["name"], "college": c["college"],
                                    "for": "대학원" if c["is_graduate"] else "학부"}
                                   for c in cands if c["name"] in close][:8],
                    "note": "후보가 여럿이다. 학생에게 어느 학과인지 물을 것"}

        chosen = [c for c in cands if c["name"] == names[0]]
        ids = [c["dept_id"] for c in chosen]
        params = {"ids": ids, "school": SCHOOL_CODE}
        years = [r["year"] for r in conn.execute(
            f"""SELECT DISTINCT s.year FROM training_session s JOIN training_session_dept sd USING (session_id)
                {_SESSION_JOIN} WHERE sd.dept_id = ANY(%(ids)s) AND s.review_status = 'CONFIRMED' ORDER BY 1""",
            params).fetchall()]
        use_year = year if year in years else (max(years) if years else year)

        sessions = conn.execute(
            f"""SELECT {_SESSION_COLS}, d.name AS dept, d.is_graduate
                FROM training_session s JOIN training_session_dept sd USING (session_id)
                JOIN department d USING (dept_id) {_SESSION_JOIN}
                WHERE sd.dept_id = ANY(%(ids)s) AND s.year = %(year)s AND s.review_status = 'CONFIRMED'
                ORDER BY s.train_date, d.is_graduate""", {**params, "year": use_year}).fetchall()
        others = conn.execute(
            f"""SELECT {_SESSION_COLS} FROM training_session s {_SESSION_JOIN}
                WHERE s.year = %(year)s AND s.review_status = 'CONFIRMED'
                  AND NOT EXISTS (SELECT 1 FROM training_session_dept x WHERE x.session_id = s.session_id)
                ORDER BY s.train_date""", {**params, "year": use_year}).fetchall()

    result = {
        "department": {"name": names[0], "college": chosen[0]["college"],
                       "for": sorted({"대학원" if c["is_graduate"] else "학부" for c in chosen})},
        "year": use_year, "today": today.isoformat(),
        "sessions": [_session(r, today) for r in sessions],
        "common_sessions": [_session(r, today) for r in others if r["training_type"] == "BASIC"],
        "mobilization_3214": [_session(r, today) for r in others if r["training_type"] == "MOBIL_3214"],
        "years_with_data": years, "notes": list(NOTES),   # 복사본: 아래 append가 모듈의 NOTES를 바꾸면 요청마다 문구가 쌓임
    }
    if use_year != year:
        result["requested_year"] = year
        result["no_data_for_requested_year"] = True
        result["notes"] = [f"{year}년 공지에는 이 학과 일정이 아직 없다. 아래는 {use_year}년 일정(참고용)이다.", *NOTES]
    if graduate is None and len(result["department"]["for"]) == 2:
        result["notes"] = ["학부와 대학원 일정이 다를 수 있다. 학생이 어느 쪽인지 확인할 것.", *result["notes"]]
    if result["mobilization_3214"]:
        result["notes"].append("3214 동원훈련은 병무청이 지정한 사람만 해당하며, 지정자는 학과 일정에 참석할 수 없다.")
    return result


def list_departments(year: int | None = None) -> list[dict]:
    """화면의 학과 선택 목록: [{name, college, for, years}]"""
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT d.name, c.name AS college, d.is_graduate, array_agg(DISTINCT s.year ORDER BY s.year) AS years
               FROM department d JOIN college c USING (college_id)
               JOIN school sc ON sc.school_id = c.school_id AND sc.school_code = %s
               JOIN training_session_dept sd USING (dept_id)
               JOIN training_session s ON s.session_id = sd.session_id AND s.review_status = 'CONFIRMED'
               WHERE d.is_active
               GROUP BY d.dept_id, c.name
               ORDER BY c.name, d.name, d.is_graduate""", (SCHOOL_CODE,)).fetchall()
    return [{"name": r["name"], "college": r["college"], "for": "대학원" if r["is_graduate"] else "학부",
             "years": r["years"]} for r in rows if year is None or year in r["years"]]
