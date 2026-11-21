"""지식베이스 적재: data/raw의 PDF·md를 조각으로 나누고 벡터로 바꿔 kb_chunk에 넣는다.

실행:  python -m app.tools.yebigun_helper.ingest.ingest_docs            (data/raw 전체)
       python -m app.tools.yebigun_helper.ingest.ingest_docs 파일1 파일2  (지정한 파일만)
같은 파일을 다시 적재하면 그 문서의 이전 조각을 지우고 새로 넣는다.
kb_document에 같은 파일 이름(source_file)의 행이 없으면 새 문서 행을 만든다.
"""
import re
import sys
from pathlib import Path

from ..config import DATA_RAW, EMBED_MODEL, SCHOOL_CODE
from ..db import get_conn
from ..embedding import embed, to_pgvector

SUPPORTED = {".pdf", ".md", ".txt"}
CHUNK_CHARS = 700     # 조각 하나의 최대 글자 수
OVERLAP_CHARS = 100   # 앞 조각과 겹치는 글자 수 (문맥 끊김 방지)


def read_pages(path: Path) -> list[tuple[int | None, str]]:
    """(쪽 번호, 글) 목록. md·txt는 쪽 번호 없음."""
    if path.suffix.lower() == ".pdf":
        import pymupdf  # PyMuPDF
        with pymupdf.open(path) as doc:
            return [(i + 1, page.get_text()) for i, page in enumerate(doc)]
    return [(None, path.read_text(encoding="utf-8"))]


def clean(text: str) -> str:
    text = text.replace("\r", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def split_text(text: str, size: int = CHUNK_CHARS, overlap: int = OVERLAP_CHARS) -> list[str]:
    """문단 단위로 모으다가 size를 넘으면 자른다. 너무 긴 문단은 글자 수로 자른다."""
    paras = [p.strip() for p in re.split(r"\n\s*\n|\n(?=#)", text) if p.strip()]
    chunks, buf = [], ""
    for p in paras:
        while len(p) > size:                      # 아주 긴 문단
            if buf:
                chunks.append(buf); buf = ""
            chunks.append(p[:size]); p = p[size - overlap:]
        if len(buf) + len(p) + 1 > size and buf:
            chunks.append(buf)
            buf = buf[-overlap:] + "\n" + p       # 겹침
        else:
            buf = f"{buf}\n{p}" if buf else p
    if buf:
        chunks.append(buf)
    return chunks


def section_of(chunk: str) -> str | None:
    m = re.search(r"^#{1,3}\s*(.+)$", chunk, re.M)
    return m.group(1).strip()[:200] if m else None


def guess_doc_type(name: str) -> str:
    if "길라잡이" in name and "리플릿" not in name:
        return "GUIDEBOOK"
    if "리플릿" in name:
        return "LEAFLET"
    if "신고" in name and name.endswith(".pdf"):
        return "REPORT_NOTICE"
    if name.endswith(".md"):
        return "INPUT_GUIDE"
    return "TRAINING_NOTICE"


def get_or_create_doc(conn, path: Path) -> int:
    row = conn.execute("SELECT doc_id FROM kb_document WHERE source_file = %s", (path.name,)).fetchone()
    if row:
        return row["doc_id"]
    row = conn.execute(
        """INSERT INTO kb_document (school_id, title, doc_type, source_file)
           VALUES ((SELECT school_id FROM school WHERE school_code = %s), %s, %s, %s) RETURNING doc_id""",
        (SCHOOL_CODE, path.stem, guess_doc_type(path.name), path.name),
    ).fetchone()
    print(f"  새 문서 등록: {path.name}")
    return row["doc_id"]


def ingest_file(path: Path) -> int:
    pieces = []  # (page_no, chunk)
    for page_no, text in read_pages(path):
        for ch in split_text(clean(text)):
            pieces.append((page_no, ch))
    if not pieces:
        print(f"  건너뜀 (글자 없음, 스캔 PDF일 수 있음): {path.name}")
        return 0
    vectors = embed([c for _, c in pieces])
    with get_conn() as conn:
        doc_id = get_or_create_doc(conn, path)
        conn.execute("DELETE FROM kb_chunk WHERE doc_id = %s", (doc_id,))
        for i, ((page_no, ch), vec) in enumerate(zip(pieces, vectors)):
            conn.execute(
                """INSERT INTO kb_chunk (doc_id, chunk_index, section_title, page_no, content, token_count, embedding, embed_model)
                   VALUES (%s, %s, %s, %s, %s, %s, %s::vector, %s)""",
                (doc_id, i, section_of(ch), page_no, ch, len(ch), to_pgvector(vec), EMBED_MODEL),
            )
    return len(pieces)


def main(args: list[str]) -> None:
    files = [Path(a) for a in args] if args else sorted(p for p in DATA_RAW.iterdir() if p.suffix.lower() in SUPPORTED)
    if not files:
        print(f"적재할 파일이 없습니다: {DATA_RAW}")
        return
    total = 0
    for f in files:
        n = ingest_file(f)
        print(f"{f.name}: 조각 {n}개")
        total += n
    print(f"완료: 파일 {len(files)}개, 조각 {total}개")


if __name__ == "__main__":
    main(sys.argv[1:])
