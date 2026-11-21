"""validate_form: 서식 입력값을 DB의 검증 규칙(validation_rule)으로 검사한다 (FR-VF-02~07).

규칙(무엇을 검사할지, 오류/경고, 문구)은 DB에 있고, 이 파일은 check_type별 '실행 방법'만 안다.
- 에이전트 도구(validate_form): 군번 같은 민감정보(SENSITIVE)는 대화로 받지 않으므로 필수 검사에서 건너뛴다.
- API(POST /tools/yebigun-helper/forms/{form_code}/validate): validate()를 직접 불러 전체를 검사한다.
입력값은 개인정보이므로 로그에 남기지 않고, 결과에도 값 대신 항목 이름만 담는다.
"""
import logging
import re
from datetime import date, datetime, timedelta, timezone

from ..config import SCHOOL_CODE
from ..db import get_conn

log = logging.getLogger(__name__)
KST = timezone(timedelta(hours=9))
FORM_CODES = ["PORTAL_REPORT", "PERSONAL_STATEMENT", "DEFER_APPLICATION", "REASON_CONFIRMATION"]
NOTE = "자동 검사는 참고용이며, 통과해도 신고·연기 승인이 보장되지 않습니다."

SPEC = {
    "type": "function",
    "name": "validate_form",
    "description": (
        "서식 입력값을 검증 규칙으로 검사해 errors(고쳐야 함)·warnings(확인 권장)를 돌려준다. 값을 다 모은 뒤 호출한다. "
        "선택형 항목에는 find_military_code 결과의 code나 label을 넣고, 날짜는 YYYY-MM-DD로 넣는다. "
        "군번 등 민감정보는 넣지 않는다(검사에서 건너뜀). needs_ai_check가 있으면 그 항목을 직접 읽고 판단해 알려 준다. "
        "unknown_fields가 있으면 field_keys를 보고 키를 고쳐 다시 호출한다."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "form_code": {"type": "string", "enum": FORM_CODES},
            "values": {
                "type": "array",
                "description": "입력값 목록. field_key는 서식 항목 키(예: branch, rank, mos, enlist_date) 또는 항목 이름(예: 군별)",
                "items": {
                    "type": "object",
                    "properties": {"field_key": {"type": "string"}, "value": {"type": "string"}},
                    "required": ["field_key", "value"],
                    "additionalProperties": False,
                },
            },
        },
        "required": ["form_code", "values"],
        "additionalProperties": False,
    },
    "strict": True,
}


def validate_form(form_code: str, values: list[dict]) -> dict:
    """에이전트 도구용: [{field_key, value}] 목록을 받아 민감정보 항목은 건너뛰고 검사한다."""
    return validate(form_code, {v["field_key"]: v["value"] for v in values}, skip_sensitive=True)


# ---------------------------------------------------------------------------------------------
def _norm(s: str) -> str:
    return re.sub(r"\s+", "", s or "")


def _parse_date(s: str | None) -> date | None:
    try:
        return date.fromisoformat(s) if s else None
    except ValueError:
        return None


def _evidence_matches(att: str, ev_name: str, strict_keywords: bool = False) -> bool:
    """학생이 적은 첨부 서류 이름이 DB의 증빙 이름과 같은 서류인지 느슨하게 비교한다."""
    a, e = _norm(att), _norm(ev_name)
    base = _norm(re.sub(r"\(.*?\)", "", ev_name))  # 괄호 설명을 뺀 이름
    if a in (e, base):
        return True
    if strict_keywords:
        # 인정 안 되는 서류는 좁게 본다: 이름 전체가 들어 있거나 괄호 속 예시(운전면허·한국사 등)가 있을 때만.
        # (「수험표」만 적었다고 「상시 검정 시험 수험표」로 보지 않는다)
        if len(base) >= 3 and base in a:
            return True
        for inside in re.findall(r"\((.*?)\)", ev_name):
            if any(k and _norm(k) in a for k in inside.split("·")):
                return True
        return False
    return len(a) >= 3 and (a in e or e in a or (len(base) >= 3 and base in a))


