"""FastAPI 서버 시작점.  실행: uvicorn backend.app.main:app --reload"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api import chat, codes, defer, forms, schedule
from core.embedding import warm_up

app = FastAPI(title="학생예비군 도우미 API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],  # React(Vite) 개발 서버
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api")
app.include_router(codes.router, prefix="/api")
app.include_router(forms.router, prefix="/api")
app.include_router(defer.router, prefix="/api")
app.include_router(schedule.router, prefix="/api")


warm_up()  # 켜질 때 bge-m3를 미리 올려 첫 질문이 느리지 않게 (별도 스레드)


@app.get("/api/health")
def health():
    return {"status": "ok"}
