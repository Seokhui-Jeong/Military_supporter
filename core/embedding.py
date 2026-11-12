"""글을 벡터로 바꾼다. 적재(ingest)와 검색(search_guide)이 반드시 같은 함수를 써야 한다.

bge-m3 모델은 처음 실행할 때 약 2GB를 내려받고, 메모리를 2GB 이상 쓴다.
EMBED_BACKEND=fake 는 모델 없이 코드 흐름만 확인하는 테스트용이다 (검색 품질 없음).
"""
import hashlib
import math
from functools import lru_cache
from core.config import EMBED_BACKEND, EMBED_MODEL

DIM = 1024


@lru_cache(maxsize=1)
def _model():
    from sentence_transformers import SentenceTransformer  # 무거운 라이브러리라 필요할 때만 불러옴
    return SentenceTransformer(EMBED_MODEL)


def _fake(text: str) -> list[float]:
    vec = []
    seed = text.encode("utf-8")
    while len(vec) < DIM:
        seed = hashlib.sha256(seed).digest()
        vec.extend((b - 127.5) / 127.5 for b in seed)
    vec = vec[:DIM]
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def embed(texts: list[str]) -> list[list[float]]:
    if EMBED_BACKEND == "fake":
        return [_fake(t) for t in texts]
    vectors = _model().encode(texts, normalize_embeddings=True, batch_size=16)
    return [v.tolist() for v in vectors]


def to_pgvector(vec: list[float]) -> str:
    """psycopg로 vector 칸에 넣을 문자열 형식: '[0.1,0.2,...]'"""
    return "[" + ",".join(f"{v:.6f}" for v in vec) + "]"
