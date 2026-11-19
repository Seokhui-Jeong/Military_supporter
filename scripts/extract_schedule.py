"""훈련 일정 공지 PDF의 학과별 일정표를 CSV 초안으로 뽑는다 (lookup_schedule 데이터 준비 1단계).

실행:  python scripts/extract_schedule.py                 (data/raw의 20xx년 일정·안내 PDF 전체)
       python scripts/extract_schedule.py 파일1.pdf ...    (지정한 파일만)
결과:  data/reference/훈련일정_초안.csv  (한 줄 = 훈련일 × 학과)

자동 추출은 초안이다. 사람이 CSV를 열어 학과_정정·대상·상태 칸을 검토한 뒤 DB에 넣는다.
- 표의 칸 경계는 PDF의 가로선으로 계산한다 (날짜·단과대처럼 여러 줄을 합친 칸 처리).
- 대학원 여부: 2026년 공지처럼 파란 글씨면 대학원, 아니면 「대학원」 표기와 「대학원생만 해당」 안내 문구로 추정한다.
- 같은 해 공지가 여러 개면, 새 공지 날짜 이후의 옛 공지 일정은 상태를 SUPERSEDED로 둔다.
- 표가 없는 공지(예: 2023 후반기)의 2차·3차처럼 전원 대상 일정은 훈련일정_공통회차.csv에 사람이 적는다.
"""
import csv
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

import pymupdf  # PyMuPDF

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "reference" / "훈련일정_초안.csv"

BLUE, GREEN = 0x0000FF, 0x008000          # 2026 공지: 파란색 = 대학원, 녹색 = 일정 유의
WEEKDAYS = "월화수목금토일"
DATE_RE = re.compile(r"(\d{1,2})\s*\.+\s*(\d{1,2})\s*\(")
COLUMNS = ["연도", "공지일", "출처", "훈련일", "요일", "훈련유형", "대상", "대학원구분_근거",
           "대학(원)_원문", "단과대_원문", "학과_원문", "학과인원", "일일인원", "비고", "상태", "학과_정정", "검토메모"]


# --------------------------------------------------------------------------------------------
def notice_date(doc, year: int) -> date | None:
    m = re.match(r"\s*(\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\(", doc[0].get_text())
    return date(2000 + int(m[1]), int(m[2]), int(m[3])) if m else None


def hlines(page, x0: float, x1: float) -> list[float]:
    """x0~x1 구간을 가로지르는 가로선의 y 좌표들 (칸 경계)."""
    ys = set()
    for dr in page.get_drawings():
        for it in dr["items"]:
            if it[0] == "l" and abs(it[1].y - it[2].y) < 1:
                a, b = sorted((it[1].x, it[2].x))
                if a <= x0 + 3 and b >= x1 - 3:
                    ys.add(round(it[1].y, 1))
            elif it[0] == "re" and it[1].height < 2 and it[1].x0 <= x0 + 3 and it[1].x1 >= x1 - 3:
                ys.add(round(it[1].y0, 1))
    return sorted(ys)


def column_spans(page, tab, c: int) -> list[list[float]]:
    """c열의 칸들 [y0, y1, x0, x1]. 표 인식이 나눠 놓은 칸이라도 사이에 가로선이 없으면 한 칸으로 합친다."""
    cells = [r.cells[c] for r in tab.rows if r.cells[c] is not None]
    if not cells:
        return []
    x0, x1 = Counter((round(b[0]), round(b[2])) for b in cells).most_common(1)[0][0]
    lines = hlines(page, x0, x1)
    spans = sorted({(round(b[1], 1), round(b[3], 1), b[0], b[2]) for b in cells
                    if b[2] - b[0] < (tab.bbox[2] - tab.bbox[0]) * 0.9})  # 표 전체 너비 줄(안내 문구)은 제외
    merged = []
    for y0, y1, a, b in spans:
        if merged and len(lines) >= 2 and not any(abs(y - y0) < 1.5 for y in lines):
            merged[-1][1] = y1; merged[-1][2] = min(merged[-1][2], a); merged[-1][3] = max(merged[-1][3], b)
        else:
            merged.append([y0, y1, a, b])
    return merged


def span_at(spans, y: float):
    return next((s for s in spans if s[0] - 0.5 <= y <= s[1] + 0.5), None)


def span_text(page, span) -> str:
    return clean(page.get_text("text", clip=pymupdf.Rect(span[2] + 0.5, span[0], span[3] - 0.5, span[1]))) if span else ""


def clean(s: str) -> str:
    return re.sub(r"[ \t]+", " ", (s or "").replace("‧", "·").replace("‧", "·")).strip()