def _when_matches(ctx: "_Ctx", when: dict | None, vals: dict) -> bool:
    """규칙의 params.when 조건 {field_key: 값 또는 [값...]} 이 입력값과 모두 맞는지. 조건이 없으면 True.
    훈련 종류·연기 사유는 코드(MOBIL_3214)나 이름(3214 동원보충대대 훈련) 어느 쪽으로 와도 코드로 비교한다."""
    for key, want in (when or {}).items():
        value = vals.get(key)
        if value is None:
            return False
        if key == "training_type":
            row = ctx.training_type(value)
            value = row["training_type"] if row else value
        elif key == "reason_code":
            row = ctx.defer_reason(value)
            value = row["reason_code"] if row else value
        if value not in (want if isinstance(want, list) else [want]):
            return False
    return True


class _Ctx:
    """한 번의 검사에 필요한 서식·규칙·코드표를 모아 둔다."""

    def __init__(self, conn, form_code: str):
        self.conn = conn
        self.form = conn.execute(
            "SELECT form_id, form_code, name, status FROM form_template WHERE form_code = %s ORDER BY version DESC LIMIT 1",
            (form_code,),
        ).fetchone()
        if self.form is None:
            return
        fid = self.form["form_id"]
        self.fields = conn.execute(
            """SELECT field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level
               FROM form_field WHERE form_id = %s ORDER BY sort_order""", (fid,)).fetchall()
        self.rules = conn.execute(
            """SELECT rule_code, check_type, target_fields, params, severity, message, fix_hint
               FROM validation_rule WHERE is_active AND (form_id = %s OR form_id IS NULL) ORDER BY rule_id""",
            (fid,)).fetchall()
        self.by_key = {f["field_key"]: f for f in self.fields}
        self._codes = None

    def label(self, key: str) -> str:
        return self.by_key[key]["label"] if key in self.by_key else key

    # 선택형 값 찾기 -------------------------------------------------------------------------
    def portal_matches(self, code_type: str, value: str) -> list[dict]:
        if self._codes is None:
            self._codes = self.conn.execute(
                """SELECT p.code_type, p.code, p.label, p.service, p.rank_group
                   FROM portal_code p JOIN school s ON s.school_id = p.school_id AND s.school_code = %s
                   WHERE p.is_active""", (SCHOOL_CODE,)).fetchall()
        hits = [c for c in self._codes if c["code_type"] == code_type and c["code"] == value]
        return hits or [c for c in self._codes if c["code_type"] == code_type and _norm(c["label"]) == _norm(value)]

    def training_type(self, value: str) -> dict | None:
        return self.conn.execute("SELECT * FROM training_type WHERE training_type = %s OR name = %s",
                                 (value, value)).fetchone()

    def defer_reason(self, value: str) -> dict | None:
        return self.conn.execute("SELECT * FROM defer_reason WHERE reason_code = %s OR name = %s",
                                 (value, value)).fetchone()

    def select_is_valid(self, field: dict, value: str) -> bool:
        if field["code_type"]:
            return bool(self.portal_matches(field["code_type"], value))
        # 포털 코드가 아닌 선택형 항목 (연기원서)
        if field["field_key"] == "training_type":
            return self.training_type(value) is not None
        if field["field_key"] == "reason_code":
            return self.defer_reason(value) is not None
        return True


# ---------------------------------------------------------------------------------------------
def validate(form_code: str, values: dict, *, skip_sensitive: bool = False, today: date | None = None) -> dict:
    """values: {field_key 또는 항목 이름: 값}. 돌려주는 값은 모듈 설명 참고."""
    today = today or datetime.now(KST).date()
    with get_conn() as conn:
        ctx = _Ctx(conn, form_code)
        if ctx.form is None:
            return {"error": f"알 수 없는 서식: {form_code}", "form_codes": FORM_CODES}
        return _run(ctx, values, skip_sensitive, today)


