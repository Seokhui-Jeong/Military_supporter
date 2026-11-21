"""학생예비군 도우미 Core — 로컬 단독 실행용 FastAPI 진입점 (포트 8010).

실행 (syncinsight/core에서):  poetry run uvicorn app.main:app --reload --port 8010
싱크인사이트 병합 시에는 이 파일은 넣지 않고, 플랫폼 main.py에 아래 두 줄만 추가한다.
    from app.tools.yebigun_helper.router import router as yebigun_helper_router
    app.include_router(yebigun_helper_router)
"""
from fastapi import FastAPI

from app.tools.yebigun_helper.router import router as yebigun_helper_router

app = FastAPI(title="학생예비군 도우미 Core", version="0.1.0")
app.include_router(yebigun_helper_router)
