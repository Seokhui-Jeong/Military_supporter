"""검토가 끝난 훈련 일정 CSV로 db/08_seed_schedule.sql을 만든다 (lookup_schedule 데이터 준비 2단계).

입력:  data/reference/훈련일정_검토.csv      상태=CONFIRMED 줄만 사용 (학과별 일정)
       data/reference/훈련일정_공통회차.csv  상태=CONFIRMED 줄만 사용 (2차·3차처럼 학과 구분 없는 일정)
결과:  db/08_seed_schedule.sql
       college · department · department_alias · notice · training_session · training_session_dept

규칙
- 학과 = 학과_정정(없으면 학과_원문) + 학부/대학원. 띄어쓰기만 다른 표기는 한 학과로 묶고, 가장 많이 쓰인 표기를 이름으로 쓴다.
- 원문 표기가 학과 이름과 다르면 department_alias(TYPO)로 넣어 오타로 검색해도 찾게 한다.
- 대상이 「학부+대학원」이면 학부·대학원 학과 둘 다 그 일정에 연결한다.
- 학과의 단과대는 그 학과가 가장 많이 나온 단과대 (공지마다 표기가 달라서). 「기타」보다 실제 단과대를 우선한다.
- 일정(training_session)은 (날짜, 회차) 하나. 학과별 일정표의 회차는 「기본 1차」, 3214 훈련은 「3214 동원훈련」.
- 훈련장은 날짜로 정한다: 2024년까지 유성구, 2025년부터 동구 서구, 3214는 세종시 연서동원훈련장.

순서: CSV 검토 → python scripts/build_schedule_seed.py
      → 이미 켜진 DB에 적용:
        docker exec yebigun-db psql -U postgres -d yebigun -f /docker-entrypoint-initdb.d/08_seed_schedule.sql
"""
import csv
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REVIEW = ROOT / "data" / "reference" / "훈련일정_검토.csv"
COMMON = ROOT / "data" / "reference" / "훈련일정_공통회차.csv"
OUT = ROOT / "db" / "08_seed_schedule.sql"

ROUND_BASIC, ROUND_3214 = "기본 1차", "3214 동원훈련"
SCHOOL = "(SELECT school_id FROM school WHERE school_code = 'CNU')"


def q(v) -> str:
    if v is None or v == "":
        return "NULL"
    return "'" + str(v).replace("'", "''") + "'"


def key(name: str) -> str:
    """띄어쓰기·가운뎃점 차이를 무시한 비교용 이름."""
    return re.sub(r"[\s·‧ㆍ]", "", name)


def tidy(name: str) -> str:
    name = re.sub(r"\s*[·‧ㆍ]\s*", "·", name.strip())
    return re.sub(r"\s+", " ", name)


def clean_college(raw: str, dept: str) -> str:
    c = re.sub(r"\(\s*\d+\s*명?\s*\)", "", raw)
    c = re.sub(r"\s+", "", c)
    if c == "공과대학수의과학대학":
        return "수의과학대학" if dept.startswith("수의") else "공과대학"
    return {"경상대학대학원": "경상대학", "기술경영건설합부": "기술경영학부", "약학과": "약학대학",
            "자유공학부": "자유전공학부"}.get(c, c)


def place_for(d: date, ttype: str) -> str:
    if ttype == "MOBIL_3214":
        return "세종시 연서동원훈련장"
    return "유성구 예비군훈련장" if d <= date(2024, 12, 31) else "동구 서구 예비군훈련장"


def read(path: Path) -> list[dict]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [r for r in csv.DictReader(f) if r["상태"].strip().upper() == "CONFIRMED"]


