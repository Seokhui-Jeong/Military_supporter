"""check_defer_reason: 연기 사유별 인정 기준과 필요한 증빙을 DB에서 가져온다 (FR-DF-01)."""
from core.db import get_conn

REASON_CODES = ["ILLNESS", "FAMILY_CRITICAL", "FAMILY_DEATH", "DISASTER", "OVERSEAS", "ENTRANCE_EXAM",
                "CERT_EXAM", "EMPLOYMENT_EXAM", "CLASS_ATTEND", "COMPETITION", "WEDDING", "OTHER"]

SPEC = {
    "type": "function",
    "name": "check_defer_reason",
    "description": (
        "연기 사유 코드의 인정 기준, 횟수 제한, 필요한 증빙(필수/택1/선택), 인정되지 않는 서류를 돌려준다. "
        "ILLNESS=질병·입원, FAMILY_CRITICAL=직계존비속 위독, FAMILY_DEATH=직계존비속 사망, DISASTER=천재지변, "
        "OVERSEAS=출국, ENTRANCE_EXAM=수능·편입학 시험, CERT_EXAM=자격·면허시험, EMPLOYMENT_EXAM=채용·승진시험, "
        "CLASS_ATTEND=대학 출석수업·시험, COMPETITION=대회 참가, WEDDING=본인 결혼 등 경조사, OTHER=기타 부득이한 사유"
    ),
    "parameters": {
        "type": "object",
        "properties": {"reason_code": {"type": "string", "enum": REASON_CODES}},
        "required": ["reason_code"],
        "additionalProperties": False,
    },
    "strict": True,
}


def check_defer_reason(reason_code: str) -> dict:
    with get_conn() as conn:
        r = conn.execute("SELECT * FROM defer_reason WHERE reason_code = %s", (reason_code,)).fetchone()
        if r is None:
            return {"error": f"알 수 없는 사유 코드: {reason_code}"}
        ev = conn.execute(
            """SELECT e.name, re.requirement, re.one_of_group, re.note
               FROM defer_reason_evidence re JOIN evidence_doc e USING (evidence_id)
               WHERE re.reason_id = %s ORDER BY re.requirement, re.one_of_group NULLS LAST, e.name""",
            (r["reason_id"],),
        ).fetchall()
    group = lambda req: [{"name": e["name"], "note": e["note"], "group": e["one_of_group"]} for e in ev if e["requirement"] == req]
    return {
        "reason": r["name"], "criteria": r["criteria"], "limit": r["limit_note"], "time_window": r["time_window"],
        "required": group("REQUIRED"), "one_of": group("ONE_OF"), "optional": group("OPTIONAL"),
        "not_accepted": group("NOT_ACCEPTED"),
        "needs_personal_statement": r["needs_personal_statement"],
        "needs_confirmation_form": r["needs_confirmation_form"],
        "verified": r["verified"], "source": r["source_ref"],
    }
