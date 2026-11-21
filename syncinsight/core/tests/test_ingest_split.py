from app.tools.yebigun_helper.ingest.ingest_docs import split_text


def test_split_respects_size_and_keeps_text():
    text = "\n\n".join(f"문단 {i} " + "가" * 300 for i in range(6))
    chunks = split_text(text, size=700, overlap=100)
    assert all(len(c) <= 700 + 101 for c in chunks)
    assert "문단 0" in chunks[0] and "문단 5" in chunks[-1]
