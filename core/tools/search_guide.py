"""search_guide: 안내문·길라잡이 등 지식베이스에서 질문과 비슷한 조각을 찾는다 (RAG, FR-CB-02)."""
from core.db import get_conn
from core.embedding import embed, to_pgvector

SPEC = {
    "type": "function",
    "name": "search_guide",
    "description": "학생예비군 공지·안내문·복무 길라잡이·입력 안내에서 질문과 관련된 내용을 찾는다. 답에는 결과의 title을 근거로 붙인다.",
    "parameters": {
        "type": "object",
        "properties": {"query": {"type": "string", "description": "찾을 내용 (예: 전입신고 방법, 훈련 준비물)"}},
        "required": ["query"],
        "additionalProperties": False,
    },
    "strict": True,
}


def search_guide(query: str, k: int = 5) -> dict:
    qvec = to_pgvector(embed([query])[0])
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT d.title, d.issued_date, c.section_title, c.page_no, c.content,
                      1 - (c.embedding <=> %s::vector) AS similarity
               FROM kb_chunk c JOIN kb_document d USING (doc_id)
               WHERE d.status = 'ACTIVE'
               ORDER BY c.embedding <=> %s::vector
               LIMIT %s""",
            (qvec, qvec, k),
        ).fetchall()
    if not rows:
        return {"results": [], "note": "지식베이스가 비어 있음. 적재 스크립트(core.ingest.ingest_docs)를 먼저 실행할 것"}
    return {"results": [{**r, "issued_date": str(r["issued_date"]) if r["issued_date"] else None,
                         "similarity": round(float(r["similarity"]), 3)} for r in rows]}