def main():
    rows, common = read(REVIEW), read(COMMON)

    # 1) 학과 묶기 --------------------------------------------------------------------------
    spellings = defaultdict(Counter)        # (key, 대학원 여부) → 표기별 횟수
    colleges = defaultdict(Counter)         # (key, 대학원 여부) → 단과대별 횟수
    raw_names = defaultdict(set)            # (key, 대학원 여부) → 원문 표기들
    links = []                              # (날짜, 회차, 훈련유형, 학과키, 원문, 인원, 출처, 공지일, 일일인원)
    sessions = {}                           # (날짜, 회차) → 정보

    for r in rows:
        d = date.fromisoformat(r["훈련일"])
        ttype = r["훈련유형"]
        rnd = ROUND_3214 if ttype == "MOBIL_3214" else ROUND_BASIC
        s = sessions.setdefault((d, rnd), {"type": ttype, "src": r["출처"], "notice_date": r["공지일"],
                                            "headcount": 0, "grad": set(), "note": ""})
        if r["일일인원"].isdigit():
            s["headcount"] = max(s["headcount"], int(r["일일인원"]))
        if ttype == "MOBIL_3214" or r["대상"] not in ("학부", "대학원", "학부+대학원"):
            continue
        name = tidy(r["학과_정정"] or r["학과_원문"])
        for grad in ({"학부": [False], "대학원": [True]}.get(r["대상"], [False, True])):
            k = (key(name), grad)
            spellings[k][name] += 1
            colleges[k][clean_college(r["단과대_원문"], name)] += 1
            raw_names[k].add(tidy(r["학과_원문"]))
            s["grad"].add(grad)
            links.append((d, rnd, k, r["학과_원문"], r["학과인원"]))

    def best_college(cnt: Counter) -> str:  # 「기타」보다 실제 단과대를 우선
        real = [c for c, _ in cnt.most_common() if c != "기타"]
        return real[0] if real else "기타"

    by_key = defaultdict(Counter)  # 학부·대학원을 합쳐 표기 고르기 (「컴퓨터 공학과」보다 「컴퓨터공학과」)
    for (kk, _), cnt in spellings.items():
        by_key[kk].update(cnt)

    def best_name(kk: str) -> str:
        return min(by_key[kk].items(), key=lambda x: (-x[1], x[0].count(" ")))[0]

    depts = {k: (best_name(k[0]), best_college(colleges[k])) for k in spellings}
    for (d, rnd), s in sessions.items():
        if s["grad"] == {True}:
            s["note"] = "대학원생만 해당"

    for r in common:
        d = date.fromisoformat(r["훈련일"])
        sessions[(d, r["회차"])] = {"type": r["훈련유형"], "src": r["출처"], "notice_date": r["공지일"],
                                   "headcount": 0, "grad": set(),
                                   "note": "; ".join(x for x in (r["대상"], r["메모"]) if x)}

    # 2) SQL ---------------------------------------------------------------------------------
    out = [f"""-- 학과별 훈련 일정 (자동 생성, 직접 고치지 말 것)
-- 출처: data/reference/훈련일정_검토.csv (CONFIRMED {len(rows)}줄), 훈련일정_공통회차.csv (CONFIRMED {len(common)}줄)
-- 생성: python scripts/build_schedule_seed.py / 여러 번 실행해도 안전함
-- 학과 {len(depts)}개, 일정 {len(sessions)}개, 일정-학과 연결 {len(links)}개
BEGIN;
"""]
    college_names = sorted({c for _, c in depts.values()})
    out.append("INSERT INTO college (school_id, name) VALUES\n" +
               ",\n".join(f"  ({SCHOOL}, {q(c)})" for c in college_names) +
               "\nON CONFLICT (school_id, name) DO NOTHING;\n")

    def dept_ref(k):
        name, college = depts[k]
        return (f"(SELECT d.dept_id FROM department d JOIN college c USING (college_id) "
                f"WHERE c.school_id = {SCHOOL} AND c.name = {q(college)} AND d.name = {q(name)} "
                f"AND d.is_graduate = {'TRUE' if k[1] else 'FALSE'})")

    out.append("INSERT INTO department (college_id, name, is_graduate)\nSELECT c.college_id, v.name, v.grad\n"
               "FROM (VALUES\n" +
               ",\n".join(f"  ({q(c)}, {q(n)}, {'TRUE' if k[1] else 'FALSE'})"
                          for k, (n, c) in sorted(depts.items(), key=lambda kv: (kv[1][1], kv[1][0], kv[0][1]))) +
               f"\n) AS v(college, name, grad)\nJOIN college c ON c.school_id = {SCHOOL} AND c.name = v.college\n"
               "ON CONFLICT (college_id, name, is_graduate) DO NOTHING;\n")

    aliases = sorted({(k, a) for k, names in raw_names.items() for a in names if a and a != depts[k][0]},
                     key=lambda x: (depts[x[0]][0], x[1]))
    if aliases:
        out.append("-- 공지 원문 표기(오타·띄어쓰기·옛 표기) → 학과\n" + "\n".join(
            f"INSERT INTO department_alias (dept_id, alias, alias_type) SELECT {dept_ref(k)}, {q(a)}, 'TYPO' "
            f"ON CONFLICT (dept_id, alias) DO NOTHING;" for k, a in aliases) + "\n")

    notices = sorted({(s["src"], s["notice_date"]) for s in sessions.values()})
    out.append("-- 공지 (같은 파일이 있으면 건너뜀)\n" + "\n".join(
        f"INSERT INTO notice (school_id, title, posted_date, source_file, parse_status, doc_id)\n"
        f"SELECT {SCHOOL}, {q(Path(src).stem)}, {q(nd)}, {q(src)}, 'CONFIRMED', "
        f"(SELECT doc_id FROM kb_document WHERE source_file = {q(src)} ORDER BY doc_id LIMIT 1)\n"
        f"WHERE NOT EXISTS (SELECT 1 FROM notice WHERE source_file = {q(src)});" for src, nd in notices) + "\n")

    out.append("INSERT INTO training_session (school_id, notice_id, training_type, year, round_label, train_date, "
               "place_id, target_note, headcount, review_status) VALUES\n" + ",\n".join(
        f"  ({SCHOOL}, (SELECT notice_id FROM notice WHERE source_file = {q(s['src'])} LIMIT 1), {q(s['type'])}, "
        f"{d.year}, {q(rnd)}, {q(d.isoformat())}, "
        f"(SELECT place_id FROM training_place WHERE name = {q(place_for(d, s['type']))}), "
        f"{q(s['note'])}, {s['headcount'] or 'NULL'}, 'CONFIRMED')"
        for (d, rnd), s in sorted(sessions.items())) +
        "\nON CONFLICT (school_id, train_date, round_label) DO UPDATE SET notice_id = EXCLUDED.notice_id, "
        "training_type = EXCLUDED.training_type, place_id = EXCLUDED.place_id, target_note = EXCLUDED.target_note, "
        "headcount = EXCLUDED.headcount, review_status = EXCLUDED.review_status;\n")

    seen = set()
    vals = []
    for d, rnd, k, raw, cnt in links:
        if (d, rnd, k) in seen:
            continue
        seen.add((d, rnd, k))
        name, college = depts[k]
        vals.append(f"  ({q(d.isoformat())}, {q(rnd)}, {q(college)}, {q(name)}, {'TRUE' if k[1] else 'FALSE'}, "
                    f"{q(raw)}, {cnt if cnt.isdigit() else 'NULL'})")
    out.append("INSERT INTO training_session_dept (session_id, dept_id, raw_dept_name, headcount)\n"
               "SELECT s.session_id, d.dept_id, v.raw, v.cnt\nFROM (VALUES\n" + ",\n".join(vals) +
               "\n) AS v(train_date, rnd, college, name, grad, raw, cnt)\n"
               f"JOIN training_session s ON s.school_id = {SCHOOL} AND s.train_date = v.train_date::date AND s.round_label = v.rnd\n"
               f"JOIN college c ON c.school_id = {SCHOOL} AND c.name = v.college\n"
               "JOIN department d ON d.college_id = c.college_id AND d.name = v.name AND d.is_graduate = v.grad\n"
               "ON CONFLICT (session_id, dept_id) DO NOTHING;\n")
    out.append("COMMIT;\n")
    OUT.write_text("\n".join(out), encoding="utf-8", newline="\n")
    print(f"{OUT.relative_to(ROOT)}: 학과 {len(depts)}개, 별칭 {len(aliases)}개, 공지 {len(notices)}개, "
          f"일정 {len(sessions)}개, 연결 {len(vals)}개")


if __name__ == "__main__":
    main()