def _run(ctx: _Ctx, values: dict, skip_sensitive: bool, today: date) -> dict:
    by_label = {_norm(f["label"]): f["field_key"] for f in ctx.fields}
    vals, unknown, auto_filled, skipped = {}, [], [], []
    for k, v in values.items():
        key = k if k in ctx.by_key else by_label.get(_norm(k))
        if key is None:
            unknown.append(k)
            continue
        v = "" if v is None else str(v).strip()
        if v:
            vals[key] = v
    for f in ctx.fields:  # 오늘 날짜·학교 고정값은 비어 있으면 채운다
        k = f["field_key"]
        if k not in vals and f["value_source"] == "TODAY":
            vals[k] = today.isoformat(); auto_filled.append(f["label"])
        elif k not in vals and f["value_source"] == "SCHOOL_CONST" and f["default_value"]:
            vals[k] = f["default_value"]; auto_filled.append(f["label"])

    errors, warnings, ai_checks = [], [], []

    def add(rule, keys, detail=None, **extra):
        item = {"rule_code": rule["rule_code"], "fields": keys, "labels": [ctx.label(k) for k in keys],
                "message": rule["message"] + (f" ({detail})" if detail else ""), "fix_hint": rule["fix_hint"], **extra}
        (errors if rule["severity"] == "ERROR" else warnings).append(item)

    def d(key):
        return _parse_date(vals.get(key))

    for rule in ctx.rules:
        t, targets, params = rule["check_type"], list(rule["target_fields"]), rule["params"] or {}

        if t == "REQUIRED":
            if not _when_matches(ctx, params.get("when"), vals):
                continue  # 조건부 필수: 조건(예: 훈련 종류가 3214)이 맞을 때만 검사
            fields = [f for f in ctx.fields if f["required"]] if targets == ["*"] else \
                     [ctx.by_key[k] for k in targets if k in ctx.by_key]
            missing = []
            for f in fields:
                if f["field_key"] in vals:
                    continue
                # 에이전트(대화)에서는 민감정보와 skip_in_chat 규칙의 항목(화면에서 입력하는 개인정보)은 묻지 않는다
                if skip_sensitive and (f["pii_level"] == "SENSITIVE" or params.get("skip_in_chat")):
                    skipped.append(f["label"])
                    continue
                missing.append(f["field_key"])
            if params.get("when") and missing:  # 조건부 필수는 빈 칸을 한 줄로 묶는다 (labels에 성명·주소 등이 같이 담김)
                add(rule, missing)
            else:
                for k in missing:
                    add(rule, [k])

        elif t == "FORMAT" and targets == ["*"]:
            for f in ctx.fields:
                k, v = f["field_key"], vals.get(f["field_key"])
                if v is None:
                    continue
                if f["format_regex"] and not re.fullmatch(f["format_regex"], v):
                    add(rule, [k])
                elif f["input_type"] == "DATE" and _parse_date(v) is None:
                    add(rule, [k], "없는 날짜")
                elif f["input_type"] == "SELECT" and not ctx.select_is_valid(f, v):
                    add(rule, [k], "선택지에 없는 값")

        elif t == "FORMAT" and params.get("rule") == "mos_matches_branch_rank":
            mos, branch, rank = (vals.get(k) for k in ("mos", "branch", "rank"))
            if not (mos and branch and rank):
                continue
            mos_c = ctx.portal_matches("MOS", mos)
            br_c, rk_c = ctx.portal_matches("BRANCH", branch), ctx.portal_matches("RANK", rank)
            if not (mos_c and br_c and rk_c):
                continue  # 선택지에 없는 값은 위 FORMAT 규칙이 이미 잡음
            service, group = br_c[0]["service"], rk_c[0]["rank_group"]
            if not any(c["service"] == service and c["rank_group"] == group for c in mos_c):
                add(rule, ["mos", "branch", "rank"], f"{service} {group} 주특기 목록에 없음")

        elif t == "DATE_LOGIC" and params.get("from") == "defer_reason.time_window":
            _check_time_window(ctx, rule, vals, d, add)

        elif t == "DATE_LOGIC":
            r = params.get("rule")
            if r in ("a_before_b", "a_not_before_b"):
                a, b = d(targets[0]), d(targets[1])
                if a and b and ((r == "a_before_b" and not a < b) or (r == "a_not_before_b" and a < b)):
                    add(rule, targets[:2])
            elif r == "not_after_today":
                a = d(targets[0])
                if a and a > today:
                    add(rule, targets[:1])
            elif r == "service_year_between":
                a = d(targets[0])
                if a and a <= today:
                    years = (today - a).days / 365.25
                    if not params.get("min", 0) <= years <= params.get("max", 99):
                        add(rule, targets[:1])

        elif t == "DEADLINE":
            apply_d, train_d = d("apply_date"), d("training_date")
            tt = ctx.training_type(vals["training_type"]) if "training_type" in vals else None
            if apply_d and train_d and tt:
                deadline = train_d - timedelta(days=tt["deadline_days"])
                if apply_d > deadline:
                    add(rule, targets, f"마감 {deadline.isoformat()}, {tt['handler_org']}")

        elif t == "EVIDENCE":
            _check_evidence(ctx, rule, params, vals, add)

        elif t == "AI_6W":
            for k in targets:
                if k in vals:
                    ai_checks.append({"rule_code": rule["rule_code"], "field": k, "label": ctx.label(k),
                                      "elements": params.get("elements", []), "message": rule["message"],
                                      "fix_hint": rule["fix_hint"]})
        else:
            log.debug("실행 방법이 없는 규칙: %s", rule["rule_code"])

    result = {
        "form_code": ctx.form["form_code"], "form_name": ctx.form["name"],
        "passed": not errors, "errors": errors, "warnings": warnings, "needs_ai_check": ai_checks,
        "skipped": skipped, "auto_filled": auto_filled, "note": NOTE,
    }
    if ctx.form["status"] != "ACTIVE":
        result["form_status_note"] = "공식 서식을 확보하기 전이라 항목이 바뀔 수 있습니다."
    if unknown:
        result["unknown_fields"] = unknown
        result["field_keys"] = [{"field_key": f["field_key"], "label": f["label"]} for f in ctx.fields]
    return result


