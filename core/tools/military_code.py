"""find_military_code: 포털 예비군신고 드롭박스 코드를 DB에서 찾는다 (FR-RG-01·02)."""
from core.config import SCHOOL_CODE
from core.db import get_conn

SPEC = {
    "type": "function",
    "name": "find_military_code",
    "description": (
        "충남대 포털 예비군신고 화면의 드롭박스에서 군별·계급·역종·전역구분·주특기·병과 코드를 찾는다. "
        "서식에는 반드시 이 결과의 code와 label만 쓴다. 후보가 여러 개면 학생에게 고르게 한다."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "code_type": {
                "type": "string",
                "enum": ["BRANCH", "RANK", "RESERVE_TYPE", "DISCHARGE_TYPE", "MOS", "CORPS"],
                "description": "BRANCH=군별, RANK=계급, RESERVE_TYPE=역종, DISCHARGE_TYPE=전역구분, MOS=주특기, CORPS=병과",
            },
            "query": {"type": "string", "description": "학생이 말한 표현 (예: 항공기 정비, 병장, 만기)"},
            "service": {"type": ["string", "null"], "enum": ["육군", "해군", "공군", None],
                        "description": "주특기·병과·군별을 찾을 때의 군. 모르면 null"},
            "rank_group": {"type": ["string", "null"], "enum": ["병사", "부사관", "장교", None],
                           "description": "주특기를 찾을 때의 신분 (이병~병장=병사, 하사~준위=부사관, 소위 이상=장교). 모르면 null"},
        },
        "required": ["code_type", "query", "service", "rank_group"],
        "additionalProperties": False,
    },
    "strict": True,
}

_SQL = """
SELECT p.code, p.label, p.service, p.rank_group, p.linked_corps, p.mos_number,
       GREATEST(similarity(p.label, %(q)s), COALESCE(MAX(similarity(a.alias, %(q)s)), 0)) AS score
FROM portal_code p
JOIN school s ON s.school_id = p.school_id AND s.school_code = %(school)s
LEFT JOIN portal_code_alias a ON a.code_id = p.code_id
WHERE p.code_type = %(t)s AND p.is_active
  AND (%(s)s::text IS NULL OR p.service IS NULL OR p.service = %(s)s)          -- 계급(RANK)처럼 군 칸이 빈 코드는 거르지 않음
  AND (%(r)s::text IS NULL OR p.rank_group IS NULL OR p.rank_group = %(r)s)     -- 병과(CORPS)처럼 신분 칸이 빈 코드는 거르지 않음
GROUP BY p.code_id
ORDER BY score DESC, p.sort_order
LIMIT %(limit)s
"""


def find_military_code(code_type: str, query: str, service: str | None = None,
                       rank_group: str | None = None, limit: int = 5) -> dict:
    # 선택지가 적은 항목(역종·전역구분 등)은 전부 돌려줘서 모델이 고르게 한다
    if code_type in ("RESERVE_TYPE", "DISCHARGE_TYPE", "BRANCH", "RANK"):
        limit = 20
    with get_conn() as conn:
        rows = conn.execute(_SQL, {"t": code_type, "q": query, "s": service, "r": rank_group,
                                   "school": SCHOOL_CODE, "limit": limit}).fetchall()
    candidates = [{**r, "score": round(float(r["score"]), 2)} for r in rows]
    result = {"code_type": code_type, "candidates": candidates,
              "note": "score가 비슷하면 학생에게 후보를 보여 주고 고르게 할 것"}
    exact = [c for c in candidates if c["score"] >= 0.99]
    if len(exact) == 1:  # 학생이 선택지 이름을 정확히 말함 → 되묻지 않고 그대로 쓴다
        result["exact"] = exact[0]["label"]
        result["note"] = "exact와 정확히 일치하는 선택지가 있으니 다시 고르게 하지 말고 그대로 쓸 것"
    elif not candidates:
        result["note"] = "찾지 못함. service·rank_group을 null로 두고 다시 찾거나 학생에게 정확한 이름을 물을 것"
    return result
