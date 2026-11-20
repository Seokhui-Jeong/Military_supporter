"""find_military_code: 포털 예비군신고 드롭박스 코드를 DB에서 찾는다 (FR-RG-01·02)."""
import re

from core.config import SCHOOL_CODE
from core.db import get_conn

SPEC = {
    "type": "function",
    "name": "find_military_code",
    "description": (
        "충남대 포털 예비군신고 화면의 드롭박스에서 군별·계급·역종·전역구분·주특기·병과 코드를 찾는다. "
        "서식에는 반드시 이 결과의 code와 label만 쓴다. exact가 true인 후보는 학생이 말한 이름과 같으므로 확정하고, "
        "그 밖에 후보가 여러 개면 학생에게 고르게 한다. 주특기 후보의 portal_corps는 연결 병과를 포털 병과 목록에서 찾은 결과다."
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
                           "description": "주특기(MOS)를 찾을 때만 쓰는 신분 (이병~병장=병사, 하사~준위=부사관, 소위 이상=장교). 다른 항목은 null"},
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


# 주특기의 연결 병과(linked_corps)를 포털 병과 목록에서 찾는다: 이름이 같거나 별칭(db/04)이 같은 것
_CORPS_SQL = """
SELECT DISTINCT ON (p.service) p.code, p.label, p.service
FROM portal_code p
JOIN school s ON s.school_id = p.school_id AND s.school_code = %(school)s
LEFT JOIN portal_code_alias a ON a.code_id = p.code_id
WHERE p.code_type = 'CORPS' AND p.is_active
  AND (p.label = %(name)s OR a.alias = %(name)s)
  AND (%(s)s::text IS NULL OR p.service = %(s)s)
ORDER BY p.service, (p.label = %(name)s) DESC, p.sort_order
"""


def _norm(text: str) -> str:
    return "".join((text or "").split())


def _is_exact(label: str, q: str) -> bool:
    """학생이 말한 이름이 선택지와 같은지. 육군 주특기는 「(1111) 소총」처럼 번호가 붙어 있어 번호만·이름만도 같다고 본다."""
    lab = _norm(label)
    m = re.match(r"^\((\d+)\)(.+)$", lab)
    return q in ({lab, m.group(1), m.group(2)} if m else {lab})


def find_military_code(code_type: str, query: str, service: str | None = None,
                       rank_group: str | None = None, limit: int = 5) -> dict:
    # 신분(rank_group)은 주특기에만 있는 값이다. 병과·계급 등은 신분 칸이 비어 있어 SQL에서도 거르지 않지만(#14),
    # 다른 항목의 비슷한 이름이 섞이지 않게 주특기가 아니면 아예 쓰지 않는다 (평가 RPT-09·10)
    if code_type != "MOS":
        rank_group = None
    # 선택지가 적은 항목(역종·전역구분 등)은 전부 돌려줘서 모델이 고르게 한다
    if code_type in ("RESERVE_TYPE", "DISCHARGE_TYPE", "BRANCH", "RANK"):
        limit = 20
    q = _norm(query)
    with get_conn() as conn:
        rows = conn.execute(_SQL, {"t": code_type, "q": query, "s": service, "r": rank_group,
                                   "school": SCHOOL_CODE, "limit": limit}).fetchall()
        candidates = []
        for r in rows:
            c = {**r, "score": round(float(r["score"]), 2), "exact": False}
            if code_type == "MOS" and r["linked_corps"]:
                corps = conn.execute(_CORPS_SQL, {"name": r["linked_corps"], "s": r["service"],
                                                  "school": SCHOOL_CODE}).fetchone()
                c["portal_corps"] = dict(corps) if corps else None
            candidates.append(c)

    result = {"code_type": code_type, "candidates": candidates,
              "note": "score가 비슷하면 학생에게 후보를 보여 주고 고르게 할 것"}
    # 학생이 선택지 이름(또는 별칭)을 정확히 말했고 그런 후보가 하나뿐이면 되묻지 않고 그대로 쓴다
    exact = [c for c in candidates if c["score"] >= 0.99 or _is_exact(c["label"], q)]
    if len(exact) == 1:
        exact[0]["exact"] = True
        candidates.sort(key=lambda c: not c["exact"])   # 정확히 같은 후보를 맨 앞으로
        result["exact"] = exact[0]["label"]
        result["note"] = "exact와 정확히 일치하는 선택지가 있으니 다시 고르게 하지 말고 그대로 쓸 것"
    elif not candidates:
        result["note"] = "찾지 못함. service·rank_group을 null로 두고 다시 찾거나 학생에게 정확한 이름을 물을 것"
    return result