def blue_ratio(page, rect) -> float:
    total = blue = 0
    for b in page.get_text("dict", clip=rect)["blocks"]:
        for line in b.get("lines", []):
            for s in line["spans"]:
                n = len(s["text"].strip())
                total += n
                blue += n if s["color"] == BLUE else 0
    return blue / total if total else 0.0


def has_green(page, rect) -> bool:
    return any(s["color"] == GREEN and s["text"].strip()
               for b in page.get_text("dict", clip=rect)["blocks"] for line in b.get("lines", []) for s in line["spans"])


def split_depts(text: str) -> list[tuple[str, str, str]]:
    """학과 칸 → [(학과 이름, 인원, 비고)]. 쉼표·줄바꿈·'/'로 나누되 괄호 안의 쉼표는 유지."""
    notes = re.findall(r"\*\s*([^\n*]+)", text)
    body = re.sub(r"\*\s*[^\n*]+", "", text)
    body = re.sub(r"\(\d+명\)", "", body)                    # 「(67명)」 같은 묶음 인원 표기
    body = re.sub(r"(?<=[과부])\.\s+", ",", body)               # 「관현악과. 지역사회디자인학과」
    body = re.sub(r"(\(\d+\))\s+(?=[^\s,/])", r"\1,", body)  # 「신소재공학과(99) 기계공학과」처럼 쉼표 없이 이어진 경우
    parts, buf, depth = [], "", 0
    for ch in body:
        depth += ch in "(（"
        depth = max(0, depth - (ch in ")）"))  # 원본 오타 「생물환경화학과)26)」 대비
        if depth == 0 and ch in ",\n/，":
            parts.append(buf); buf = ""
        else:
            buf += ch
    parts.append(buf)
    out = []
    for p in parts:
        p = clean(p).strip(" .,")
        if not p:
            continue
        m = re.fullmatch(r"(.*?)\s*\((\d+)\)", p)
        name, cnt = (m[1].strip(), m[2]) if m else (p, "")
        out.append((name, cnt, "; ".join(clean(n) for n in notes)))
    return out


# --------------------------------------------------------------------------------------------
def extract(pdf: Path) -> list[dict]:
    year = int(re.search(r"(20\d{2})", pdf.name)[1])
    doc = pymupdf.open(pdf)
    ndate = notice_date(doc, year)
    use_color = any("파란색" in pg.get_text() for pg in doc)  # 색 범례가 있는 공지(2026~)만 글자 색을 쓴다
    rows, grad_only_dates = [], set()

    for page in doc:
        for tab in page.find_tables().tables:
            ncol = tab.col_count
            if ncol < 4:
                continue
            width = tab.bbox[2] - tab.bbox[0]
            # 열 구성: [날짜, (대학원 구분), 단과대, 학과, (인원)]. 인원 칸은 헤더나 숫자 내용으로 판단한다
            last = [span_text(page, sp) for sp in column_spans(page, tab, ncol - 1)]
            has_cnt = any(re.fullmatch(r"인\s*원\s*\(명\)", t) for t in last) or \
                sum(bool(re.fullmatch(r"[\d\s-]+", t)) for t in last if t) * 2 >= len([t for t in last if t])
            dept_c = ncol - 2 if has_cnt else ncol - 1
            date_sp, dept_sp = column_spans(page, tab, 0), column_spans(page, tab, dept_c)
            cnt_sp = column_spans(page, tab, ncol - 1) if has_cnt else []
            coll_sp = column_spans(page, tab, dept_c - 1)
            group_sp = column_spans(page, tab, 1) if dept_c - 1 > 1 else []

            # 표 전체 너비의 안내 줄: 「훈련대상은 대학원생만 해당」 → 그 날짜(없으면 바로 위 날짜)
            for r in tab.rows:
                b = r.cells[0]
                if b is not None and b[2] - b[0] >= width * 0.9:
                    txt = clean(page.get_text("text", clip=pymupdf.Rect(b)))
                    if "대학원생만" in txt:
                        m = DATE_RE.search(txt)
                        above = [sp for sp in date_sp if sp[1] <= b[1] + 1 and DATE_RE.search(span_text(page, sp))]
                        if m:
                            grad_only_dates.add(date(year, int(m[1]), int(m[2])))
                        elif above:
                            m2 = DATE_RE.search(span_text(page, above[-1]))
                            grad_only_dates.add(date(year, int(m2[1]), int(m2[2])))

            for sp in dept_sp:
                y = (sp[0] + sp[1]) / 2
                m = DATE_RE.search(span_text(page, span_at(date_sp, y)))
                if not m:
                    continue  # 머리글 등
                current = date(year, int(m[1]), int(m[2]))
                dept_cell = span_text(page, sp)
                group = span_text(page, span_at(group_sp, y))
                college = span_text(page, span_at(coll_sp, y)) or group
                if college == group:
                    group = ""
                cnt_txt = span_text(page, span_at(cnt_sp, y))
                day_total = re.sub(r"\D", "", cnt_txt)
                rect = pymupdf.Rect(sp[2], sp[0], sp[3], sp[1])
                blue, green = (blue_ratio(page, rect), has_green(page, rect)) if use_color else (0.0, False)

                whole = f"{group} {college} {dept_cell}"  # 「3214 동원보충대대 연기자」는 3214 훈련이 아니다
                ttype = "MOBIL_3214" if re.search(r"3214\s*(부대|동원\s*지정)", whole) else "BASIC"
                items = split_depts(dept_cell) if ttype == "BASIC" else [("3214 동원지정자", "", "")]
                for name, cnt, note in items:
                    note = "; ".join(x for x in (note, "일정 유의(녹색)" if green else "") if x)
                    target, why = classify(group, college, name, dept_cell, blue, ttype)
                    rows.append({
                        "연도": year, "공지일": ndate.isoformat() if ndate else "", "출처": pdf.name,
                        "훈련일": current.isoformat(), "요일": WEEKDAYS[current.weekday()], "훈련유형": ttype,
                        "대상": target, "대학원구분_근거": why, "대학(원)_원문": group.replace("\n", " "),
                        "단과대_원문": college.replace("\n", " "), "학과_원문": name, "학과인원": cnt,
                        "일일인원": day_total, "비고": note, "상태": "PENDING", "학과_정정": "", "검토메모": flag(name),
                    })
    for row in rows:  # 「대학원생만 해당」 날짜
        if date.fromisoformat(row["훈련일"]) in grad_only_dates and row["대상"] == "학부":
            row["대상"], row["대학원구분_근거"] = "대학원", "대학원생만 해당 안내"
    return rows


