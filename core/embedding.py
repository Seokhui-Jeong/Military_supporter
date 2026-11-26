"""글을 벡터로 바꾼다. 적재(ingest)와 검색(search_guide)이 반드시 같은 함수를 써야 한다.

bge-m3 모델은 처음 실행할 때 약 2GB를 내려받고, 메모리를 2GB 이상 쓴다.
EMBED_BACKEND=fake 는 모델 없이 코드 흐름만 확인하는 테스트용이다 (검색 품질 없음).
"""
import hashlib
import logging
import math
import os
import threading
import time
from functools import lru_cache
from core.config import EMBED_BACKEND, EMBED_MODEL

DIM = 1024
log = logging.getLogger("uvicorn.error")   # uvicorn 콘솔에 보이도록
_lock = threading.Lock()
_warm_thread = None   # 한 프로세스에서 미리 불러오기는 한 번만


@lru_cache(maxsize=1)
def _load():
    from sentence_transformers import SentenceTransformer  # 무거운 라이브러리라 필요할 때만 불러옴
    return SentenceTransformer(EMBED_MODEL)


def _model():
    # 미리 불러오기(warm_up)와 첫 질문이 겹쳐도 모델은 한 번만 올린다. 늦게 온 쪽은 다 올라갈 때까지 기다린다.
    with _lock:
        return _load()


def warm_up():
    """서버가 켜질 때 bge-m3를 미리 메모리에 올린다 (켠 직후 첫 질문이 90초를 넘겨 실패하던 문제).

    별도 스레드에서 돌아서 서버 기동을 막지 않는다. 실패해도 첫 검색 때 다시 시도한다.
    EMBED_BACKEND=fake(테스트)이거나 EMBED_WARMUP=0이면 하지 않는다.
    """
    global _warm_thread
    if EMBED_BACKEND == "fake" or os.getenv("EMBED_WARMUP", "1") == "0":
        return None
    if _warm_thread is not None:   # 이미 시작함 (라우터를 두 번 가져와도 한 번만)
        return _warm_thread

    def run():
        start = time.monotonic()
        log.info("bge-m3 임베딩 모델 미리 불러오는 중... (첫 실행이면 약 2GB 다운로드)")
        try:
            embed(["예비군 훈련 준비물"])
            log.info("bge-m3 미리 불러오기 완료 (%.0f초). 이제 첫 질문도 바로 답한다", time.monotonic() - start)
        except Exception as e:  # noqa: BLE001  (서버는 계속 돌아야 함)
            log.warning("bge-m3 미리 불러오기 실패: %s (첫 검색 때 다시 시도)", e)

    th = threading.Thread(target=run, name="embed-warm-up", daemon=True)
    th.start()
    _warm_thread = th
    return th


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