def _check_time_window(ctx, rule, vals, d, add):
    """연기 사유별 기간 조건 (예: 사망일부터 7일, 결혼 전후 14일)."""
    reason = ctx.defer_reason(vals["reason_code"]) if "reason_code" in vals else None
    event, train = d("reason_event_date"), d("training_date")
    tw = reason["time_window"] if reason else None
    if not (tw and event and train):
        return
    if tw.get("overlap") == "training_date":
        ok = event == train
    elif tw.get("from") == "training_date":
        ok = train <= event <= train + timedelta(days=tw.get("days_after", 0))
    else:
        ok = event - timedelta(days=tw.get("days_before", 0)) <= train <= event + timedelta(days=tw.get("days_after", 0))
    if not ok:
        add(rule, ["reason_event_date", "training_date"], reason["name"], criteria=reason["criteria"])


def _check_evidence(ctx, rule, params, vals, add):
    """사유별 필수·택1 증빙이 있는지, 인정 안 되는 서류가 섞였는지."""
    reason = ctx.defer_reason(vals["reason_code"]) if "reason_code" in vals else None
    if reason is None:
        return
    atts = [a.strip() for a in re.split(r"[,\n;]", vals.get("attachments", "")) if a.strip()]
    ev = ctx.conn.execute(
        """SELECT e.name, re.requirement, re.one_of_group, re.note
           FROM defer_reason_evidence re JOIN evidence_doc e USING (evidence_id) WHERE re.reason_id = %s""",
        (reason["reason_id"],)).fetchall()
    has = lambda name, strict=False: any(_evidence_matches(a, name, strict) for a in atts)

    if params.get("check") == "required_and_one_of":
        missing = [e["name"] for e in ev if e["requirement"] == "REQUIRED" and not has(e["name"])]
        groups = {}
        for e in ev:
            if e["requirement"] == "ONE_OF":
                groups.setdefault(e["one_of_group"], []).append(e["name"])
        missing += [" 또는 ".join(g) for g in groups.values() if not any(has(n) for n in g)]
        if missing:
            add(rule, ["reason_code", "attachments"], "빠진 서류: " + ", ".join(missing))
    elif params.get("check") == "not_accepted":
        bad = [f"{e['name']}: {e['note']}" if e["note"] else e["name"]
               for e in ev if e["requirement"] == "NOT_ACCEPTED" and has(e["name"], strict=True)]
        if bad:
            add(rule, ["attachments"], "; ".join(bad))
