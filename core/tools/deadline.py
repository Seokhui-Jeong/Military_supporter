"""calc_deadline: 훈련 유형과 훈련일로 연기 신청 마감일을 계산한다 (FR-DF-02)."""
from datetime import date, timedelta
from core.db import get_conn

SPEC = {
    "type": "function",
    "name": "calc_deadline",
    "description": "예비군 훈련 연기 신청 마감일, 남은 일수, 신청처를 계산한다. 날짜 계산은 반드시 이 도구로 한다.",
    "parameters": {
        "type": "object",
        "properties": {
            "training_type": {"type": "string", "enum": ["BASIC", "MOBIL_3214"],
                              "description": "BASIC=학교 기본훈련, MOBIL_3214=3214 동원보충대대 훈련"},
            "training_date": {"type": "string", "description": "훈련일 YYYY-MM-DD"},
        },
        "required": ["training_type", "training_date"],
        "additionalProperties": False,
    },
    "strict": True,
}


def calc_deadline(training_type: str, training_date: str, today: date | None = None) -> dict:
    today = today or date.today()
    train = date.fromisoformat(training_date)
    with get_conn() as conn:
        t = conn.execute("SELECT * FROM training_type WHERE training_type = %s", (training_type,)).fetchone()
    if t is None:
        return {"error": f"알 수 없는 훈련 유형: {training_type}"}
    deadline = train - timedelta(days=t["deadline_days"])
    days_left = (deadline - today).days
    return {
        "training_type": t["name"], "training_date": train.isoformat(),
        "deadline": deadline.isoformat(), "days_left": days_left, "is_late": days_left < 0,
        "handler_org": t["handler_org"], "apply_channel": t["apply_channel"],
        "late_rule": t["late_rule"] if days_left < 0 else None, "source": t["source_ref"],
    }
