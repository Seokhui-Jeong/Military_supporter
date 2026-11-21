"""POST /tools/yebigun-helper/chat : 화면(모드)과 대화 기록을 받아 에이전트 답을 돌려준다.

대화 기록은 서버에 저장하지 않는다. 프론트가 보관했다가 매번 함께 보낸다.
"""
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..agent import run_agent
from ..db import get_agent_mode

router = APIRouter(tags=["chat"])

ModeCode = Literal["GUIDE", "PORTAL_REPORT", "DEFER", "PERSONAL_STATEMENT", "VERIFY"]


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    mode_code: ModeCode
    messages: list[Message] = Field(min_length=1, max_length=30)


class ChatResponse(BaseModel):
    reply: str
    tool_calls: list[str]


@router.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    try:
        mode = get_agent_mode(req.mode_code)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    result = run_agent(mode, [m.model_dump() for m in req.messages])
    return ChatResponse(reply=result["reply"], tool_calls=result["tool_calls"])
