"""학생예비군 도우미 Core 라우터: 기존 API 9개를 prefix /tools/yebigun-helper 하나로 묶는다.

뒷부분 경로와 요청·응답 형식은 docs/API.md 그대로다 (화면이 그대로 쓴다).
  POST /tools/yebigun-helper/chat
  GET  /tools/yebigun-helper/codes/{code_type}
  GET  /tools/yebigun-helper/forms/{form_code}/fields
  POST /tools/yebigun-helper/forms/{form_code}/validate
  GET  /tools/yebigun-helper/training-types
  GET  /tools/yebigun-helper/defer-reasons
  GET  /tools/yebigun-helper/deadline
  GET  /tools/yebigun-helper/schedule
  GET  /tools/yebigun-helper/schedule/departments
  GET  /tools/yebigun-helper/health   (기동 확인용)
"""
from fastapi import APIRouter

from .api import chat, codes, defer, forms, schedule
from .embedding import warm_up

router = APIRouter(prefix="/tools/yebigun-helper")
for _api in (chat, codes, forms, defer, schedule):
    router.include_router(_api.router)


@router.get("/health", tags=["health"])
def health():
    return {"status": "ok"}


# 서버가 이 라우터를 가져올 때(로컬 app/main.py든 플랫폼 main.py든) bge-m3를 미리 올린다. 별도 스레드라 기동을 막지 않는다.
warm_up()
