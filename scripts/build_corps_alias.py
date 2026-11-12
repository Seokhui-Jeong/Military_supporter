"""병과 대응표(CSV)에서 반영=Y인 줄만 골라 db/04_seed_corps_alias.sql을 만든다.

주특기 데이터의 「연결 병과」 이름이 포털 병과 드롭박스 이름과 다른 경우가 많다
(예: 공군 항공기무기정비 ↔ 포털 항공무기정비). 원본 이름을 포털 병과의 별칭(portal_code_alias)으로
넣어 find_military_code(CORPS)가 찾을 수 있게 한다.

순서: data/reference/병과_대응표.csv에서 확인한 줄의 반영을 Y로 바꾼다
      → python scripts/build_corps_alias.py
      → 이미 켜진 DB에 적용:
        docker exec yebigun-db psql -U postgres -d yebigun -f /docker-entrypoint-initdb.d/04_seed_corps_alias.sql
"""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "reference" / "병과_대응표.csv"
OUT = ROOT / "db" / "04_seed_corps_alias.sql"


def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def main():
    with SRC.open(encoding="utf-8-sig", newline="") as f:
        rows = [r for r in csv.DictReader(f) if r["반영"].strip().upper() == "Y"]
    bad = [r for r in rows if not r["포털코드"].strip()]
    if bad:
        raise SystemExit(f"반영=Y인데 포털코드가 빈 줄: {[r['원본_연결병과'] for r in bad]}")
    values = "\n".join(  # 쉼표는 주석(--) 앞에 둬야 한다
        f"  ({q(r['원본_연결병과'])}, {q(r['포털코드'])}){',' if i < len(rows) - 1 else ''}"
        f"  -- {r['군']} → {r['포털병과']} ({r['신뢰도']})"
        for i, r in enumerate(rows))
    sql = f"""-- 병과 별칭: 주특기 데이터의 「연결 병과」 이름 → 포털 병과 드롭박스 (자동 생성, 직접 고치지 말 것)
-- 출처: data/reference/병과_대응표.csv (반영=Y {len(rows)}줄) / 생성: python scripts/build_corps_alias.py
-- 여러 번 실행해도 안전함 (ON CONFLICT DO NOTHING)
BEGIN;
INSERT INTO portal_code_alias (code_id, alias)
SELECT p.code_id, v.alias
FROM (VALUES
{values}
) AS v(alias, code)
JOIN portal_code p ON p.code = v.code AND p.code_type = 'CORPS'
JOIN school s ON s.school_id = p.school_id AND s.school_code = 'CNU'
ON CONFLICT (code_id, alias) DO NOTHING;
COMMIT;
"""
    OUT.write_text(sql, encoding="utf-8", newline="\n")
    print(f"{OUT.relative_to(ROOT)}: 별칭 {len(rows)}개")


if __name__ == "__main__":
    main()
