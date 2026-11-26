"""bge-m3 미리 불러오기: 서버를 켠 직후 첫 질문이 모델 로딩 때문에 90초를 넘겨 실패하던 문제."""
from types import SimpleNamespace as NS

from app.tools.yebigun_helper import embedding


class FakeModel:
    def encode(self, texts, **kw):
        return [NS(tolist=lambda: [0.0] * embedding.DIM) for _ in texts]


def test_skipped_for_fake_backend(monkeypatch):
    monkeypatch.setattr(embedding, "EMBED_BACKEND", "fake")
    assert embedding.warm_up() is None


def test_can_be_turned_off(monkeypatch):
    monkeypatch.setattr(embedding, "EMBED_BACKEND", "bge-m3")
    monkeypatch.setenv("EMBED_WARMUP", "0")
    assert embedding.warm_up() is None


def test_loads_model_in_background(monkeypatch):
    loads = []
    monkeypatch.setattr(embedding, "EMBED_BACKEND", "bge-m3")
    monkeypatch.delenv("EMBED_WARMUP", raising=False)
    monkeypatch.setattr(embedding, "_warm_thread", None)
    monkeypatch.setattr(embedding, "_load", lambda: loads.append(1) or FakeModel())
    th = embedding.warm_up()
    th.join(timeout=5)
    assert not th.is_alive() and loads == [1]
    assert len(embedding.embed(["준비물"])[0]) == embedding.DIM   # 그다음 검색도 그대로 동작


def test_failure_does_not_stop_server(monkeypatch):
    monkeypatch.setattr(embedding, "EMBED_BACKEND", "bge-m3")
    monkeypatch.delenv("EMBED_WARMUP", raising=False)
    monkeypatch.setattr(embedding, "_warm_thread", None)

    def boom():
        raise OSError("download failed")

    monkeypatch.setattr(embedding, "_load", boom)
    th = embedding.warm_up()
    th.join(timeout=5)
    assert not th.is_alive()   # 예외가 스레드 밖으로 새지 않음


def test_started_only_once(monkeypatch):
    monkeypatch.setattr(embedding, "EMBED_BACKEND", "bge-m3")
    monkeypatch.delenv("EMBED_WARMUP", raising=False)
    monkeypatch.setattr(embedding, "_warm_thread", None)
    monkeypatch.setattr(embedding, "_load", lambda: FakeModel())
    first = embedding.warm_up()
    assert embedding.warm_up() is first   # 라우터를 두 번 가져와도 스레드는 하나
    first.join(timeout=5)