def flag(name: str) -> str:
    """사람이 꼭 확인해야 할 학과 이름에 표시를 단다."""
    if "\n" in name or name.count("(") != name.count(")") or re.search(r"\d", name.replace("5", "", 1)):
        return "이름 확인(원본 오타·숫자)"
    if len(name) > 15 or not re.search(r"(과|부|원|학|전공|과정)$", name.split("(")[0].strip()):
        return "학과인지 확인"
    return ""


def classify(group, college, name, cell, blue, ttype) -> tuple[str, str]:
    if ttype != "BASIC":
        return "지정자", "3214 동원지정"
    words = f"{group} {college} {name}"  # 붙여 쓰면 「…대학」+「원예학과」가 「대학원」이 되므로 띄운다
    if any(k in words for k in ("교직원", "교수")) and "학과" not in name:
        return "교직원", "교직원·교수 표기"
    if "훈련 부과" in cell:
        return "기타", "학과 구분 없는 회차 → 훈련일정_공통회차.csv"
    if any(k in name for k in ("전입신고 지연", "전국단위훈련 불참", "이월", "연기자", "귀국자", "복귀자")):
        return "기타", "학과가 아닌 대상"
    if "대학 및 대학원 모두" in cell or "대학 및 대학원" in name:
        return "학부+대학원", "대학 및 대학원 표기"
    if blue >= 0.5:
        return "대학원", "파란 글씨"
    if "대학원" in words or name.startswith("(원)"):
        return "대학원", "대학원 표기"
    return "학부", ""


def mark_superseded(rows: list[dict]) -> None:
    """같은 해 공지가 여럿이면 새 공지 날짜 이후의 옛 공지 일정은 SUPERSEDED."""
    by_year = {}
    for r in rows:
        if r["공지일"]:
            by_year.setdefault(r["연도"], set()).add(r["공지일"])
    for r in rows:
        newer = [d for d in by_year.get(r["연도"], ()) if r["공지일"] and d > r["공지일"]]
        if newer and r["훈련일"] >= min(newer):
            r["상태"] = "SUPERSEDED"
            r["검토메모"] = f"{min(newer)} 공지로 대체"


def main(paths: list[str]):
    pdfs = [Path(p) for p in paths] or sorted(p for p in RAW.glob("20*.pdf") if "일정" in p.name or "안내" in p.name)
    rows = []
    for pdf in pdfs:
        got = extract(pdf)
        print(f"{pdf.name}: {len(got)}줄")
        rows += got
    mark_superseded(rows)
    rows.sort(key=lambda r: (r["훈련일"], r["공지일"], r["대학(원)_원문"], r["단과대_원문"]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(rows)
    print(f"{OUT.relative_to(ROOT)}: {len(rows)}줄")


if __name__ == "__main__":
    main(sys.argv[1:])
