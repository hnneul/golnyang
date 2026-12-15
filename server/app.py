"""골냥이 서버 (#8): 웹 화면을 띄우고, 버튼을 누르면 Claude에게 물어 답을 돌려준다.

실행 (golnyang 폴더에서): uvicorn server.app:app --reload
열기: http://127.0.0.1:8000
"""
import os
from pathlib import Path

import anthropic
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

ROOT = Path(__file__).parent.parent
load_dotenv(ROOT / ".env")  # ANTHROPIC_API_KEY
# 키가 비어 있으면 첫 요청에서 알 수 없는 TypeError가 나므로 시작할 때 막는다
if not os.getenv("ANTHROPIC_API_KEY"):
    raise SystemExit(".env에 ANTHROPIC_API_KEY를 넣어 주세요 (.env.example 참고)")

MODEL = "claude-opus-5-5"
client = anthropic.Anthropic()
app = FastAPI(title="골냥이")


class ChatRequest(BaseModel):
    message: str = "안녕"


@app.post("/api/chat")
def chat(req: ChatRequest):
    try:
        res = client.beta.messages.create(
            model=MODEL,
            max_tokens=1024,
            output_config={"effort": "low"},
            # 안전 필터에 걸려 거절되면 서버에서 다른 모델로 다시 시도
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": req.message}],
        )
    except anthropic.AuthenticationError:
        raise HTTPException(500, ".env의 ANTHROPIC_API_KEY를 확인하세요")
    except anthropic.APIError as e:
        raise HTTPException(502, f"Claude 호출 실패: {e}")

    if res.stop_reason == "refusal":
        raise HTTPException(502, "Claude가 답하지 않았어요")
    reply = "".join(b.text for b in res.content if b.type == "text")
    return {"reply": reply, "model": res.model}


# 맨 마지막에 둬야 /api 경로를 가리지 않음
app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
