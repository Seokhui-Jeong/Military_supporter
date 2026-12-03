"""학생예비군 도우미 — 싱크인사이트 Core 도구 (prefix /tools/yebigun-helper). 최종 버전.

저장소 루트의 core/(초기 버전)를 복사해 import 경로와 API 경로만 바꾼 코드다.
두 벌로 둔 이유는 syncinsight/core/README.md 「루트 core·backend와 중복되는 이유」 참고.
"""
from .router import router

__all__ = ["router"]
